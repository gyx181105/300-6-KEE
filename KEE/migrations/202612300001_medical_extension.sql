-- Medical extension. No changes to generic documents, facts or search indexes.
CREATE TABLE kee_medical_spaces (
    kb_id uuid PRIMARY KEY REFERENCES knowledge_bases(id) ON DELETE CASCADE,
    enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE kee_medical_units (
    id uuid PRIMARY KEY,
    kb_id uuid NOT NULL REFERENCES kee_medical_spaces(kb_id) ON DELETE CASCADE,
    document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    source_hash text NOT NULL,
    author uuid NOT NULL,
    reviewer uuid,
    state text NOT NULL DEFAULT 'pending'
        CHECK (state IN ('pending','reviewed','published','rejected','withdrawn')),
    body jsonb NOT NULL,
    starts date NOT NULL,
    ends date CHECK (ends >= starts),
    history jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX kee_medical_queue ON kee_medical_units(kb_id,state,updated_at DESC);
CREATE INDEX kee_medical_doc ON kee_medical_units(document_id);
CREATE VIEW kee_medical_current AS
    SELECT u.*, d.filename
    FROM kee_medical_units u
    JOIN kee_medical_spaces s ON s.kb_id=u.kb_id AND s.enabled
    JOIN documents d ON d.id=u.document_id AND d.kb_id=u.kb_id
    WHERE u.state='published' AND d.deleted_at IS NULL AND d.purged_at IS NULL
      AND d.sha256=u.source_hash AND d.status='ready'
      AND u.starts<=CURRENT_DATE AND (u.ends IS NULL OR u.ends>=CURRENT_DATE);
