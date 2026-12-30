# KEE 医疗扩展 V1

## 本地验证

在 KEE 目录按原流程启动服务。首次启动由 kee-store 的 SQLx 自动迁移创建两张扩展表和一个只读视图。迁移与运行账号分离时确保运行角色具备两表的 SELECT、INSERT、UPDATE 和视图的 SELECT 权限。前端在 web 目录运行 pnpm dev。

1. 新建受限测试知识库，场景包仅选“临床医学知识 V1 · 医疗扩展”。自动启用医学模块，保留旧版 v0。已有库管理员可在知识库首页展开“医学知识 · V1”单独启用治理功能，不会对已有图谱追装或替换本体。
2. 上传一份合成术语字典并等待文档就绪。使用三个不同用户，A 和 B 为编辑或以上，C 为库管理员。当前沿用库角色，专家资质及科室由管理员在分配权限前核实。
3. A 在首页进入医学知识 → 提交知识 → 标准术语。填入示例名称“演示项目”、别名 DEMO、编码体系 LOCAL、编码 TEST01。选择依据文档，填写页码、机构、版本、生效时间及适用范围。无分级时填“未分级”。保存后机器校验必填字段、日期、来源状态和所属库。系统不验证医学内容真伪。
4. B 在审核记录查看依据并初审，C 终审发布。提交人不能自审，初审人不能终审。可退回，修改后需新建条目。发布后管理员可撤回。历史意见与处理人仅编辑及以上可见。
5. 在首页或搜索页的医学分级检索中查 DEMO，验证来源级别、分级体系、等级、科室、人群、病种筛选。范围为“不限”的条目符合对应条件。术语标准化输入 demo 可精确匹配。重名多条时保留歧义，部分名称只提供候选。没有附带官方码表或自动医学推断。
6. 撤回、停用、原文删除、内容哈希变化或有效期外都不能在医学检索和术语标准化中命中。恢复相同来源内容或重新启用可恢复有效发布结果。日期按数据库 CURRENT_DATE 计算。
7. 普通搜索、图谱、RAG 和开放平台仍按原有权限使用原文。医学条目是独立登记的摘录和映射，不会自动接管全文或已抽取事实。请勿把发布筛选当作原文访问控制。不同分级体系不做强弱换算。

## 接口和测试

以 /api/v1/kbs/{id}/medical 为基址，使用登录会话或会话 JWT。GET 基址查看状态，管理员 POST {"enabled":true} 配置。POST /units 提交，GET /units 检索，queue=true 切换编辑审核列表。查询参数支持 q、authority、scheme、grade、department、population、disease、kind、offset，每页 20 条。POST /decision 接收 id、action、note。GET /normalize 接收 q 和可选 system。

在 KEE 目录执行 cargo test -p kee-server medical 和 cargo test -p kee-server scenario_packs。在 web 目录执行 pnpm exec tsc --noEmit。

端到端脚本使用 Python 标准库。仅在合成测试库运行。将 KB_ID、DOC_ID、AUTHOR_JWT、EXPERT_JWT、ADMIN_JWT 通过本地环境变量传入，使用登录会话 JWT，勿提交凭证。KEE_URL 默认为 http://localhost:5173，可改为本地服务地址。运行 python3 scripts/medical-smoke.py。脚本创建一条随机测试术语，检查来源与时间校验、自审拦截、越级发布、分级筛选、匹配和撤回，最终保留已撤回记录。
