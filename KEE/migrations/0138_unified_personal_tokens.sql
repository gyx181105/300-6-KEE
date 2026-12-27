-- Existing PATs keep exactly their old surfaces. Open tools are opt-in.
ALTER TABLE personal_tokens
    ADD COLUMN capabilities text[] NOT NULL DEFAULT ARRAY['rest','mcp']::text[],
    ADD COLUMN monthly_limit bigint CHECK (monthly_limit > 0),
    ADD COLUMN usage_month date NOT NULL DEFAULT date_trunc('month',now() AT TIME ZONE 'Asia/Shanghai')::date,
    ADD COLUMN calls bigint NOT NULL DEFAULT 0 CHECK (calls >= 0),
    ADD COLUMN rotated_at timestamptz,
    ADD COLUMN compat_kb_id uuid REFERENCES knowledge_bases(id) ON DELETE CASCADE,
    ADD CHECK (cardinality(capabilities)>0 AND capabilities <@ ARRAY['rest','mcp','search','context','ask']),
    ADD CHECK (compat_kb_id IS NULL OR
        (scope='read' AND kb_ids IS NOT NULL AND kb_ids=ARRAY[compat_kb_id]
         AND capabilities <@ ARRAY['search','context','ask']));

-- Move (never reissue) the SHA-256 digests in the same migration transaction.
-- Keep the former table empty and prevent old binaries from silently issuing keys.
LOCK TABLE open_api_keys IN ACCESS EXCLUSIVE MODE;
WITH moved AS (DELETE FROM open_api_keys RETURNING *)
INSERT INTO personal_tokens(id,user_id,name,token_hash,token_prefix,scope,kb_ids,expires_at,
    last_used_at,revoked_at,created_at,capabilities,monthly_limit,usage_month,calls,rotated_at,compat_kb_id)
SELECT id,user_id,name,encode(digest,'hex'),prefix,'read',ARRAY[kb_id],expires_at,
    last_used_at,revoked_at,created_at,scopes,monthly_limit,usage_month,calls,rotated_at,kb_id
FROM moved;
ALTER TABLE open_api_keys ADD CONSTRAINT retired_open_keys CHECK (false);

-- Retain attribution even after an account or a knowledge base is removed.
ALTER TABLE resource_events ADD COLUMN actor_id uuid, ADD COLUMN token_id uuid,
    ADD COLUMN token_operation text;
CREATE INDEX resource_events_by_token ON resource_events(token_id,occurred_at DESC) WHERE token_id IS NOT NULL;
