import { useSyncExternalStore } from 'react';
import { messages } from '../i18n';

function subscribe(callback: () => void) {
  window.addEventListener('themechange', callback);
  return () => window.removeEventListener('themechange', callback);
}

export function useThemeMode() {
  return useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light'),
    () => 'light',
  );
}

export function ThemeSelect() {
  const preference = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.themePreference ?? 'system',
    () => 'system',
  );
  return (
    <label className="theme-select">
      <span>{messages.theme.label}</span>
      <select
        aria-label={messages.theme.label}
        data-theme-select
        value={preference}
        onChange={() => {}}
      >
        <option value="system">{messages.theme.system}</option>
        <option value="light">{messages.theme.light}</option>
        <option value="dark">{messages.theme.dark}</option>
      </select>
    </label>
  );
}
