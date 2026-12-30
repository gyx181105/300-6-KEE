CREATE TABLE mwm_connectors (
    org_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    origin TEXT NOT NULL,
    revision UUID NOT NULL DEFAULT gen_random_uuid()
);
