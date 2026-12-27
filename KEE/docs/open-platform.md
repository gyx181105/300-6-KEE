# KEE 开放平台 · REST v1

升级后重新编译并启动 KEE 服务，确认数据库迁移 0137 完成。打开目标知识库，选择顶部「开放平台」。

## 五分钟接入

1. 点击「创建密钥」，用应用名称标识用途。每把密钥只对应当前库。默认勾选 Search 和 Context，需要 KEE 生成回答时再勾选 Ask。
2. 设置有效期（1–365 天，默认 90 天）和每月调用上限（1–10 亿次，留空仅遵循套餐）。复制一次性明文到调用应用的服务端密钥管理工具，关闭后无法找回。服务端仅保存摘要和显示前缀。
3. 点击「用于调试」，填写一条与库内文档相关的问题并发送。调试使用真实密钥，会计量。切换模式可以查看实际 HTTP 状态、耗时和 JSON。页面提供随参数更新的 cURL 示例。
4. 接入后端时配置 KEE_BASE_URL（不带结尾斜线）、KEE_KB_ID 和 KEE_API_KEY。线上使用 HTTPS，不要把密钥放到 URL、日志、公开前端或代码仓库。已有 PAT、租户管理密钥和登录 Cookie 均不能代替此 Key。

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

- 用户只能管理自己的 Key。每次调用都检查账号、租户状态、知识库访问权、密钥权限和有效期。新 Key 仅用于以上三个接口，不允许管理密钥、上传、删除或直接下载文件。
- 按北京时间自然月统计。通过密钥额度检查、进入检索的请求记一次，包含空结果、后续套餐拒绝和模型错误。租户套餐的检索和模型用量另按现有规则记录。调试不豁免。
- 轮换会立即替换旧密钥，保留原到期日、权限和本月次数。撤销后不能恢复。若希望平滑切换，可先创建新 Key，上线并验证后撤销旧 Key。
- HTTP 401 检查密钥、目标库和有效期。403 检查接口授权。404 检查库访问权和路径。422 检查参数或 Ask 的模型配置。429 检查单 Key 月额度、租户套餐和并发数。5xx 检查服务和上游模型。重复发送可能产生额外计量。

## 验收建议

给只勾选 Search 和 Context 的密钥设 2 次上限。先调 Ask 应返回 403，再调 Search 和 Context 应返回 200，第三次检索应返回 429。轮换后旧密钥应返回 401，新密钥仍为 429。对另一个库使用同一密钥应返回 401。另建允许 Ask 的密钥，配置好工作区对话模型后验证引用。

## AI 工具中心与工具发现

进入「开放平台 → AI 工具中心」，输入本库的开放平台 API Key，点击「发现工具」。新建或轮换密钥后，也可点击「在工具中心使用」。请先保存一次性明文。切换知识库或离开页面后需重新输入。

### 查询授权目录

```bash
curl -sS "$KEE_BASE_URL/api/v1/open/kbs/$KEE_KB_ID/tools" \
  -H "Authorization: Bearer $KEE_API_KEY"
```

返回的 total 表示当前密钥获授权的工具数量。tools 是包含 name、description 和 parameters（JSON Schema）的数组。bindings 按工具名索引，包含 scope、method 和 path，路径已包含知识库 ID。工具目录与执行接口都校验密钥所属库、有效期、撤销状态、账号状态和知识库访问权。GET 不扣单 Key 月调用次数，不检索文档，也不调用模型。返回的是授权范围，实际执行仍受额度、模型配置和最新权限限制。

| 授权 | 工具名 | 执行接口后缀 |
| --- | --- | --- |
| search | search_knowledge | /search |
| context | get_context | /context |
| ask | ask_knowledge | /ask |

只授权 search 和 context 的密钥返回 2 个工具。达到月上限仍可发现工具，执行会受到额度限制。跨库、已轮换或已撤销的密钥不能获取目录。按需重新发现，避免跨租户共用目录缓存。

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

「MCP」页签提供 Streamable HTTP 配置模板。按客户端要求将占位符替换为限本库的个人访问令牌（PAT），妥善保管。MCP 使用原有的 `/api/v1/kbs/{kb_id}/mcp` 和 JSON-RPC `tools/list`，工具范围由个人令牌与账号权限决定，与开放平台 API Key 的目录相互独立。
