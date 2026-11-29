import { messages } from '../i18n';

export function readApiUrl(value: string | undefined): string {
  if (!value?.trim()) {
    throw new Error(messages.configuration.missing);
  }
  const url = new URL(value.trim());
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error(messages.configuration.origin);
  }
  if (
    !__DEV__ &&
    (url.protocol !== 'https:' ||
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  ) {
    throw new Error(messages.configuration.release);
  }
  return url.origin;
}

export function getApiUrl(): string {
  return readApiUrl(process.env.EXPO_PUBLIC_API_URL);
}
