-- Provision inside the user write: D1 cannot run interactive transactions.
CREATE TRIGGER personal_organization_on_verification
AFTER UPDATE OF email_verified ON user
WHEN NEW.email_verified = 1 AND OLD.email_verified = 0
AND NOT EXISTS (SELECT 1 FROM identity_provision WHERE user_id = NEW.id)
BEGIN
  INSERT INTO identity_provision(user_id) VALUES (NEW.id);
  INSERT INTO organization(id, name, slug, created_at)
  VALUES ('personal:' || NEW.id, NEW.name, 'personal-' || NEW.id, NEW.updated_at);
  INSERT INTO member(id, user_id, organization_id, role, created_at)
  VALUES ('personal:' || NEW.id, NEW.id, 'personal:' || NEW.id, 'owner', NEW.updated_at);
END;
--> statement-breakpoint
CREATE TRIGGER personal_organization_on_verified_registration
AFTER INSERT ON user
WHEN NEW.email_verified = 1
BEGIN
  INSERT INTO identity_provision(user_id) VALUES (NEW.id);
  INSERT INTO organization(id, name, slug, created_at)
  VALUES ('personal:' || NEW.id, NEW.name, 'personal-' || NEW.id, NEW.created_at);
  INSERT INTO member(id, user_id, organization_id, role, created_at)
  VALUES ('personal:' || NEW.id, NEW.id, 'personal:' || NEW.id, 'owner', NEW.created_at);
END;
