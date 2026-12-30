//! Medical V1. Reviewed units live outside the generic RAG corpus.
use axum::{extract::{Path, Query, State}, Json};
use chrono::NaiveDate;
use kee_core::{AppError, models::{Role, User}};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;
use crate::{auth::AuthUser, error::ApiResult, state::AppState};
use super::graph_routes::require_kb;

type Reply = ApiResult<Json<Value>>;

pub(super) async fn activate(state: &AppState, kb: Uuid) -> ApiResult<()> {
    sqlx::query("INSERT INTO kee_medical_spaces(kb_id) VALUES ($1) ON CONFLICT(kb_id) DO NOTHING")
        .bind(kb).execute(&state.pool).await?;
    Ok(())
}

async fn access(state: &AppState, user: &User, kb: Uuid) -> ApiResult<Role> {
    let base = require_kb(state,user,kb,Role::Viewer).await?;
    let role = kee_store::access::kb_role(&state.pool,user,&base).await?
        .ok_or(AppError::NotFound)?;
    Ok(role)
}

pub async fn status(State(s): State<AppState>, AuthUser(user): AuthUser, Path(kb): Path<Uuid>) -> Reply {
    let role = access(&s,&user,kb).await?;
    let enabled: Option<bool> = sqlx::query_scalar("SELECT enabled FROM kee_medical_spaces WHERE kb_id=$1")
        .bind(kb).fetch_optional(&s.pool).await?;
    Ok(Json(json!({"enabled":enabled.unwrap_or(false),"installed":enabled.is_some(),
        "admin":role>=Role::Admin,"edit":role>=Role::Editor,"actor":user.id})))
}

#[derive(Deserialize)]
pub struct Config { enabled: bool }

