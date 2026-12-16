CREATE TRIGGER member_owner_insert BEFORE INSERT ON member
WHEN (NEW.role = 'owner') != (NEW.user_id = (SELECT owner_user_id FROM organization WHERE id = NEW.organization_id))
OR EXISTS (
  SELECT 1 FROM member m JOIN organization o ON o.id = m.organization_id
  WHERE m.id = NEW.id AND m.user_id = o.owner_user_id
  AND (NEW.user_id != m.user_id OR NEW.organization_id != m.organization_id OR NEW.role != 'owner')
)
BEGIN SELECT RAISE(ABORT, 'canonical_owner_required'); END;
--> statement-breakpoint
CREATE TRIGGER member_owner_update BEFORE UPDATE ON member
WHEN (
  OLD.user_id = (SELECT owner_user_id FROM organization WHERE id = OLD.organization_id)
  AND (NEW.user_id != OLD.user_id OR NEW.organization_id != OLD.organization_id OR NEW.role != 'owner')
) OR (NEW.role = 'owner') != (NEW.user_id = (SELECT owner_user_id FROM organization WHERE id = NEW.organization_id))
OR EXISTS (
  SELECT 1 FROM member m JOIN organization o ON o.id = m.organization_id
  WHERE m.id = NEW.id AND m.user_id = o.owner_user_id
  AND (NEW.user_id != m.user_id OR NEW.organization_id != m.organization_id OR NEW.role != 'owner')
)
BEGIN SELECT RAISE(ABORT, 'canonical_owner_required'); END;
--> statement-breakpoint
CREATE TRIGGER member_owner_delete BEFORE DELETE ON member
WHEN OLD.user_id = (SELECT owner_user_id FROM organization WHERE id = OLD.organization_id)
BEGIN SELECT RAISE(ABORT, 'canonical_owner_required'); END;
--> statement-breakpoint
CREATE TRIGGER organization_owner_must_be_member BEFORE UPDATE OF owner_user_id ON organization
WHEN NOT EXISTS (SELECT 1 FROM member WHERE organization_id = OLD.id AND user_id = NEW.owner_user_id)
BEGIN SELECT RAISE(ABORT, 'owner_must_be_member'); END;
--> statement-breakpoint
CREATE TRIGGER organization_owner_transfer AFTER UPDATE OF owner_user_id ON organization
WHEN NEW.owner_user_id != OLD.owner_user_id
BEGIN
  UPDATE member SET role = 'admin' WHERE organization_id = NEW.id AND user_id = OLD.owner_user_id;
  UPDATE member SET role = 'owner' WHERE organization_id = NEW.id AND user_id = NEW.owner_user_id;
END;
