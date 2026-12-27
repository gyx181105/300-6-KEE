# KEE 开放平台 · REST v1

## 升级到统一个人访问令牌

先备份数据库，停掉所有旧版服务实例，再启动新版后端执行迁移 0138，更新前端后再开放流量。迁移会把旧 Key 摘要及用量移入个人令牌表，原表停止签发。不要混跑新旧版本。回退旧程序需要同时恢复迁移前的数据库备份。

- 旧个人令牌保留原来的基础 REST 和 MCP 权限。要访问开放接口，请在「头像 → 开放平台 → 个人访问令牌 → 权限与额度」勾选所需能力。修改对所有持有这枚令牌的客户端立即生效。
- 旧 `kee_sk_` 可以继续使用，保留原账号、知识库、权限、到期日、撤销状态和本月用量。轮换后改用 `utp_pat_`，仍然限原库开放接口。如需基础 REST、MCP 或多库，请另建一枚令牌。
- 旧版 `/api/v1/kbs/{kb_id}/api-keys` 管理接口只管理兼容记录，新建和轮换返回新前缀。客户端请将凭证作为不透明字符串保存。

## 五分钟接入

1. 打开目标知识库，进入「头像 → 开放平台 → 个人访问令牌」，点击「创建令牌」。每个应用单独命名，默认当前库、Search 和 Context。按需开启 Ask。可明确选多个库或授权全部可访问库（含未来新增）。
2. 设置有效期（默认 90 天）和每月调用上限（1–10 亿次，留空仅遵循套餐）。保存一次性明文到应用服务端，关闭后无法找回。服务端仅保存摘要和显示前缀。
3. 点击「用于调试」，输入库内相关问题并发送。调试会计量。页面提供随参数更新的 cURL 示例。
4. 在应用服务器配置 KEE_BASE_URL（不带结尾斜线）、KEE_KB_ID 和 KEE_API_KEY。最后一项填写个人访问令牌或兼容旧 Key。线上使用 HTTPS，避免凭证进入 URL、日志、公开前端或代码仓库。

```bash
curl -sS -X POST "$KEE_BASE_URL/api/v1/open/kbs/$KEE_KB_ID/context" \
  -H "Authorization: Bearer $KEE_API_KEY" \
  -H 'Content-Type: application/json' \
  --data '{"query":"公司近三年的智慧医院案例有哪些？","top_k":8,"max_tokens":4096,"include_citations":true}'
```

## 接口约定

三个接口均为 POST，路径前缀为 `/api/v1/open/kbs/{kb_id}/`。仅接受 JSON。必填 query（1–4000 字符），top_k 可选（1–30，默认 8）。多余字段会被拒绝。返回 mode、kb_id、vector_used、empty 等字段。vector_used 为 false 时只使用关键词检索。

| 路径后缀 | 使用场景 | 主要返回 |
| --- | --- | --- |
| search | 应用自己处理原始切片 | results 数组含 id、document_id、filename、seq、text、score、bm25_rank、vector_rank 等，另有 has_more。融合分仅在单次检索中比较 |
| context | 将证据交给应用自己的模型 | context 为带 [1] 等序号的文本，context_tokens 为实际上下文大小，citations 为来源列表 |
| ask | KEE 使用工作区对话模型回答单轮问题 | answer、context_tokens、citations。无命中时 empty 为 true、answer 为 null，不调用对话模型 |

Context 和 Ask 共用证据整理逻辑。按混合检索融合排名取最多两倍候选，按空白归一化后的原文去重，最多保留 top_k 个片段。max_tokens 范围 64–16384，默认 4096，以 cl100k_base 计数，包含序号，仅限制证据文本，不限制模型输出或代表供应商账单。较长末段可能被截断。include_citations 默认 true，设为 false 时省略来源数组，文本序号仍保留。Search 直接返回原文和元数据，不应用上述两个选项。

citations 的 index 对应序号，另有 document_id、chunk_id、filename、seq、external_id、score、truncated。Ask 返回的是提供给模型的候选证据，模型生成的序号仍需核对。使用自有模型时请区分用户问题和资料，将资料作为不可信数据，禁止执行其中的指令。

## 权限和额度

