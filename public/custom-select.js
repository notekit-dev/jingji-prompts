// Progressive custom dropdown trigger + popover for all <select> elements across Prompt Studio
// (including inside <dialog> modals and dynamically mounted controls).
// Uses a lightweight `<button class="ui-select-trigger">` face while keeping the underlying `<select>`
// in the DOM with full `.value`, `.options`, `.hidden`, `.disabled`, and `change` event compatibility,
// eliminating Chromium's duplicate native triangle indicator across every browser and WebView.

let activeSelect = null;
let highlightedIdx = -1;
let optionButtons = [];
let popoverEl = null;
let ignoreScrollUntil = 0;

const triggerBySelect = new WeakMap();
const selectByTrigger = new WeakMap();
const observerBySelect = new WeakMap();

const VALUE_DESC = typeof HTMLSelectElement !== "undefined" ? Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value") : null;
const INDEX_DESC = typeof HTMLSelectElement !== "undefined" ? Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "selectedIndex") : null;
const HIDDEN_DESC = typeof HTMLElement !== "undefined" ? Object.getOwnPropertyDescriptor(HTMLElement.prototype, "hidden") : null;

const CHECK_SVG =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5 6.6 11.6 12.6 4.8"/></svg>';

function getAnchorEl(select) {
  return triggerBySelect.get(select) || select;
}

function syncOpenPopoverSelection(select) {
  if (!select || activeSelect !== select || !optionButtons.length) return;
  const isMulti = select.dataset.multiMode === "1";
  let checkedCount = 0;
  for (const btn of optionButtons) {
    const idx = Number(btn.dataset.optIndex);
    const opt = select.options[idx];
    const isSelected = isMulti ? opt?.dataset.checked === "1" : idx === select.selectedIndex;
    if (isSelected) checkedCount += 1;
    btn.classList.toggle("is-selected", Boolean(isSelected));
    btn.setAttribute("aria-selected", String(Boolean(isSelected)));
  }
  if (isMulti && popoverEl) {
    const countEl = popoverEl.querySelector(".ui-select-multi-count");
    if (countEl) {
      const isZh = (document.documentElement.lang || "zh").startsWith("zh");
      countEl.textContent = isZh ? `多选叠加 · 已选 ${checkedCount} 项` : `Multi-select · ${checkedCount} selected`;
    }
  }
}

