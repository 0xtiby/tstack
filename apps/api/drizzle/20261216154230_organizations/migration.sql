ALTER TABLE `organization` ADD `owner_user_id` text REFERENCES user(id);--> statement-breakpoint
ALTER TABLE `session` ADD `active_organization_id` text;--> statement-breakpoint
-- D1 batches are transactional. Drop the old provisioning triggers before the
-- member rebuild, then install their owner-aware replacements below.
DROP TRIGGER personal_organization_on_verification;--> statement-breakpoint
DROP TRIGGER personal_organization_on_verified_registration;--> statement-breakpoint
CREATE TABLE `__new_member` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`organization_id` text NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `member_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT `member_organization_id_organization_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON DELETE CASCADE,
	CONSTRAINT "member_role" CHECK("role" IN ('owner', 'admin', 'member'))
);
--> statement-breakpoint
INSERT INTO `__new_member`(`id`, `user_id`, `organization_id`, `role`, `created_at`) SELECT `id`, `user_id`, `organization_id`, `role`, `created_at` FROM `member`;--> statement-breakpoint
DROP TABLE `member`;--> statement-breakpoint
ALTER TABLE `__new_member` RENAME TO `member`;--> statement-breakpoint
CREATE UNIQUE INDEX `member_identity` ON `member` (`organization_id`,`user_id`);--> statement-breakpoint
UPDATE organization SET owner_user_id = (
  SELECT user_id FROM member WHERE organization_id = organization.id AND role = 'owner'
);--> statement-breakpoint
CREATE TRIGGER organization_requires_owner_insert BEFORE INSERT ON organization
WHEN NEW.owner_user_id IS NULL
BEGIN SELECT RAISE(ABORT, 'organization_requires_owner'); END;--> statement-breakpoint
CREATE TRIGGER organization_requires_owner_update BEFORE UPDATE OF owner_user_id ON organization
WHEN NEW.owner_user_id IS NULL
BEGIN SELECT RAISE(ABORT, 'organization_requires_owner'); END;--> statement-breakpoint
CREATE TRIGGER organization_owner_on_create AFTER INSERT ON organization
BEGIN
  INSERT INTO member(id, user_id, organization_id, role, created_at)
  VALUES ('owner:' || NEW.id, NEW.owner_user_id, NEW.id, 'owner', NEW.created_at);
END;--> statement-breakpoint
CREATE TRIGGER personal_organization_on_verification
AFTER UPDATE OF email_verified ON user
WHEN NEW.email_verified = 1 AND OLD.email_verified = 0
AND NOT EXISTS (SELECT 1 FROM identity_provision WHERE user_id = NEW.id)
BEGIN
  INSERT INTO identity_provision(user_id) VALUES (NEW.id);
  INSERT INTO organization(id, name, slug, created_at, owner_user_id)
  VALUES ('personal:' || NEW.id, NEW.name, 'personal-' || NEW.id, NEW.updated_at, NEW.id);
END;--> statement-breakpoint
CREATE TRIGGER personal_organization_on_verified_registration AFTER INSERT ON user
WHEN NEW.email_verified = 1
BEGIN
  INSERT INTO identity_provision(user_id) VALUES (NEW.id);
  INSERT INTO organization(id, name, slug, created_at, owner_user_id)
  VALUES ('personal:' || NEW.id, NEW.name, 'personal-' || NEW.id, NEW.created_at, NEW.id);
END;