pub async fn configure(State(s): State<AppState>, AuthUser(user): AuthUser, Path(kb): Path<Uuid>,
    Json(c): Json<Config>) -> Reply {
    require_kb(&s,&user,kb,Role::Admin).await?;
    sqlx::query("INSERT INTO kee_medical_spaces(kb_id,enabled) VALUES ($1,$2)
        ON CONFLICT(kb_id) DO UPDATE SET enabled=excluded.enabled")
        .bind(kb).bind(c.enabled).execute(&s.pool).await?;
    Ok(Json(json!({"enabled":c.enabled})))
}

#[derive(Deserialize,Serialize)]
#[serde(deny_unknown_fields)]
pub struct Unit {
    document: Uuid, title: String, content: String, locator: String, publisher: String,
    version: String, authority: String, scheme: String, grade: String, strength: String,
    department: String, population: String, disease: String, starts: NaiveDate,
    ends: Option<NaiveDate>, kind: String, system: String, code: String, aliases: Vec<String>,
}

fn invalid(msg: &str) -> AppError { AppError::Validation(msg.to_owned()) }

impl Unit {
    fn check(&self) -> Result<(),AppError> {
        if [&self.title,&self.content,&self.locator,&self.publisher,&self.version,
            &self.department,&self.population,&self.disease,&self.grade,&self.scheme]
            .iter().any(|v| v.trim().is_empty()) || self.ends.is_some_and(|d| d<self.starts) {
            return Err(invalid("请补全来源、适用范围和分级，并检查有效期"));
        }
        if !matches!(self.authority.as_str(),"国家指南"|"国际指南"|"专家共识"|"医学文献"|"院内规范")
            || !matches!(self.kind.as_str(),"knowledge"|"term") {
            return Err(invalid("未知条目类型或来源级别"));
        }
        if self.kind=="term" && (self.system.trim().is_empty() || self.code.trim().is_empty()) {
            return Err(invalid("术语必须提供编码体系和编码"));
        }
        if self.aliases.len()>64 || self.aliases.iter().any(|v| v.trim().is_empty() || v.len()>384)
            || serde_json::to_vec(self).map_or(true,|v| v.len()>32768) {
            return Err(invalid("单条上限 32 KiB，最多 64 个非空别名"));
        }
        Ok(())
    }
}

async fn lock_space(tx: &mut sqlx::Transaction<'_,sqlx::Postgres>, kb: Uuid) -> ApiResult<()> {
    sqlx::query_scalar::<_,Uuid>("SELECT kb_id FROM kee_medical_spaces WHERE kb_id=$1 AND enabled FOR SHARE")
        .bind(kb).fetch_optional(&mut **tx).await?.ok_or(AppError::NotFound)?;
    Ok(())
}

pub async fn submit(State(s): State<AppState>, AuthUser(user): AuthUser, Path(kb): Path<Uuid>,
    Json(u): Json<Unit>) -> Reply {
    require_kb(&s,&user,kb,Role::Editor).await?;
    u.check()?;
    let mut tx=s.pool.begin().await?;
    lock_space(&mut tx,kb).await?;
    let hash: String=sqlx::query_scalar("SELECT sha256 FROM documents WHERE kb_id=$1 AND id=$2
        AND deleted_at IS NULL AND purged_at IS NULL AND status='ready' FOR SHARE")
        .bind(kb).bind(u.document).fetch_optional(&mut *tx).await?
        .ok_or_else(|| invalid("请选择本库已就绪的文档"))?;
    let id=Uuid::new_v4();
    sqlx::query("INSERT INTO kee_medical_units(id,kb_id,document_id,source_hash,author,body,starts,ends,history)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)")
        .bind(id).bind(kb).bind(u.document).bind(hash).bind(user.id).bind(json!(&u))
        .bind(u.starts).bind(u.ends).bind(json!([{"action":"submit","actor":user.id,"at":chrono::Utc::now()}]))
        .execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(json!({"id":id})))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Decision { id: Uuid, action: String, note: String }

fn transition(old:&str, action:&str, role:Role, author:bool, reviewer:bool) -> Result<&'static str,AppError> {
    if role<Role::Editor { return Err(AppError::Forbidden); }
    match (old,action) {
        ("pending","review") if !author => Ok("reviewed"),
        ("pending","reject") if !author => Ok("rejected"),
        ("reviewed","publish") if role>=Role::Admin && !author && !reviewer => Ok("published"),
        ("reviewed","reject") if role>=Role::Admin && !author && !reviewer => Ok("rejected"),
        ("published","withdraw") if role>=Role::Admin => Ok("withdrawn"),
        _ => Err(AppError::Conflict("状态已变化或不满足提交、初审、终审三人分离要求".into())),
    }
}

pub async fn decide(State(s): State<AppState>, AuthUser(user): AuthUser, Path(kb): Path<Uuid>,
    Json(d): Json<Decision>) -> Reply {
    let role=access(&s,&user,kb).await?;
    if role<Role::Editor { return Err(AppError::Forbidden.into()); }
    if d.note.trim().is_empty() || d.note.len()>2048 { return Err(invalid("请填写简短审核意见").into()); }
    let mut tx=s.pool.begin().await?;
    lock_space(&mut tx,kb).await?;
    let (old,author,reviewer,current):(String,Uuid,Option<Uuid>,bool)=sqlx::query_as(
        "SELECT u.state,u.author,u.reviewer,
         (d.deleted_at IS NULL AND d.purged_at IS NULL AND d.status='ready' AND d.sha256=u.source_hash)
         FROM kee_medical_units u JOIN documents d ON d.id=u.document_id AND d.kb_id=u.kb_id
         WHERE u.kb_id=$1 AND u.id=$2 FOR UPDATE OF u FOR SHARE OF d")
        .bind(kb).bind(d.id).fetch_optional(&mut *tx).await?.ok_or(AppError::NotFound)?;
    let next=transition(&old,&d.action,role,author==user.id,reviewer==Some(user.id))?;
    if !current && matches!(next,"reviewed"|"published") {
        return Err(invalid("来源已变化，请重新提交").into());
    }
    sqlx::query("UPDATE kee_medical_units SET state=$3,updated_at=now(),
        reviewer=CASE WHEN $3='reviewed' THEN $4 ELSE reviewer END,history=history || $5::jsonb
        WHERE kb_id=$1 AND id=$2")
        .bind(kb).bind(d.id).bind(next).bind(user.id)
        .bind(json!([{"action":d.action,"note":d.note,"actor":user.id,"at":chrono::Utc::now()}]))
        .execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(json!({"state":next})))
}

#[derive(Deserialize,Default)]
#[serde(default,deny_unknown_fields)]
pub struct Filter {
    q:String, authority:String, scheme:String, grade:String, department:String,
    population:String, disease:String, kind:String, queue:bool, offset:u32,
}

pub async fn list(State(s): State<AppState>, AuthUser(user): AuthUser, Path(kb): Path<Uuid>,
    Query(f): Query<Filter>) -> Reply {
    require_kb(&s,&user,kb,if f.queue { Role::Editor } else { Role::Viewer }).await?;
    // Only the editorial queue can see units outside the publication view.
    let source=if f.queue {
        "SELECT u.*,d.filename FROM kee_medical_units u
         JOIN kee_medical_spaces s ON s.kb_id=u.kb_id AND s.enabled
         JOIN documents d ON d.id=u.document_id AND d.kb_id=u.kb_id
         WHERE d.deleted_at IS NULL AND d.purged_at IS NULL"
    } else { "SELECT * FROM kee_medical_current" };
    let projection=if f.queue {
        "to_jsonb(t) || jsonb_build_object('live',EXISTS(SELECT 1 FROM kee_medical_current c WHERE c.id=t.id))"
    } else {
        "jsonb_build_object('body',body,'filename',filename,'id',id,'state',state,'source_hash',source_hash)"
    };
    let sql=format!("SELECT {projection} FROM ({source}) t WHERE kb_id=$1
        AND ($2='' OR strpos(lower(concat_ws(' ',body->>'title',body->>'content',body->>'aliases',
            body->>'code',body->>'publisher',body->>'disease',filename)),lower($2))>0)
        AND ($3='' OR body->>'authority'=$3) AND ($4='' OR body->>'scheme'=$4)
        AND ($5='' OR body->>'grade'=$5) AND ($6='' OR body->>'department'=$6 OR body->>'department'='不限')
        AND ($7='' OR body->>'population'=$7 OR body->>'population'='不限')
        AND ($8='' OR body->>'disease'=$8 OR body->>'disease'='不限')
        AND ($9='' OR body->>'kind'=$9) ORDER BY updated_at DESC,id LIMIT 21 OFFSET $10");
    let mut rows=sqlx::query_scalar::<_,Value>(&sql).bind(kb).bind(f.q.trim()).bind(f.authority)
        .bind(f.scheme.trim()).bind(f.grade.trim()).bind(f.department.trim()).bind(f.population.trim())
        .bind(f.disease.trim()).bind(f.kind).bind(i64::from(f.offset)).fetch_all(&s.pool).await?;
    let more=rows.len()>20;
    rows.truncate(20);
    Ok(Json(json!({"items":rows,"more":more})))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TermQuery { q:String, #[serde(default)] system:String }

pub async fn normalize(State(s): State<AppState>, AuthUser(user): AuthUser, Path(kb): Path<Uuid>,
    Query(f): Query<TermQuery>) -> Reply {
    require_kb(&s,&user,kb,Role::Viewer).await?;
    let q=f.q.trim();
    if q.is_empty() || q.len()>384 { return Err(invalid("请输入待标准化的术语").into()); }
    // Exact names, codes and approved aliases only. Never infer equivalence from a substring.
    let rows=sqlx::query_scalar::<_,Value>(
        "SELECT jsonb_build_object('id',id,'name',body->>'title','system',body->>'system',
            'code',body->>'code','version',body->>'version','source',filename,'department',body->>'department',
            'population',body->>'population','disease',body->>'disease')
         FROM kee_medical_current WHERE kb_id=$1 AND body->>'kind'='term'
         AND ($3='' OR body->>'system'=$3)
         AND (lower(trim(body->>'title'))=lower($2) OR lower(trim(body->>'code'))=lower($2)
            OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(body->'aliases') a(term)
                      WHERE lower(trim(a.term))=lower($2))) ORDER BY id LIMIT 21")
        .bind(kb).bind(q).bind(f.system.trim()).fetch_all(&s.pool).await?;
    if rows.is_empty() && q.chars().count()>=2 {
        let candidates=sqlx::query_scalar::<_,Value>(
            "SELECT jsonb_build_object('id',id,'name',body->>'title','system',body->>'system',
              'code',body->>'code','version',body->>'version','source',filename,'department',body->>'department',
              'population',body->>'population','disease',body->>'disease')
             FROM kee_medical_current WHERE kb_id=$1 AND body->>'kind'='term'
             AND ($3='' OR body->>'system'=$3)
             AND (strpos(lower(body->>'title'),lower($2))>0 OR EXISTS(
                  SELECT 1 FROM jsonb_array_elements_text(body->'aliases') a(term)
                  WHERE strpos(lower(a.term),lower($2))>0)) ORDER BY id LIMIT 21")
            .bind(kb).bind(q).bind(f.system.trim()).fetch_all(&s.pool).await?;
        if !candidates.is_empty() {
            return Ok(Json(json!({"status":"candidate","items":candidates,"truncated":candidates.len()==21})));
        }
    }
    let status=match rows.len(){0=>"unmapped",1=>"matched",_=>"ambiguous"};
    Ok(Json(json!({"status":status,"items":rows,"truncated":rows.len()==21})))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn separates_duties_and_blocks_replay() {
        use Role::*;
        assert!(transition("pending","review",Viewer,false,false).is_err());
        assert!(transition("pending","review",Admin,true,false).is_err());
        assert!(transition("pending","publish",Admin,false,false).is_err());
        assert_eq!(transition("pending","review",Editor,false,false).unwrap(),"reviewed");
        assert!(transition("reviewed","publish",Editor,false,false).is_err());
        assert!(transition("reviewed","publish",Admin,true,false).is_err());
        assert!(transition("reviewed","publish",Admin,false,true).is_err());
        assert_eq!(transition("reviewed","publish",Admin,false,false).unwrap(),"published");
        assert!(transition("published","publish",Admin,false,false).is_err());
        assert_eq!(transition("published","withdraw",Admin,false,false).unwrap(),"withdrawn");
        assert!(transition("withdrawn","publish",Admin,false,false).is_err());
        assert!(transition("rejected","review",Editor,false,false).is_err());
    }
}
