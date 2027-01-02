-- Better Auth resolves a social identity by provider and subject, not user ID.
CREATE UNIQUE INDEX account_social_identity ON account (provider_id, account_id)
WHERE provider_id IN ('apple', 'google');
