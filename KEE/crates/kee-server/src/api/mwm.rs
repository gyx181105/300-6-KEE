//! Organization-scoped bridge to MWM Simulation Lab. No chat text, cookies or
//! KEE credentials leave this server.
use super::admin_routes::require_admin;
use crate::{auth::AuthUser, error::ApiResult, state::AppState};
use axum::{
    extract::{Path, State},
    Json,
};
use kee_core::{
    models::{Role, User},
    AppError,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::Duration;
use url::{Host, Url};
use uuid::Uuid;

fn invalid(msg: &str) -> AppError {
    AppError::Validation(msg.to_owned())
}

fn origin(raw: &str) -> Result<String, AppError> {
    let mut url = Url::parse(raw.trim()).map_err(|_| invalid("请填写完整的 MWM 服务地址"))?;
    if !matches!(url.scheme(), "http" | "https")
        || !url.username().is_empty()
        || url.password().is_some()
        || url.path() != "/"
        || url.query().is_some()
        || url.fragment().is_some()
        || url.port() == Some(0)
    {
        return Err(invalid("仅填写 HTTP(S) 服务根地址，不含凭据、路径或参数"));
    }
    match url.host() {
        Some(Host::Domain("localhost")) => url
            .set_host(Some("127.0.0.1"))
            .map_err(|_| invalid("localhost 地址无效"))?,
        Some(Host::Ipv4(ip)) if ip.is_loopback() || ip.is_private() => (),
        Some(Host::Ipv6(ip)) if ip.is_loopback() => (),
        _ => {
            return Err(invalid(
                "合成数据版仅支持 localhost、回环地址或私有 IPv4 地址",
            ))
        }
    }
    Ok(url.origin().ascii_serialization())
}

#[derive(Deserialize)]
pub(super) struct Config {
    origin: String,
}

async fn read(state: &AppState, user: &User) -> ApiResult<Option<(String, Uuid)>> {
    Ok(
        sqlx::query_as("SELECT origin,revision FROM mwm_connectors WHERE org_id=$1")
            .bind(user.org_id)
            .fetch_optional(&state.pool)
            .await?,
    )
}

pub(super) async fn config(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> ApiResult<Json<Value>> {
    require_admin(&user)?;
    Ok(Json(
        json!({"origin":read(&state,&user).await?.map(|r|r.0).unwrap_or_default()}),
    ))
}

pub(super) async fn save(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(req): Json<Config>,
) -> ApiResult<Json<Value>> {
    require_admin(&user)?;
    if req.origin.trim().is_empty() {
        sqlx::query("DELETE FROM mwm_connectors WHERE org_id=$1")
            .bind(user.org_id)
            .execute(&state.pool)
            .await?;
        return Ok(Json(json!({"origin":""})));
    }
    let base = origin(&req.origin)?;
    sqlx::query("INSERT INTO mwm_connectors(org_id,origin) VALUES($1,$2) ON CONFLICT(org_id) DO UPDATE SET origin=excluded.origin, revision=excluded.revision")
        .bind(user.org_id).bind(&base).execute(&state.pool).await?;
    Ok(Json(json!({"origin":base})))
}

struct Server {
    base: String,
    http: reqwest::Client,
}
impl Server {
    fn new(base: &str) -> ApiResult<Self> {
        let http = reqwest::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(5))
            .timeout(Duration::from_secs(90))
            .build()
            .map_err(|_| invalid("MWM 客户端初始化失败"))?;
        Ok(Self {
            base: origin(base)?,
            http,
        })
    }
    async fn call(
        &self,
        action: &str,
        model: Option<&str>,
        body: Option<Value>,
    ) -> ApiResult<Value> {
        let mut url = Url::parse(&format!("{}/api/v1/simulation/{action}", self.base))
            .map_err(|_| invalid("MWM 地址无效"))?;
        if let Some(id) = model {
            url.query_pairs_mut().append_pair("model_id", id);
        }
        let req = match body {
            Some(b) => self.http.post(url).json(&b),
            None => self.http.get(url),
        };
        let mut res = req
            .send()
            .await
            .map_err(|_| invalid("MWM 连接失败或超时，请检查 KEE 后端到模型服务的网络"))?;
        if !res.status().is_success() {
            return Err(invalid(&format!(
                "MWM {action} 返回 HTTP {}，请检查模拟服务、权重和合成数据",
                res.status().as_u16()
            ))
            .into());
        }
        let mut buf = Vec::new();
        while let Some(chunk) = res.chunk().await.map_err(|_| invalid("MWM 响应读取失败"))? {
            if buf.len() + chunk.len() > 8 * 1024 * 1024 {
                return Err(invalid("MWM 响应过大").into());
            }
            buf.extend_from_slice(&chunk);
        }
        Ok(serde_json::from_slice(&buf).map_err(|_| invalid("MWM 未返回有效 JSON"))?)
    }
    async fn inspect(&self) -> ApiResult<Value> {
        let s = self.call("status", None, None).await?;
        if s["research_only"] != true || s["data_source"] != "synthetic" || !s["ready"].is_boolean()
        {
            return Err(invalid("仅支持 MWM 合成数据研究服务").into());
        }
        let models = s["models"]
            .as_array()
            .ok_or_else(|| invalid("缺少模型列表"))?;
        let rows:Vec<_>=models.iter().filter_map(|m|{
            let id=m["id"].as_str().filter(|s|!s.is_empty())?;
            Some(json!({"id":id,"label":m["label"].as_str().unwrap_or(id),"calibration_available":m["calibration_available"]==true}))
        }).collect();
        Ok(json!({"ready":s["ready"]==true && !rows.is_empty(),"models":rows}))
    }
    async fn roster(&self, id: &str) -> ApiResult<(bool, Vec<Value>)> {
        let status = self.inspect().await?;
        let model = status["models"]
            .as_array()
            .and_then(|ms| ms.iter().find(|m| m["id"] == id && status["ready"] == true))
            .ok_or_else(|| invalid("模型未就绪，请刷新状态"))?;
        let data = self.call("patients", Some(id), None).await?;
        let list = data["patients"]
            .as_array()
            .ok_or_else(|| invalid("合成患者列表无效"))?;
        let mut rows = Vec::new();
        for p in list {
            if p["data_source"] != "synthetic" {
                return Err(invalid("患者未标记为合成数据").into());
            }
            if let (Some(pid), Some(n)) = (p["patient_id"].as_str(), p["visits"].as_u64()) {
                if n > 0 && !pid.is_empty() {
                    rows.push(json!({"patient_id":pid,"visits":n}));
                }
            }
        }
        Ok((model["calibration_available"] == true, rows))
    }
}

pub(super) async fn test(
    AuthUser(user): AuthUser,
    Json(req): Json<Config>,
) -> ApiResult<Json<Value>> {
    require_admin(&user)?;
    Ok(Json(Server::new(&req.origin)?.inspect().await?))
}

async fn lookup(state: &AppState, user: &User, kb: Uuid) -> ApiResult<Option<(String, Uuid)>> {
    kee_store::access::require_kb(&state.pool, user, kb, Role::Viewer).await?;
    read(state, user).await
}

pub(super) async fn enabled(
    State(s): State<AppState>,
    AuthUser(u): AuthUser,
    Path(kb): Path<Uuid>,
) -> ApiResult<Json<Value>> {
    Ok(Json(json!({"enabled":lookup(&s,&u,kb).await?.is_some()})))
}

pub(super) async fn status(
    State(s): State<AppState>,
    AuthUser(u): AuthUser,
    Path(kb): Path<Uuid>,
) -> ApiResult<Json<Value>> {
    let (base, rev) = lookup(&s, &u, kb)
        .await?
        .ok_or_else(|| invalid("MWM 未配置"))?;
    let mut result = Server::new(&base)?.inspect().await?;
    result["revision"] = json!(rev);
    Ok(Json(result))
}

#[derive(Deserialize)]
pub(super) struct Selection {
    revision: Uuid,
    model_id: String,
}
async fn selected(
    s: &AppState,
    u: &User,
    kb: Uuid,
    sel: &Selection,
) -> ApiResult<(Server, bool, Vec<Value>)> {
    let (base, _) = lookup(s, u, kb)
        .await?
        .filter(|r| r.1 == sel.revision)
        .ok_or_else(|| invalid("MWM 配置已变更，请刷新状态"))?;
    let server = Server::new(&base)?;
    let (cal, rows) = server.roster(&sel.model_id).await?;
    Ok((server, cal, rows))
}

pub(super) async fn patients(
    State(s): State<AppState>,
    AuthUser(u): AuthUser,
    Path(kb): Path<Uuid>,
    Json(sel): Json<Selection>,
) -> ApiResult<Json<Value>> {
    let (_, _, rows) = selected(&s, &u, kb, &sel).await?;
    Ok(Json(json!({"patients":rows})))
}

#[derive(Deserialize)]
pub(super) struct Question {
    #[serde(flatten)]
    selection: Selection,
    patient_id: String,
    horizon: u32,
    interval_days: u32,
}
fn payload(q: &Question, cal: bool, rows: &[Value]) -> Result<Value, AppError> {
    if !(1..=5).contains(&q.horizon) || !(30..=120).contains(&q.interval_days) {
        return Err(invalid("支持 1–5 个周期，每周期 30–120 天"));
    }
    let start = rows
        .iter()
        .find(|p| p["patient_id"] == q.patient_id)
        .and_then(|p| p["visits"].as_u64())
        .and_then(|n| n.checked_sub(1))
        .ok_or_else(|| invalid("合成患者不存在，请重新选择"))?;
    Ok(
        json!({"model_id":q.selection.model_id,"patient_id":q.patient_id,"start_index":start,
        "mode":"simulation","horizon":q.horizon,"interval_days":q.interval_days,"modality":"none",
        "dose_intensity":0.0,"interval_method":if cal{"conformal"}else{"gaussian"}}),
    )
}

pub(super) async fn forecast(
    State(s): State<AppState>,
    AuthUser(u): AuthUser,
    Path(kb): Path<Uuid>,
    Json(q): Json<Question>,
) -> ApiResult<Json<Value>> {
    let (server, cal, rows) = selected(&s, &u, kb, &q.selection).await?;
    let body = payload(&q, cal, &rows)?;
    let mut result = server.call("forecast", None, Some(body.clone())).await?;
    if result["data_source"] != "synthetic"
        || result["patient_id"] != q.patient_id
        || result["mode"] != "simulation"
        || (result["start_index"] != body["start_index"]
            && !(result["model"] == "MWM-D"
                && result["start_index"].is_null()
                && result["history"].as_array().map(Vec::len)
                    == Some(body["start_index"].as_u64().unwrap_or_default() as usize + 1)))
        || result["predictions"].as_array().map(Vec::len) != Some(q.horizon as usize)
    {
        return Err(invalid("MWM 返回的患者、起点或推演周期不匹配").into());
    }
    // Strip latent vectors and unrelated fields from the UI response.
    for key in ["history", "predictions"] {
        let rows = result[key]
            .as_array_mut()
            .ok_or_else(|| invalid("MWM 缺少轨迹"))?;
        for row in rows {
            row.as_object_mut()
                .ok_or_else(|| invalid("MWM 轨迹无效"))?
                .retain(|k, _| matches!(k.as_str(), "day" | "features" | "intervals"));
        }
    }
    Ok(Json(
        json!({"patient_id":q.patient_id,"history":result["history"],"predictions":result["predictions"],
        "start_day":result["start_day"],"model_version":result["model_version"].as_str(),"calibrated":result["calibrated"],
        "interval_method":result["interval_method"],"coverage_warning":result["coverage_warning"].as_str(),"warning":result["warning"].as_str()}),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn local_roots_only() {
        assert_eq!(
            origin("http://localhost:8000/").unwrap(),
            "http://127.0.0.1:8000"
        );
        assert!(origin("http://192.168.1.10:8000").is_ok());
        for s in [
            "http://169.254.169.254",
            "http://x@127.0.0.1",
            "http://localhost/api",
            "file:///tmp/a",
            "https://example.org",
            "http://localhost?a=1",
        ] {
            assert!(origin(s).is_err());
        }
    }
    #[test]
    fn latest_synthetic_visit_only() {
        let mut q = Question {
            selection: Selection {
                revision: Uuid::nil(),
                model_id: "release:active".into(),
            },
            patient_id: "P".into(),
            horizon: 3,
            interval_days: 60,
        };
        let patients = [json!({"patient_id":"P","visits":4})];
        assert!(payload(&q, true, &[]).is_err());
        let b = payload(&q, true, &patients).unwrap();
        assert_eq!(b["start_index"], 3);
        assert_eq!(b["interval_method"], "conformal");
        assert_eq!(
            payload(&q, false, &patients).unwrap()["interval_method"],
            "gaussian"
        );
        q.horizon = 6;
        assert!(payload(&q, true, &patients).is_err());
    }
}
