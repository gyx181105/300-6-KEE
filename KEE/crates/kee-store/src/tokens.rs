//! 个人访问令牌（见 `docs/decisions/0014`）。
//!
//! **令牌以发它的人的身份行事，但不必是这个人的全部**：
//!
//! ```text
//! 有效权限 = 这个人的角色 ∩ 这枚令牌的 scope
//! ```
//!
//! 交集不是并集——viewer 的令牌勾上 write 也还是只读。所以这个模块只回答
//! 「这串字符对应谁、这枚令牌准他干到哪一步」，**准不准他碰某个库仍旧由
//! `access::require_kb` 判**，一行都不用改。

use chrono::{DateTime, Duration, FixedOffset, NaiveDate, Utc};
use kee_core::models::{TokenDay, TokenView};
use kee_core::{AppError, AppResult};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

/// 明文令牌的前缀。与 `sources.ingest_token` 的 `utp_` 区分开——
/// 两者能干的事差很远，在日志或配置文件里一眼要认得出是哪一种
pub const PREFIX: &str = "utp_pat_";
/// 列表里给人认的那一小截（含前缀）。够对上配置文件里那一串，又不足以复原
const SHOWN: usize = 16;

/// 校验通过后拿到的东西：谁，以及这枚令牌准他干到哪一步。
pub struct Authenticated {
    pub capabilities: Vec<String>,
    digest: String,
    pub user_id: Uuid,
    pub token_id: Uuid,
    /// read | write
    pub scope: String,
    /// None = 这个人能进的全部库
    pub kb_ids: Option<Vec<Uuid>>,
}

impl Authenticated {
    /// 这枚令牌准不准碰这个库。
    ///
    /// **这不是权限判断，是范围判断。** 返回 true 只说明「令牌没把它排除掉」，
    /// 那个人在这个库里是什么角色，还得照常问 `access::require_kb`。
    pub fn covers(&self, kb_id: Uuid) -> bool {
        match &self.kb_ids {
            None => true,
            Some(ids) => ids.contains(&kb_id),
        }
    }

    pub fn can_write(&self) -> bool {
        self.scope == "write"
    }
}

