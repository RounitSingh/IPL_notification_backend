-- Change capture: every write to a watched table lands one team_changes (outbox) row
-- in the same transaction, then wakes the listener with only the outbox id.
-- NOTIFY is delivered on commit, so rolled-back writes produce nothing.
CREATE OR REPLACE FUNCTION log_change() RETURNS trigger AS $$
DECLARE
  r jsonb;
  change_id bigint;
BEGIN
  IF TG_OP = 'DELETE' THEN
    r := to_jsonb(OLD);
  ELSE
    r := to_jsonb(NEW);
  END IF;

  INSERT INTO team_changes (entity, entity_id, team_id, operation, old_row, new_row)
  VALUES (
    TG_TABLE_NAME,
    (r->>'id')::uuid,
    -- players/news/videos: team_id; matches: home_team_id (notifier also reads away_team_id); teams: id
    COALESCE(r->>'team_id', r->>'home_team_id', r->>'id')::uuid,
    lower(TG_OP),
    CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
    CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END
  )
  RETURNING id INTO change_id;

  PERFORM pg_notify('team_changes', change_id::text);
  RETURN NULL;
END
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS teams_change ON teams;
--> statement-breakpoint
CREATE TRIGGER teams_change AFTER INSERT OR UPDATE OR DELETE ON teams FOR EACH ROW EXECUTE FUNCTION log_change();
--> statement-breakpoint
DROP TRIGGER IF EXISTS players_change ON players;
--> statement-breakpoint
CREATE TRIGGER players_change AFTER INSERT OR UPDATE OR DELETE ON players FOR EACH ROW EXECUTE FUNCTION log_change();
--> statement-breakpoint
DROP TRIGGER IF EXISTS news_change ON news;
--> statement-breakpoint
CREATE TRIGGER news_change AFTER INSERT OR UPDATE OR DELETE ON news FOR EACH ROW EXECUTE FUNCTION log_change();
--> statement-breakpoint
DROP TRIGGER IF EXISTS videos_change ON videos;
--> statement-breakpoint
CREATE TRIGGER videos_change AFTER INSERT OR UPDATE OR DELETE ON videos FOR EACH ROW EXECUTE FUNCTION log_change();
--> statement-breakpoint
DROP TRIGGER IF EXISTS matches_change ON matches;
--> statement-breakpoint
CREATE TRIGGER matches_change AFTER INSERT OR UPDATE OR DELETE ON matches FOR EACH ROW EXECUTE FUNCTION log_change();
