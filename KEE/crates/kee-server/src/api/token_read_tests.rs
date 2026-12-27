//! 个人令牌读图（0014 决定 7）：搜实体、实体详情、认知历史、事实证据、图总览、邻域、本体、
//! 某类的实例、文档的抽取结果、整库导出和分块检索这些读路由收任何一枚活着的令牌。角色照旧是上限，`kb_ids` 排除了的库答 404；改实体仍只认会话。
use crate::state::AppState;
use axum::body::Body;
use axum::http::{Method, Request, StatusCode};
use serde_json::json;
use std::sync::Arc;
use tower::ServiceExt;
use uuid::Uuid;

struct Fixture {
    session: String,
    pool: sqlx::PgPool,
    app: axum::Router,
    org: Uuid,
    kb: Uuid,
    /// 令牌够不着的另一个库
    other_kb: Uuid,
    reader: Uuid,
    person: Uuid,
    entity: Uuid,
    fact: Uuid,
    doc: Uuid,
    search: Arc<kee_search::SearchIndex>,
    _dir: tempfile::TempDir,
}

impl Fixture {
    async fn new() -> anyhow::Result<Option<Self>> {
        let Some(url) = kee_store::test_db::url() else {
            return Ok(None);
        };
        let pool = sqlx::PgPool::connect(&url).await?;
        kee_store::db::migrate(&pool).await?;
        let id = Uuid::now_v7;
        let (org, ws, reader, kb, other_kb) = (id(), id(), id(), id(), id());
        let (person, knows, entity, peer, fact, doc) = (id(), id(), id(), id(), id(), id());
        // 插进去的只有本地生成的 UUID 和写死的日期
        sqlx::raw_sql(&format!(
            "INSERT INTO organizations(id,name) VALUES ('{org}','token-read-test');
             INSERT INTO workspaces(id,org_id,name) VALUES ('{ws}','{org}','token-read-test');
             INSERT INTO users(id,org_id,email,display_name,password_hash) VALUES
                 ('{reader}','{org}','{reader}@token-read.test','Reader','unused');
             INSERT INTO knowledge_bases(id,workspace_id,name) VALUES
                 ('{kb}','{ws}','mirror'), ('{other_kb}','{ws}','other');
             INSERT INTO kb_members(kb_id,user_id,role) VALUES
                 ('{kb}','{reader}','viewer'), ('{other_kb}','{reader}','viewer');
             INSERT INTO entity_types(id,kb_id,key,label) VALUES ('{person}','{kb}','person','Person');
             INSERT INTO relation_types(id,kb_id,key,label,temporal) VALUES
                 ('{knows}','{kb}','knows','knows','state');
             INSERT INTO entities(id,kb_id,type_id,canonical_name,created_at) VALUES
                 ('{entity}','{kb}','{person}','Zhang San','2026-01-01'),
                 ('{peer}','{kb}','{person}','Li Si','2026-01-01');
             INSERT INTO facts(id,kb_id,subject_id,predicate_id,object_id,recorded_at,confidence)
                 VALUES ('{fact}','{kb}','{entity}','{knows}','{peer}','2026-01-01',0.9);
             INSERT INTO documents(id,kb_id,filename,sha256) VALUES ('{doc}','{kb}','spec.md','x');"
        ))
        .execute(&pool)
        .await?;
        let dir = tempfile::tempdir()?;
        let cfg = kee_core::config::AppConfig {
            data_dir: dir.path().to_string_lossy().into_owned(),
            ..Default::default()
        };
        let search = Arc::new(kee_search::SearchIndex::open(
            &dir.path().join("search"),
        )?);
        let state = AppState::new(pool.clone(), &cfg, search.clone(), "test-only".into());
        let session = crate::auth::issue_token(&state, reader)?;
        let app = super::router(state, &cfg);
        Ok(Some(Self {
            session,
            pool,
            app,
            org,
            kb,
            other_kb,
            reader,
            person,
            entity,
            fact,
            doc,
            search,
            _dir: dir,
        }))
    }