/// **SHA-256，不是 argon2。** 这一处与密码的存法不同，两个理由：
///
/// 1. **令牌是高熵随机串，不是人选的密码。** argon2 慢是为了让爆破一个
///    「password123」变得不划算；对 244 位随机数，慢一百万倍也照样爆不动，
///    买不到任何东西。
/// 2. **argon2 每行盐不同，查不了。** 校验是热路径（每次工具调用一次），
///    而 `WHERE token_hash = $1` 走唯一索引是一次命中；换成 argon2 就得
///    把所有令牌取回来逐个 verify——发得越多越慢。
fn hash(token: &str) -> String {
    Sha256::digest(token.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// 发一枚。**返回的明文是它唯一一次出现**——库里只存哈希，丢了只能重发。
pub async fn issue(
    pool: &PgPool,
    user_id: Uuid,
    name: &str,
    scope: &str,
    kb_ids: Option<&[Uuid]>,
    expires_at: Option<DateTime<Utc>>,
) -> AppResult<(TokenView, String)> {
    let mut conn = pool.acquire().await?;
    issue_on(&mut conn, user_id, name, scope, kb_ids, expires_at).await
}

/// Issue inside the provisioning transaction; never publish a half-created tenant.
pub async fn issue_on(
    conn: &mut sqlx::PgConnection,
    user_id: Uuid,
    name: &str,
    scope: &str,
    kb_ids: Option<&[Uuid]>,
    expires_at: Option<DateTime<Utc>>,
) -> AppResult<(TokenView, String)> {
    issue_inner(conn, user_id, name, scope, kb_ids, expires_at, None).await
}

fn fresh() -> String {
    format!(
        "{PREFIX}{}{}",
        Uuid::new_v4().simple(),
        Uuid::new_v4().simple()
    )
}

pub const LEGACY_PREFIX: &str = "kee_sk_";
pub const OPEN_MODES: [&str; 3] = ["search", "context", "ask"];

pub struct Policy {
    pub capabilities: Vec<String>,
    pub monthly_limit: Option<i64>,
    pub compat_kb_id: Option<Uuid>,
}
impl Policy {
    pub fn validate(&self) -> AppResult<()> {
        let caps = &self.capabilities;
        if caps.is_empty()
            || caps.len() > 5
            || caps.iter().enumerate().any(|(i, s)| {
                caps[..i].contains(s)
                    || !(OPEN_MODES.contains(&s.as_str())
                        || (self.compat_kb_id.is_none() && matches!(s.as_str(), "rest" | "mcp")))
            })
            || self
                .monthly_limit
                .is_some_and(|n| !(1..=1_000_000_000).contains(&n))
        {
            return Err(AppError::invalid(
                "bad_token_policy",
                "Invalid capabilities or monthly limit",
            ));
        }
        Ok(())
    }
}

pub async fn issue_with_policy(
    pool: &PgPool,
    user_id: Uuid,
    name: &str,
    scope: &str,
    kb_ids: Option<&[Uuid]>,
    expires_at: Option<DateTime<Utc>>,
    policy: Policy,
) -> AppResult<(TokenView, String)> {
    policy.validate()?;
    let mut conn = pool.acquire().await?;
    issue_inner(
        &mut conn,
        user_id,
        name,
        scope,
        kb_ids,
        expires_at,
        Some(policy),
    )
    .await
}

async fn issue_inner(
    conn: &mut sqlx::PgConnection,
    user_id: Uuid,
    name: &str,
    scope: &str,
    kb_ids: Option<&[Uuid]>,
    expires_at: Option<DateTime<Utc>>,
    policy: Option<Policy>,
) -> AppResult<(TokenView, String)> {
    let policy = policy.unwrap_or_else(|| Policy {
        capabilities: vec!["rest".into(), "mcp".into()],
        monthly_limit: None,
        compat_kb_id: None,
    });
    let name = name.trim();
    if name.is_empty()
        || name.chars().count()
            > (if policy.compat_kb_id.is_some() {
                80
            } else {
                64
            })
    {
        return AppResult::Err(AppError::invalid(
            "bad_token_name",
            "Token name must be 1-64 characters",
        ));
    }
    if !matches!(scope, "read" | "write") {
        return Err(AppError::invalid(
            "bad_token_scope",
            "Scope must be read or write",
        ));
    }
    // 两个 v4 拼起来 ≈ 244 位熵。与 `new_ingest_token` 同一个做法，
    // 换个前缀是为了在日志里分得清
    let plain = fresh();
    let id = Uuid::now_v7();
    let view: TokenView = sqlx::query_as(
        "INSERT INTO personal_tokens
             (id, user_id, name, token_hash, token_prefix, scope, kb_ids, expires_at, capabilities, monthly_limit, compat_kb_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8,$9,$10,$11)
         RETURNING id, name, token_prefix, scope, kb_ids, expires_at,
                   last_used_at, revoked_at, created_at, capabilities, monthly_limit, calls, rotated_at, compat_kb_id",
    )
    .bind(id)
    .bind(user_id)
    .bind(name)
    .bind(hash(&plain))
    .bind(&plain[..SHOWN])
    .bind(scope)
    .bind(kb_ids)
    .bind(expires_at).bind(&policy.capabilities).bind(policy.monthly_limit).bind(policy.compat_kb_id)
    .fetch_one(conn)
    .await?;
    Ok((view, plain))
}

const CURVE_DAYS: i64 = 14;

fn beijing_today() -> NaiveDate {
    let tz = FixedOffset::east_opt(8 * 3600).expect("UTC+8");
    Utc::now().with_timezone(&tz).date_naive()
}

fn empty_curve(today: NaiveDate) -> Vec<TokenDay> {
    (0..CURVE_DAYS)
        .map(|i| TokenDay {
            day: today - Duration::days(CURVE_DAYS - 1 - i),
            calls: 0,
        })
        .collect()
}

/// 我发过哪几把。撤销过的也列——**撤过这件事本身要看得见**。
pub async fn list(pool: &PgPool, user_id: Uuid) -> AppResult<Vec<TokenView>> {
    let mut tokens: Vec<TokenView> = sqlx::query_as(
        "SELECT id, name, token_prefix, scope, kb_ids, expires_at,
                last_used_at, revoked_at, created_at, capabilities, monthly_limit, rotated_at, compat_kb_id,
                CASE WHEN usage_month=date_trunc('month',now() AT TIME ZONE 'Asia/Shanghai')::date THEN calls ELSE 0 END AS calls
           FROM personal_tokens WHERE user_id = $1 ORDER BY created_at DESC",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await?;
    if tokens.is_empty() {
        return Ok(tokens);
    }
    let today = beijing_today();
    let start = today - Duration::days(CURVE_DAYS - 1);
    let ids: Vec<Uuid> = tokens.iter().map(|t| t.id).collect();
    let rows: Vec<(Uuid, NaiveDate, i64)> = sqlx::query_as(
        "SELECT token_id, (occurred_at AT TIME ZONE 'Asia/Shanghai')::date, count(*)::bigint
           FROM resource_events
          WHERE token_id = ANY($1)
            AND (occurred_at AT TIME ZONE 'Asia/Shanghai')::date >= $2
            AND coalesce(token_operation, '') <> 'tools'
          GROUP BY 1, 2",
    )
    .bind(&ids)
    .bind(start)
    .fetch_all(pool)
    .await?;
    let mut by_token = std::collections::HashMap::<Uuid, Vec<TokenDay>>::new();
    for token in &tokens {
        by_token.insert(token.id, empty_curve(today));
    }
    for (token_id, day, calls) in rows {
        if let Some(series) = by_token.get_mut(&token_id) {
            if let Some(point) = series.iter_mut().find(|p| p.day == day) {
                point.calls = calls;
            }
        }
    }
    for token in &mut tokens {
        token.daily = by_token.remove(&token.id).unwrap_or_else(|| empty_curve(today));
    }
    let usage: Vec<(Uuid, i64)> = sqlx::query_as(
        "SELECT token_id, coalesce(sum(input_tokens + output_tokens), 0)::bigint
           FROM resource_events
          WHERE token_id = ANY($1)
            AND (occurred_at AT TIME ZONE 'Asia/Shanghai')
                >= date_trunc('month', now() AT TIME ZONE 'Asia/Shanghai')
            AND coalesce(token_operation, '') <> 'tools'
          GROUP BY 1",
    )
    .bind(&ids)
    .fetch_all(pool)
    .await?;
    let usage: std::collections::HashMap<Uuid, i64> = usage.into_iter().collect();
    for token in &mut tokens {
        token.tokens = usage.get(&token.id).copied().unwrap_or(0);
    }
    Ok(tokens)
}

/// 撤一把。**打戳不删行**：删了行，「这把钥匙存在过」就查不到了，
/// 而那正是事后追查要问的第一件事。
pub async fn revoke(pool: &PgPool, user_id: Uuid, token_id: Uuid) -> AppResult<()> {
    let res = sqlx::query(
        "UPDATE personal_tokens SET revoked_at = now()
          WHERE id = $2 AND user_id = $1 AND revoked_at IS NULL",
    )
    .bind(user_id)
    .bind(token_id)
    .execute(pool)
    .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    Ok(())
}

/// 明文 → 这是谁、准干到哪一步。
///
/// **过期与撤销在 SQL 里判，不在 Rust 里判。** 取回来再比较的话，
/// 「取回来」和「比较」之间那一段时间里被撤掉的令牌照样能过——而 MCP 的
/// 连接是长命的，这一段能长到有意义。
///
/// 顺手写 `last_used_at`：撤销之前人要答得出「这把还在用吗」，
/// 没有这个数没人敢撤。
pub async fn authenticate(pool: &PgPool, plain: &str) -> AppResult<Authenticated> {
    let auth = resolve(pool, plain).await?;
    if !plain.starts_with(PREFIX) || !auth.capabilities.iter().any(|s| s == "rest" || s == "mcp") {
        return Err(AppError::Unauthorized);
    }
    Ok(auth)
}

pub async fn resolve(pool: &PgPool, plain: &str) -> AppResult<Authenticated> {
    if !plain.starts_with(PREFIX) && !plain.starts_with(LEGACY_PREFIX) {
        return Err(AppError::Unauthorized);
    }
    let digest = hash(plain);
    let row: Option<(Uuid, Uuid, String, Option<Vec<Uuid>>, Vec<String>)> = sqlx::query_as(
        "UPDATE personal_tokens SET last_used_at = now()
          WHERE token_hash = $1
            AND revoked_at IS NULL
            AND (expires_at IS NULL OR expires_at > now())
        RETURNING id, user_id, scope, kb_ids, capabilities",
    )
    .bind(&digest)
    .fetch_optional(pool)
    .await?;
    let Some((token_id, user_id, scope, kb_ids, capabilities)) = row else {
        return Err(AppError::Unauthorized);
    };
    Ok(Authenticated {
        digest,
        capabilities,
        user_id,
        token_id,
        scope,
        kb_ids,
    })
}

impl Authenticated {
    pub fn require(&self, cap: &str) -> AppResult<()> {
        if self.capabilities.iter().any(|s| s == cap) {
            return Ok(());
        }
        Err(AppError::CodedForbidden {
            code: "key_scope_denied",
            message: "Token does not permit this operation".into(),
        })
    }

    // One row per application, shared by all its KBs and protocols. Recheck
    // the secret and capability under the lock, including after rotation.
    pub async fn admit(&self, pool: &PgPool, cap: &str) -> AppResult<()> {
        self.require(cap)?;
        let n=sqlx::query("UPDATE personal_tokens SET
            calls=CASE WHEN usage_month=date_trunc('month',now() AT TIME ZONE 'Asia/Shanghai')::date THEN calls+1 ELSE 1 END,
            usage_month=date_trunc('month',now() AT TIME ZONE 'Asia/Shanghai')::date
            WHERE id=$1 AND token_hash=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now())
            AND $3=ANY(capabilities) AND (monthly_limit IS NULL OR calls<monthly_limit
                OR usage_month<>date_trunc('month',now() AT TIME ZONE 'Asia/Shanghai')::date)")
            .bind(self.token_id).bind(&self.digest).bind(cap).execute(pool).await?;
        if n.rows_affected() == 0 {
            return Err(AppError::CodedForbidden {
                code: "quota_exceeded",
                message: "quota_api_key_monthly".into(),
            });
        }
        Ok(())
    }
}

pub async fn rotate(
    pool: &PgPool,
    owner: Uuid,
    id: Uuid,
    compat_kb: Option<Uuid>,
) -> AppResult<String> {
    let plain = fresh();
    let n=sqlx::query("UPDATE personal_tokens SET token_hash=$3,token_prefix=$4,rotated_at=now()
        WHERE user_id=$1 AND id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now())
        AND ($5::uuid IS NULL OR compat_kb_id=$5)")
        .bind(owner).bind(id).bind(hash(&plain)).bind(&plain[..SHOWN]).bind(compat_kb)
        .execute(pool).await?;
    if n.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    Ok(plain)
}

pub async fn set_policy(pool: &PgPool, owner: Uuid, id: Uuid, mut policy: Policy) -> AppResult<()> {
    let mut tx = pool.begin().await?;
    let row:(Option<Uuid>,)=sqlx::query_as("SELECT compat_kb_id FROM personal_tokens
        WHERE user_id=$1 AND id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now()) FOR UPDATE")
        .bind(owner).bind(id).fetch_optional(&mut *tx).await?.ok_or(AppError::NotFound)?;
    policy.compat_kb_id = row.0;
    policy.validate()?;
    sqlx::query("UPDATE personal_tokens SET capabilities=$2, monthly_limit=$3 WHERE id=$1")
        .bind(id)
        .bind(policy.capabilities)
        .bind(policy.monthly_limit)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}

#[cfg(test)]
mod policy_tests {
    use super::*;
    #[test]
    fn validate_policy() {
        let mut p = Policy {
            capabilities: vec!["search".into()],
            monthly_limit: Some(1),
            compat_kb_id: Some(Uuid::nil()),
        };
        assert!(p.validate().is_ok());
        p.capabilities.push("rest".into());
        assert!(p.validate().is_err());
        p.compat_kb_id = None;
        assert!(p.validate().is_ok());
        p.monthly_limit = Some(0);
        assert!(p.validate().is_err());
        p.monthly_limit = None;
        for caps in [vec![], vec!["ask", "ask"], vec!["unknown"]] {
            p.capabilities = caps.into_iter().map(str::to_owned).collect();
            assert!(p.validate().is_err());
        }
    }
}
