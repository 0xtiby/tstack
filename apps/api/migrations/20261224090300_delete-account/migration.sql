-- These Better Auth records have no user foreign key. Remove them with the user row.
CREATE TRIGGER purge_account AFTER DELETE ON user
BEGIN
  DELETE FROM device_code WHERE user_id = OLD.id;
  DELETE FROM verification
  WHERE identifier IN ('sign-in-otp-' || OLD.email, 'forget-password-otp-' || OLD.email, 'email-verification-otp-' || OLD.email)
     OR instr(identifier, 'change-email-otp-' || OLD.id || ':') = 1
     OR (identifier GLOB 'delete-account-*' AND value = OLD.id)
     OR CASE WHEN json_valid(value) THEN json_extract(value, '$.userId') = OLD.id END;
END;