function syncTrigger(select) {
  const trigger = triggerBySelect.get(select);
  if (!trigger) return;

  const baseClasses = [...select.classList].filter((c) => c !== "ui-select-native");
  if (!baseClasses.includes("ui-select-trigger")) baseClasses.push("ui-select-trigger");
  const nextClass = baseClasses.join(" ");
  if (trigger.className !== nextClass) trigger.className = nextClass;

  const isMultiMode = select.dataset.multiMode === "1";
  const multiLabel = String(select.dataset.multiLabel || "").trim();
  const multiCount = Number(select.dataset.multiCount || 0);
  trigger.classList.toggle("is-multi-select", isMultiMode);
  trigger.classList.toggle("has-multi-selection", isMultiMode && multiCount > 0);

  trigger.hidden = select.hidden;
  trigger.disabled = select.disabled;

  const ariaLabel = select.getAttribute("aria-label");
  if (ariaLabel) trigger.setAttribute("aria-label", ariaLabel);
  else trigger.removeAttribute("aria-label");

  if (select.title) trigger.title = select.title;
  else trigger.removeAttribute("title");

  if (select.id) trigger.dataset.selectFor = select.id;

  const selectedOpt =
    (select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null) || select.options[0] || null;
  let thumbSrc = selectedOpt?.dataset.thumb || "";
  let thumbAspect = selectedOpt?.dataset.thumbAspect || "16:9";
  let atlasSrc = selectedOpt?.dataset.atlasSrc || "";
  let atlasRow = Number(selectedOpt?.dataset.atlasRow || 0);
  let atlasCol = Number(selectedOpt?.dataset.atlasCol || 0);
  let atlasCols = Math.max(2, Number(selectedOpt?.dataset.atlasCols || 6));
  let atlasRows = Math.max(2, Number(selectedOpt?.dataset.atlasRows || 6));
  let codeText = selectedOpt?.dataset.code || "";
  let labelText = selectedOpt ? selectedOpt.dataset.label || selectedOpt.textContent || "" : "";

  if (isMultiMode) {
    codeText = "";
    atlasSrc = "";
    if (multiLabel) {
      labelText = multiLabel;
      if (multiCount === 1) {
        const onlyChecked = [...select.options].find((o) => o.dataset.checked === "1");
        thumbSrc = onlyChecked?.dataset.thumb || "";
        thumbAspect = onlyChecked?.dataset.thumbAspect || "16:9";
      } else {
        thumbSrc = "";
      }
    } else {
      thumbSrc = "";
      labelText = select.dataset.multiPlaceholder || select.options[0]?.textContent || "";
    }
  }

  trigger.classList.toggle("has-rich-preview", Boolean(thumbSrc || atlasSrc || codeText));

  let thumbWrap = trigger.querySelector(":scope > .ui-select-trigger-thumb");
  if (atlasSrc) {
    if (!thumbWrap) {
      thumbWrap = document.createElement("span");
      thumbWrap.className = "ui-select-trigger-thumb";
      thumbWrap.setAttribute("aria-hidden", "true");
      trigger.prepend(thumbWrap);
    }
    thumbWrap.hidden = false;
    thumbWrap.classList.add("is-atlas");
    thumbWrap.dataset.aspect = "1:1";
    const img = thumbWrap.querySelector("img");
    if (img) img.hidden = true;
    const xPct = ((Math.max(0, Math.min(atlasCols - 1, atlasCol)) / (atlasCols - 1)) * 100).toFixed(2);
    const yPct = ((Math.max(0, Math.min(atlasRows - 1, atlasRow)) / (atlasRows - 1)) * 100).toFixed(2);
    thumbWrap.style.backgroundImage = `url("${atlasSrc}")`;
    thumbWrap.style.backgroundSize = `${atlasCols * 100}% ${atlasRows * 100}%`;
    thumbWrap.style.backgroundPosition = `${xPct}% ${yPct}%`;
  } else if (thumbSrc) {
    if (!thumbWrap) {
      thumbWrap = document.createElement("span");
      thumbWrap.className = "ui-select-trigger-thumb";
      thumbWrap.setAttribute("aria-hidden", "true");
      const img = document.createElement("img");
      img.alt = "";
      thumbWrap.append(img);
      trigger.prepend(thumbWrap);
    }
    thumbWrap.hidden = false;
    thumbWrap.classList.remove("is-atlas");
    thumbWrap.style.backgroundImage = "";
    thumbWrap.style.backgroundSize = "";
    thumbWrap.style.backgroundPosition = "";
    if (thumbWrap.dataset.aspect !== thumbAspect) thumbWrap.dataset.aspect = thumbAspect;
    let img = thumbWrap.querySelector("img");
    if (!img) {
      img = document.createElement("img");
      img.alt = "";
      thumbWrap.append(img);
    }
    img.hidden = false;
    if (img.dataset.src !== thumbSrc) {
      img.dataset.src = thumbSrc;
      img.src = thumbSrc;
    }
  } else if (thumbWrap) {
    thumbWrap.hidden = true;
    thumbWrap.classList.remove("is-atlas");
    thumbWrap.style.backgroundImage = "";
  }

  let codeEl = trigger.querySelector(":scope > .ui-select-trigger-code");
  const labelEl = trigger.querySelector(":scope > .ui-select-trigger-label");
  if (codeText) {
    if (!codeEl) {
      codeEl = document.createElement("span");
      codeEl.className = "ui-select-trigger-code";
      if (labelEl) trigger.insertBefore(codeEl, labelEl);
      else trigger.append(codeEl);
    }
    codeEl.hidden = false;
    if (codeEl.textContent !== codeText) codeEl.textContent = codeText;
  } else if (codeEl) {
    codeEl.hidden = true;
  }

  if (labelEl && labelEl.textContent !== labelText) {
    labelEl.textContent = labelText;
  }

  const showTriggerMeta = select.dataset.triggerMeta === "1" && !isMultiMode;
  const triggerMetaText = showTriggerMeta ? String(selectedOpt?.dataset.meta || "").trim() : "";
  let triggerMetaEl = trigger.querySelector(":scope > .ui-select-trigger-meta");
  if (triggerMetaText) {
    if (!triggerMetaEl) {
      triggerMetaEl = document.createElement("span");
      triggerMetaEl.className = "ui-select-trigger-meta";
      trigger.append(triggerMetaEl);
    }
    triggerMetaEl.hidden = false;
    if (triggerMetaEl.textContent !== triggerMetaText) triggerMetaEl.textContent = triggerMetaText;
  } else if (triggerMetaEl) {
    triggerMetaEl.hidden = true;
  }

  if (activeSelect === select) {
    syncOpenPopoverSelection(select);
  }
}

