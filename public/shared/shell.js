/**
 * Shared accessible popover controller for the unified top navbar
 * (language selector popover + user avatar dropdown popover).
 * Uses keyed DOM reconciliation so language buttons preserve identity and scroll stays intact.
 */

import { reconcileKeyedChildren } from "./continuity.js";
import { SUPPORTED_LOCALES } from "./i18n.js";

const CHECK_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;

export function initShellPopovers({
  langWrap,
  langBtn,
  langPopover,
  userWrap,
  userBtn,
  userPopover,
  getLocale,
  onSelectLocale,
}) {
  function setOpen(btn, popover, open) {
    if (!popover || !btn) return;
    popover.hidden = !open;
    btn.setAttribute("aria-expanded", String(Boolean(open)));
  }

  function closeAll() {
    setOpen(langBtn, langPopover, false);
    setOpen(userBtn, userPopover, false);
  }

  function syncLangMenu() {
    if (!langPopover) return;
    const current = getLocale();
    const syncRow = (btn, item) => {
      const active = item.code === current;
      btn.setAttribute("aria-checked", String(active));
      btn.firstElementChild.textContent = item.nativeLabel;
    };
    reconcileKeyedChildren(langPopover, SUPPORTED_LOCALES, {
      getKey: (item) => item.code,
      createNode: (item) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "lang-option";
        btn.setAttribute("role", "menuitemradio");
        btn.dataset.locale = item.code;

        const label = document.createElement("span");
        const check = document.createElement("span");
        check.className = "lang-option-check";
        check.innerHTML = CHECK_SVG;

        btn.append(label, check);
        btn.addEventListener("click", () => {
          closeAll();
          onSelectLocale(item.code);
        });
        syncRow(btn, item);
        return btn;
      },
      updateNode: syncRow,
    });
  }

  langBtn?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const nextOpen = Boolean(langPopover?.hidden);
    closeAll();
    if (nextOpen) {
      syncLangMenu();
      setOpen(langBtn, langPopover, true);
    }
  });

  userBtn?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const nextOpen = Boolean(userPopover?.hidden);
    closeAll();
    if (nextOpen) {
      setOpen(userBtn, userPopover, true);
    }
  });

  document.addEventListener("click", (ev) => {
    const target = ev.target;
    if (langPopover && !langPopover.hidden && langWrap && !langWrap.contains(target)) {
      setOpen(langBtn, langPopover, false);
    }
    if (userPopover && !userPopover.hidden && userWrap && !userWrap.contains(target)) {
      setOpen(userBtn, userPopover, false);
    }
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      closeAll();
    }
  });

  syncLangMenu();

  return {
    syncLangMenu,
    closeAll,
    openLangMenu() {
      closeAll();
      syncLangMenu();
      setOpen(langBtn, langPopover, true);
    },
  };
}
