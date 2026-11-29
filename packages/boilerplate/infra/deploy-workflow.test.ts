import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('passes stage-scoped server secrets and separate public build inputs only to Alchemy apply', () => {
  const workflow = readFileSync(
    new URL('../.github/workflows/deploy.yml', import.meta.url),
    'utf8',
  );
  const parsed = JSON.parse(
    execFileSync(
      'bun',
      [
        '--eval',
        'console.log(JSON.stringify(Bun.YAML.parse(await Bun.stdin.text())))',
      ],
      { input: workflow, encoding: 'utf8' },
    ),
  ) as {
    jobs: {
      deploy: {
        env?: Record<string, string>;
        steps: Array<{ run?: string; env?: Record<string, string> }>;
      };
    };
  };
  const deploy = parsed.jobs.deploy;
  const apply = deploy.steps.find((step) =>
    step.run?.includes('alchemy deploy'),
  );
  expect(apply).toBeDefined();
  for (const [key, secret] of Object.entries({
    CLOUDFLARE_API_TOKEN: 'CLOUDFLARE_API_TOKEN',
    POLAR_ACCESS_TOKEN: 'POLAR_ACCESS_TOKEN',
    POLAR_WEBHOOK_SECRET: 'POLAR_WEBHOOK_SECRET',
    TURNSTILE_SECRET_KEY: 'TURNSTILE_SECRET_KEY',
    // GitHub disallows user-defined secret names starting with GITHUB_.
    GITHUB_CLIENT_ID: 'OAUTH_GITHUB_CLIENT_ID',
    GITHUB_CLIENT_SECRET: 'OAUTH_GITHUB_CLIENT_SECRET',
    TWITTER_CLIENT_ID: 'OAUTH_TWITTER_CLIENT_ID',
    TWITTER_CLIENT_SECRET: 'OAUTH_TWITTER_CLIENT_SECRET',
  })) {
    expect(apply?.env?.[key]).toBe(`\${{ secrets.${secret} }}`);
  }
  for (const key of [
    'VITE_AUTH_GITHUB',
    'VITE_AUTH_TWITTER',
    'VITE_WALLETCONNECT_PROJECT_ID',
  ]) {
    expect(apply?.env?.[key]).toBe(`\${{ vars.${key} }}`);
  }
  // Install and offline checks must not receive deployment credentials.
  for (const env of [
    deploy.env,
    ...deploy.steps.filter((step) => step !== apply).map((step) => step.env),
  ]) {
    for (const value of Object.values(env ?? {}))
      expect(value).not.toContain('secrets.');
  }
  // Deployed auth retains its native state-backed secret, never a CI input.
  for (const env of [deploy.env, ...deploy.steps.map((step) => step.env)])
    expect(env ?? {}).not.toHaveProperty('BETTER_AUTH_SECRET');
});
