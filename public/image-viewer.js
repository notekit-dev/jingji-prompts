/**
 * Fullscreen in-page image viewer (view-only, zero edit controls):
 * - Top-layer <dialog> so it opens cleanly above existing detail/task/recipe/layout modals
 * - Cursor-anchored wheel zoom, 10%–800% zoom presets & editable %, Fit / 1:1 toggle
 * - Left-drag & middle-drag panning with pointer capture
 * - Draggable minimap (bird's-eye navigator) with darkened shade cutout & click/drag panning
 * - Multi-image prev/next switching, keyboard shortcuts, and stale-load epoch guard
 */

const MIN_SCALE = 0.1;
const MAX_SCALE = 8;
const ZOOM_PRESETS = [25, 50, 75, 100, 150, 200, 400, 800];
const MINIMAP_MAX_W = 168;
const MINIMAP_MAX_H = 112;
const MINIMAP_MIN_SIDE = 24;
const MINIMAP_MIN_FRAME = 10;
const CHECKER_PX = 12;

export function fitScaleForViewport(
  viewportWidth,
  viewportHeight,
  imageWidth,
  imageHeight,
  paddingX = 32,
  paddingY = 128,
  allowUpscale = false
) {
  const vw = Number(viewportWidth);
  const vh = Number(viewportHeight);
  const iw = Number(imageWidth);
  const ih = Number(imageHeight);
  if (![vw, vh, iw, ih].every(Number.isFinite) || iw <= 0 || ih <= 0 || vw <= 0 || vh <= 0) {
    return null;
  }
  const padX = Math.min(Math.max(0, Number(paddingX) || 0), Math.floor(vw * 0.15));
  const padY = Math.min(Math.max(0, Number(paddingY) || 0), Math.floor(vh * 0.28));
  const availW = Math.max(1, vw - padX);
  const availH = Math.max(1, vh - padY);
  return Math.min(availW / iw, availH / ih, allowUpscale ? Infinity : 1);
}

export function projectMinimapAxis(viewStart, viewportSize, imageSize, mapSize) {
  const safeMap = Math.max(1, Number(mapSize) || 1);
  const safeImg = Math.max(1, Number(imageSize) || 1);
  const safeVp = Math.max(1, Number(viewportSize) || 1);
  if (safeImg <= safeVp + 0.5) {
    return { start: 0, size: safeMap, end: 0 };
  }
  const rawSize = Math.round((safeVp / safeImg) * safeMap);
  const size = Math.max(Math.min(MINIMAP_MIN_FRAME, safeMap), Math.min(safeMap, rawSize));
  const mapTravel = Math.max(0, safeMap - size);
  const imgTravel = Math.max(1, safeImg - safeVp);
  const ratio = Math.min(1, Math.max(0, (Number(viewStart) || 0) / imgTravel));
  const start = Math.round(ratio * mapTravel);
  return { start, size, end: Math.max(0, safeMap - start - size) };
}

export function buildMinimapShadeClipPath(canvasW, canvasH, vpL, vpT, vpW, vpH) {
  const W = Math.max(0, Math.round(canvasW));
  const H = Math.max(0, Math.round(canvasH));
  const x = Math.max(0, Math.min(W, Math.round(vpL)));
  const y = Math.max(0, Math.min(H, Math.round(vpT)));
  const x2 = Math.max(x, Math.min(W, Math.round(vpL + vpW)));
  const y2 = Math.max(y, Math.min(H, Math.round(vpT + vpH)));
  return (
    `polygon(evenodd, 0 0, ${W}px 0, ${W}px ${H}px, 0 ${H}px, 0 0, ` +
    `${x}px ${y}px, ${x}px ${y2}px, ${x2}px ${y2}px, ${x2}px ${y}px, ${x}px ${y}px)`
  );
}

function isAlphaLikely(url = "") {
  return /\.(png|webp|gif|svg)(?:$|[?#])/i.test(String(url || "")) || /^data:image\/(png|webp|gif|svg)/i.test(String(url || ""));
}

function makeSvg(paths, size = 18) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const spec of paths) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", spec.tag || "path");
    for (const [k, v] of Object.entries(spec)) {
      if (k !== "tag") node.setAttribute(k, String(v));
    }
    svg.appendChild(node);
  }
  return svg;
}

