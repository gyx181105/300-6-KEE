//! 个人访问令牌的发放与撤销（0014）。
//!
//! **走的是账户级路由,不是知识库级**——令牌属于人,而人可以进好几个库。
//! 哪几个库归令牌自己的 `kb_ids` 管,那是收窄,不是授权。

use axum::Json;
use axum::extract::{Path, State};
use chrono::{DateTime, Duration, Utc};
use kee_core::{AppError, AppResult};
use serde::Deserialize;
use serde_json::json;
use uuid::Uuid;

use crate::auth::AuthUser;
use crate::error::ApiResult;
use crate::state::AppState;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct IssueReq {
    #[serde(default = "default_caps")]
    capabilities: Vec<String>,
    monthly_limit: Option<i64>,
    pub name: String,
    /// read | write。缺省只读——要让 agent 写进账本,得显式勾
    #[serde(default = "default_scope")]
    pub scope: String,
    /// 缺省 = 这个人能进的全部库
    #[serde(default)]
    pub kb_ids: Option<Vec<Uuid>>,
    /// 多少天后过期。缺省 90 天;显式给 0 表示不过期
    #[serde(default = "default_days")]
    pub expires_in_days: i64,
}
fn default_caps() -> Vec<String> {
    vec!["rest".into(), "mcp".into()]
}
fn default_scope() -> String {
    "read".into()
}
/// 90 天。**不过期是能选的,但不是缺省**——一枚配在别人笔记本上的钥匙,
/// 忘了它存在是常态
fn default_days() -> i64 {
    90
}

fn token_expires_at(now: DateTime<Utc>, expires_in_days: i64) -> AppResult<Option<DateTime<Utc>>> {
    if expires_in_days < 0 {
        return Err(AppError::invalid(
            "bad_token_expiry",
            "expires_in_days must be non-negative",
        ));
    }
    if expires_in_days == 0 {
        return Ok(None);
    }

    let duration = Duration::try_days(expires_in_days).ok_or_else(|| {
        AppError::invalid(
            "bad_token_expiry",
            "Token expiration duration is out of range",
        )
    })?;
    let expires_at = now.checked_add_signed(duration).ok_or_else(|| {
        AppError::invalid("bad_token_expiry", "Token expiration date is out of range")
    })?;
    Ok(Some(expires_at))
}

/// 发一枚。**明文只在这一次的响应里出现**,之后库里只有哈希。
pub async fn issue(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(req): Json<IssueReq>,
) -> ApiResult<Secret> {
    let expires_at = token_expires_at(Utc::now(), req.expires_in_days)?;
    let (view, plain) = kee_store::tokens::issue_with_policy(
        &state.pool,
        user.id,
        &req.name,
        &req.scope,
        req.kb_ids.as_deref(),
        expires_at,
        kee_store::tokens::Policy {
            capabilities: req.capabilities,
            monthly_limit: req.monthly_limit,
            compat_kb_id: None,
        },
    )
    .await?;
    let _ = kee_store::audit::record(
        &state.pool,
        None,
        user.id,
        "token.issued",
        "personal_token",
        Some(view.id),
        json!({ "name": view.name, "scope": view.scope, "capabilities":view.capabilities,"monthly_limit":view.monthly_limit }),
    )
    .await;
    // `token` 这个字段只在这里出现一次。列表接口永远给不出它
    Ok((
        [("cache-control", "no-store")],
        Json(json!({ "token": plain, "info": view })),
    ))
}

type Secret = ([(&'static str, &'static str); 1], Json<serde_json::Value>);

pub async fn rotate(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(id): Path<Uuid>,
) -> ApiResult<Secret> {
    let token = kee_store::tokens::rotate(&state.pool, user.id, id, None).await?;
    let _ = kee_store::audit::record(
        &state.pool,
        None,
        user.id,
        "token.rotated",
        "personal_token",
        Some(id),
        json!({}),
    )
    .await;
    Ok((
        [("cache-control", "no-store")],
        Json(json!({"token":token,"id":id})),
    ))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Update {
    capabilities: Vec<String>,
    // Required even when null so an omitted field cannot remove a spending cap.
    monthly_limit: serde_json::Value,
}

pub async fn update_policy(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<Update>,
) -> ApiResult<Json<serde_json::Value>> {
    let monthly_limit = serde_json::from_value::<Option<i64>>(req.monthly_limit)
        .map_err(|_| AppError::invalid("bad_token_policy", "Expected integer or null"))?;
    let detail = json!({"capabilities":req.capabilities,"monthly_limit":monthly_limit});
    kee_store::tokens::set_policy(
        &state.pool,
        user.id,
        id,
        kee_store::tokens::Policy {
            capabilities: req.capabilities,
            monthly_limit,
            compat_kb_id: None,
        },
    )
    .await?;
    let _ = kee_store::audit::record(
        &state.pool,
        None,
        user.id,
        "token.policy",
        "personal_token",
        Some(id),
        detail,
    )
    .await;
    Ok(Json(json!({"ok":true})))
}

pub async fn list(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> ApiResult<Json<serde_json::Value>> {
    let tokens = kee_store::tokens::list(&state.pool, user.id).await?;
    Ok(Json(json!({ "tokens": tokens })))
}

pub async fn revoke(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(token_id): Path<Uuid>,
) -> ApiResult<Json<serde_json::Value>> {
    kee_store::tokens::revoke(&state.pool, user.id, token_id).await?;
    let _ = kee_store::audit::record(
        &state.pool,
        None,
        user.id,
        "token.revoked",
        "personal_token",
        Some(token_id),
        json!({}),
    )
    .await;
    Ok(Json(json!({ "ok": true })))
}

#[cfg(test)]
#[path = "token_routes_tests.rs"]
mod tests;
