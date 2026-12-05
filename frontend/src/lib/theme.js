const THEME_KEY = 'gramin_theme';

export function getSavedTheme() {
  if (typeof window === 'undefined') return 'light';
  const saved = localStorage.getItem(THEME_KEY);
  return saved === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme) {
  const mode = theme === 'dark' ? 'dark' : 'light';
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (mode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', mode === 'dark' ? '#0c0a09' : '#047857');
    }
  }
  if (typeof window !== 'undefined') {
    localStorage.setItem(THEME_KEY, mode);
  }
  return mode;
}

export function initTheme() {
  return applyTheme(getSavedTheme());
}
