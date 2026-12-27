-- Read-only application credentials. Never accepted by session or PAT routes.
CREATE TABLE open_api_keys (
    id uuid PRIMARY KEY,
    kb_id uuid NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name text NOT NULL,
    prefix text NOT NULL,
    digest bytea NOT NULL UNIQUE,
    scopes text[] NOT NULL CHECK (cardinality(scopes)>0 AND scopes <@ ARRAY['search','context','ask']),
    monthly_limit bigint CHECK (monthly_limit > 0),
    usage_month date NOT NULL DEFAULT date_trunc('month', now() AT TIME ZONE 'Asia/Shanghai')::date,
    calls bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    last_used_at timestamptz,
    rotated_at timestamptz,
    revoked_at timestamptz
);
CREATE INDEX open_keys_by_owner ON open_api_keys(user_id,kb_id,created_at DESC);
