/**
 * Shared Light / Dark theme controller for landing (/) and studio (/prompts/).
 * Persists user preference in localStorage ("cp.theme"), updates `data-theme`,
 * `color-scheme`, and `<meta name="theme-color">`, and syncs across browser tabs.
 */

export const STORAGE_THEME_KEY = "jj.theme";
export const SUPPORTED_THEMES = Object.freeze(["light", "dark"]);

export function normalizeTheme(raw) {
  return String(raw || "").trim().toLowerCase() === "dark" ? "dark" : "light";
}

export function detectInitialTheme({ storage = typeof localStorage !== "undefined" ? localStorage : null } = {}) {
  try {
    const saved = storage?.getItem?.(STORAGE_THEME_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // ignore storage access restrictions
  }
  return "light";
}

export function applyThemeToDocument(theme, doc = typeof document !== "undefined" ? document : null) {
  const normalized = normalizeTheme(theme);
  if (!doc?.documentElement) return normalized;
  doc.documentElement.dataset.theme = normalized;
  doc.documentElement.style.colorScheme = normalized;
  const meta = doc.querySelector?.('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", normalized === "dark" ? "#0a0a0a" : "#ffffff");
  }
  return normalized;
}

export function createThemeController({ onChange, storage, doc } = {}) {
  const resolvedStorage = storage !== undefined ? storage : typeof localStorage !== "undefined" ? localStorage : null;
  const resolvedDoc = doc !== undefined ? doc : typeof document !== "undefined" ? document : null;
  let theme = applyThemeToDocument(detectInitialTheme({ storage: resolvedStorage }), resolvedDoc);

  function setTheme(next, { persist = true } = {}) {
    const normalized = normalizeTheme(next);
    const changed = normalized !== theme;
    theme = applyThemeToDocument(normalized, resolvedDoc);
    if (persist) {
      try {
        resolvedStorage?.setItem?.(STORAGE_THEME_KEY, theme);
      } catch {
        // ignore storage errors
      }
    }
    if (changed) onChange?.(theme);
    return theme;
  }

  function toggleTheme() {
    return setTheme(theme === "dark" ? "light" : "dark");
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("storage", (ev) => {
      if (ev.key === STORAGE_THEME_KEY && (ev.newValue === "light" || ev.newValue === "dark")) {
        setTheme(ev.newValue, { persist: false });
      }
    });
  }

  return {
    getTheme() {
      return theme;
    },
    setTheme,
    toggleTheme,
  };
}
