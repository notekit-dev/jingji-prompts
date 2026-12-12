/** Lightweight EN/ZH dictionary helper shared across landing and prompts. */

export const SUPPORTED_LOCALES = Object.freeze([
  Object.freeze({ code: "en", nativeLabel: "English" }),
  Object.freeze({ code: "zh", nativeLabel: "简体中文" }),
]);

export function normalizeLocale(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s.startsWith("zh")) return "zh";
  return "en";
}

export function getLocaleNativeLabel(raw) {
  const code = normalizeLocale(raw);
  return SUPPORTED_LOCALES.find((item) => item.code === code)?.nativeLabel || "English";
}

/**
 * Compute crisp 1-2 character circular avatar initials for both CJK and Latin names.
 * - CJK / non-Latin: first grapheme (e.g. "张伟" -> "张")
 * - Multi-word Latin: first 2 letters of first word if short (e.g. "le yang" -> "le")
 *   or initials of first two words (e.g. "Studio Pro" -> "SP")
 * - Single-word Latin: first 2 alphanumeric chars (e.g. "admin" -> "AD")
 */
export function getAvatarInitials(userOrName) {
  const raw =
    typeof userOrName === "string"
      ? userOrName
      : userOrName?.nickname || userOrName?.username || userOrName?.email || "";
  const trimmed = String(raw).trim();
  if (!trimmed) return "U";

  const firstChar = Array.from(trimmed)[0] || "U";
  if (/[^\x00-\x7F]/.test(firstChar)) {
    return firstChar;
  }

  const base = trimmed.includes("@") ? trimmed.split("@")[0] : trimmed;
  const words = base
    .split(/[\s._-]+/)
    .map((w) => w.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);

  if (words.length >= 2) {
    if (words[0].length <= 2) return words[0].slice(0, 2);
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  const single = words[0] || base.replace(/[^A-Za-z0-9]/g, "");
  if (!single) return "U";
  if (single.length === 1) return single.toUpperCase();
  return single.slice(0, 2).toUpperCase();
}

export function createTranslator(dictionaries, initialLocale = "en") {
  let locale = normalizeLocale(initialLocale);
  return {
    getLocale() {
      return locale;
    },
    setLocale(next) {
      locale = normalizeLocale(next);
      return locale;
    },
    t(key, params = {}) {
      const table = dictionaries[locale] || dictionaries.en || {};
      const fallback = dictionaries.en || {};
      const template = table[key] ?? fallback[key] ?? key;
      return String(template).replace(/\{(\w+)\}/g, (_m, k) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
    },
  };
}