    async fn read_token(&self, kb: Uuid) -> String {
        kee_store::tokens::issue(&self.pool, self.reader, "ci", "read", Some(&[kb]), None)
            .await
            .expect("issuing a token")
            .1
    }

    fn read_paths(&self) -> [(Method, String); 14] {
        let (kb, person, entity, fact, doc) =
            (self.kb, self.person, self.entity, self.fact, self.doc);
        [
            (Method::GET, format!("/kbs/{kb}/entities?q=Zhang")),
            (Method::GET, format!("/kbs/{kb}/entities/{entity}")),
            (Method::GET, format!("/kbs/{kb}/entities/{entity}/history")),
            (Method::GET, format!("/kbs/{kb}/facts/{fact}/evidence")),
            (Method::GET, format!("/kbs/{kb}/graph/overview")),
            (
                Method::GET,
                format!("/kbs/{kb}/graph/neighborhood?entity={entity}"),
            ),
            (Method::GET, format!("/kbs/{kb}/ontology")),
            (
                Method::GET,
                format!("/kbs/{kb}/ontology/entity-types/{person}/entities"),
            ),
            (Method::GET, format!("/kbs/{kb}/documents/access")),
            (Method::GET, format!("/kbs/{kb}/documents")),
            (Method::GET, format!("/documents/{doc}")),
            (Method::GET, format!("/documents/{doc}/extractions")),
            (Method::GET, format!("/kbs/{kb}/export?format=turtle")),
            (Method::POST, format!("/kbs/{kb}/search")),
        ]
    }

