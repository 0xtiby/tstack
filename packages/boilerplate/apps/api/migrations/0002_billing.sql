-- Commercial references intentionally have no cascading auth-user foreign key.
-- No provider payloads, email addresses or payment details are retained here.
CREATE TABLE billing_subscriptions (
  environment TEXT NOT NULL,
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  modified_at TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  PRIMARY KEY (environment, id)
);
CREATE INDEX billing_subscriptions_user ON billing_subscriptions(environment, user_id);