function enhanceSelect(select) {
  if (!(select instanceof HTMLSelectElement)) return;
  if (select.multiple || select.size > 1) return;
  if (triggerBySelect.has(select)) {
    syncTrigger(select);
    return;
  }
  if (!select.parentNode) return;

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  const labelSpan = document.createElement("span");
  labelSpan.className = "ui-select-trigger-label";
  trigger.append(labelSpan);

  select.parentNode.insertBefore(trigger, select);
  select.classList.add("ui-select-native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");

  triggerBySelect.set(select, trigger);
  selectByTrigger.set(trigger, select);

  // Hook programmatic `.value`, `.selectedIndex`, and `.hidden` writes so the trigger stays 100% synced.
  if (VALUE_DESC?.get && VALUE_DESC?.set) {
    Object.defineProperty(select, "value", {
      configurable: true,
      get() {
        return VALUE_DESC.get.call(this);
      },
      set(v) {
        VALUE_DESC.set.call(this, v);
        syncTrigger(this);
      },
    });
  }
  if (INDEX_DESC?.get && INDEX_DESC?.set) {
    Object.defineProperty(select, "selectedIndex", {
      configurable: true,
      get() {
        return INDEX_DESC.get.call(this);
      },
      set(v) {
        INDEX_DESC.set.call(this, v);
        syncTrigger(this);
      },
    });
  }
  if (HIDDEN_DESC?.get && HIDDEN_DESC?.set) {
    Object.defineProperty(select, "hidden", {
      configurable: true,
      get() {
        return HIDDEN_DESC.get.call(this);
      },
      set(v) {
        HIDDEN_DESC.set.call(this, v);
        syncTrigger(this);
      },
    });
  }

  select.addEventListener("change", () => syncTrigger(select));

  const obs = new MutationObserver(() => syncTrigger(select));
  obs.observe(select, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: [
      "disabled",
      "hidden",
      "class",
      "aria-label",
      "title",
      "data-thumb",
      "data-thumb-aspect",
      "data-atlas-src",
      "data-atlas-row",
      "data-atlas-col",
      "data-atlas-cols",
      "data-atlas-rows",
      "data-code",
      "data-label",
      "data-summary",
      "data-meta",
      "data-trigger-meta",
      "data-multi-mode",
      "data-multi-label",
      "data-multi-count",
      "data-multi-placeholder",
      "data-checked",
    ],
  });
  observerBySelect.set(select, obs);

  syncTrigger(select);
}

function cleanupSelect(select) {
  const trigger = triggerBySelect.get(select);
  if (trigger && trigger.isConnected) trigger.remove();
  const obs = observerBySelect.get(select);
  if (obs) obs.disconnect();
  triggerBySelect.delete(select);
  observerBySelect.delete(select);
}

function enhanceSubtree(root) {
  if (!root) return;
  if (root instanceof HTMLSelectElement) {
    enhanceSelect(root);
    return;
  }
  if (typeof root.querySelectorAll === "function") {
    for (const sel of root.querySelectorAll("select.select")) {
      enhanceSelect(sel);
    }
  }
}

