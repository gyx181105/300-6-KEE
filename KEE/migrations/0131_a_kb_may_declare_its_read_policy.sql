-- OR-03：库级细粒度读策略（类型 Allow / Filter / Deny）。
--
-- 形状与 kee_store::policy::PolicySpec 对齐，例如：
--   {"enabled":true,"version":"v0","deny_entity_types":["secret_finding"],
--    "allow_entity_types":["disease","drug"]}
-- 空对象 {} = 未启用（与今日全可见行为一致）。
-- 进程级 KEE_READ_POLICY_JSON 可覆盖（实验室）；解析失败 fail closed。
ALTER TABLE knowledge_bases
    ADD COLUMN read_policy JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN knowledge_bases.read_policy IS
    'OR-03: type-level read PolicySpec JSON; {} means disabled';
