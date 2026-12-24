INSERT INTO oauth_client (id, client_id, name, application_type, token_endpoint_auth_method, redirect_uris, grant_types, scopes)
VALUES ('tstack-cli', 'tstack-cli', 'TStack CLI', 'native', 'none', '[]', '["urn:ietf:params:oauth:grant-type:device_code","refresh_token"]', '["read","offline_access"]');
--> statement-breakpoint
-- Device approval does not create an OAuth consent. Record it atomically before polling can redeem the code.
CREATE TRIGGER cli_approval AFTER UPDATE OF status ON device_code
WHEN OLD.status = 'pending' AND NEW.status = 'approved' AND NEW.oauth_client_id = 'tstack-cli'
BEGIN
  INSERT INTO oauth_consent (id, client_id, user_id, resources, scopes, created_at, updated_at)
  VALUES ('cli:' || NEW.user_id, NEW.oauth_client_id, NEW.user_id, NEW.resources, '["read","offline_access"]', unixepoch()*1000, unixepoch()*1000)
  ON CONFLICT(id) DO UPDATE SET resources=excluded.resources, scopes=excluded.scopes, updated_at=excluded.updated_at;
END;
