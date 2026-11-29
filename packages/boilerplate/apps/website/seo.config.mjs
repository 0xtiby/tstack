// Build-only values: Alchemy supplies these from the selected deployment topology.
const stage = process.env.DEPLOY_STAGE || undefined;
const configuredUrl = process.env.SITE_URL || undefined;

if (stage && !['production', 'staging', 'preview'].includes(stage)) {
  throw new Error('DEPLOY_STAGE must be production, staging or preview.');
}

let site;
if (configuredUrl) {
  let url;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new Error('SITE_URL must be a public HTTPS origin.');
  }
  const hostname = url.hostname;
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    !hostname.includes('.') ||
    hostname.endsWith('.') ||
    hostname
      .split('.')
      .some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    hostname.includes(':') ||
    /^\d+(\.\d+){3}$/.test(hostname) ||
    /(^|\.)(localhost|local|internal|example|invalid|test)$/.test(hostname) ||
    /(^|\.)home\.arpa$/.test(hostname) ||
    /(^|\.)example\.(com|net|org)$/.test(hostname)
  ) {
    throw new Error(
      'SITE_URL must be a public HTTPS origin, not a local or example domain.',
    );
  }
  site = url.origin;
}

if (stage === 'production' && !site) {
  throw new Error(
    'Production requires SITE_URL from the configured public website domain.',
  );
}

export const seo = { site, indexable: stage === 'production' && Boolean(site) };
