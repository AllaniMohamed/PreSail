-- Creation of credits job trigger

CREATE OR REPLACE FUNCTION notify_reset_job() RETURNS trigger AS $$
BEGIN
  PERFORM pg_notify('reset_jobs', NEW.id::text);
RETURN NEW;
END;
$$ LANGUAGE plpgsql;;

DROP TRIGGER IF EXISTS reset_job_insert ON credits_reset_jobs;;

CREATE TRIGGER reset_job_insert
    AFTER INSERT ON credits_reset_jobs
    FOR EACH ROW EXECUTE FUNCTION notify_reset_job();;

DROP TRIGGER IF EXISTS reset_job_update ON credits_reset_jobs;;

CREATE TRIGGER reset_job_update
    AFTER UPDATE ON credits_reset_jobs
    FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION notify_reset_job();;

-- no duplication of jobs under race

DROP INDEX IF EXISTS ux_pending_reset_per_user;;

CREATE UNIQUE INDEX ux_pending_reset_per_user
    ON credits_reset_jobs (github_id)
    WHERE status = 'PENDING';;