export function createImageViewer({ dialog, translate }) {
  if (!dialog) {
    return {
      open() {},
      close() {},
      isOpen: () => false,
      refreshLabels() {},
      getState: () => ({ open: false }),
    };
  }

  const tr = (key, vars) => (typeof translate === "function" ? translate(key, vars) : key);

  let items = [];
  let index = 0;
  let onIndexChange = null;
  let triggerEl = null;
  let natW = 0;
  let natH = 0;
  let scale = 1;
  let fit = true;
  let panX = 0;
  let panY = 0;
  let minimapDismissed = false;
  let minimapPos = null; // { relX, relY } once user drags the minimap header
  let loadSeq = 0;
  let presetOpen = false;
  let stageDrag = null;
  const stageTouches = new Map();
  let mapCanvasDrag = null;
  let mapHeaderDrag = null;
  let suppressNextBackdropClose = false;

  // Build stable DOM tree inside <dialog> once
  dialog.innerHTML = "";
  const root = document.createElement("div");
  root.className = "iv-root";

  const backdrop = document.createElement("div");
  backdrop.className = "iv-backdrop";

  // Top floating bar: title + resolution on left, close button on right
  const topbar = document.createElement("div");
  topbar.className = "iv-topbar";

  const metaWrap = document.createElement("div");
  metaWrap.className = "iv-meta";
  const titleEl = document.createElement("span");
  titleEl.className = "iv-title";
  const dimsEl = document.createElement("span");
  dimsEl.className = "iv-dims";
  dimsEl.hidden = true;
  metaWrap.append(titleEl, dimsEl);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "iv-close-btn";
  closeBtn.appendChild(
    makeSvg(
      [
        { d: "M18 6L6 18" },
        { d: "M6 6l12 12" },
      ],
      18
    )
  );
  topbar.append(metaWrap, closeBtn);

  // Main interactive stage
  const stage = document.createElement("div");
  stage.className = "iv-stage";

  const img = document.createElement("img");
  img.className = "iv-img";
  img.draggable = false;
  img.alt = "";
  img.hidden = true;

  const loadingEl = document.createElement("div");
  loadingEl.className = "iv-loading";
  loadingEl.setAttribute("role", "status");
  loadingEl.hidden = true;

  const errorBox = document.createElement("div");
  errorBox.className = "iv-error";
  errorBox.hidden = true;
  const errorMsg = document.createElement("p");
  errorMsg.className = "iv-error-msg";
  const retryBtn = document.createElement("button");
  retryBtn.type = "button";
  retryBtn.className = "iv-retry-btn";
  errorBox.append(errorMsg, retryBtn);

  const arrowPrev = document.createElement("button");
  arrowPrev.type = "button";
  arrowPrev.className = "iv-arrow iv-arrow-prev";
  arrowPrev.hidden = true;
  arrowPrev.appendChild(makeSvg([{ d: "M15 18l-6-6 6-6" }], 22));

  const arrowNext = document.createElement("button");
  arrowNext.type = "button";
  arrowNext.className = "iv-arrow iv-arrow-next";
  arrowNext.hidden = true;
  arrowNext.appendChild(makeSvg([{ d: "M9 18l6-6-6-6" }], 22));

  // Draggable bird's-eye minimap panel
  const minimap = document.createElement("div");
  minimap.className = "iv-minimap";
  minimap.hidden = true;

  const minimapHeader = document.createElement("div");
  minimapHeader.className = "iv-minimap-header";
  const minimapTitle = document.createElement("span");
  minimapTitle.className = "iv-minimap-title";
  const minimapCloseBtn = document.createElement("button");
  minimapCloseBtn.type = "button";
  minimapCloseBtn.className = "iv-minimap-close";
  minimapCloseBtn.appendChild(
    makeSvg(
      [
        { d: "M18 6L6 18" },
        { d: "M6 6l12 12" },
      ],
      12
    )
  );
  minimapHeader.append(minimapTitle, minimapCloseBtn);

  const minimapCanvas = document.createElement("div");
  minimapCanvas.className = "iv-minimap-canvas";
  const minimapImg = document.createElement("img");
  minimapImg.className = "iv-minimap-img";
  minimapImg.draggable = false;
  minimapImg.alt = "";
  const minimapShade = document.createElement("div");
  minimapShade.className = "iv-minimap-shade";
  const minimapViewport = document.createElement("div");
  minimapViewport.className = "iv-minimap-viewport";
  minimapCanvas.append(minimapImg, minimapShade, minimapViewport);

  minimap.append(minimapHeader, minimapCanvas);
  stage.append(img, loadingEl, errorBox, arrowPrev, arrowNext, minimap);

  // Bottom floating frosted-glass toolbar (view-only)
  const toolbar = document.createElement("div");
  toolbar.className = "iv-toolbar";
  toolbar.setAttribute("role", "toolbar");

  const pagerGroup = document.createElement("div");
  pagerGroup.className = "iv-tb-group iv-tb-pager";
  pagerGroup.hidden = true;

  const tbPrevBtn = document.createElement("button");
  tbPrevBtn.type = "button";
  tbPrevBtn.className = "iv-tb-btn";
  tbPrevBtn.appendChild(makeSvg([{ d: "M15 18l-6-6 6-6" }], 16));

  const indexLabel = document.createElement("span");
  indexLabel.className = "iv-tb-index";
  indexLabel.textContent = "1 / 1";

  const tbNextBtn = document.createElement("button");
  tbNextBtn.type = "button";
  tbNextBtn.className = "iv-tb-btn";
  tbNextBtn.appendChild(makeSvg([{ d: "M9 18l6-6-6-6" }], 16));

  const pagerSep = document.createElement("span");
  pagerSep.className = "iv-tb-sep";
  pagerGroup.append(tbPrevBtn, indexLabel, tbNextBtn, pagerSep);

  const zoomOutBtn = document.createElement("button");
  zoomOutBtn.type = "button";
  zoomOutBtn.className = "iv-tb-btn";
  zoomOutBtn.appendChild(
    makeSvg(
      [
        { tag: "circle", cx: 11, cy: 11, r: 7 },
        { d: "M20 20l-3.8-3.8" },
        { d: "M8 11h6" },
      ],
      16
    )
  );

  const zoomBox = document.createElement("div");
  zoomBox.className = "iv-zoom-box";

  const zoomInput = document.createElement("input");
  zoomInput.type = "text";
  zoomInput.inputMode = "numeric";
  zoomInput.className = "iv-zoom-input";
  zoomInput.autocomplete = "off";

  const zoomDropBtn = document.createElement("button");
  zoomDropBtn.type = "button";
  zoomDropBtn.className = "iv-zoom-drop";
  zoomDropBtn.setAttribute("aria-haspopup", "menu");
  zoomDropBtn.setAttribute("aria-expanded", "false");
  zoomDropBtn.appendChild(makeSvg([{ d: "M6 9l6 6 6-6" }], 12));

  const presetMenu = document.createElement("div");
  presetMenu.className = "iv-zoom-menu";
  presetMenu.setAttribute("role", "menu");
  presetMenu.hidden = true;

  zoomBox.append(zoomInput, zoomDropBtn, presetMenu);

  const zoomInBtn = document.createElement("button");
  zoomInBtn.type = "button";
  zoomInBtn.className = "iv-tb-btn";
  zoomInBtn.appendChild(
    makeSvg(
      [
        { tag: "circle", cx: 11, cy: 11, r: 7 },
        { d: "M20 20l-3.8-3.8" },
        { d: "M11 8v6" },
        { d: "M8 11h6" },
      ],
      16
    )
  );

  const midSep = document.createElement("span");
  midSep.className = "iv-tb-sep";

  const fitBtn = document.createElement("button");
  fitBtn.type = "button";
  fitBtn.className = "iv-tb-btn iv-tb-text-btn";

  const actualBtn = document.createElement("button");
  actualBtn.type = "button";
  actualBtn.className = "iv-tb-btn iv-tb-text-btn";
  actualBtn.textContent = "1:1";

  const minimapToggleBtn = document.createElement("button");
  minimapToggleBtn.type = "button";
  minimapToggleBtn.className = "iv-tb-btn iv-tb-minimap-btn";
  minimapToggleBtn.appendChild(
    makeSvg(
      [
        { tag: "rect", x: 3, y: 4, width: 18, height: 16, rx: 2 },
        { tag: "rect", x: 11, y: 11, width: 7, height: 6, rx: 1 },
      ],
      15
    )
  );
  const minimapToggleText = document.createElement("span");
  minimapToggleBtn.appendChild(minimapToggleText);

  toolbar.append(
    pagerGroup,
    zoomOutBtn,
    zoomBox,
    zoomInBtn,
    midSep,
    fitBtn,
    actualBtn,
    minimapToggleBtn
  );

  root.append(backdrop, stage, topbar, toolbar);
  dialog.appendChild(root);

  function buildPresetMenu() {
    presetMenu.innerHTML = "";
    const curPct = Math.round(scale * 100);
    const makeItem = (label, active, onClick) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = active ? "iv-zoom-menu-item is-active" : "iv-zoom-menu-item";
      b.setAttribute("role", "menuitemradio");
      b.setAttribute("aria-checked", String(Boolean(active)));
      b.textContent = label;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        closePresetMenu();
        onClick();
      });
      return b;
    };
    presetMenu.appendChild(makeItem(tr("viewer.fit"), fit, () => setFit()));
    const sep = document.createElement("div");
    sep.className = "iv-zoom-menu-sep";
    presetMenu.appendChild(sep);
    for (const p of ZOOM_PRESETS) {
      presetMenu.appendChild(makeItem(`${p}%`, !fit && curPct === p, () => setZoomPercent(p)));
    }
  }

  function openPresetMenu() {
    if (!natW) return;
    buildPresetMenu();
    presetOpen = true;
    presetMenu.hidden = false;
    zoomDropBtn.setAttribute("aria-expanded", "true");
  }

  function closePresetMenu() {
    if (!presetOpen) return;
    presetOpen = false;
    presetMenu.hidden = true;
    zoomDropBtn.setAttribute("aria-expanded", "false");
  }

  function refreshLabels() {
    dialog.setAttribute("aria-label", tr("viewer.ariaLabel"));
    toolbar.setAttribute("aria-label", tr("viewer.toolbarAria"));
    closeBtn.title = tr("viewer.close");
    closeBtn.setAttribute("aria-label", tr("viewer.close"));
    arrowPrev.title = tr("viewer.prev");
    arrowPrev.setAttribute("aria-label", tr("viewer.prev"));
    arrowNext.title = tr("viewer.next");
    arrowNext.setAttribute("aria-label", tr("viewer.next"));
    tbPrevBtn.title = tr("viewer.prev");
    tbPrevBtn.setAttribute("aria-label", tr("viewer.prev"));
    tbNextBtn.title = tr("viewer.next");
    tbNextBtn.setAttribute("aria-label", tr("viewer.next"));
    zoomOutBtn.title = tr("viewer.zoomOut");
    zoomOutBtn.setAttribute("aria-label", tr("viewer.zoomOut"));
    zoomInBtn.title = tr("viewer.zoomIn");
    zoomInBtn.setAttribute("aria-label", tr("viewer.zoomIn"));
    zoomInput.title = tr("viewer.zoomInputTip");
    zoomInput.setAttribute("aria-label", tr("viewer.zoomInputTip"));
    zoomDropBtn.title = tr("viewer.zoomPresets");
    zoomDropBtn.setAttribute("aria-label", tr("viewer.zoomPresets"));
    fitBtn.textContent = tr("viewer.fitShort");
    fitBtn.title = tr("viewer.fitTip");
    fitBtn.setAttribute("aria-label", tr("viewer.fitTip"));
    actualBtn.title = tr("viewer.actualTip");
    actualBtn.setAttribute("aria-label", tr("viewer.actualTip"));
    minimapTitle.textContent = tr("viewer.minimap");
    minimapCloseBtn.title = tr("viewer.hideMinimap");
    minimapCloseBtn.setAttribute("aria-label", tr("viewer.hideMinimap"));
    minimapToggleText.textContent = tr("viewer.minimap");
    minimapToggleBtn.title = tr("viewer.toggleMinimapTip");
    minimapToggleBtn.setAttribute("aria-label", tr("viewer.toggleMinimapTip"));
    retryBtn.textContent = tr("viewer.retry");
    if (presetOpen) buildPresetMenu();
  }

  function stageSize() {
    return { w: stage.clientWidth || window.innerWidth, h: stage.clientHeight || window.innerHeight };
  }

  function displaySize() {
    return { w: natW * scale, h: natH * scale };
  }

  function isOverflowing() {
    if (!natW || !natH) return false;
    const sz = stageSize();
    const ds = displaySize();
    return ds.w > sz.w + 0.5 || ds.h > sz.h + 0.5;
  }

  function clampPan() {
    if (fit) {
      panX = 0;
      panY = 0;
      return;
    }
    const sz = stageSize();
    const ds = displaySize();
    const maxX = Math.max(0, (ds.w - sz.w) / 2);
    const maxY = Math.max(0, (ds.h - sz.h) / 2);
    panX = Math.min(maxX, Math.max(-maxX, panX));
    panY = Math.min(maxY, Math.max(-maxY, panY));
  }

  function clampMinimapOffsets(left, top) {
    const sz = stageSize();
    const mw = minimap.offsetWidth || MINIMAP_MAX_W;
    const mh = minimap.offsetHeight || MINIMAP_MAX_H + 28;
    const margin = 12;
    const topMin = 56;
    const bottomReserve = 74;
    const maxLeft = Math.max(margin, sz.w - mw - margin);
    const maxTop = Math.max(topMin, sz.h - mh - bottomReserve);
    return {
      left: Math.round(Math.min(maxLeft, Math.max(margin, left))),
      top: Math.round(Math.min(maxTop, Math.max(topMin, top))),
      minLeft: margin,
      maxLeft,
      minTop: topMin,
      maxTop,
    };
  }

  function applyMinimapPosition() {
    if (minimap.hidden) return;
    const sz = stageSize();
    const mw = minimap.offsetWidth || MINIMAP_MAX_W;
    const mh = minimap.offsetHeight || MINIMAP_MAX_H + 28;
    const defaultLeft = sz.w - mw - 18;
    const defaultTop = sz.h - mh - 76;
    if (minimapPos) {
      const bounds = clampMinimapOffsets(0, 0);
      const spanX = Math.max(0, bounds.maxLeft - bounds.minLeft);
      const spanY = Math.max(0, bounds.maxTop - bounds.minTop);
      const pos = clampMinimapOffsets(
        bounds.minLeft + minimapPos.relX * spanX,
        bounds.minTop + minimapPos.relY * spanY
      );
      minimap.style.left = `${pos.left}px`;
      minimap.style.top = `${pos.top}px`;
    } else {
      const pos = clampMinimapOffsets(defaultLeft, defaultTop);
      minimap.style.left = `${pos.left}px`;
      minimap.style.top = `${pos.top}px`;
    }
  }

  function syncMinimap() {
    const sz = stageSize();
    const ds = displaySize();
    const over = isOverflowing();
    if (!natW || !natH || !over || minimapDismissed || !sz.w || !sz.h) {
      minimap.hidden = true;
      return;
    }
    minimap.hidden = false;
    const currentSrc = img.getAttribute("src") || "";
    if (currentSrc && minimapImg.getAttribute("src") !== currentSrc) {
      minimapImg.src = currentSrc;
    }
    minimapImg.classList.toggle("is-alpha", img.classList.contains("is-alpha"));

    const outerScale = Math.min(MINIMAP_MAX_W / natW, MINIMAP_MAX_H / natH);
    const canvasW = Math.max(MINIMAP_MIN_SIDE, Math.round(natW * outerScale));
    const canvasH = Math.max(MINIMAP_MIN_SIDE, Math.round(natH * outerScale));
    minimapCanvas.style.width = `${canvasW}px`;
    minimapCanvas.style.height = `${canvasH}px`;

    const leftEdge = (sz.w - ds.w) / 2 + panX;
    const topEdge = (sz.h - ds.h) / 2 + panY;
    const viewL = Math.max(0, -leftEdge);
    const viewT = Math.max(0, -topEdge);

    const hProj = projectMinimapAxis(viewL, sz.w, ds.w, canvasW);
    const vProj = projectMinimapAxis(viewT, sz.h, ds.h, canvasH);

    minimapViewport.style.left = `${hProj.start}px`;
    minimapViewport.style.top = `${vProj.start}px`;
    minimapViewport.style.width = `${hProj.size}px`;
    minimapViewport.style.height = `${vProj.size}px`;

    const clip = buildMinimapShadeClipPath(canvasW, canvasH, hProj.start, vProj.start, hProj.size, vProj.size);
    minimapShade.style.clipPath = clip;
    minimapShade.style.webkitClipPath = clip;

    applyMinimapPosition();
  }

  function syncZoomInput() {
    if (document.activeElement !== zoomInput) {
      zoomInput.value = natW ? `${Math.round(scale * 100)}%` : "";
    }
  }

  function updateControls() {
    const has = Boolean(natW && natH);
    const many = items.length > 1;
    const over = isOverflowing();
    const curPct = Math.round(scale * 100);

    const item = items[index];
    titleEl.textContent = item?.title || "";
    titleEl.hidden = !titleEl.textContent;
    dimsEl.textContent = has ? `${natW} × ${natH}` : "";
    dimsEl.hidden = !has;

    pagerGroup.hidden = !many;
    arrowPrev.hidden = !many;
    arrowNext.hidden = !many;
    if (many) {
      indexLabel.textContent = `${index + 1} / ${items.length}`;
    }

    syncZoomInput();
    fitBtn.classList.toggle("is-active", has && fit);
    actualBtn.classList.toggle("is-active", has && !fit && curPct === 100);
    minimapToggleBtn.classList.toggle("is-active", has && over && !minimapDismissed);
    minimapToggleBtn.disabled = !has || !over;

    for (const btn of [zoomOutBtn, zoomInBtn, zoomInput, zoomDropBtn, fitBtn, actualBtn]) {
      btn.disabled = !has;
    }

    stage.classList.toggle("is-pannable", has && over);
    if (!over) {
      stage.classList.remove("is-panning");
    }
  }

  function applyTransform() {
    if (!natW || !natH) {
      img.style.transform = "";
      minimap.hidden = true;
      updateControls();
      return;
    }
    const sz = stageSize();
    if (fit) {
      const fitted = fitScaleForViewport(sz.w, sz.h, natW, natH);
      if (fitted != null) scale = fitted;
      panX = 0;
      panY = 0;
    }
    clampPan();
    img.style.width = `${natW}px`;
    img.style.height = `${natH}px`;
    img.style.transform = `translate(-50%, -50%) translate(${panX}px, ${panY}px) scale(${scale})`;

    if (img.classList.contains("is-alpha")) {
      const g = Math.max(2, CHECKER_PX / Math.max(scale, 0.001)) * 2;
      img.style.backgroundSize = `${g}px ${g}px`;
    }
    syncMinimap();
    updateControls();
  }

  function stopStageDrag() {
    if (!stageDrag) return;
    const { id } = stageDrag;
    stageDrag = null;
    stage.classList.remove("is-panning");
    try {
      if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
    } catch {
      // ignore
    }
  }

  function setFit() {
    stopStageDrag();
    fit = true;
    minimapDismissed = false;
    applyTransform();
  }

  function setActual(cx, cy) {
    if (!natW || !natH) return;
    stopStageDrag();
    if (cx != null && cy != null) {
      zoomTo(1, cx, cy);
    } else {
      fit = false;
      scale = 1;
      panX = 0;
      panY = 0;
      minimapDismissed = false;
      applyTransform();
    }
  }

  function zoomTo(nextScale, cx, cy, shiftX = 0, shiftY = 0) {
    if (!natW || !natH) return;
    const rect = stage.getBoundingClientRect();
    const mx = (cx ?? rect.left + rect.width / 2) - rect.left - rect.width / 2;
    const my = (cy ?? rect.top + rect.height / 2) - rect.top - rect.height / 2;
    if (fit) {
      applyTransform();
      fit = false;
    }
    const prev = scale;
    const oldPanX = panX;
    const oldPanY = panY;
    scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale));
    const k = scale / Math.max(prev, 0.0001);
    panX = mx - (mx - panX) * k + shiftX;
    panY = my - (my - panY) * k + shiftY;
    applyTransform();
    if (stageDrag) {
      stageDrag.x += panX - oldPanX;
      stageDrag.y += panY - oldPanY;
    }
  }

  function zoomBy(factor, cx, cy) {
    if (!natW || !natH) return;
    if (fit) {
      applyTransform();
      fit = false;
    }
    zoomTo(scale * factor, cx, cy);
  }

  function setZoomPercent(pct) {
    if (!natW || !natH) return;
    const clamped = Math.min(800, Math.max(10, Math.round(pct)));
    zoomTo(clamped / 100);
  }

  function toggleFitActual(cx, cy) {
    if (!natW || !natH) return;
    if (fit) {
      const sz = stageSize();
      const fitted = fitScaleForViewport(sz.w, sz.h, natW, natH) || 1;
      const target = fitted < 0.96 ? 1 : 2;
      minimapDismissed = false;
      zoomTo(target, cx, cy);
    } else {
      setFit();
    }
  }

  function panByMinimapPoint(clientX, clientY) {
    if (!natW || !natH) return;
    const rect = minimapCanvas.getBoundingClientRect();
    const rx = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(rect.width, 1)));
    const ry = Math.min(1, Math.max(0, (clientY - rect.top) / Math.max(rect.height, 1)));
    const ds = displaySize();
    panX = ds.w / 2 - rx * ds.w;
    panY = ds.h / 2 - ry * ds.h;
    applyTransform();
  }

  async function loadIndex(nextIndex, { notify = false } = {}) {
    if (!items.length) return;
    const bounded = ((nextIndex % items.length) + items.length) % items.length;
    index = bounded;
    const item = items[index];
    const seq = ++loadSeq;
    stageTouches.clear();
    stopStageDrag();
    closePresetMenu();

    natW = 0;
    natH = 0;
    fit = true;
    scale = 1;
    panX = 0;
    panY = 0;
    minimapDismissed = false;
    errorBox.hidden = true;
    img.hidden = true;
    minimap.hidden = true;
    updateControls();

    if (notify && typeof onIndexChange === "function") {
      try {
        onIndexChange(index, item);
      } catch {
        // never let caller sync failure break viewer
      }
    }

    const url = String(item?.url || "").trim();
    if (!url) {
      errorMsg.textContent = tr("viewer.loadFailed");
      errorBox.hidden = false;
      return;
    }

    const spinTimer = setTimeout(() => {
      if (seq === loadSeq && dialog.open) loadingEl.hidden = false;
    }, 150);

    try {
      const probe = new Image();
      await new Promise((resolve, reject) => {
        probe.onload = () => resolve();
        probe.onerror = () => reject(new Error("image load failed"));
        probe.src = url;
      });
      if (seq !== loadSeq || !dialog.open) return;
      natW = probe.naturalWidth || 1;
      natH = probe.naturalHeight || 1;
      img.classList.toggle("is-alpha", isAlphaLikely(url));
      img.src = url;
      img.alt = item.title || "";
      img.hidden = false;
      applyTransform();
    } catch {
      if (seq !== loadSeq || !dialog.open) return;
      img.hidden = true;
      minimap.hidden = true;
      errorMsg.textContent = tr("viewer.loadFailed");
      errorBox.hidden = false;
      updateControls();
    } finally {
      clearTimeout(spinTimer);
      if (seq === loadSeq) loadingEl.hidden = true;
    }
  }

  function go(delta) {
    if (items.length <= 1) return;
    void loadIndex(index + delta, { notify: true });
  }

  function open({ images = [], startIndex = 0, trigger = null, onChange = null } = {}) {
    const normalized = (Array.isArray(images) ? images : [])
      .map((entry) => {
        if (typeof entry === "string") return { url: entry.trim(), title: "" };
        return {
          url: String(entry?.url || entry?.originalUrl || entry?.src || "").trim(),
          title: String(entry?.title || entry?.alt || "").trim(),
        };
      })
      .filter((entry) => Boolean(entry.url));
    if (!normalized.length) return false;

    items = normalized;
    index = Math.max(0, Math.min(Number(startIndex) || 0, items.length - 1));
    onIndexChange = typeof onChange === "function" ? onChange : null;
    triggerEl = trigger instanceof HTMLElement ? trigger : document.activeElement instanceof HTMLElement ? document.activeElement : null;
    minimapPos = null;
    refreshLabels();

    if (!document.documentElement.classList.contains("iv-viewer-open")) {
      if (!document.documentElement.classList.contains("modal-open")) {
        const rectW = document.documentElement.getBoundingClientRect().width;
        const gutter = Math.max(0, Math.round(window.innerWidth - rectW));
        document.documentElement.style.setProperty("--iv-gutter-comp", gutter > 0 ? `${gutter}px` : "0px");
      }
      document.documentElement.classList.add("iv-viewer-open");
    }

    if (!dialog.open) {
      dialog.showModal();
    }
    void loadIndex(index, { notify: false });
    return true;
  }

  function close() {
    if (dialog.open) dialog.close();
  }

  // ---- Events ----
  closeBtn.addEventListener("click", () => close());
  retryBtn.addEventListener("click", () => void loadIndex(index, { notify: false }));
  arrowPrev.addEventListener("click", (e) => {
    e.stopPropagation();
    go(-1);
  });
  arrowNext.addEventListener("click", (e) => {
    e.stopPropagation();
    go(1);
  });
  tbPrevBtn.addEventListener("click", () => go(-1));
  tbNextBtn.addEventListener("click", () => go(1));
  zoomOutBtn.addEventListener("click", () => zoomBy(1 / 1.2));
  zoomInBtn.addEventListener("click", () => zoomBy(1.2));
  fitBtn.addEventListener("click", () => setFit());
  actualBtn.addEventListener("click", () => setActual());
  minimapCloseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    minimapDismissed = true;
    syncMinimap();
    updateControls();
  });
  minimapToggleBtn.addEventListener("click", () => {
    if (!isOverflowing()) return;
    minimapDismissed = !minimapDismissed;
    syncMinimap();
    updateControls();
  });

  zoomDropBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (presetOpen) closePresetMenu();
    else openPresetMenu();
  });

  zoomInput.addEventListener("focus", () => {
    closePresetMenu();
    zoomInput.value = zoomInput.value.replace("%", "");
    zoomInput.select();
  });
  zoomInput.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      const n = parseFloat(zoomInput.value);
      if (Number.isFinite(n)) setZoomPercent(n);
      zoomInput.blur();
    } else if (e.key === "Escape") {
      e.preventDefault();
      zoomInput.blur();
    }
  });
  zoomInput.addEventListener("blur", () => syncZoomInput());

  // Close preset menu on outside pointerdown inside dialog
  dialog.addEventListener("pointerdown", (e) => {
    if (presetOpen && !zoomBox.contains(e.target)) {
      closePresetMenu();
    }
  });

  // Wheel zoom anchored at mouse cursor
  stage.addEventListener(
    "wheel",
    (e) => {
      if (!natW || !natH) return;
      e.preventDefault();
      closePresetMenu();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      zoomBy(factor, e.clientX, e.clientY);
    },
    { passive: false }
  );

  // Double-click stage to toggle Fit <-> 100% (or 200% if already ~100%)
  stage.addEventListener("dblclick", (e) => {
    if (!natW || !natH) return;
    if (e.target.closest("button, .iv-minimap, .iv-toolbar, .iv-topbar")) return;
    toggleFitActual(e.clientX, e.clientY);
  });

  // Left-drag or middle-drag panning on stage
  stage.addEventListener("pointerdown", (e) => {
    const isMiddle = e.button === 1;
    if (e.button !== 0 && !isMiddle) return;
    if (e.target.closest("button, .iv-minimap, .iv-toolbar, .iv-topbar")) return;
    if (e.pointerType === "touch" && natW && natH) {
      // Track even at fit size so the second finger can start a pinch.
      suppressNextBackdropClose = stageTouches.size > 0;
      stageTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      stage.setPointerCapture(e.pointerId);
      return;
    }
    suppressNextBackdropClose = false;
    if (isMiddle) e.preventDefault();
    if (!natW || !natH || !isOverflowing() || stageDrag) return;

    stageDrag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: panX,
      y: panY,
      moved: false,
      buttonMask: isMiddle ? 4 : 1,
    };
    stage.classList.add("is-panning");
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  });
  stage.addEventListener("auxclick", (e) => {
    if (e.button === 1 && !e.target.closest("button, .iv-minimap")) e.preventDefault();
  });
  stage.addEventListener("pointermove", (e) => {
    const previous = stageTouches.get(e.pointerId);
    if (previous) {
      const dx = e.clientX - previous.x;
      const dy = e.clientY - previous.y;
      if (stageTouches.size === 2) {
        const [a, b] = stageTouches.values();
        const other = a === previous ? b : a;
        const oldSpan = Math.hypot(previous.x - other.x, previous.y - other.y);
        const newSpan = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (oldSpan > 0 && newSpan > 0) {
          // Preserve the image point under the midpoint as both fingers move.
          zoomTo(scale * newSpan / oldSpan, (previous.x + other.x) / 2,
            (previous.y + other.y) / 2, dx / 2, dy / 2);
        }
      } else if (stageTouches.size === 1 && isOverflowing() && (dx || dy)) {
        panX += dx;
        panY += dy;
        suppressNextBackdropClose = true;
        applyTransform();
      }
      previous.x = e.clientX;
      previous.y = e.clientY;
      return;
    }
    if (!stageDrag || e.pointerId !== stageDrag.id) return;
    if (e.buttons && !(e.buttons & stageDrag.buttonMask)) {
      stopStageDrag();
      return;
    }
    const dx = e.clientX - stageDrag.startX;
    const dy = e.clientY - stageDrag.startY;
    if (Math.hypot(dx, dy) > 4) stageDrag.moved = true;
    panX = stageDrag.x + dx;
    panY = stageDrag.y + dy;
    applyTransform();
  });
  const endStageDrag = (e) => {
    if (stageTouches.delete(e.pointerId)) return;
    if (!stageDrag || e.pointerId !== stageDrag.id) return;
    if (stageDrag.moved) suppressNextBackdropClose = true;
    stopStageDrag();
  };
  stage.addEventListener("pointerup", endStageDrag);
  stage.addEventListener("pointercancel", endStageDrag);
  stage.addEventListener("lostpointercapture", endStageDrag);

  // Clean backdrop click outside the rendered image closes the viewer
  stage.addEventListener("click", (e) => {
    if (suppressNextBackdropClose) {
      suppressNextBackdropClose = false;
      return;
    }
    if (e.target !== stage) return;
    if (!img.hidden && natW && natH) {
      const r = img.getBoundingClientRect();
      const insideImg =
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (insideImg) return;
    }
    close();
  });

  // Minimap canvas click / drag to pan viewport
  minimapCanvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    mapCanvasDrag = { id: e.pointerId };
    try {
      minimapCanvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    panByMinimapPoint(e.clientX, e.clientY);
  });
  minimapCanvas.addEventListener("pointermove", (e) => {
    if (!mapCanvasDrag || e.pointerId !== mapCanvasDrag.id) return;
    panByMinimapPoint(e.clientX, e.clientY);
  });
  const endMapCanvasDrag = (e) => {
    if (mapCanvasDrag && e.pointerId === mapCanvasDrag.id) mapCanvasDrag = null;
  };
  minimapCanvas.addEventListener("pointerup", endMapCanvasDrag);
  minimapCanvas.addEventListener("pointercancel", endMapCanvasDrag);

  // Minimap header drag to reposition minimap anywhere on stage
  minimapHeader.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("button")) return;
    e.preventDefault();
    e.stopPropagation();
    const mapRect = minimap.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    mapHeaderDrag = {
      id: e.pointerId,
      offsetX: e.clientX - mapRect.left,
      offsetY: e.clientY - mapRect.top,
      stageLeft: stageRect.left,
      stageTop: stageRect.top,
    };
    minimap.classList.add("is-dragging");
    try {
      minimapHeader.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  });
  minimapHeader.addEventListener("pointermove", (e) => {
    if (!mapHeaderDrag || e.pointerId !== mapHeaderDrag.id) return;
    const rawLeft = e.clientX - mapHeaderDrag.stageLeft - mapHeaderDrag.offsetX;
    const rawTop = e.clientY - mapHeaderDrag.stageTop - mapHeaderDrag.offsetY;
    const pos = clampMinimapOffsets(rawLeft, rawTop);
    minimap.style.left = `${pos.left}px`;
    minimap.style.top = `${pos.top}px`;
    const spanX = Math.max(1, pos.maxLeft - pos.minLeft);
    const spanY = Math.max(1, pos.maxTop - pos.minTop);
    minimapPos = {
      relX: Math.min(1, Math.max(0, (pos.left - pos.minLeft) / spanX)),
      relY: Math.min(1, Math.max(0, (pos.top - pos.minTop) / spanY)),
    };
  });
  const endMapHeaderDrag = (e) => {
    if (!mapHeaderDrag || e.pointerId !== mapHeaderDrag.id) return;
    mapHeaderDrag = null;
    minimap.classList.remove("is-dragging");
  };
  minimapHeader.addEventListener("pointerup", endMapHeaderDrag);
  minimapHeader.addEventListener("pointercancel", endMapHeaderDrag);

  // Keyboard shortcuts scoped to open viewer dialog
  dialog.addEventListener("keydown", (e) => {
    if (e.target === zoomInput) return;
    if (e.key === "Escape") {
      if (presetOpen) {
        e.preventDefault();
        closePresetMenu();
        return;
      }
      // Let native <dialog> cancel/close handle Escape cleanly
      return;
    }
    if (e.key === "ArrowLeft") {
      if (items.length > 1) {
        e.preventDefault();
        go(-1);
      }
    } else if (e.key === "ArrowRight") {
      if (items.length > 1) {
        e.preventDefault();
        go(1);
      }
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomBy(1.2);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      zoomBy(1 / 1.2);
    } else if (e.key === "0") {
      e.preventDefault();
      setFit();
    } else if (e.key === "1") {
      e.preventDefault();
      setActual();
    } else if (e.key === "m" || e.key === "M") {
      if (isOverflowing()) {
        e.preventDefault();
        minimapDismissed = !minimapDismissed;
        syncMinimap();
        updateControls();
      }
    }
  });

  // Cleanup & focus restoration when dialog closes (via Escape, Close button, or backdrop)
  dialog.addEventListener("close", () => {
    ++loadSeq;
    stageTouches.clear();
    stopStageDrag();
    mapCanvasDrag = null;
    mapHeaderDrag = null;
    closePresetMenu();
    loadingEl.hidden = true;
    document.documentElement.classList.remove("iv-viewer-open");
    document.documentElement.style.removeProperty("--iv-gutter-comp");
    const restoreTarget = triggerEl;
    triggerEl = null;
    if (restoreTarget && restoreTarget.isConnected && typeof restoreTarget.focus === "function") {
      try {
        restoreTarget.focus({ preventScroll: true });
      } catch {
        // ignore
      }
    }
  });

  // Responsive layout & minimap clamping on window/stage resize
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => {
      if (!dialog.open || !natW || !natH) return;
      applyTransform();
    });
    ro.observe(stage);
  }

  refreshLabels();

  return {
    open,
    close,
    isOpen: () => Boolean(dialog.open),
    refreshLabels,
    zoomBy,
    setFit,
    setActual,
    setZoomPercent,
    go,
    getState: () => ({
      open: Boolean(dialog.open),
      index,
      count: items.length,
      fit,
      scale,
      panX,
      panY,
      natW,
      natH,
      overflowing: isOverflowing(),
      minimapVisible: !minimap.hidden,
    }),
  };
}
