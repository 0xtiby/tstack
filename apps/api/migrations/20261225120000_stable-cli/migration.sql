-- Create the replacement before moving foreign keys: deleting the old client cascades.
INSERT INTO oauth_client (id, client_id, name, disabled, application_type, token_endpoint_auth_method, redirect_uris, grant_types, scopes)
SELECT 'cli', 'cli', 'CLI', disabled, application_type, token_endpoint_auth_method, redirect_uris, grant_types, scopes
FROM oauth_client WHERE client_id = 'tstack-cli';
--> statement-breakpoint
UPDATE oauth_client_resource SET client_id = 'cli' WHERE client_id = 'tstack-cli';
--> statement-breakpoint
UPDATE oauth_consent SET client_id = 'cli' WHERE client_id = 'tstack-cli';
--> statement-breakpoint
UPDATE oauth_refresh_token SET client_id = 'cli' WHERE client_id = 'tstack-cli';
--> statement-breakpoint
UPDATE oauth_access_token SET client_id = 'cli' WHERE client_id = 'tstack-cli';
--> statement-breakpoint
UPDATE device_code SET client_id = 'cli', oauth_client_id = 'cli' WHERE oauth_client_id = 'tstack-cli';
--> statement-breakpoint
DELETE FROM oauth_client WHERE client_id = 'tstack-cli';
--> statement-breakpoint
DROP TRIGGER cli_approval;
--> statement-breakpoint
CREATE TRIGGER cli_approval AFTER UPDATE OF status ON device_code
WHEN OLD.status = 'pending' AND NEW.status = 'approved' AND NEW.oauth_client_id = 'cli'
BEGIN
  INSERT INTO oauth_consent (id, client_id, user_id, resources, scopes, created_at, updated_at)
  VALUES ('cli:' || NEW.user_id, NEW.oauth_client_id, NEW.user_id, NEW.resources, '["read","offline_access"]', unixepoch()*1000, unixepoch()*1000)
  ON CONFLICT(id) DO UPDATE SET resources=excluded.resources, scopes=excluded.scopes, updated_at=excluded.updated_at;
END;