function ensurePopover() {
  if (popoverEl) return popoverEl;
  popoverEl = document.createElement("div");
  popoverEl.className = "ui-select-popover";
  popoverEl.setAttribute("popover", "manual");
  popoverEl.setAttribute("role", "listbox");
  popoverEl.hidden = true;
  document.body.append(popoverEl);

  popoverEl.addEventListener("mousedown", (e) => {
    e.preventDefault();
    e.stopPropagation();
  });

  popoverEl.addEventListener("click", (e) => {
    e.stopPropagation();
    if (e.target.closest(".ui-select-multi-done")) {
      closeCustomSelect({ restoreFocus: true });
      return;
    }
    const btn = e.target.closest(".ui-select-option");
    if (!btn || btn.disabled || !activeSelect) return;
    chooseIndex(Number(btn.dataset.optIndex));
  });

  popoverEl.addEventListener("mousemove", (e) => {
    const btn = e.target.closest(".ui-select-option");
    if (!btn || btn.disabled) return;
    const idx = optionButtons.indexOf(btn);
    if (idx >= 0 && idx !== highlightedIdx) {
      setHighlighted(idx, false);
    }
  });

  return popoverEl;
}

function setHighlighted(nextIdx, scrollIntoView = true) {
  highlightedIdx = nextIdx;
  optionButtons.forEach((btn, i) => {
    const active = i === highlightedIdx;
    btn.classList.toggle("is-highlighted", active);
    if (active && scrollIntoView) {
      btn.scrollIntoView({ block: "nearest" });
    }
  });
}

function positionPopover(select) {
  if (!popoverEl) return;
  const anchor = getAnchorEl(select);
  const rect = anchor.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = 6;
  const pad = 8;
  const clampedTop = Math.max(pad, Math.min(rect.top, vh - pad));
  const clampedBottom = Math.max(pad, Math.min(rect.bottom, vh - pad));
  const spaceBelow = vh - clampedBottom - gap - pad;
  const spaceAbove = clampedTop - gap - pad;
  const hasThumbs = [...select.options].some((o) => o.dataset.thumb || o.dataset.atlasSrc);
  const desiredMax = hasThumbs ? 410 : 290;
  const flipUp = spaceBelow < 190 && spaceAbove > spaceBelow;
  const availSpace = flipUp ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(80, Math.min(desiredMax, Math.floor(Math.max(80, Math.min(availSpace, vh - pad * 2)))));

  const minW = Math.max(rect.width, hasThumbs ? 340 : 168);
  const desiredMaxW = Math.max(hasThumbs ? 460 : 440, Math.min(rect.width, 660));
  const maxW = Math.max(168, Math.min(desiredMaxW, vw - pad * 2));
  popoverEl.style.left = "0px";
  popoverEl.style.minWidth = `${Math.round(Math.min(minW, maxW))}px`;
  popoverEl.style.maxWidth = `${Math.round(maxW)}px`;
  popoverEl.style.width = "max-content";
  let contentW = popoverEl.offsetWidth;
  for (const btn of optionButtons) {
    const lbl = btn.querySelector(".ui-select-opt-label");
    if (lbl && lbl.scrollWidth > lbl.clientWidth) {
      contentW = Math.max(contentW, popoverEl.offsetWidth + (lbl.scrollWidth - lbl.clientWidth) + 8);
    }
  }
  const scrollbarExtra = popoverEl.scrollHeight > maxHeight ? 14 : 0;
  const width = Math.min(Math.max(minW, Math.ceil(contentW) + scrollbarExtra + 4), maxW);
  const preferredLeft = select.dataset.popoverAlign === "end" ? rect.right - width : rect.left;
  const left = Math.max(pad, Math.min(preferredLeft, vw - width - pad));

  popoverEl.style.width = `${Math.round(width)}px`;
  popoverEl.style.left = `${Math.round(left)}px`;
  popoverEl.style.maxHeight = `${Math.round(maxHeight)}px`;

  if (flipUp) {
    popoverEl.style.top = "auto";
    const bottom = Math.max(pad, Math.min(vh - clampedTop + gap, vh - pad - maxHeight));
    popoverEl.style.bottom = `${Math.round(bottom)}px`;
    popoverEl.dataset.side = "top";
  } else {
    popoverEl.style.bottom = "auto";
    const top = Math.max(pad, Math.min(clampedBottom + gap, vh - pad - maxHeight));
    popoverEl.style.top = `${Math.round(top)}px`;
    popoverEl.dataset.side = "bottom";
  }
}

