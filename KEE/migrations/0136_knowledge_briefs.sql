-- AI output is display metadata only. Never index it as original evidence.
CREATE TABLE document_briefs (
    document_id uuid PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
    kb_id uuid NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
    run uuid NOT NULL UNIQUE,
    state text NOT NULL CHECK (state IN ('queued','ready','failed')),
    result jsonb,
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX document_briefs_by_kb ON document_briefs(kb_id, state);

CREATE TABLE knowledge_briefs (
    kb_id uuid PRIMARY KEY REFERENCES knowledge_bases(id) ON DELETE CASCADE,
    runs uuid[] NOT NULL,
    result jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- A replacement, reparse, trash or purge invalidates the source and any digest
-- that quotes it, including an outstanding generation (its run disappears).
CREATE FUNCTION invalidate_document_brief() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE old_run uuid;
BEGIN
    DELETE FROM document_briefs WHERE document_id = OLD.id RETURNING run INTO old_run;
    IF old_run IS NOT NULL THEN
        DELETE FROM knowledge_briefs WHERE kb_id = OLD.kb_id AND old_run = ANY(runs);
    END IF;
    RETURN OLD;
END $$;
CREATE TRIGGER invalidate_brief_change AFTER UPDATE OF status, sha256, deleted_at, purged_at, kb_id ON documents
FOR EACH ROW WHEN (NEW.status <> 'ready' OR OLD.sha256 IS DISTINCT FROM NEW.sha256
    OR NEW.deleted_at IS NOT NULL OR NEW.purged_at IS NOT NULL OR NEW.kb_id <> OLD.kb_id)
EXECUTE FUNCTION invalidate_document_brief();
CREATE TRIGGER invalidate_brief_delete BEFORE DELETE ON documents
FOR EACH ROW EXECUTE FUNCTION invalidate_document_brief();