    /// 每个请求都带同一个检索体；GET 路由不读它
    async fn send(&self, method: Method, path: &str, token: &str) -> anyhow::Result<StatusCode> {
        self.send_json(method, path, token, r#"{"q":"Zhang"}"#)
            .await
    }

    async fn send_json(
        &self,
        method: Method,
        path: &str,
        token: &str,
        body: &str,
    ) -> anyhow::Result<StatusCode> {
        let request = Request::builder()
            .method(method)
            .uri(format!("/api/v1{path}"))
            .header("authorization", format!("Bearer {token}"))
            .header("content-type", "application/json")
            .body(Body::from(body.to_string()))?;
        Ok(self.app.clone().oneshot(request).await?.status())
    }

    async fn search(
        &self,
        token: &str,
        body: serde_json::Value,
    ) -> anyhow::Result<serde_json::Value> {
        let request = Request::post(format!("/api/v1/kbs/{}/search", self.kb))
            .header("authorization", format!("Bearer {token}"))
            .header("content-type", "application/json")
            .body(Body::from(body.to_string()))?;
        let response = self.app.clone().oneshot(request).await?;
        let status = response.status().as_u16();
        let bytes = axum::body::to_bytes(response.into_body(), usize::MAX).await?;
        let body: serde_json::Value = serde_json::from_slice(&bytes).unwrap_or_default();
        Ok(json!({ "status": status, "body": body }))
    }

    async fn cleanup(self) -> anyhow::Result<()> {
        // The deletion record references its author with ON DELETE RESTRICT.
        sqlx::query("DELETE FROM document_deletions WHERE deleted_by = $1")
            .bind(self.reader)
            .execute(&self.pool)
            .await?;
        sqlx::query("DELETE FROM organizations WHERE id = $1")
            .bind(self.org)
            .execute(&self.pool)
            .await?;
        Ok(())
    }
}

#[tokio::test]
async fn a_read_token_of_a_base_viewer_gets_200_on_every_graph_read() -> anyhow::Result<()> {
    let Some(f) = Fixture::new().await? else {
        return Ok(());
    };
    let result = async {
        let token = f.read_token(f.kb).await;
        for (method, path) in f.read_paths() {
            let status = f.send(method, &path, &token).await?;
            anyhow::ensure!(status == StatusCode::OK, "{path}: {status}");
        }
        Ok(())
    }
    .await;
    f.cleanup().await?;
    result
}

#[tokio::test]
async fn a_token_limited_to_another_base_gets_404_on_every_graph_read() -> anyhow::Result<()> {
    let Some(f) = Fixture::new().await? else {
        return Ok(());
    };
    let result = async {
        let token = f.read_token(f.other_kb).await;
        for (method, path) in f.read_paths() {
            let status = f.send(method, &path, &token).await?;
            anyhow::ensure!(status == StatusCode::NOT_FOUND, "{path}: {status}");
        }
        Ok(())
    }
    .await;
    f.cleanup().await?;
    result
}

#[tokio::test]
async fn an_export_by_token_is_audited_under_its_owner_with_the_token_id() -> anyhow::Result<()> {
    let Some(f) = Fixture::new().await? else {
        return Ok(());
    };
    let result = async {
        let token = f.read_token(f.kb).await;
        let token_id = kee_store::tokens::authenticate(&f.pool, &token)
            .await?
            .token_id;
        let path = format!("/kbs/{}/export?format=turtle", f.kb);
        let status = f.send(Method::GET, &path, &token).await?;
        anyhow::ensure!(status == StatusCode::OK, "{path}: {status}");

        let audited: (Option<Uuid>, serde_json::Value) = sqlx::query_as(
            "SELECT actor_id, detail FROM audit_events WHERE kb_id = $1 AND action = 'kb.exported'",
        )
        .bind(f.kb)
        .fetch_one(&f.pool)
        .await?;
        let expected = (
            Some(f.reader),
            json!({ "format": "ttl", "token_id": token_id }),
        );
        anyhow::ensure!(audited == expected, "{audited:?}");
        Ok(())
    }
    .await;
    f.cleanup().await?;
    result
}

#[tokio::test]
async fn a_search_past_depth_100_or_with_an_unknown_filters_field_gets_422() -> anyhow::Result<()> {
    let Some(f) = Fixture::new().await? else {
        return Ok(());
    };
    let token = f.read_token(f.kb).await;
    let path = format!("/kbs/{}/search", f.kb);
    let mut statuses = Vec::new();
    for body in [
        r#"{"q":"Zhang","top_k":50,"offset":51}"#,
        r#"{"q":"Zhang","filters":{"source_id":"x"}}"#,
    ] {
        statuses.push(f.send_json(Method::POST, &path, &token, body).await);
    }
    f.cleanup().await?;
    let statuses = statuses.into_iter().collect::<anyhow::Result<Vec<_>>>()?;
    assert_eq!(statuses, [StatusCode::UNPROCESSABLE_ENTITY; 2]);
    Ok(())
}

/// 一个 api 来源推了 `identities` 里的每一篇，都讲 harvest；另一个库有个来源
async fn seed_pushed_and_foreign_sources(
    f: &Fixture,
    identities: &[&str],
) -> anyhow::Result<(Uuid, Uuid, Uuid)> {
    let (pushed, custom, foreign) = (Uuid::now_v7(), Uuid::now_v7(), Uuid::now_v7());
    let (kb, other_kb) = (f.kb, f.other_kb);
    sqlx::raw_sql(&format!(
        "INSERT INTO sources(id,kb_id,kind,name) VALUES
             ('{pushed}','{kb}','api','ci'), ('{custom}','{kb}','custom','poll'),
             ('{foreign}','{other_kb}','api','ci');"
    ))
    .execute(&f.pool)
    .await?;
    for identity in identities {
        let (doc, chunk) = (Uuid::now_v7(), Uuid::now_v7());
        sqlx::query(
            "INSERT INTO documents(id,kb_id,source_id,external_key,filename,sha256)
             VALUES($1,$2,$3,$4,$5,$5)",
        )
        .bind(doc)
        .bind(kb)
        .bind(pushed)
        .bind(format!("api:{identity}"))
        .bind(identity)
        .execute(&f.pool)
        .await?;
        sqlx::query(
            "INSERT INTO chunks(id,kb_id,document_id,seq,text) VALUES($1,$2,$3,0,'harvest notes')",
        )
        .bind(chunk)
        .bind(kb)
        .bind(doc)
        .execute(&f.pool)
        .await?;
        f.search.reindex_document(
            &kb.to_string(),
            &doc.to_string(),
            &[(chunk.to_string(), "harvest notes".into())],
        )?;
    }
    Ok((pushed, custom, foreign))
}

fn found_external_ids(found: &serde_json::Value) -> serde_json::Value {
    let mut ids: Vec<_> = found["body"]["results"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|hit| hit["external_id"].clone())
        .collect();
    ids.sort_by_key(|id| id.to_string());
    json!({ "status": found["status"], "external_ids": ids })
}

#[tokio::test]
async fn a_search_by_source_and_external_id_prefix_docs_finds_only_docs_a_md() -> anyhow::Result<()>
{
    let Some(f) = Fixture::new().await? else {
        return Ok(());
    };
    let result = async {
        let (pushed, _, _) =
            seed_pushed_and_foreign_sources(&f, &["docs/a.md", "code/b.rs"]).await?;
        let token = f.read_token(f.kb).await;
        let all = f
            .search(&token, json!({ "q": "harvest", "source_id": pushed }))
            .await?;
        let docs = f
            .search(
                &token,
                json!({ "q": "harvest", "source_id": pushed, "external_id_prefix": "docs/" }),
            )
            .await?;
        anyhow::Ok((all, docs))
    }
    .await;
    f.cleanup().await?;
    let (all, docs) = result?;
    assert_eq!(
        found_external_ids(&all),
        json!({ "status": 200, "external_ids": ["code/b.rs", "docs/a.md"] })
    );
    assert_eq!(
        found_external_ids(&docs),
        json!({ "status": 200, "external_ids": ["docs/a.md"] })
    );
    Ok(())
}

#[tokio::test]
async fn a_search_by_another_bases_source_gets_404_and_a_prefix_without_a_push_source_gets_422(
) -> anyhow::Result<()> {
    let Some(f) = Fixture::new().await? else {
        return Ok(());
    };
    let result = async {
        let (_, custom, foreign) = seed_pushed_and_foreign_sources(&f, &[]).await?;
        let token = f.read_token(f.kb).await;
        let mut codes = Vec::new();
        for body in [
            json!({ "q": "harvest", "source_id": foreign }),
            json!({ "q": "harvest", "external_id_prefix": "docs/" }),
            json!({ "q": "harvest", "source_id": custom, "external_id_prefix": "docs/" }),
        ] {
            let found = f.search(&token, body).await?;
            codes.push(json!([found["status"], found["body"]["code"]]));
        }
        anyhow::Ok(codes)
    }
    .await;
    f.cleanup().await?;
    assert_eq!(
        result?,
        vec![
            json!([404, null]),
            json!([422, "prefix_needs_push_source"]),
            json!([422, "prefix_needs_push_source"]),
        ]
    );
    Ok(())
}

#[tokio::test]
async fn an_external_id_prefix_docs_underscore_finds_docs_a_md_but_not_docsxa_md(
) -> anyhow::Result<()> {
    let Some(f) = Fixture::new().await? else {
        return Ok(());
    };
    let result = async {
        let (pushed, _, _) = seed_pushed_and_foreign_sources(
            &f,
            &["docs_a.md", "docsXa.md", "50%off.md", "50 percent off.md"],
        )
        .await?;
        let token = f.read_token(f.kb).await;
        let mut found = Vec::new();
        for prefix in ["docs_", "50%"] {
            let body = json!({ "q": "harvest", "source_id": pushed, "external_id_prefix": prefix });
            found.push(found_external_ids(&f.search(&token, body).await?));
        }
        anyhow::Ok(found)
    }
    .await;
    f.cleanup().await?;
    assert_eq!(
        result?,
        [
            json!({ "status": 200, "external_ids": ["docs_a.md"] }),
            json!({ "status": 200, "external_ids": ["50%off.md"] }),
        ]
    );
    Ok(())
}

#[tokio::test]
async fn an_exact_name_search_by_a_read_token_returns_only_that_entity() -> anyhow::Result<()> {
    let Some(f) = Fixture::new().await? else {
        return Ok(());
    };
    let result = async {
        sqlx::query(
            "INSERT INTO entities(id,kb_id,type_id,canonical_name)
             VALUES ($1,$2,$3,'Zhang San Jr')",
        )
        .bind(Uuid::now_v7())
        .bind(f.kb)
        .bind(f.person)
        .execute(&f.pool)
        .await?;
        let token = f.read_token(f.kb).await;
        let mut answers = Vec::new();
        for suffix in ["", "&exact=true"] {
            let request = Request::get(format!(
                "/api/v1/kbs/{}/entities?q=zhang%20san{suffix}",
                f.kb
            ))
            .header("authorization", format!("Bearer {token}"))
            .body(Body::empty())?;
            let response = f.app.clone().oneshot(request).await?;
            anyhow::ensure!(
                response.status() == StatusCode::OK,
                "{suffix}: {}",
                response.status()
            );
            let bytes = axum::body::to_bytes(response.into_body(), usize::MAX).await?;
            answers.push(serde_json::from_slice::<serde_json::Value>(&bytes)?);
        }
        anyhow::ensure!(
            answers[0]["total"] == 2,
            "without exact both are found: {}",
            answers[0]
        );
        anyhow::ensure!(
            answers[1]["total"] == 1 && answers[1]["entities"][0]["id"] == json!(f.entity),
            "with exact only Zhang San is found: {}",
            answers[1]
        );
        Ok(())
    }
    .await;
    f.cleanup().await?;
    result
}

#[tokio::test]
async fn document_mutations_require_scope_membership_and_editor() -> anyhow::Result<()> {
    let Some(f) = Fixture::new().await? else {
        return Ok(());
    };
    let result = async {
        let read = f.read_token(f.kb).await;
        let (_, write) = kee_store::tokens::issue(
            &f.pool, f.reader, "writer", "write", Some(&[f.kb]), None,
        ).await?;
        let (_, outside) = kee_store::tokens::issue(
            &f.pool, f.reader, "other", "write", Some(&[f.other_kb]), None,
        ).await?;
        let path = format!("/documents/{}", f.doc);
        let upload = |token: &str| {
            Request::post(format!("/api/v1/kbs/{}/documents", f.kb))
                .header("authorization", format!("Bearer {token}"))
                .header("content-type", "multipart/form-data; boundary=example")
                .body(Body::from(concat!(
                    "--example\r\nContent-Disposition: form-data; name=\"file\"; filename=\"case.txt\"\r\n",
                    "Content-Type: text/plain\r\n\r\nexample text\r\n--example--\r\n"
                )))
        };
        let denied = StatusCode::FORBIDDEN;
        anyhow::ensure!(f.send(Method::DELETE, &path, &write).await? == denied);
        anyhow::ensure!(f.app.clone().oneshot(upload(&write)?).await?.status() == denied);
        sqlx::query("UPDATE kb_members SET role = 'editor' WHERE kb_id = $1 AND user_id = $2")
            .bind(f.kb)
            .bind(f.reader)
            .execute(&f.pool)
            .await?;
        anyhow::ensure!(f.send(Method::DELETE, &path, &read).await? == denied);
        anyhow::ensure!(f.send(Method::DELETE, &path, &outside).await? == StatusCode::NOT_FOUND);
        for token in [&read, &outside] {
            anyhow::ensure!(f.app.clone().oneshot(upload(token)?).await?.status() == denied);
        }
        anyhow::ensure!(f.app.clone().oneshot(upload(&write)?).await?.status() == StatusCode::OK);
        anyhow::ensure!(f.send(Method::DELETE, &path, &write).await? == StatusCode::OK);
        let id = kee_store::tokens::authenticate(&f.pool, &write).await?.token_id;
        let count: i64 = sqlx::query_scalar(
            "SELECT count(*) FROM audit_events WHERE kb_id = $1 AND actor_id = $2
             AND action IN ('document.uploaded', 'document.deleted') AND detail->>'token_id' = $3",
        )
        .bind(f.kb)
        .bind(f.reader)
        .bind(id.to_string())
        .fetch_one(&f.pool)
        .await?;
        anyhow::ensure!(count == 2);
        Ok(())
    }
    .await;
    f.cleanup().await?;
    result
}

#[tokio::test]
async fn open_platform_http() -> anyhow::Result<()> {
    let Some(f) = Fixture::new().await? else {
        return Ok(());
    };
    let outcome = async {
        seed_pushed_and_foreign_sources(&f, &["docs/a.md"]).await?;
        let keys = format!("/kbs/{}/api-keys", f.kb);
        let call = |method: Method, path: String, token: String, body: serde_json::Value| {
            let app = f.app.clone();
            async move {
                let req = Request::builder()
                    .method(method)
                    .uri(format!("/api/v1{path}"))
                    .header("authorization", format!("Bearer {token}"))
                    .header("content-type", "application/json")
                    .body(Body::from(body.to_string()))?;
                let response = app.oneshot(req).await?;
                let status = response.status();
                let data = axum::body::to_bytes(response.into_body(), 65536).await?;
                Ok::<_, anyhow::Error>((status, serde_json::from_slice::<serde_json::Value>(&data)?))
            }
        };
        let (status, issued) = call(
            Method::POST, keys.clone(), f.session.clone(),
            json!({"name":"client","scopes":["search","context"],"monthly_limit":2,"expires_in_days":30}),
        ).await?;
        anyhow::ensure!(status == StatusCode::OK, "issue {status}");
        let key = issued["key"].as_str().unwrap().to_owned();
        let id = issued["id"].as_str().unwrap();
        anyhow::ensure!(key.starts_with("utp_pat_"));
        // Simulate a pre-upgrade digest after migration 0138.
        let key=format!("kee_sk_{}","2".repeat(64));
        sqlx::query("UPDATE personal_tokens SET token_hash=encode(sha256(convert_to($1,'UTF8')),'hex'),token_prefix=left($1,15) WHERE id=$2")
            .bind(&key).bind(Uuid::parse_str(id)?).execute(&f.pool).await?;
        let (_, list) = call(Method::GET, keys.clone(), f.session.clone(), json!({})).await?;
        anyhow::ensure!(!list.to_string().contains(&key));
        let discover = |kb: Uuid, secret: &str, suffix: &str| {
            call(Method::GET, format!("/open/kbs/{kb}/tools{suffix}"), secret.to_owned(), json!({}))
        };
        let (status, catalog) = discover(f.kb, &key, "").await?;
        anyhow::ensure!(status == StatusCode::OK && catalog["total"] == 2);
        anyhow::ensure!(catalog["tools"][0]["name"] == "search_knowledge");
        anyhow::ensure!(catalog["bindings"]["get_context"]["scope"] == "context");
        anyhow::ensure!(!catalog.to_string().contains("ask_knowledge") && !catalog.to_string().contains(&key));
        anyhow::ensure!(discover(f.other_kb, &key, "").await?.0 == StatusCode::UNAUTHORIZED);
        anyhow::ensure!(discover(f.kb, &f.session, "").await?.0 == StatusCode::UNAUTHORIZED);
        let invoke = |kb: Uuid, mode: &str, secret: &str| {
            call(Method::POST, format!("/open/kbs/{kb}/{mode}"), secret.to_owned(), json!({"query":"harvest"}))
        };
        anyhow::ensure!(invoke(f.other_kb,"search",&key).await?.0 == StatusCode::UNAUTHORIZED);
        anyhow::ensure!(invoke(f.kb,"ask",&key).await?.0 == StatusCode::FORBIDDEN);
        anyhow::ensure!(invoke(f.kb,"search",&f.session).await?.0 == StatusCode::UNAUTHORIZED);
        let (status, hits) = invoke(f.kb,"search",&key).await?;
        anyhow::ensure!(status == StatusCode::OK && hits["results"][0]["text"] == "harvest notes", "{status}: {hits}");
        let (_, rotated) = call(Method::POST,format!("{keys}/{id}/rotate"),f.session.clone(),json!({})).await?;
        let next = rotated["key"].as_str().unwrap();
        anyhow::ensure!(next.starts_with("utp_pat_"));
        anyhow::ensure!(f.send(Method::GET,&format!("/kbs/{}/documents",f.kb),next).await? == StatusCode::UNAUTHORIZED);
        anyhow::ensure!(invoke(f.kb,"search",&key).await?.0 == StatusCode::UNAUTHORIZED);
        anyhow::ensure!(discover(f.kb, &key, "").await?.0 == StatusCode::UNAUTHORIZED);
        let (_, data) = invoke(f.kb,"context",next).await?;
        anyhow::ensure!(data["context"] == "[1] harvest notes" && data["citations"][0]["filename"] == "docs/a.md", "{data}");
        anyhow::ensure!(invoke(f.kb,"search",next).await?.0 == StatusCode::TOO_MANY_REQUESTS);
        let (status, compatible) = discover(f.kb, next, "?format=qwen").await?;
        anyhow::ensure!(status == StatusCode::OK && compatible["tools"][1]["function"] == catalog["tools"][1]);
        call(Method::DELETE,format!("{keys}/{id}"),f.session.clone(),json!({})).await?;
        anyhow::ensure!(invoke(f.kb,"context",next).await?.0 == StatusCode::UNAUTHORIZED);

        anyhow::ensure!(discover(f.kb, next, "").await?.0 == StatusCode::UNAUTHORIZED);
        let old_pat=f.read_token(f.kb).await;
        anyhow::ensure!(invoke(f.kb,"ask",&old_pat).await?.0==StatusCode::FORBIDDEN);
        let (status, issued)=call(Method::POST,"/me/tokens".into(),f.session.clone(),
            json!({"name":"cross-protocol","capabilities":["mcp","search","rest"],"kb_ids":[f.kb,f.other_kb],"monthly_limit":3})).await?;
        anyhow::ensure!(status==StatusCode::OK);
        let pat=issued["token"].as_str().unwrap();
        let tid=issued["info"]["id"].as_str().unwrap();
        let mcp = |method:&str, token:&str|call(Method::POST,format!("/kbs/{}/mcp",f.kb),token.to_owned(),
            json!({"jsonrpc":"2.0","id":1,"method":method,"params":{"name":"search_chunks","arguments":{"query":"harvest"}}}));
        anyhow::ensure!(mcp("tools/list",pat).await?.0==StatusCode::OK);
        anyhow::ensure!(discover(f.other_kb,pat,"").await?.1["total"]==1);
        anyhow::ensure!(invoke(f.kb,"search",pat).await?.0==StatusCode::OK);
        anyhow::ensure!(f.send(Method::GET,&format!("/kbs/{}/documents/access",f.other_kb),pat).await?==StatusCode::OK);
        let (status, result)=mcp("tools/call",pat).await?;
        anyhow::ensure!(status==StatusCode::OK && result["result"]["isError"]==false,"{status} {result}");
        anyhow::ensure!(invoke(f.other_kb,"search",pat).await?.0==StatusCode::TOO_MANY_REQUESTS);
        let url=format!("/me/tokens/{tid}");
        let (_,rot)=call(Method::POST,format!("{url}/rotate"),f.session.clone(),json!({})).await?;
        let replacement=rot["token"].as_str().unwrap();
        anyhow::ensure!(discover(f.kb,pat,"").await?.0==StatusCode::UNAUTHORIZED);
        anyhow::ensure!(mcp("tools/call",replacement).await?.0==StatusCode::TOO_MANY_REQUESTS);
        let (status,_)=call(Method::PATCH,url.clone(),f.session.clone(),json!({"capabilities":["context"],"monthly_limit":4})).await?;
        anyhow::ensure!(status==StatusCode::OK);
        anyhow::ensure!(mcp("tools/list",replacement).await?.0!=StatusCode::OK);
        anyhow::ensure!(invoke(f.kb,"context",replacement).await?.0==StatusCode::OK);
        let count:i64=sqlx::query_scalar("SELECT calls FROM personal_tokens WHERE id=$1").bind(Uuid::parse_str(tid)?).fetch_one(&f.pool).await?;
        anyhow::ensure!(count==4);
        let credited:i64=sqlx::query_scalar("SELECT count(*) FROM resource_events WHERE token_id=$1 AND actor_id=$2 AND status=200")
            .bind(Uuid::parse_str(tid)?).bind(f.reader).fetch_one(&f.pool).await?;
        anyhow::ensure!(credited>=4);
        call(Method::DELETE,url,f.session.clone(),json!({})).await?;
        anyhow::ensure!(discover(f.kb,replacement,"").await?.0==StatusCode::UNAUTHORIZED);

        // Use a local OpenAI-compatible stub. It only answers when the indexed
        // evidence actually reached the chat client.
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await?;
        let base = format!("http://{}/v1", listener.local_addr()?);
        let provider = axum::Router::new().route(
            "/v1/chat/completions",
            axum::routing::post(|axum::Json(body): axum::Json<serde_json::Value>| async move {
                let answer = if body["messages"][1]["content"].as_str().unwrap_or("").contains("[1] harvest notes") {
                    "Harvest [1]"
                } else {
                    "Missing context"
                };
                axum::Json(json!({"choices":[{"message":{"content":answer}}]}))
            }),
        );
        let server = tokio::spawn(async move { axum::serve(listener, provider).await });
        sqlx::query("INSERT INTO llm_settings(workspace_id,chat_base_url,chat_model)
            SELECT workspace_id,$1,'fixture' FROM knowledge_bases WHERE id=$2
            ON CONFLICT(workspace_id) DO UPDATE SET chat_base_url=$1,chat_model='fixture'")
            .bind(base).bind(f.kb).execute(&f.pool).await?;
        let (_, ask) = call(
            Method::POST, keys, f.session.clone(),
            json!({"name":"assistant","scopes":["ask"],"expires_in_days":1}),
        ).await?;
        let ask_key = ask["key"].as_str().unwrap();
        let (_, single) = discover(f.kb, ask_key, "?format=openai").await?;
        anyhow::ensure!(single["total"] == 1 && single["tools"][0]["function"]["name"] == "ask_knowledge");
        let (status, reply) = invoke(f.kb, "ask", ask_key).await?;
        server.abort();
        anyhow::ensure!(status == StatusCode::OK && reply["answer"] == "Harvest [1]", "{status}: {reply}");
        anyhow::ensure!(reply["citations"][0]["chunk_id"] == data["citations"][0]["chunk_id"]);
        let (_, missing) = call(
            Method::POST, format!("/open/kbs/{}/ask", f.kb), ask_key.to_owned(),
            json!({"query":"zxqwvnonexistent"}),
        ).await?;
        anyhow::ensure!(missing["empty"] == true && missing["answer"].is_null());
        Ok(())
    }.await;
    f.cleanup().await?;
    outcome
}
