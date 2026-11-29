// Runs in the head before paint. Keep this independent of React and SSR state.
(() => {
  const key = 'ui-mode';
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const read = () => {
    try {
      const value = localStorage.getItem(key);
      return value === 'light' || value === 'dark' ? value : 'system';
    } catch {
      return 'system';
    }
  };
  let preference = read();
  const apply = () => {
    const root = document.documentElement;
    const mode =
      preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
    root.dataset.mode = mode;
    root.dataset.themePreference = preference;
    root.style.colorScheme = mode;
    document.querySelectorAll('select[data-theme-select]').forEach((select) => {
      select.value = preference;
    });
    window.dispatchEvent(new Event('themechange'));
  };
  document.addEventListener(
    'change',
    (event) => {
      const select = event.target;
      if (
        !(select instanceof HTMLSelectElement) ||
        !select.matches('[data-theme-select]')
      )
        return;
      if (!['light', 'dark', 'system'].includes(select.value)) return;
      preference = select.value;
      try {
        if (preference === 'system') localStorage.removeItem(key);
        else localStorage.setItem(key, preference);
      } catch {
        // Keep the choice in memory when persistence is denied.
      }
      apply();
    },
    true,
  );
  media.addEventListener('change', () => {
    if (preference === 'system') apply();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) {
      preference = read();
      apply();
    }
  });
  document.addEventListener('DOMContentLoaded', apply, { once: true });
  apply();
})();