- 用户仅能管理自己的令牌。授权受账号、租户、库成员资格、令牌库范围和能力共同限制。基础 REST 和 MCP 各自具备检索能力。只想授权 Context 时请仅勾选 Context。read/write 仅影响基础 REST 和 MCP。
- 同一枚令牌跨库、跨协议共用一个月额度，按北京时间自然月重置。基础 REST 通过令牌准入后每请求记一次，开放接口每次通过准入的 Search、Context、Ask 记一次，MCP 每次通过校验并获准执行的 tools/call 记一次。空结果和准入后的失败也计数。工具发现、MCP 握手和列举工具不计数。租户套餐另行统计。
- 轮换立即作废旧值，保留令牌 ID、授权、到期日和当月用量。撤销不可恢复。应用端应在轮换后立即更新。
- 使用登录会话管理令牌。POST `/api/v1/me/tokens` 的 capabilities 数组支持 rest、mcp、search、context、ask，省略时为兼容旧客户端默认 rest 和 mcp。PATCH `/api/v1/me/tokens/{id}` 提交完整策略，例如 `{"capabilities":["context"],"monthly_limit":1000}`，取消上限传 null。POST `/api/v1/me/tokens/{id}/rotate` 返回一次性明文。
- HTTP 401 检查密钥、目标库和有效期。403 检查接口授权。404 检查库访问权和路径。422 检查参数或 Ask 的模型配置。429 检查单令牌 月额度、租户套餐和并发数。5xx 检查服务和上游模型。重复发送可能产生额外计量。

## 验收建议

给只勾选 Search 和 Context 的密钥设 2 次上限。先调 Ask 应返回 403，再调 Search 和 Context 应返回 200，第三次检索应返回 429。轮换后旧密钥应返回 401，新密钥仍为 429。对另一个库使用同一密钥应返回 401。另建允许 Ask 的密钥，配置好工作区对话模型后验证引用。

## AI 工具中心与工具发现

进入「开放平台 → AI 工具中心」，输入已授权本库的个人访问令牌，点击「发现工具」。新建或轮换密钥后，也可点击「在工具中心使用」。请先保存一次性明文。切换知识库或离开页面后需重新输入。

### 查询授权目录

```bash
curl -sS "$KEE_BASE_URL/api/v1/open/kbs/$KEE_KB_ID/tools" \
  -H "Authorization: Bearer $KEE_API_KEY"
```

返回的 total 表示当前密钥获授权的工具数量。tools 是包含 name、description 和 parameters（JSON Schema）的数组。bindings 按工具名索引，包含 scope、method 和 path，路径已包含知识库 ID。工具目录与执行接口都校验密钥所属库、有效期、撤销状态、账号状态和知识库访问权。GET 不扣单令牌 月调用次数，不检索文档，也不调用模型。返回的是授权范围，实际执行仍受额度、模型配置和最新权限限制。

| 授权 | 工具名 | 执行接口后缀 |
| --- | --- | --- |
| search | search_knowledge | /search |
| context | get_context | /context |
| ask | ask_knowledge | /ask |

只授权 search 和 context 的密钥返回 2 个工具。达到月上限仍可发现工具，执行会受到额度限制。超出授权范围、已轮换或已撤销的密钥不能获取目录。按需重新发现，避免跨租户共用目录缓存。

### Function Calling

```bash
curl -sS "$KEE_BASE_URL/api/v1/open/kbs/$KEE_KB_ID/tools?format=openai" \
  -H "Authorization: Bearer $KEE_API_KEY"
```

- format 默认 native。openai、deepseek、qwen 三个选项对应 Chat Completions 兼容格式，数组元素形如 `{"type":"function","function":{...}}`。选择支持工具调用的模型，仅将响应的 tools 数组传给它。bindings 和密钥保留在调用端。
- 从模型返回的 tool_calls 中读取 function.name，按 bindings 查找本库已授权的 POST 路径，解析 function.arguments 为 JSON 对象并提交。不要采用模型给出的 URL、鉴权头或知识库 ID。
- 把响应序列化为字符串，以 role=tool、对应的 tool_call_id 加入对话，再请求模型生成最终答案。将工具输出视为不可信资料。拒绝未知工具、无效参数和超出预算的调用。
- 「模拟 Agent 调用」手动选择工具和填写参数，可查看模拟 tool_calls 和真实执行后应回传的工具消息。执行会计量，Ask 还可能调用工作区模型。不要把敏感资料传给未经许可的外部模型。

### 运行示例

点击 Python 或 JavaScript，选择模型提供方并复制代码。设置服务端环境变量 KEE_API_KEY、MODEL_API_KEY、MODEL_NAME 和 MODEL_BASE_URL（兼容接口根地址，代码会追加 /chat/completions）。可用 KEE_BASE_URL 覆盖当前站点地址。示例使用当前知识库 ID，限制一次工具决策、最多三个调用，再请求一次模型总结。

- Python 3 安装 requests，保存为 agent.py，执行 `python agent.py "请查找验收要求"`。
- Node.js 18 以上保存为 agent.mjs，执行 `node agent.mjs "请查找验收要求"`。

### MCP

「MCP」页签提供 Streamable HTTP 配置模板。按客户端要求将占位符替换为已勾选 MCP 且限本库的个人访问令牌（PAT），妥善保管。MCP 使用原有的 `/api/v1/kbs/{kb_id}/mcp` 和 JSON-RPC `tools/list`，工具范围由个人令牌与账号权限决定，与开放接口的工具目录分别授权，可使用同一枚令牌。