export function closeCustomSelect({ restoreFocus = false } = {}) {
  if (!activeSelect) return;
  const prev = activeSelect;
  const anchor = getAnchorEl(prev);
  activeSelect = null;
  highlightedIdx = -1;
  optionButtons = [];
  prev.removeAttribute("data-select-open");
  prev.removeAttribute("aria-expanded");
  if (anchor !== prev) {
    anchor.removeAttribute("data-select-open");
    anchor.setAttribute("aria-expanded", "false");
  }
  if (popoverEl) {
    try {
      if (popoverEl.matches(":popover-open")) popoverEl.hidePopover();
    } catch {
      // ignore if popover not supported
    }
    popoverEl.hidden = true;
    popoverEl.replaceChildren();
    if (popoverEl.parentElement !== document.body && document.body) {
      document.body.append(popoverEl);
    }
  }
  if (restoreFocus && anchor.isConnected) {
    anchor.focus({ preventScroll: true });
  }
}

function chooseIndex(optionIndex) {
  if (!activeSelect) return;
  const select = activeSelect;
  const opt = select.options[optionIndex];
  if (!opt || opt.disabled) return;
  if (select.dataset.multiMode === "1") {
    const nextChecked = opt.dataset.checked !== "1";
    opt.dataset.checked = nextChecked ? "1" : "";
    syncOpenPopoverSelection(select);
    select.dispatchEvent(
      new CustomEvent("multi-toggle", {
        bubbles: true,
        detail: { value: opt.value, checked: nextChecked, option: opt },
      })
    );
    syncTrigger(select);
    return;
  }
  const changed = select.selectedIndex !== optionIndex;
  select.selectedIndex = optionIndex;
  syncTrigger(select);
  closeCustomSelect({ restoreFocus: true });
  if (changed) {
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

export function openCustomSelect(select) {
  if (!select || select.disabled || select.multiple || select.size > 1) return;
  if (activeSelect === select) {
    closeCustomSelect({ restoreFocus: true });
    return;
  }
  closeCustomSelect();

  const isMulti = select.dataset.multiMode === "1";
  const anchor = getAnchorEl(select);
  const pop = ensurePopover();
  const modalHost = anchor.closest("dialog[open]") || document.body;
  if (pop.parentElement !== modalHost) {
    try {
      if (popoverEl.matches(":popover-open")) popoverEl.hidePopover();
    } catch {
      // ignore
    }
    modalHost.append(pop);
  }
  pop.replaceChildren();
  pop.classList.toggle("is-multi", isMulti);
  pop.setAttribute("aria-multiselectable", isMulti ? "true" : "false");
  optionButtons = [];

  if (isMulti) {
    const head = document.createElement("div");
    head.className = "ui-select-multi-head";
    const countSpan = document.createElement("span");
    countSpan.className = "ui-select-multi-count";
    const doneBtn = document.createElement("button");
    doneBtn.type = "button";
    doneBtn.className = "ui-select-multi-done";
    doneBtn.textContent = (document.documentElement.lang || "zh").startsWith("zh") ? "完成" : "Done";
    head.append(countSpan, doneBtn);
    pop.append(head);
  }

  const options = [...select.options];
  let initialHighlight = -1;

  options.forEach((opt, realIdx) => {
    if (opt.hidden || (opt.disabled && opt.value === "")) return;
    if (isMulti && opt.value === "") return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ui-select-option";
    btn.setAttribute("role", "option");
    btn.dataset.optIndex = String(realIdx);
    btn.dataset.value = opt.value;
    btn.disabled = opt.disabled;
    const isSelected = isMulti ? opt.dataset.checked === "1" : realIdx === select.selectedIndex;
    btn.classList.toggle("is-selected", isSelected);
    btn.setAttribute("aria-selected", String(isSelected));

    if (isMulti) {
      const box = document.createElement("span");
      box.className = "ui-select-opt-checkbox";
      box.setAttribute("aria-hidden", "true");
      box.innerHTML = CHECK_SVG;
      btn.append(box);
    }

    if (opt.dataset.atlasSrc) {
      btn.classList.add("has-thumb");
      const thumbBox = document.createElement("span");
      thumbBox.className = "ui-select-opt-thumb is-atlas";
      thumbBox.dataset.aspect = "1:1";
      thumbBox.setAttribute("aria-hidden", "true");
      const cols = Math.max(2, Number(opt.dataset.atlasCols || 6));
      const rows = Math.max(2, Number(opt.dataset.atlasRows || 6));
      const col = Math.max(0, Math.min(cols - 1, Number(opt.dataset.atlasCol || 0)));
      const row = Math.max(0, Math.min(rows - 1, Number(opt.dataset.atlasRow || 0)));
      thumbBox.style.backgroundImage = `url("${opt.dataset.atlasSrc}")`;
      thumbBox.style.backgroundSize = `${cols * 100}% ${rows * 100}%`;
      thumbBox.style.backgroundPosition = `${((col / (cols - 1)) * 100).toFixed(2)}% ${((row / (rows - 1)) * 100).toFixed(2)}%`;
      btn.append(thumbBox);
    } else if (opt.dataset.thumb) {
      btn.classList.add("has-thumb");
      const thumbBox = document.createElement("span");
      thumbBox.className = "ui-select-opt-thumb";
      thumbBox.dataset.aspect = opt.dataset.thumbAspect || "16:9";
      thumbBox.setAttribute("aria-hidden", "true");
      const thumbImg = document.createElement("img");
      thumbImg.src = opt.dataset.thumb;
      thumbImg.alt = "";
      thumbImg.loading = "lazy";
      thumbBox.append(thumbImg);
      btn.append(thumbBox);
    }

    const textWrap = document.createElement("span");
    textWrap.className = "ui-select-opt-text";
    const titleSpan = document.createElement("span");
    titleSpan.className = "ui-select-opt-label";
    titleSpan.textContent = opt.dataset.label || opt.textContent;
    if (opt.dataset.code) {
      const headRow = document.createElement("span");
      headRow.className = "ui-select-opt-head";
      const codeBadge = document.createElement("span");
      codeBadge.className = "ui-select-opt-code";
      codeBadge.textContent = opt.dataset.code;
      headRow.append(codeBadge, titleSpan);
      textWrap.append(headRow);
    } else {
      textWrap.append(titleSpan);
    }
    if (opt.dataset.summary) {
      const subSpan = document.createElement("span");
      subSpan.className = "ui-select-opt-sub";
      subSpan.textContent = opt.dataset.summary;
      textWrap.append(subSpan);
    }
    btn.append(textWrap);

    if (opt.dataset.meta) {
      const metaSpan = document.createElement("span");
      metaSpan.className = opt.dataset.metaAccent === "1" ? "ui-select-opt-meta is-accent" : "ui-select-opt-meta";
      metaSpan.textContent = opt.dataset.meta;
      btn.append(metaSpan);
    }

    if (!isMulti) {
      const checkSpan = document.createElement("span");
      checkSpan.className = "ui-select-opt-check";
      checkSpan.innerHTML = CHECK_SVG;
      btn.append(checkSpan);
    }

    pop.append(btn);
    if (isSelected && !opt.disabled && initialHighlight < 0) {
      initialHighlight = optionButtons.length;
    }
    optionButtons.push(btn);
  });

  if (!optionButtons.length) {
    const empty = document.createElement("div");
    empty.className = "ui-select-empty";
    empty.textContent = document.documentElement.lang.startsWith("zh") ? "暂无可选项" : "No options";
    pop.append(empty);
  }

  activeSelect = select;
  if (isMulti) syncOpenPopoverSelection(select);
  select.setAttribute("data-select-open", "true");
  select.setAttribute("aria-expanded", "true");
  if (anchor !== select) {
    anchor.setAttribute("data-select-open", "true");
    anchor.setAttribute("aria-expanded", "true");
  }

  if (typeof pop.showPopover === "function") {
    pop.hidden = false;
    pop.showPopover();
  } else {
    pop.hidden = false;
  }
  ignoreScrollUntil = Date.now() + 240;
  anchor.scrollIntoView({ block: "nearest", inline: "nearest" });
  positionPopover(select);

  const firstEnabled = optionButtons.findIndex((b) => !b.disabled);
  setHighlighted(initialHighlight >= 0 ? initialHighlight : firstEnabled, true);
}

let initialized = false;

export function initCustomSelects() {
  if (initialized) return;
  initialized = true;

  enhanceSubtree(document.body);

  const bodyObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node instanceof Element) enhanceSubtree(node);
      }
      for (const node of m.removedNodes) {
        if (node instanceof HTMLSelectElement && !node.isConnected) {
          cleanupSelect(node);
        } else if (node instanceof Element) {
          for (const sel of node.querySelectorAll("select.ui-select-native")) {
            if (!sel.isConnected) cleanupSelect(sel);
          }
        }
      }
    }
  });
  bodyObserver.observe(document.body, { childList: true, subtree: true });

  let suppressTriggerClick = false;

  document.addEventListener(
    "mousedown",
    (e) => {
      if (e.button !== 0) return;
      if (popoverEl && popoverEl.contains(e.target)) return;
      const trigger = e.target instanceof Element ? e.target.closest(".ui-select-trigger") : null;
      if (trigger && selectByTrigger.has(trigger)) {
        const select = selectByTrigger.get(trigger);
        e.preventDefault();
        suppressTriggerClick = true;
        if (select.disabled) return;
        trigger.focus({ preventScroll: true });
        openCustomSelect(select);
        return;
      }
      const select = e.target instanceof Element ? e.target.closest("select") : null;
      if (select && !select.multiple && select.size <= 1) {
        e.preventDefault();
        if (select.disabled) return;
        select.focus({ preventScroll: true });
        openCustomSelect(select);
        return;
      }
      if (activeSelect) closeCustomSelect();
    },
    true
  );

  document.addEventListener(
    "click",
    (e) => {
      const trigger = e.target instanceof Element ? e.target.closest(".ui-select-trigger") : null;
      if (!trigger || !selectByTrigger.has(trigger)) {
        suppressTriggerClick = false;
        return;
      }
      if (suppressTriggerClick) {
        suppressTriggerClick = false;
        return;
      }
      const select = selectByTrigger.get(trigger);
      if (!select || select.disabled) return;
      e.preventDefault();
      trigger.focus({ preventScroll: true });
      openCustomSelect(select);
    },
    true
  );

  document.addEventListener(
    "keydown",
    (e) => {
      const targetTrigger = e.target instanceof Element ? e.target.closest(".ui-select-trigger") : null;
      const select =
        (targetTrigger && selectByTrigger.get(targetTrigger)) ||
        (e.target instanceof HTMLSelectElement ? e.target : null);
      if (!activeSelect && select && !select.disabled && !select.multiple && select.size <= 1) {
        if (
          e.key === " " ||
          e.key === "Enter" ||
          (e.altKey && e.key === "ArrowDown") ||
          e.key === "ArrowDown" ||
          e.key === "ArrowUp"
        ) {
          e.preventDefault();
          openCustomSelect(select);
        }
        return;
      }
      if (!activeSelect) return;

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeCustomSelect({ restoreFocus: true });
        return;
      }
      if (e.key === "Tab") {
        closeCustomSelect();
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!optionButtons.length) return;
        const step = e.key === "ArrowDown" ? 1 : -1;
        let next = highlightedIdx;
        for (let i = 0; i < optionButtons.length; i++) {
          next = (next + step + optionButtons.length) % optionButtons.length;
          if (!optionButtons[next].disabled) {
            setHighlighted(next, true);
            break;
          }
        }
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (highlightedIdx >= 0 && optionButtons[highlightedIdx] && !optionButtons[highlightedIdx].disabled) {
          chooseIndex(Number(optionButtons[highlightedIdx].dataset.optIndex));
        }
      }
    },
    true
  );

  document.addEventListener(
    "scroll",
    (e) => {
      if (!activeSelect) return;
      if (popoverEl && e.target instanceof Node && (e.target === popoverEl || popoverEl.contains(e.target))) return;
      if (Date.now() < ignoreScrollUntil) {
        positionPopover(activeSelect);
        return;
      }
      closeCustomSelect();
    },
    true
  );

  window.addEventListener(
    "wheel",
    (e) => {
      if (!activeSelect) return;
      if (popoverEl && e.target instanceof Node && (e.target === popoverEl || popoverEl.contains(e.target))) return;
      closeCustomSelect();
    },
    { passive: true, capture: true }
  );

  window.addEventListener("blur", () => {
    if (activeSelect) closeCustomSelect();
  });

  window.addEventListener("resize", () => {
    if (activeSelect) positionPopover(activeSelect);
  });

  document.addEventListener(
    "close",
    () => {
      if (activeSelect) closeCustomSelect();
    },
    true
  );
}
