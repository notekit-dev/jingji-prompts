import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createApp } from "../server/app.mjs";
import {
  buildMinimapShadeClipPath,
  fitScaleForViewport,
  projectMinimapAxis,
} from "../public/image-viewer.js";

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN || "",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

function findBrowserBin() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return "";
}

async function waitForJson(url, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function launchBrowserSession() {
  const bin = findBrowserBin();
  assert.ok(bin, "Chrome or Edge binary is required for browser UI tests");

  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-cdp-v2-"));
  const port = 19222 + Math.floor(Math.random() * 10000);
  const proc = spawn(
    bin,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  try {
    const targets = await waitForJson(`http://127.0.0.1:${port}/json/list`);
    const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    assert.ok(pageTarget, "No CDP page target found");

    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });

    let msgId = 0;
    const pending = new Map();
    const pageErrors = [];
    const consoleErrors = [];

    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        pageErrors.push(msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || "Runtime exception");
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        consoleErrors.push(
          (msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" ")
        );
      }
    });

    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++msgId;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });

    await send("Page.enable");
    await send("Runtime.enable");

    const evalJs = async (expression) => {
      const res = await send("Runtime.evaluate", {
        expression: `(async () => { ${expression} })()`,
        awaitPromise: true,
        returnByValue: true,
      });
      if (res.exceptionDetails) {
        throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
      }
      return res.result?.value;
    };

    const setViewport = async (width, height) => {
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });
    };

    const navigate = async (url) => {
      await send("Page.navigate", { url });
      for (let i = 0; i < 60; i++) {
        const ready = await evalJs(`return document.readyState === 'complete' && !!document.querySelector('#catalog-grid');`);
        if (ready) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      await new Promise((r) => setTimeout(r, 350));
    };

    const close = async () => {
      try {
        ws.close();
      } catch {}
      try {
        proc.kill();
      } catch {}
      await new Promise((r) => setTimeout(r, 250));
      try {
        fs.rmSync(profileDir, { recursive: true, force: true });
      } catch {}
    };

    const addInitScript = async (source) => {
      await send("Page.addScriptToEvaluateOnNewDocument", { source });
    };

    return { evalJs, setViewport, navigate, addInitScript, pageErrors, consoleErrors, close };
  } catch (err) {
    try {
      proc.kill();
    } catch {}
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {}
    throw err;
  }
}

test("browser UI: local mode dual-shell (left sidebar, Master Recipes, 12+5 layouts, provenance, Site AI Settings, continuity) at 1280x790 & 720x520", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-v2-local-"));
  const mockFetch = async (targetUrl, init = {}) => {
    const u = String(targetUrl);
    if (u.endsWith("/balance")) {
      return new Response(JSON.stringify({ object: "balance", available_amount: "12.5", held_amount: "0", total_amount: "12.5", currency: "USD" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (u.endsWith("/chat/completions")) {
      const reqBody = JSON.parse(String(init?.body || "{}"));
      const sysTxt = String(reqBody?.messages?.[0]?.content || "");
      if (sysTxt.includes("部件拆解专家")) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify([
                    { slotKey: "hair", shortLabel: "青岚墨发玉冠", description: "墨黑长发高束配青白玉冠与垂带", theme: "古风仙侠", gender: "女", ageBands: ["青年"], style: "半写实国漫" },
                    { slotKey: "clothing", shortLabel: "月白霜青剑袍", description: "月白交领广袖剑袍配冰青渐变叠纱下摆与云纹软靴", theme: "古风仙侠", gender: "女", ageBands: ["青年"], style: "半写实国漫" },
                    { slotKey: "surface", shortLabel: "哑光真丝叠纱", description: "柔哑光真丝织纹与半透冰蓝轻纱，银丝窄边微亮光", theme: "古风仙侠", gender: "女", ageBands: ["青年"], style: "半写实国漫" },
                  ]),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (sysTxt.includes("五步大师风格配方蒸馏")) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    labelZh: "青岚冰纱 · 剑门典藏",
                    labelEn: "Frost Gauze Collector",
                    badgeZh: "青岚冰纱",
                    badgeEn: "Frost",
                    contrastFormula: "月白哑光真丝 × 冰青半透叠纱 × 暗墨冷白轮廓光",
                    theme: "古风仙侠",
                    style: "半写实国漫",
                    layoutId: "character-collector-bible",
                    backdropId: "dark-ink",
                    backdropPrompt: "深炭墨烟底色配冷白发丝轮廓逆光。",
                    flavorIds: ["top-cg-render", "fine-skin-sss", "pbr-reflectivity-ladder"],
                    customFlavors: ["东方仙门清冷美学", "月白柔哑光真丝", "半透冰青渐变薄纱", "细密银丝窄边微光", "暗墨电影级轮廓光"],
                    paletteSwatches: ["#F2F6FA", "#9EC7D8", "#1E2630", "#CBD5E1", "#5E8DA8"],
                    palettePrompt: "主辅色盘「青岚冰白」：60% 月白浅霜青，25% 深黛墨灰，10% 冰蓝透纱，5% 冷银窄边。",
                    suitability: { level: "high", reason: "画风材质与五色比例体系完整" },
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (u.includes("/v1/models/")) {
      return new Response(
        JSON.stringify({
          id: u.split("/v1/models/")[1],
          specifications: [
            {
              operation: "generate_image",
              specification_label: "1K · 1:1",
              channels: [{ provider_code: "apimart", provider_label: "APIMart", amount_micros: 9100, availability: "available" }],
            },
            {
              operation: "generate_image",
              specification_label: "2K · 1:1",
              channels: [{ provider_code: "apimart", provider_label: "APIMart", amount_micros: 16500, availability: "available" }],
            },
            {
              operation: "generate_image",
              specification_label: "4K · 1:1",
              channels: [{ provider_code: "apimart", provider_label: "APIMart", amount_micros: 24000, availability: "available" }],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (u.endsWith("/models")) {
      return new Response(
        JSON.stringify({
          data: [
            {
              id: "anthropic/claude-sonnet-5.5",
              capabilities: { chat: true, vision: true, reasoning: true },
              pricing: {
                discountRate: 0.7,
                input: { amount: 0.002, discountAmount: 0.0014, unit: "USD/1K" },
                output: { amount: 0.01, discountAmount: 0.007, unit: "USD/1K" },
              },
            },
            {
              id: "openai/gpt-5.4",
              capabilities: { chat: true, vision: true },
              pricing: {
                discountRate: 1,
                input: { amount: 0.0025, unit: "USD/1K" },
                output: { amount: 0.015, unit: "USD/1K" },
              },
            },
            {
              id: "deepseek/deepseek-v4-pro",
              capabilities: { chat: true, vision: false },
              pricing: {
                discountRate: 0.45,
                input: { amount: 0.001324, discountAmount: 0.0005958, unit: "USD/1K" },
                output: { amount: 0.003971, discountAmount: 0.00178695, unit: "USD/1K" },
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response(JSON.stringify({ data: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true, fetchImpl: mockFetch });
  app.ai.saveAdminAiConfig({ chatModelId: "openai/gpt-5.4", apiKey: "sk-ui-llm-test-123456" });
  const browser = await launchBrowserSession();

  try {
    const { url } = await app.start();
    await browser.setViewport(1280, 790);
    await browser.navigate(url);

    // 1. Dual-shell check: local left sidebar visible, topbar & online footer hidden, zero broken images
    const init = await browser.evalJs(`
      for (let i = 0; i < 50; i++) {
        if (document.querySelectorAll('#catalog-grid .entry-card').length >= 8) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const cards = [...document.querySelectorAll('#catalog-grid .entry-card')];
      const imgs = [...document.querySelectorAll('#catalog-grid .entry-card img')];
      await Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; })));
      return {
        shellAttr: document.documentElement.dataset.shell,
        sidebarVisible: getComputedStyle(document.querySelector('#local-sidebar')).display !== 'none',
        topbarHidden: getComputedStyle(document.querySelector('header.site-topbar')).display === 'none',
        footerHidden: getComputedStyle(document.querySelector('footer.site-footer')).display === 'none',
        localCatCount: document.querySelectorAll('#local-side-nav [data-local-cat]').length,
        cardCount: cards.length,
        imgCount: imgs.length,
        brokenImgs: imgs.filter(img => img.naturalWidth === 0).length,
        hasForbiddenWords: /Waffo|CreatPlane|WinOS|积分余额|充值套餐/i.test(document.body.innerText),
      };
    `);
    assert.equal(init.shellAttr, "local");
    assert.equal(init.sidebarVisible, true);
    assert.equal(init.topbarHidden, true);
    assert.equal(init.footerHidden, true);
    assert.equal(init.localCatCount, 7);
    assert.equal(init.cardCount, 8);
    assert.ok(init.imgCount >= 4);
    assert.equal(init.brokenImgs, 0);
    assert.equal(init.hasForbiddenWords, false);

    // 2. Keyed DOM identity & scroll continuity on Like + Favorite
    const continuity = await browser.evalJs(`
      window.scrollTo(0, 140);
      const cards = [...document.querySelectorAll('#catalog-grid .entry-card')];
      const cardBefore = cards.find(c => c.querySelector('.entry-title')?.textContent?.includes('玄鳞'));
      const scrollBefore = window.scrollY;
      cardBefore.querySelector('.btn-like').click();
      cardBefore.querySelector('.btn-fav').click();
      await new Promise(r => setTimeout(r, 300));
      const cardAfter = [...document.querySelectorAll('#catalog-grid .entry-card')].find(c => c.querySelector('.entry-title')?.textContent?.includes('玄鳞'));
      const activeBadge = document.querySelector('#local-sidebar .local-nav-item.active .local-nav-count');
      const hasSidebarFav = Boolean(document.querySelector('#local-sidebar [data-local-fav]'));
      const favFilterBtnText = document.querySelector('#btn-filter-fav')?.textContent?.trim() || '';
      const charCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find(c => c.querySelector('.entry-title')?.textContent?.includes('青岚剑宗'));
      const charCardChips = [...(charCard?.querySelectorAll('.entry-meta-chip') || [])].map(s => s.textContent.trim());
      charCard?.querySelector('.entry-thumb-wrap')?.click();
      await new Promise(r => setTimeout(r, 150));
      const detailChips = [...document.querySelectorAll('#entry-detail-badges > *')].map(s => s.textContent.trim());
      const detailHasAuthorTag = detailChips.some(t => t.startsWith('@'));
      const detailDeleteVisible = !document.querySelector('#btn-detail-delete')?.hidden;
      const detailCaptionText = document.querySelector('#detail-img-caption')?.textContent?.trim() || '';
      // Inline rename catalog entry (青岚剑宗) and verify keyed DOM card updates cleanly
      document.querySelector('#btn-entry-rename')?.click();
      await new Promise(r => setTimeout(r, 60));
      const renameInp = document.querySelector('#entry-rename-input');
      renameInp.value = '青岚剑宗 · 冰蓝仙门少年（改名验真）';
      document.querySelector('#btn-entry-rename-save')?.click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelector('#entry-modal-title')?.textContent?.includes('改名验真')) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const renamedModalTitle = document.querySelector('#entry-modal-title')?.textContent?.trim() || '';
      const renamedCardTitle = charCard?.querySelector('.entry-title')?.textContent?.trim() || '';
      // Restore clean title
      document.querySelector('#btn-entry-rename')?.click();
      await new Promise(r => setTimeout(r, 50));
      renameInp.value = '青岚剑宗 · 冰蓝仙门少年';
      document.querySelector('#btn-entry-rename-save')?.click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelector('#entry-modal-title')?.textContent?.trim() === '青岚剑宗 · 冰蓝仙门少年') break;
        await new Promise(r => setTimeout(r, 50));
      }
      document.querySelector('#modal-entry')?.close();
      const taskModalHasFootMeta = Boolean(document.querySelector('#task-modal-foot-meta'));
      const taskModalHasDoneBtn = Boolean(document.querySelector('#modal-task .modal-foot [data-close-modal="modal-task"]'));
      const hasLegacyPublishCheckbox = Boolean(document.querySelector('#entry-admin-publish'));
      return {
        sameNode: cardBefore === cardAfter,
        scrollBefore,
        scrollAfter: window.scrollY,
        likeText: cardAfter.querySelector('.btn-like').textContent,
        favText: cardAfter.querySelector('.btn-fav').textContent,
        theme: document.documentElement.dataset.theme || 'light',
        activeBadgeColor: activeBadge ? getComputedStyle(activeBadge).color : '',
        hasSidebarFav,
        favFilterBtnText,
        charCardLastChip: charCardChips[charCardChips.length - 1] || '',
        detailLastChip: detailChips[detailChips.length - 1] || '',
        detailHasAuthorTag,
        detailDeleteVisible,
        detailCaptionText,
        renamedModalTitle,
        renamedCardTitle,
        taskModalHasFootMeta,
        taskModalHasDoneBtn,
        hasLegacyPublishCheckbox,
      };
    `);
    assert.equal(continuity.sameNode, true, "Like/Favorite must keep keyed card DOM identity");
    assert.equal(continuity.scrollAfter, continuity.scrollBefore, "Like/Favorite must not reset scroll");
    assert.ok(continuity.likeText.includes("♥") && continuity.likeText.includes("1"));
    assert.equal(continuity.favText, "★");
    assert.equal(continuity.activeBadgeColor, "rgb(255, 255, 255)", "Active sidebar count badge must stay crisp white in light mode");
    assert.equal(continuity.hasSidebarFav, false, "Standalone sidebar Favorites item must be removed");
    assert.ok(continuity.favFilterBtnText.includes("(1)"), `Top favorites filter button must show live count (1), got: ${continuity.favFilterBtnText}`);
    assert.equal(continuity.charCardLastChip, "GPT Image 2.5", "Model name must be the last tag on catalog cards");
    assert.equal(continuity.detailLastChip, "GPT Image 2.5", "Model name must be the last tag in entry detail modal");
    assert.equal(continuity.detailHasAuthorTag, false, "Entry detail modal must NOT display redundant @studio author chip");
    assert.equal(continuity.detailDeleteVisible, true, "Entry detail modal must show Delete Card button for local owner");
    assert.ok(!continuity.detailCaptionText.includes("×") && !continuity.detailCaptionText.includes("1K"), `Detail image caption must omit pixel dimensions and 1K, got: ${continuity.detailCaptionText}`);
    assert.ok(continuity.renamedModalTitle.includes("改名验真"), "Inline rename must update detail modal title");
    assert.ok(continuity.renamedCardTitle.includes("改名验真"), "Inline rename must update catalog card in place");
    assert.equal(continuity.taskModalHasFootMeta, false, "Task modal footer must omit redundant mode text");
    assert.equal(continuity.taskModalHasDoneBtn, false, "Task modal footer must omit redundant Done button");
    assert.equal(continuity.hasLegacyPublishCheckbox, false, "Legacy community publish checkbox must be removed");

    // 3. IME composition & focus preservation on #catalog-search
    const ime = await browser.evalJs(`
      const inp = document.querySelector('#catalog-search');
      inp.focus();
      inp.dispatchEvent(new CompositionEvent('compositionstart'));
      inp.value = '玄鳞';
      inp.setSelectionRange(0, 2);
      inp.dispatchEvent(new InputEvent('input'));
      inp.dispatchEvent(new CompositionEvent('compositionend'));
      await new Promise(r => setTimeout(r, 400));
      return {
        focused: document.activeElement === inp,
        cardCount: document.querySelectorAll('#catalog-grid .entry-card').length,
      };
    `);
    assert.equal(ime.focused, true);
    assert.equal(ime.cardCount, 1);

    // 4. Local sidebar category click + favorites stays in current category + clean per-category model pills + Studio (Master Recipes, 12 char & 5 monster layouts incl. M01 hero, draw 4, no 8-card option)
    const studioRes = await browser.evalJs(`
      const searchInp = document.querySelector('#catalog-search');
      searchInp.value = '';
      searchInp.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 250));
      document.querySelector('[data-local-cat="character"]').click();
      await new Promise(r => setTimeout(r, 250));
      const charModelPills = [...document.querySelectorAll('#catalog-model-pills button')].map(b => b.textContent.trim());
      document.querySelector('#btn-filter-fav').click();
      await new Promise(r => setTimeout(r, 200));
      const activeCatAfterFavClick = document.querySelector('#local-sidebar .local-nav-item.active')?.dataset?.localCat;
      document.querySelector('#btn-filter-fav').click();
      await new Promise(r => setTimeout(r, 200));

      document.querySelector('[data-local-cat="monster"]').click();
      await new Promise(r => setTimeout(r, 300));
      const monsterCatCount = document.querySelectorAll('#catalog-grid .entry-card').length;
      const monsterModelPills = [...document.querySelectorAll('#catalog-monster-model-pills button')].map(b => b.textContent.trim());

      document.querySelector('[data-local-tab="studio"]').click();
      await new Promise(r => setTimeout(r, 200));
      const recipeCount = document.querySelectorAll('#master-recipe-pills .recipe-visual-card').length;
      const flavorCount = document.querySelectorAll('#flavor-group-genre button, #flavor-group-render button, #flavor-group-craft button').length;
      const charLayoutCards = [...document.querySelectorAll('#layout-grid .layout-card')];
      const charLayoutCount = charLayoutCards.length;
      const firstCharLayoutText = charLayoutCards[0]?.textContent?.trim() || '';
      const genCountValues = [...document.querySelectorAll('#mix-gen-count option')].map(o => o.value);

      document.querySelector('#studio-subject-tabs [data-studio-subject="monster"]').click();
      await new Promise(r => setTimeout(r, 150));
      const monsterLayouts = [...document.querySelectorAll('#layout-grid .layout-card')];
      const monsterLayoutCount = monsterLayouts.length;
      const firstMonsterLayoutText = monsterLayouts[0]?.textContent?.trim() || '';

      document.querySelector('#btn-generate-candidates').click();
      await new Promise(r => setTimeout(r, 200));
      const candCards = [...document.querySelectorAll('#candidates-grid .cand-card')];
      const candCount = candCards.length;
      const firstCandHeadRect = candCards[0]?.querySelector('.cand-headline')?.getBoundingClientRect();
      const firstCandBadgesRect = candCards[0]?.querySelector('.cand-badges')?.getBoundingClientRect();
      const firstCandTopHasBadges = Boolean(candCards[0]?.querySelector('.cand-top-bar .cand-badges'));
      const candCardBadgesBelowTitle = Boolean(
        firstCandHeadRect && firstCandBadgesRect &&
        firstCandBadgesRect.top >= firstCandHeadRect.bottom - 1 &&
        Math.abs(firstCandBadgesRect.left - firstCandHeadRect.left) <= 2
      );
      // Open candidate modal & test tag alignment below title + inline rename
      candCards[0]?.click();
      await new Promise(r => setTimeout(r, 120));
      const modalTitleRect = document.querySelector('#cand-modal-title')?.getBoundingClientRect();
      const modalBadgesRect = document.querySelector('#cand-modal-badges')?.getBoundingClientRect();
      const candModalBadgesBelowTitle = Boolean(
        modalTitleRect && modalBadgesRect &&
        modalBadgesRect.top >= modalTitleRect.bottom - 1 &&
        Math.abs(modalBadgesRect.left - modalTitleRect.left) <= 2
      );
      document.querySelector('#btn-cand-rename')?.click();
      await new Promise(r => setTimeout(r, 50));
      const candRenameInp = document.querySelector('#cand-rename-input');
      candRenameInp.value = '自定义神兽名';
      document.querySelector('#btn-cand-rename-save')?.click();
      await new Promise(r => setTimeout(r, 80));
      const candRenamedHeadline = candCards[0]?.querySelector('.cand-headline')?.textContent?.trim() || '';
      document.querySelector('#modal-candidate')?.close();
      document.querySelector('#btn-select-all-cards')?.click();
      await new Promise(r => setTimeout(r, 120));
      const modelOptionMetas = [...document.querySelectorAll('#gen-model option')].map(o => o.dataset.meta || '');
      const modelOptionSummaries = [...document.querySelectorAll('#gen-model option')].map(o => o.dataset.summary || '');
      const quote1k = document.querySelector('#gen-quote-text')?.textContent?.trim() || '';
      const resSel = document.querySelector('#gen-resolution');
      resSel.value = '2K';
      resSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 120));
      const quote2k = document.querySelector('#gen-quote-text')?.textContent?.trim() || '';
      return { activeCatAfterFavClick, charModelPills, monsterModelPills, monsterCatCount, recipeCount, flavorCount, charLayoutCount, firstCharLayoutText, genCountValues, monsterLayoutCount, firstMonsterLayoutText, candCount, firstCandTopHasBadges, candCardBadgesBelowTitle, candModalBadgesBelowTitle, candRenamedHeadline, modelOptionMetas, modelOptionSummaries, quote1k, quote2k };
    `);
    assert.equal(studioRes.activeCatAfterFavClick, "character", "Clicking Favorites toolbar button inside Character must keep Character highlighted in sidebar");
    assert.deepEqual(studioRes.charModelPills, ["全部", "OpenAI GPT Image", "Google Nano Banana"]);
    assert.deepEqual(studioRes.monsterModelPills, ["全部", "OpenAI GPT Image", "Google Nano Banana"]);
    assert.equal(studioRes.monsterCatCount, 2);
    assert.ok(studioRes.recipeCount >= 4, "Master Style Recipes must render in Studio");
    assert.ok(studioRes.flavorCount >= 6, "Aesthetic Flavors must render in Studio");
    assert.equal(studioRes.charLayoutCount, 12);
    assert.ok(studioRes.firstCharLayoutText.includes("R01"), `Character layouts must use unified R01–R12 codes, got: ${studioRes.firstCharLayoutText}`);
    assert.deepEqual(studioRes.genCountValues, ["1", "4"], "8-card option must be removed, leaving 1 and 4");
    assert.equal(studioRes.monsterLayoutCount, 5, "Monster Studio must include M01 Hero Key Art + 4 turnaround layouts");
    assert.ok(studioRes.firstMonsterLayoutText.includes("M01") && studioRes.firstMonsterLayoutText.includes("主立绘"));
    assert.equal(studioRes.candCount, 4);
    assert.equal(studioRes.firstCandTopHasBadges, false, "Candidate card tags must not crowd inside top bar beside layout pill");
    assert.equal(studioRes.candCardBadgesBelowTitle, true, "Candidate card tags must sit cleanly aligned below card headline");
    assert.equal(studioRes.candModalBadgesBelowTitle, true, "Candidate modal tags must sit cleanly aligned below modal title");
    assert.equal(studioRes.candRenamedHeadline, "自定义神兽名", "Candidate inline rename must update card headline");
    assert.ok(studioRes.modelOptionMetas.every((m) => !/yir\.ai|openai\/|google\//i.test(m)), "Model dropdown must not display verbose Yir.ai/openai IDs");
    assert.equal(studioRes.modelOptionSummaries.length, 5);
    assert.ok(studioRes.modelOptionSummaries.every((s) => s.length >= 10), "All 5 Studio model options must include concise strengths descriptions in dropdown");
    assert.ok(studioRes.quote1k.includes("$0.034"), `1K batch estimate should show $0.034, got: ${studioRes.quote1k}`);
    assert.ok(studioRes.quote2k.includes("$0.06"), `2K batch estimate should scale to $0.06, got: ${studioRes.quote2k}`);

    // 4b. Trait provenance loop: extract from seed_char_jianzong -> catalog badge + partsFilter -> Admin Parts slot pills, source jump & inline edit -> Studio Step 2 option thumb + Source Card button
    const provRes = await browser.evalJs(`
      // Extract & save parts from 青岚剑宗 detail modal
      document.querySelector('[data-local-cat="character"]').click();
      await new Promise(r => setTimeout(r, 250));
      const charCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find(c => c.querySelector('.entry-title')?.textContent?.includes('青岚剑宗'));
      charCard.querySelector('.entry-thumb-wrap').click();
      await new Promise(r => setTimeout(r, 150));
      document.querySelector('#btn-detail-learn').click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#admin-learn-extracted .learn-extracted-card').length >= 2) break;
        await new Promise(r => setTimeout(r, 60));
      }
      // Verify editable slot dropdown & same-slot merge button on extraction preview
      const extractedCardsBeforeMerge = [...document.querySelectorAll('#admin-learn-extracted .learn-extracted-card')];
      const extractedSlotSelectCount = extractedCardsBeforeMerge.filter(c => c.querySelector('select.learn-slot-select')).length;
      const firstSlotVal = extractedCardsBeforeMerge[0]?.querySelector('select.learn-slot-select')?.value || '';
      const secondSel = extractedCardsBeforeMerge[1]?.querySelector('select.learn-slot-select');
      let mergeBtnVisibleBeforeClick = false;
      let mergedCountAfterClick = extractedCardsBeforeMerge.length;
      let mergedContainsSeparator = false;
      if (secondSel && firstSlotVal) {
        secondSel.value = firstSlotVal;
        secondSel.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(r => setTimeout(r, 80));
        const mergeBtn = document.querySelector('#btn-admin-merge-parts');
        mergeBtnVisibleBeforeClick = Boolean(mergeBtn && !mergeBtn.hidden);
        if (mergeBtnVisibleBeforeClick) {
          mergeBtn.click();
          await new Promise(r => setTimeout(r, 80));
          const afterCards = [...document.querySelectorAll('#admin-learn-extracted .learn-extracted-card')];
          mergedCountAfterClick = afterCards.length;
          mergedContainsSeparator = Boolean(afterCards[0]?.querySelector('.learn-desc-ta')?.value?.includes('；'));
        }
      }
      document.querySelector('#btn-admin-save-parts').click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#admin-learned-parts-list .learned-part-item').length >= 1) break;
        await new Promise(r => setTimeout(r, 60));
      }

      // Admin Parts: check slot pills, source card group jump, and inline edit
      const slotPillCount = document.querySelectorAll('#admin-parts-slot-pills .pill-btn').length;
      const firstGroup = document.querySelector('#admin-learned-parts-list .parts-source-group');
      const firstRow = document.querySelector('#admin-learned-parts-list .learned-part-item');
      const sourceBtn = firstGroup ? firstGroup.querySelector('.parts-group-open-btn') : firstRow.querySelector('.learned-part-source-btn');
      const sourceBtnVisible = Boolean(sourceBtn && !sourceBtn.hidden);
      sourceBtn.click();
      await new Promise(r => setTimeout(r, 200));
      const jumpedFromPartsTitle = document.querySelector('#modal-entry')?.open ? document.querySelector('#entry-modal-title')?.textContent?.trim() : '';
      const detailLearnLabelAfter = document.querySelector('#btn-detail-learn')?.textContent?.trim() || '';
      document.querySelector('#modal-entry')?.close();

      // Inline edit first learned part (preserving DOM node identity)
      firstRow.querySelector('.learned-part-edit').click();
      await new Promise(r => setTimeout(r, 80));
      const labelInp = firstRow.querySelector('.learned-part-edit-label');
      labelInp.value = '青岚精修短标';
      labelInp.dispatchEvent(new Event('input', { bubbles: true }));
      firstRow.querySelector('.learned-part-edit-save').click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelector('#admin-learned-parts-list .learned-part-title')?.textContent?.includes('青岚精修短标')) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const editedRowSameNode = document.querySelector('#admin-learned-parts-list .learned-part-item') === firstRow;
      const editedTitle = firstRow.querySelector('.learned-part-title')?.textContent?.trim() || '';

      // Catalog: verify 已拆 N 部件 badge & partsFilter=extracted
      document.querySelector('[data-local-cat=""]').click();
      await new Promise(r => setTimeout(r, 250));
      const pf = document.querySelector('#catalog-parts-filter');
      pf.value = 'extracted';
      pf.dispatchEvent(new Event('change', { bubbles: true }));
      for (let i = 0; i < 30; i++) {
        if (document.querySelectorAll('#catalog-grid .entry-card').length === 1) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const extractedCards = [...document.querySelectorAll('#catalog-grid .entry-card')];
      const extractedBadgeText = extractedCards[0]?.querySelector('.entry-parts-badge')?.textContent?.trim() || '';
      pf.value = '';
      pf.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 200));

      // Studio Step 2: verify unified SVG slot icons (8 char + 7 monster), + Append mode stacking, & sourced ★ option
      document.querySelector('[data-local-tab="studio"]').click();
      await new Promise(r => setTimeout(r, 200));
      document.querySelector('#studio-subject-tabs [data-studio-subject="character"]').click();
      await new Promise(r => setTimeout(r, 200));
      const charSlotIconCount = document.querySelectorAll('#slots-grid .slot-card .slot-icon svg').length;

      // Test + Append multi-select popover (multi checkmarks staying open, joined trigger label, removable chips, preserving DOM identity)
      const appendCard = [...document.querySelectorAll('#slots-grid .slot-card')].find(c => c.querySelectorAll('select option').length >= 3);
      let appendStackedBoth = false;
      let appendSameCardNode = false;
      let multiPopoverStayedOpen = false;
      let multiCheckedCount = 0;
      let multiTriggerLabel = '';
      let multiChipCount = 0;
      let chipRemovedFirstCleanly = false;
      if (appendCard) {
        const appendBtn = appendCard.querySelector('.btn-slot-append');
        const sel = appendCard.querySelector('select.slot-preset');
        const trigger = appendCard.querySelector('button.ui-select-trigger.slot-preset');
        const ta = appendCard.querySelector('textarea.slot-textarea');
        const opt1 = sel.options[1]?.value || '';
        const opt2 = sel.options[2]?.value || '';
        ta.value = '';
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        appendBtn.click();
        await new Promise(r => setTimeout(r, 80));
        trigger.click();
        await new Promise(r => setTimeout(r, 80));
        const pop = document.querySelector('.ui-select-popover.is-multi');
        const popOpts = pop ? [...pop.querySelectorAll('.ui-select-option')] : [];
        if (popOpts.length >= 2) {
          popOpts[0].click();
          await new Promise(r => setTimeout(r, 60));
          multiPopoverStayedOpen = Boolean(!pop.hidden && pop.querySelectorAll('.ui-select-option').length >= 2);
          popOpts[1].click();
          await new Promise(r => setTimeout(r, 80));
          multiCheckedCount = pop.querySelectorAll('.ui-select-option.is-selected').length;
          multiTriggerLabel = trigger.querySelector('.ui-select-trigger-label')?.textContent?.trim() || '';
          pop.querySelector('.ui-select-multi-done')?.click();
          await new Promise(r => setTimeout(r, 60));
        }
        appendStackedBoth = Boolean(opt1 && opt2 && ta.value.includes(opt1) && ta.value.includes(opt2));
        multiChipCount = appendCard.querySelectorAll('.slot-selected-chips .slot-chip').length;
        // Click × on first chip to remove only opt1 while keeping opt2
        appendCard.querySelector('.slot-selected-chips .slot-chip-remove')?.click();
        await new Promise(r => setTimeout(r, 80));
        const chipsAfterRemove = appendCard.querySelectorAll('.slot-selected-chips .slot-chip').length;
        chipRemovedFirstCleanly = Boolean(chipsAfterRemove === 1 && !ta.value.includes(opt1) && ta.value.includes(opt2));
        appendSameCardNode = [...document.querySelectorAll('#slots-grid .slot-card')].includes(appendCard);
        appendBtn.click(); // restore replace mode
        await new Promise(r => setTimeout(r, 60));
      }

      document.querySelector('#studio-subject-tabs [data-studio-subject="monster"]').click();
      await new Promise(r => setTimeout(r, 150));
      const monsterSlotIconCount = document.querySelectorAll('#slots-grid .slot-card .slot-icon svg').length;
      document.querySelector('#studio-subject-tabs [data-studio-subject="character"]').click();
      await new Promise(r => setTimeout(r, 150));

      const sourcedOpt = [...document.querySelectorAll('#slots-grid select option')].find(o => o.dataset.thumb && o.textContent.includes('★'));
      let studioSourceOpenedTitle = '';
      if (sourcedOpt) {
        const sel = sourcedOpt.parentElement;
        sel.value = sourcedOpt.value;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(r => setTimeout(r, 120));
        const slotSrcBtn = sel.closest('.slot-card')?.querySelector('.btn-slot-source');
        if (slotSrcBtn && !slotSrcBtn.hidden) {
          slotSrcBtn.click();
          await new Promise(r => setTimeout(r, 200));
          studioSourceOpenedTitle = document.querySelector('#modal-entry')?.open ? document.querySelector('#entry-modal-title')?.textContent?.trim() : '';
          document.querySelector('#modal-entry')?.close();
        }
      }

      // Two-step entry delete in detail modal on a seed card (use seed_voice_calm)
      document.querySelector('[data-local-cat="voice"]').click();
      await new Promise(r => setTimeout(r, 250));
      const voiceCountBefore = document.querySelectorAll('#catalog-grid .entry-card').length;
      document.querySelector('#catalog-grid .entry-card .entry-thumb-wrap')?.click();
      await new Promise(r => setTimeout(r, 150));
      const delBtn = document.querySelector('#btn-detail-delete');
      delBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const armedText = delBtn.textContent.trim();
      delBtn.click();
      await new Promise(r => setTimeout(r, 300));
      const voiceCountAfter = document.querySelectorAll('#catalog-grid .entry-card').length;

      return {
        extractedSlotSelectCount,
        extractedCountBeforeMerge: extractedCardsBeforeMerge.length,
        mergeBtnVisibleBeforeClick,
        mergedCountAfterClick,
        mergedContainsSeparator,
        charSlotIconCount,
        monsterSlotIconCount,
        appendStackedBoth,
        appendSameCardNode,
        multiPopoverStayedOpen,
        multiCheckedCount,
        multiTriggerLabel,
        multiChipCount,
        chipRemovedFirstCleanly,
        slotPillCount,
        sourceBtnVisible,
        jumpedFromPartsTitle,
        detailLearnLabelAfter,
        editedRowSameNode,
        editedTitle,
        extractedCardCount: extractedCards.length,
        extractedBadgeText,
        hasSourcedThumb: Boolean(sourcedOpt?.dataset?.thumb),
        studioSourceOpenedTitle,
        voiceCountBefore,
        armedText,
        voiceCountAfter,
      };
    `);
    assert.ok(provRes.extractedSlotSelectCount >= 2, "Extraction preview cards must render editable slot dropdowns");
    assert.equal(provRes.mergeBtnVisibleBeforeClick, true, "Reassigning 2 extracted cards to same slot must reveal Merge Same-Slot button");
    assert.equal(provRes.mergedCountAfterClick, provRes.extractedCountBeforeMerge - 1, "Clicking Merge Same-Slot must combine duplicate-slot cards");
    assert.equal(provRes.mergedContainsSeparator, true, "Merged extracted card must join both fragments cleanly");
    assert.equal(provRes.charSlotIconCount, 8, "All 8 character Step 2 slots must render inline SVG icons");
    assert.equal(provRes.monsterSlotIconCount, 7, "All 7 monster Step 2 slots must render inline SVG icons");
    assert.equal(provRes.appendStackedBoth, true, "Enabling + Append on a Step 2 slot must stack multiple presets without overwriting");
    assert.equal(provRes.multiPopoverStayedOpen, true, "Multi-select popover must stay open while ticking multiple presets");
    assert.equal(provRes.multiCheckedCount, 2, "Multi-select popover must display checkmarks on all selected presets");
    assert.ok(provRes.multiTriggerLabel.includes("、") && provRes.multiTriggerLabel.includes("(2)"), `Multi-select trigger must show ` + "`、`" + ` joined label + count, got: ${provRes.multiTriggerLabel}`);
    assert.equal(provRes.multiChipCount, 2, "Slot must render 2 removable chips for 2 active presets");
    assert.equal(provRes.chipRemovedFirstCleanly, true, "Clicking × on first chip must remove only the first preset cleanly");
    assert.equal(provRes.appendSameCardNode, true, "Slot + Append interaction must preserve keyed DOM card identity");
    assert.ok(provRes.slotPillCount >= 2, "Admin Parts must render slot count pills");
    assert.equal(provRes.sourceBtnVisible, true, "Learned part extracted from catalog card must show source card chip");
    assert.ok(provRes.jumpedFromPartsTitle.includes("青岚剑宗"), "Clicking source card chip must open original card modal");
    assert.ok(provRes.detailLearnLabelAfter.includes("已拆"), `Detail extract button must reflect extracted count, got: ${provRes.detailLearnLabelAfter}`);
    assert.equal(provRes.editedRowSameNode, true, "Inline edit save must preserve keyed DOM node identity");
    assert.ok(provRes.editedTitle.includes("青岚精修短标"));
    assert.equal(provRes.extractedCardCount, 1);
    assert.ok(provRes.extractedBadgeText.includes("已拆"));
    assert.equal(provRes.hasSourcedThumb, true, "Studio Step 2 sourced ★ part option must carry data-thumb");
    assert.ok(provRes.studioSourceOpenedTitle.includes("青岚剑宗"), "Studio Step 2 Source Card button must open original card modal");
    assert.equal(provRes.voiceCountBefore, 1);
    assert.ok(provRes.armedText.includes("确认删除"));
    assert.equal(provRes.voiceCountAfter, 0, "Two-step Delete Card must remove entry from catalog");

    // Clear seeded LLM key before Step 5 so Site AI Settings tests the full empty-key error -> fill -> OK flow
    app.ai.saveAdminAiConfig({ clearApiKey: true });

    // 5. Original Site AI Settings via local sidebar (5 Yir image presets + GPT flagship/mini LLM options)
    const aiCfgRes = await browser.evalJs(`
      document.querySelector('[data-local-admin="ai-config"]').click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelectorAll('#admin-ai-presets-rows .ai-preset-row').length >= 5) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const llmSelect = document.querySelector('#admin-chat-model');
      const llmOpts = [...llmSelect.querySelectorAll('option')];
      const llmIds = llmOpts.map(o => o.value);
      const sonnetOpt = llmOpts.find(o => o.value === 'anthropic/claude-sonnet-5.5');
      const sonnetOptMeta = sonnetOpt?.dataset.meta || '';
      const sonnetOptText = sonnetOpt?.textContent || '';

      // Switch to Claude Sonnet 5.5 -> verify live price bar, closed trigger meta, and DOM identity continuity
      const metaBox = document.querySelector('#admin-chat-model-meta');
      const prevRowNode = metaBox?.querySelector('.ai-llm-price-row');
      llmSelect.value = 'anthropic/claude-sonnet-5.5';
      llmSelect.dispatchEvent(new Event('change', { bubbles: true }));
      const sameRowNodeAfterSonnet = prevRowNode ? metaBox?.querySelector('.ai-llm-price-row') === prevRowNode : true;
      const sonnetMetaText = metaBox?.innerText || '';
      const sonnetTriggerMeta = document.querySelector('.ui-select-trigger[data-select-for="admin-chat-model"] .ui-select-trigger-meta')?.textContent?.trim() || '';

      // Switch to text-only DeepSeek V4 Pro -> verify price & warn badge update in place without rebuilding select
      const rowBeforeDeepseek = metaBox?.querySelector('.ai-llm-price-row');
      llmSelect.value = 'deepseek/deepseek-v4-pro';
      llmSelect.dispatchEvent(new Event('change', { bubbles: true }));
      const sameRowNodeAfterDeepseek = metaBox?.querySelector('.ai-llm-price-row') === rowBeforeDeepseek;
      const deepseekMetaText = metaBox?.innerText || '';
      const deepseekHasWarnVision = Boolean(metaBox?.querySelector('.ai-llm-tag.is-warn'));

      // Switch back to Claude Sonnet 5.5 and fetch live models -> verify live gateway price refreshes while preserving selection
      llmSelect.value = 'anthropic/claude-sonnet-5.5';
      llmSelect.dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('#btn-admin-fetch-llms').click();
      for (let i = 0; i < 30; i++) {
        if ((metaBox?.innerText || '').includes('$1.40')) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const liveMetaText = metaBox?.innerText || '';
      const liveSelectedAfterFetch = llmSelect.value;
      const liveTriggerMeta = document.querySelector('.ui-select-trigger[data-select-for="admin-chat-model"] .ui-select-trigger-meta')?.textContent?.trim() || '';
      const desktopOverflowX = document.documentElement.scrollWidth > window.innerWidth;

      // Test inline connectivity status banners (Yir OK + LLM error then OK)
      const yirInput = document.querySelector('#admin-yir-key');
      yirInput.value = 'sk-yir-demo';
      yirInput.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#btn-admin-test-yir').click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelector('#admin-yir-test-result')?.classList.contains('is-ok')) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const yirBannerOk = document.querySelector('#admin-yir-test-result')?.classList.contains('is-ok') || false;
      const yirBannerText = document.querySelector('#admin-yir-test-result')?.textContent || '';

      document.querySelector('#btn-admin-test-rh').click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelector('#admin-rh-test-result')?.classList.contains('is-error')) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const rhBannerErr = document.querySelector('#admin-rh-test-result')?.classList.contains('is-error') || false;

      const rhInput = document.querySelector('#admin-rh-key');
      rhInput.value = 'sk-rh-demo';
      rhInput.dispatchEvent(new Event('input', { bubbles: true }));
      const rhClearedOnInput = document.querySelector('#admin-rh-test-result')?.hidden || false;
      document.querySelector('#btn-admin-test-rh').click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelector('#admin-rh-test-result')?.classList.contains('is-ok')) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const rhBannerOk = document.querySelector('#admin-rh-test-result')?.classList.contains('is-ok') || false;

      const yirGetLink = document.querySelector('#link-admin-get-yir-key');
      const rhGetLink = document.querySelector('#link-admin-get-rh-key');
      const priceInputCount = document.querySelectorAll('#admin-ai-presets-rows .ai-preset-price-input').length;
      const priceChipCount = document.querySelectorAll('#admin-ai-presets-rows .ai-preset-price-chip').length;
      const firstRowBeforeRefresh = document.querySelector('#admin-ai-presets-rows .ai-preset-row');
      document.querySelector('#btn-admin-fetch-image-prices')?.click();
      for (let i = 0; i < 30; i++) {
        if ((firstRowBeforeRefresh?.innerText || '').includes('$0.0091')) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const samePresetRowAfterRefresh = document.querySelector('#admin-ai-presets-rows .ai-preset-row') === firstRowBeforeRefresh;
      const firstPresetPriceText = firstRowBeforeRefresh?.querySelector('.ai-preset-prices')?.innerText || '';

      // Save Yir key and verify bottom-left sidebar Yir.ai live balance widget populates
      document.querySelector('#btn-admin-save-ai').click();
      for (let i = 0; i < 40; i++) {
        const val = document.querySelector('#local-yir-balance-val')?.textContent?.trim() || '';
        if (val.includes('$12.50')) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const balanceBarVisible = !document.querySelector('#local-yir-balance-bar')?.hidden;
      const balanceValText = document.querySelector('#local-yir-balance-val')?.textContent?.trim() || '';

      return {
        aiViewVisible: !document.querySelector('#admin-view-ai-config').hidden,
        hasYirKey: !!document.querySelector('#admin-yir-key'),
        hasRhKey: !!document.querySelector('#admin-rh-key'),
        yirGetHref: yirGetLink?.getAttribute('href') || '',
        yirGetTarget: yirGetLink?.getAttribute('target') || '',
        rhGetHref: rhGetLink?.getAttribute('href') || '',
        rhGetTarget: rhGetLink?.getAttribute('target') || '',
        presetRows: document.querySelectorAll('#admin-ai-presets-rows .ai-preset-row').length,
        presetDescCount: [...document.querySelectorAll('#admin-ai-presets-rows .ai-preset-desc')].filter(el => !el.hidden && el.textContent.trim().length >= 10).length,
        priceInputCount,
        priceChipCount,
        samePresetRowAfterRefresh,
        firstPresetPriceText,
        balanceBarVisible,
        balanceValText,
        llmIds,
        sonnetOptMeta,
        sonnetOptText,
        sameRowNodeAfterSonnet,
        sonnetMetaText,
        sonnetTriggerMeta,
        sameRowNodeAfterDeepseek,
        deepseekMetaText,
        deepseekHasWarnVision,
        liveMetaText,
        liveSelectedAfterFetch,
        liveTriggerMeta,
        desktopOverflowX,
        invitesTabHidden: document.querySelector('#btn-admin-tab-invites').hidden,
        yirBannerOk,
        yirBannerText,
        rhBannerErr,
        rhClearedOnInput,
        rhBannerOk,
      };
    `);
    assert.equal(aiCfgRes.aiViewVisible, true);
    assert.equal(aiCfgRes.hasYirKey, true);
    assert.equal(aiCfgRes.hasRhKey, true);
    assert.equal(aiCfgRes.yirGetHref, "https://yir.ai/");
    assert.equal(aiCfgRes.yirGetTarget, "_blank");
    assert.equal(aiCfgRes.rhGetHref, "https://www.runninghub.ai/");
    assert.equal(aiCfgRes.rhGetTarget, "_blank");
    assert.equal(aiCfgRes.presetRows, 5);
    assert.equal(aiCfgRes.presetDescCount, 5, "All 5 curated image presets in Site AI Settings must display strengths descriptions");
    assert.equal(aiCfgRes.priceInputCount, 0, "Manual image price inputs must be removed in favor of auto-fetched live pricing");
    assert.equal(aiCfgRes.priceChipCount, 15, "5 models x 3 resolutions (1K/2K/4K) auto-fetched read-only price chips");
    assert.equal(aiCfgRes.samePresetRowAfterRefresh, true, "Refreshing live image prices must update preset chips in place without remounting rows");
    assert.ok(aiCfgRes.firstPresetPriceText.includes("$0.0091") && aiCfgRes.firstPresetPriceText.includes("$0.017") && !aiCfgRes.firstPresetPriceText.includes("APIMart") && !aiCfgRes.firstPresetPriceText.includes("实时价"), `Live image price chips mismatch: ${aiCfgRes.firstPresetPriceText}`);
    assert.equal(aiCfgRes.balanceBarVisible, true, "Left sidebar bottom Yir.ai balance card must show once configured");
    assert.equal(aiCfgRes.balanceValText, "$12.50");
    assert.ok(aiCfgRes.sonnetOptMeta.includes("$1.60") && aiCfgRes.sonnetOptMeta.includes("$8.00"), `LLM option meta must display token price, got: ${aiCfgRes.sonnetOptMeta}`);
    assert.ok(aiCfgRes.sonnetOptText.includes("$1.60"), "Native option textContent must also carry token pricing");
    assert.equal(aiCfgRes.sameRowNodeAfterSonnet, true, "Switching LLM must update price bar in place without remounting");
    assert.ok(aiCfgRes.sonnetMetaText.includes("$1.60") && aiCfgRes.sonnetMetaText.includes("$8.00") && aiCfgRes.sonnetMetaText.includes("支持看图"), `Sonnet price bar mismatch: ${aiCfgRes.sonnetMetaText}`);
    assert.ok(aiCfgRes.sonnetTriggerMeta.includes("$1.60") && aiCfgRes.sonnetTriggerMeta.includes("$8.00"), `Closed LLM trigger must show selected model price, got: ${aiCfgRes.sonnetTriggerMeta}`);
    assert.equal(aiCfgRes.sameRowNodeAfterDeepseek, true, "Switching to text-only LLM must preserve price row DOM identity");
    assert.ok(aiCfgRes.deepseekMetaText.includes("$0.60") && aiCfgRes.deepseekMetaText.includes("$1.79"), `DeepSeek price bar mismatch: ${aiCfgRes.deepseekMetaText}`);
    assert.equal(aiCfgRes.deepseekHasWarnVision, true, "Text-only LLM must display non-vision warning pill");
    assert.equal(aiCfgRes.liveSelectedAfterFetch, "anthropic/claude-sonnet-5.5", "Fetching live models must preserve user's selected LLM");
    assert.ok(aiCfgRes.liveMetaText.includes("$1.40") && aiCfgRes.liveMetaText.includes("$7.00") && aiCfgRes.liveMetaText.includes("实时网关价"), `Live fetch must update LLM price bar, got: ${aiCfgRes.liveMetaText}`);
    assert.ok(aiCfgRes.liveTriggerMeta.includes("$1.40"), `Closed trigger must reflect live refreshed price, got: ${aiCfgRes.liveTriggerMeta}`);
    assert.equal(aiCfgRes.desktopOverflowX, false, "Site AI Settings LLM price bar must not cause horizontal overflow at 1280x790");

    // Verify Site AI Settings LLM price bar at narrow 720x520 viewport with zero horizontal overflow
    await browser.setViewport(720, 520);
    const narrowAiOverflow = await browser.evalJs(`
      await new Promise(r => setTimeout(r, 80));
      const metaRect = document.querySelector('#admin-chat-model-meta')?.getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        metaVisible: Boolean(metaRect && metaRect.width > 120 && metaRect.height > 20),
      };
    `);
    assert.equal(narrowAiOverflow.overflowX, false, "Site AI Settings LLM price bar must fit cleanly at 720x520 without horizontal overflow");
    assert.equal(narrowAiOverflow.metaVisible, true, "LLM price bar must stay visible at 720x520");
    await browser.setViewport(1280, 790);

    // 5a. Local Entries Manager & Recipes/Health wording: zero online-only guest/member/moderation leaks
    const localEntriesCheck = await browser.evalJs(`
      document.querySelector('[data-local-admin="moderation"]').click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#admin-local-entries-list .admin-gp-row').length >= 1) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const gpCardHidden = Boolean(document.querySelector('#admin-guest-public-card')?.hidden);
      const pendingCardHidden = Boolean(document.querySelector('#admin-pending-card')?.hidden);
      const localCardVisible = !document.querySelector('#admin-local-entries-card')?.hidden;
      const modTabText = document.querySelector('#btn-admin-tab-moderation')?.textContent?.trim() || '';
      const healthTabText = document.querySelector('#btn-admin-tab-health')?.textContent?.trim() || '';
      const localViewText = document.querySelector('#admin-local-entries-card')?.innerText || '';
      const hasOnlineLeaks = /游客免费|会员专属|仅会员可见|官方词库|待审核|待审词库中/.test(localViewText);

      // Click "+ 新建素材条目" -> verify guestPublic checkbox hidden & direct publish into local list
      document.querySelector('#btn-admin-local-create-entry').click();
      await new Promise(r => setTimeout(r, 80));
      const modalTitle = document.querySelector('#entry-modal-title')?.textContent?.trim() || '';
      const modalNotice = document.querySelector('#entry-submit-notice')?.textContent?.trim() || '';
      const guestCheckboxHidden = Boolean(document.querySelector('#entry-guest-public-wrap')?.hidden);
      document.querySelector('#entry-title').value = '本机直发测试设定';
      document.querySelector('#entry-body').value = '16:9 横版本机测试提示词，确认直接上架无待审。';
      document.querySelector('#btn-entry-submit-confirm').click();
      for (let i = 0; i < 40; i++) {
        if (!document.querySelector('#modal-entry').open && [...document.querySelectorAll('#admin-local-entries-list .admin-gp-title-btn')].some(b => b.textContent.includes('本机直发测试设定'))) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const createdInList = [...document.querySelectorAll('#admin-local-entries-list .admin-gp-title-btn')].some(b => b.textContent.includes('本机直发测试设定'));
      const createdBtn = [...document.querySelectorAll('#admin-local-entries-list .admin-gp-title-btn')].find(b => b.textContent.includes('本机直发测试设定'));
      createdBtn?.click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelector('#modal-entry').open) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const detailGuestBtnHidden = Boolean(document.querySelector('#btn-detail-guest-public')?.hidden);
      document.querySelector('#modal-entry')?.close();

      // Master Recipes tab defaults to published (not pending) and has no "待审核" wording
      document.querySelector('[data-local-admin="recipes"]').click();
      await new Promise(r => setTimeout(r, 180));
      const activeRecipePill = document.querySelector('#admin-recipes-status-pills .pill-btn.active')?.textContent?.trim() || '';
      const recipePillsText = document.querySelector('#admin-recipes-status-pills')?.innerText || '';
      const saveStudioBtnText = document.querySelector('#btn-save-studio-recipe')?.textContent?.trim() || '';

      return {
        gpCardHidden,
        pendingCardHidden,
        localCardVisible,
        modTabText,
        healthTabText,
        hasOnlineLeaks,
        modalTitle,
        modalNotice,
        guestCheckboxHidden,
        createdInList,
        detailGuestBtnHidden,
        activeRecipePill,
        recipePillsText,
        saveStudioBtnText,
      };
    `);
    assert.equal(localEntriesCheck.gpCardHidden, true, "Local mode must hide online Guest-Public card");
    assert.equal(localEntriesCheck.pendingCardHidden, true, "Local mode must hide online Official Catalog pending card");
    assert.equal(localEntriesCheck.localCardVisible, true, "Local mode must show clean Local Entries Manager");
    assert.equal(localEntriesCheck.modTabText, "素材条目管理");
    assert.equal(localEntriesCheck.healthTabText, "本机运行状态");
    assert.equal(localEntriesCheck.hasOnlineLeaks, false, "Local Entries view must have zero guest/member/moderation wording");
    assert.equal(localEntriesCheck.modalTitle, "新建本地素材条目");
    assert.ok(!/官方|会员|待审/.test(localEntriesCheck.modalNotice), `Unexpected notice in local create modal: ${localEntriesCheck.modalNotice}`);
    assert.equal(localEntriesCheck.guestCheckboxHidden, true, "Local mode entry submit modal must hide guest-public checkbox");
    assert.equal(localEntriesCheck.createdInList, true, "Newly created local entry must appear directly in Local Entries Manager");
    assert.equal(localEntriesCheck.detailGuestBtnHidden, true, "Local mode entry detail modal must hide Guest-Free toggle");
    assert.ok(localEntriesCheck.activeRecipePill.includes("已上架"), `Local Master Recipes must default to Published pill, got: ${localEntriesCheck.activeRecipePill}`);
    assert.ok(!localEntriesCheck.recipePillsText.includes("待审核"), `Local Master Recipes pills must not show 待审核, got: ${localEntriesCheck.recipePillsText}`);
    assert.equal(localEntriesCheck.saveStudioBtnText, "⭐ 存为大师配方");

    // 5a-2. Pure-AI UI checks + One-click Distill Recipe from Entry (with Vision check & strict no-source-cover) + Studio Multi-Recipe Combo (max 3) + AI Auto-Match row + 2000-char warning
    const aiRecipeRes = await browser.evalJs(`
      // Verify old local rule fallback checkboxes are completely removed
      const hasOldPartsUseAi = Boolean(document.querySelector('#admin-learn-use-ai'));
      const hasOldRecipeUseAi = Boolean(document.querySelector('#admin-recipe-use-ai'));

      // Distill Master Recipe directly from 青岚剑宗 catalog card (using UI-saved LLM key from Step 5)
      document.querySelector('[data-local-cat="character"]').click();
      await new Promise(r => setTimeout(r, 250));
      const charCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find(c => c.querySelector('.entry-title')?.textContent?.includes('青岚剑宗'));
      charCard.querySelector('.entry-thumb-wrap').click();
      await new Promise(r => setTimeout(r, 150));
      const distillBtnVisible = Boolean(document.querySelector('#btn-detail-distill-recipe') && !document.querySelector('#btn-detail-distill-recipe').hidden);
      document.querySelector('#btn-detail-distill-recipe').click();
      for (let i = 0; i < 40; i++) {
        if (!document.querySelector('#admin-recipe-draft-box')?.hidden) break;
        await new Promise(r => setTimeout(r, 80));
      }
      const sourceBarVisible = Boolean(document.querySelector('#admin-recipe-source-img-bar') && !document.querySelector('#admin-recipe-source-img-bar').hidden);
      const draftBoxText = document.querySelector('#admin-recipe-draft-box')?.textContent || '';
      const visionBadgeShown = draftBoxText.includes('已视觉核验') || draftBoxText.includes('Vision Verified');
      const suitabilityShown = draftBoxText.includes('高迁移度');
      const draftSwatchCount = document.querySelectorAll('#admin-recipe-draft-box .recipe-swatch-pill').length;

      // Save distilled draft -> must land in pending WITHOUT reusing source image as cover
      const saveDraftBtn = document.querySelector('#admin-recipe-draft-box .btn-primary');
      saveDraftBtn.click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelector('#admin-recipe-draft-box')?.hidden) break;
        await new Promise(r => setTimeout(r, 80));
      }
      const pendingCardsText = document.querySelector('#admin-recipes-list')?.textContent || '';
      const savedDraftInPending = pendingCardsText.includes('青岚冰纱');

      // Studio Step 2: Multi-recipe combo (max 3) + AI Auto-Match row + 2000-char warning
      document.querySelector('[data-local-tab="studio"]').click();
      await new Promise(r => setTimeout(r, 200));
      document.querySelector('#studio-subject-tabs [data-studio-subject="character"]').click();
      await new Promise(r => setTimeout(r, 200));
      document.querySelector('#btn-clear-aesthetics')?.click();
      await new Promise(r => setTimeout(r, 120));

      // AI Draft ON with NO recipe selected -> auto-match row must appear
      const aiToggle = document.querySelector('#studio-ai-draft-toggle');
      if (aiToggle && !aiToggle.checked) aiToggle.click();
      await new Promise(r => setTimeout(r, 120));
      const autoMatchVisibleWhenEmpty = Boolean(document.querySelector('#studio-ai-auto-recipe-row') && !document.querySelector('#studio-ai-auto-recipe-row').hidden);

      // Enable Multi-recipe combo toggle (next to Save as Recipe) & pick 4 cards -> capped at 3
      const multiToggle = document.querySelector('#studio-recipe-multi-toggle');
      multiToggle.click();
      await new Promise(r => setTimeout(r, 100));
      const recipeCards = [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')];
      const firstRecipeNode = recipeCards[0];
      recipeCards[0].click();
      await new Promise(r => setTimeout(r, 80));
      recipeCards[1].click();
      await new Promise(r => setTimeout(r, 80));
      recipeCards[2].click();
      await new Promise(r => setTimeout(r, 80));
      recipeCards[3].click();
      await new Promise(r => setTimeout(r, 80));
      const activeRecipeCountAfter4Clicks = document.querySelectorAll('#master-recipe-pills .recipe-visual-card.active').length;
      const maxedCardCount = document.querySelectorAll('#master-recipe-pills .recipe-visual-card.is-maxed').length;
      const comboChipCount = document.querySelectorAll('#studio-recipe-combo-bar .recipe-combo-chip').length;
      const firstRecipeSameDom = document.querySelectorAll('#master-recipe-pills .recipe-visual-card')[0] === firstRecipeNode;
      const autoMatchHiddenWhenRecipeActive = Boolean(document.querySelector('#studio-ai-auto-recipe-row')?.hidden);

      // Turn off multi-mode -> collapses to 1 primary recipe; turn off AI Draft
      multiToggle.click();
      await new Promise(r => setTimeout(r, 100));
      const activeCountAfterOff = document.querySelectorAll('#master-recipe-pills .recipe-visual-card.active').length;
      if (aiToggle && aiToggle.checked) aiToggle.click();
      await new Promise(r => setTimeout(r, 80));

      // Prompt length > 2000 warning in Candidate Modal
      document.querySelector('#btn-generate-candidates').click();
      await new Promise(r => setTimeout(r, 150));
      document.querySelector('#candidates-grid .cand-card .btn-cand-refine-link')?.click();
      await new Promise(r => setTimeout(r, 120));
      const fp = document.querySelector('#final-prompt');
      fp.value = '超长提示词测试'.repeat(350);
      fp.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 80));
      const modalLengthWarnVisible = Boolean(document.querySelector('#cand-modal-length-warn') && !document.querySelector('#cand-modal-length-warn').hidden);
      document.querySelector('#modal-candidate')?.close();

      return {
        hasOldPartsUseAi,
        hasOldRecipeUseAi,
        distillBtnVisible,
        sourceBarVisible,
        visionBadgeShown,
        suitabilityShown,
        draftSwatchCount,
        savedDraftInPending,
        autoMatchVisibleWhenEmpty,
        activeRecipeCountAfter4Clicks,
        maxedCardCount,
        comboChipCount,
        firstRecipeSameDom,
        autoMatchHiddenWhenRecipeActive,
        activeCountAfterOff,
        modalLengthWarnVisible,
      };
    `);
    assert.equal(aiRecipeRes.hasOldPartsUseAi, false, "Local fallback checkbox #admin-learn-use-ai must be removed");
    assert.equal(aiRecipeRes.hasOldRecipeUseAi, false, "Local fallback checkbox #admin-recipe-use-ai must be removed");
    assert.equal(aiRecipeRes.distillBtnVisible, true, "Entry detail modal must show ✨ Distill Recipe button");
    assert.equal(aiRecipeRes.sourceBarVisible, true, "Distilling from entry with image must show vision reference image bar");
    assert.equal(aiRecipeRes.visionBadgeShown, true, "GPT-5.4 distillation with source image must display Vision Verified badge");
    assert.equal(aiRecipeRes.suitabilityShown, true, "Distilled draft must display AI transferability suitability badge");
    assert.equal(aiRecipeRes.draftSwatchCount, 5, "Distilled draft must show 5 HEX swatches");
    assert.equal(aiRecipeRes.savedDraftInPending, true, "Saved distilled draft must appear in Pending list for fresh sample verification");
    assert.equal(aiRecipeRes.autoMatchVisibleWhenEmpty, true, "AI auto-match recipe row must show when AI Draft ON and no recipe selected");
    assert.equal(aiRecipeRes.activeRecipeCountAfter4Clicks, 3, "Multi-recipe combo must cap strictly at 3 recipes");
    assert.ok(aiRecipeRes.maxedCardCount >= 1, "Unselected recipe cards must show maxed state at 3 selected");
    assert.equal(aiRecipeRes.comboChipCount, 3, "Combo bar must display 3 ordered recipe chips");
    assert.equal(aiRecipeRes.firstRecipeSameDom, true, "Multi-recipe toggle & clicking must preserve keyed card DOM identity");
    assert.equal(aiRecipeRes.autoMatchHiddenWhenRecipeActive, true, "AI auto-match row must hide when recipes are actively selected");
    assert.equal(aiRecipeRes.activeCountAfterOff, 1, "Turning off multi-recipe mode must collapse cleanly to primary recipe");
    assert.equal(aiRecipeRes.modalLengthWarnVisible, true, "Prompt > 2000 chars must trigger candidate modal length warning");

    // 5b. Language toggle ZH -> EN -> ZH updates all left sidebar labels cleanly
    const langToggle = await browser.evalJs(`
      document.querySelector('#btn-local-lang').click();
      await new Promise(r => setTimeout(r, 120));
      const enSidebar = {
        brand: document.querySelector('#local-sidebar .local-brand-text strong')?.textContent?.trim(),
        allCat: document.querySelector('#local-sidebar [data-local-cat=""] [data-i18n]')?.textContent?.trim(),
        studioNav: document.querySelector('#local-sidebar [data-local-tab="studio"] [data-i18n]')?.textContent?.trim(),
        balanceLabel: document.querySelector('#local-yir-balance-label')?.textContent?.trim(),
        statusPill: document.querySelector('#local-sidebar .local-status-pill')?.textContent?.trim(),
      };
      document.querySelector('#btn-local-lang').click();
      await new Promise(r => setTimeout(r, 120));
      const zhBack = document.querySelector('#local-sidebar [data-local-cat=""] [data-i18n]')?.textContent?.trim();
      return { enSidebar, zhBack };
    `);
    assert.equal(langToggle.enSidebar.brand, "JingJi");
    assert.equal(langToggle.enSidebar.allCat, "All Prompts");
    assert.equal(langToggle.enSidebar.studioNav, "Prompt Studio");
    assert.equal(langToggle.enSidebar.balanceLabel, "Account Balance");
    assert.equal(langToggle.enSidebar.statusPill, "Local Mode · Saved On-Device");
    assert.equal(langToggle.zhBack, "全部设定");

    // 5c. Built-in Guide & FAQ page (8 modules incl. Curation + AI Agent CLI, 10 FAQs, <details> open continuity across language switch, jump action)
    const guideRes = await browser.evalJs(`
      document.querySelector('#local-sidebar [data-local-tab="guide"]').click();
      await new Promise(r => setTimeout(r, 150));
      const panelOpen = !document.querySelector('#panel-guide').hidden;
      const modCount = document.querySelectorAll('#guide-modules-grid .guide-module-card').length;
      const guideText = document.querySelector('#panel-guide')?.textContent || '';
      const hasCurationGuide = guideText.includes('持续养库') && guideText.includes('jingji-curator/SKILL.md');
      const hasCliGuide = guideText.includes('jingji CLI') && guideText.includes('jingji-studio/SKILL.md');
      const faqList = [...document.querySelectorAll('#guide-faq-list .guide-faq-item')];
      const firstFaq = faqList[0];
      firstFaq.open = true;
      document.querySelector('#btn-local-lang').click();
      await new Promise(r => setTimeout(r, 120));
      const stillOpenEn = firstFaq.open && document.querySelectorAll('#guide-faq-list .guide-faq-item')[0] === firstFaq;
      const enHeroTitle = document.querySelector('#guide-hero-title')?.textContent?.trim() || '';
      document.querySelector('#btn-local-lang').click();
      await new Promise(r => setTimeout(r, 120));
      const zhHeroTitle = document.querySelector('#guide-hero-title')?.textContent?.trim() || '';
      // Quick-jump from Guide AI Settings card straight to Site AI Settings
      const aiGoBtn = [...document.querySelectorAll('#guide-modules-grid .guide-module-go-btn')].find(b => b.dataset.actionTarget === 'ai-config');
      aiGoBtn?.click();
      await new Promise(r => setTimeout(r, 150));
      const jumpedToAi = !document.querySelector('#panel-admin').hidden && !document.querySelector('#admin-view-ai-config').hidden;
      return { panelOpen, modCount, hasCurationGuide, hasCliGuide, faqCount: faqList.length, stillOpenEn, enHeroTitle, zhHeroTitle, jumpedToAi };
    `);
    assert.equal(guideRes.panelOpen, true);
    assert.equal(guideRes.modCount, 8);
    assert.equal(guideRes.hasCurationGuide, true, "Local guide must include Module 07 Curation & bundled jingji-curator Skill walkthrough");
    assert.equal(guideRes.hasCliGuide, true, "Local guide must include Module 08 AI Agent CLI & jingji-cli Skill walkthrough");
    assert.equal(guideRes.faqCount, 10);
    assert.equal(guideRes.stillOpenEn, true, "FAQ <details> DOM node & open state must survive language toggle");
    assert.ok(guideRes.enHeroTitle.includes("Quick-Start Guide"));
    assert.ok(guideRes.zhHeroTitle.includes("使用说明"));
    assert.equal(guideRes.jumpedToAi, true, "Guide quick-jump button must navigate straight to Site AI Settings");

    // 5c-2. Site AI Settings language toggle: LLM price bar relocalizes, but unsaved preset checkbox edits,
    // unsaved LLM selection and option DOM identity must all survive (no panel-wide resync on locale switch)
    const aiLocaleRes = await browser.evalJs(`
      for (let i = 0; i < 30; i++) {
        if (document.querySelectorAll('#admin-ai-presets-rows .ai-preset-row').length >= 5) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const firstPresetCb = document.querySelector('#admin-ai-presets-rows .ai-preset-row .ai-preset-enabled');
      const presetBefore = firstPresetCb.checked;
      firstPresetCb.checked = !presetBefore;
      const llmSelect = document.querySelector('#admin-chat-model');
      llmSelect.value = 'deepseek/deepseek-v4-pro';
      llmSelect.dispatchEvent(new Event('change', { bubbles: true }));
      const optNodeBefore = llmSelect.querySelector('option[value="deepseek/deepseek-v4-pro"]');
      document.querySelector('#btn-local-lang').click();
      await new Promise(r => setTimeout(r, 120));
      const enMeta = document.querySelector('#admin-chat-model-meta')?.innerText || '';
      const presetKeptEn = firstPresetCb.checked === !presetBefore;
      const llmKeptEn = llmSelect.value === 'deepseek/deepseek-v4-pro';
      const sameOptNode = llmSelect.querySelector('option[value="deepseek/deepseek-v4-pro"]') === optNodeBefore;
      document.querySelector('#btn-local-lang').click();
      await new Promise(r => setTimeout(r, 120));
      const zhMeta = document.querySelector('#admin-chat-model-meta')?.innerText || '';
      const presetKeptZh = firstPresetCb.checked === !presetBefore;
      firstPresetCb.checked = presetBefore;
      return { enMeta, zhMeta, presetKeptEn, presetKeptZh, llmKeptEn, sameOptNode };
    `);
    assert.ok(aiLocaleRes.enMeta.includes("Text-only"), `LLM price bar must relocalize to EN, got: ${aiLocaleRes.enMeta}`);
    assert.ok(aiLocaleRes.zhMeta.includes("纯文本"), `LLM price bar must relocalize back to ZH, got: ${aiLocaleRes.zhMeta}`);
    assert.equal(aiLocaleRes.presetKeptEn, true, "Locale switch must not reset unsaved preset checkbox edits");
    assert.equal(aiLocaleRes.presetKeptZh, true, "Switching back must still keep unsaved preset checkbox edits");
    assert.equal(aiLocaleRes.llmKeptEn, true, "Locale switch must keep the unsaved LLM selection");
    assert.equal(aiLocaleRes.sameOptNode, true, "Locale switch must update LLM option nodes in place (keyed identity)");

    // 5d. Parts Library first-paint & subject/slot filter continuity (newly created part cards must never render blank)
    app.store.insertPartsBatch({
      items: [
        {
          subjectType: "monster",
          slotKey: "species",
          shortLabel: "骨刺脊帆",
          description: "颈背至尾端排列七段碳化骨刺脊帆，胸腔龙骨突高耸。",
          theme: "西方奇幻",
          bodyType: "飞翼龙禽",
          style: "半写实国漫",
        },
        {
          subjectType: "monster",
          slotKey: "head",
          shortLabel: "黑曜独角",
          description: "头骨狭长楔形，前额延伸出玄武岩黑曜独角。",
          theme: "西方奇幻",
          bodyType: "飞翼龙禽",
          style: "半写实国漫",
        },
      ],
      sourceType: "manual",
    });
    const partsCheck = await browser.evalJs(`
      document.querySelector('#local-sidebar [data-local-admin="parts"]').click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#admin-learned-parts-list .learned-part-item').length >= 2) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const initialNonEmpty = [...document.querySelectorAll('#admin-learned-parts-list .learned-part-item')].every(
        (el) => el.querySelector('.learned-part-title')?.textContent?.trim().length > 2 && el.querySelector('.learned-part-desc')?.textContent?.trim().length > 5
      );
      const subjSel = document.querySelector('#admin-parts-filter-subject');
      subjSel.value = 'monster';
      subjSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 200));
      const speciesPill = [...document.querySelectorAll('#admin-parts-slot-pills .pill-btn')].find((b) => b.textContent.includes('物种骨架'));
      speciesPill?.click();
      await new Promise(r => setTimeout(r, 200));
      const speciesCards = [...document.querySelectorAll('#admin-learned-parts-list .learned-part-item')].map((el) => ({
        title: el.querySelector('.learned-part-title')?.textContent?.trim() || '',
        desc: el.querySelector('.learned-part-desc')?.textContent?.trim() || '',
      }));
      return { initialNonEmpty, speciesCards };
    `);
    assert.equal(partsCheck.initialNonEmpty, true, "All newly created learned-part cards must render title & description on first paint");
    assert.equal(partsCheck.speciesCards.length, 1);
    assert.ok(partsCheck.speciesCards[0].title.includes("骨刺脊帆"), `Expected 物种骨架 card title, got: ${partsCheck.speciesCards[0].title}`);
    assert.ok(partsCheck.speciesCards[0].desc.includes("碳化骨刺脊帆"), `Expected 物种骨架 card desc, got: ${partsCheck.speciesCards[0].desc}`);
    assert.ok(aiCfgRes.llmIds.includes("anthropic/claude-sonnet-5.5"), "must include Claude Sonnet 5.5 flagship");
    assert.ok(aiCfgRes.llmIds.includes("anthropic/claude-opus-5.5"), "must include Claude Opus 5.5 flagship");
    assert.ok(aiCfgRes.llmIds.includes("openai/gpt-6.2-sol-saver"), "must include GPT-6.2 Sol Saver flagship");
    assert.ok(aiCfgRes.llmIds.includes("google/gemini-4-neon"), "must include Gemini 4 Neon flagship");
    assert.ok(!aiCfgRes.llmIds.includes("openai/gpt-5.4-nano") && !aiCfgRes.llmIds.includes("openai/gpt-4.1") && !aiCfgRes.llmIds.includes("openai/gpt-4.1-mini"), "must exclude low-tier/deprecated Nano and GPT-4.1 models");
    assert.equal(aiCfgRes.invitesTabHidden, true, "Local mode must hide online Invites subtab");
    assert.equal(aiCfgRes.yirBannerOk, true, "Yir.ai connectivity test must show persistent inline OK banner");
    assert.ok(aiCfgRes.yirBannerText.includes("$12.50"));
    assert.equal(aiCfgRes.rhBannerErr, true, "Empty LLM key test must show persistent inline error banner");
    assert.equal(aiCfgRes.rhClearedOnInput, true, "Editing key input must clear stale connectivity banner");
    assert.equal(aiCfgRes.rhBannerOk, true, "Valid LLM key test must show persistent inline OK banner");

    // 6. Narrow viewport 720x520 check (incl. detail modal prompt header single-row compact layout select)
    await browser.setViewport(720, 520);
    const narrow = await browser.evalJs(`
      document.querySelector('[data-local-cat=""]').click();
      await new Promise(r => setTimeout(r, 250));
      const mobileBarDisplay = getComputedStyle(document.querySelector('#local-mobile-bar')).display;
      const charCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find(c => c.querySelector('.entry-title')?.textContent?.includes('青岚剑宗'));
      charCard?.querySelector('.entry-thumb-wrap')?.click();
      await new Promise(r => setTimeout(r, 150));
      const titleRect = document.querySelector('#entry-detail-view .detail-box-title-group')?.getBoundingClientRect();
      const layoutTrigger = document.querySelector('.ui-select-trigger[data-select-for="entry-detail-layout-select"]');
      const triggerRect = layoutTrigger?.getBoundingClientRect();
      const copyRect = document.querySelector('#btn-detail-copy-inline')?.getBoundingClientRect();
      const sameRow = Boolean(titleRect && triggerRect && copyRect && Math.abs(titleRect.top - triggerRect.top) < 14 && Math.abs(copyRect.top - triggerRect.top) < 14);
      const triggerWidth = triggerRect ? Math.round(triggerRect.width) : 0;
      document.querySelector('#modal-entry')?.close();
      return {
        mobileBarVisible: mobileBarDisplay !== 'none',
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
        sameRow,
        triggerWidth,
      };
    `);
    assert.equal(narrow.mobileBarVisible, true);
    assert.equal(narrow.overflowX, false);
    assert.equal(narrow.sameRow, true, "At 720x520 narrow width, layout switcher and Copy button must stay on the same row as the prompt heading");
    assert.ok(narrow.triggerWidth > 80 && narrow.triggerWidth <= 265, `Layout switcher must stay compact instead of stretching full row, got ${narrow.triggerWidth}px`);

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("browser UI: online mode dual-shell (topbar + 4-col free footer, email OTP, member vs admin UI)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-v2-online-"));
  const sentMails = [];
  const app = await createApp({
    mode: "online",
    port: 0,
    dataDir,
    skipDotEnv: true,
    adminEmails: "owner@example.cn",
    supportEmail: "support@jingji.cn",
    icpRecord: "京ICP备2026999999号",
    mailTransport: async (m) => sentMails.push(m),
  });
  const browser = await launchBrowserSession();

  try {
    const { url } = await app.start();

    await browser.setViewport(1280, 790);
    await browser.addInitScript(`
      window.__shellHistory = [];
      const rec = () => {
        const v = document.documentElement?.dataset?.shell || '';
        if (v && window.__shellHistory[window.__shellHistory.length - 1] !== v) {
          window.__shellHistory.push(v);
        }
      };
      const obs = new MutationObserver(() => rec());
      obs.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-shell'] });
      document.addEventListener('DOMContentLoaded', rec);
      rec();
    `);
    await browser.navigate(url);

    // 1. Online shell check: topbar + 4-column free footer visible, local sidebar hidden, footer free info modal works
    const guestUi = await browser.evalJs(`
      for (let i = 0; i < 50; i++) {
        if (document.documentElement.dataset.shell === 'online' && document.querySelectorAll('#catalog-grid .entry-card').length >= 6) break;
        await new Promise(r => setTimeout(r, 60));
      }
      document.querySelector('[data-info-doc="free-terms"]').click();
      await new Promise(r => setTimeout(r, 80));
      const infoOpen = document.querySelector('#modal-info').open;
      const infoText = document.querySelector('#info-modal-body').innerText;
      document.querySelector('#modal-info').close();

      document.querySelector('[data-info-doc="privacy"]').click();
      await new Promise(r => setTimeout(r, 80));
      const privacyText = document.querySelector('#info-modal-body').innerText;
      document.querySelector('#modal-info').close();

      document.querySelector('#btn-guest-open-auth').click();
      await new Promise(r => setTimeout(r, 120));
      const authLegalText = document.querySelector('#auth-step-entry').innerText;
      document.querySelector('#btn-quick-view-rules').click();
      await new Promise(r => setTimeout(r, 150));
      const rulesOpen = document.querySelector('#modal-rules').open;
      const rulesText = document.querySelector('#rules-modal-sections').innerText;
      document.querySelector('#modal-rules').close();
      document.querySelector('#modal-auth').close();

      // Clicking Studio tab while logged out must NOT reveal #panel-studio and must open login modal
      document.querySelector('.tab-btn[data-tab="studio"]').click();
      await new Promise(r => setTimeout(r, 100));
      const studioHiddenForGuest = document.querySelector('#panel-studio').hidden;
      const authOpenedForStudio = document.querySelector('#modal-auth').open;
      document.querySelector('#modal-auth').close();
      const catNavRect = document.querySelector('.filter-pills-row').getBoundingClientRect();
      const controlsRect = document.querySelector('#panel-catalog .controls').getBoundingClientRect();
      const activeCatPill = document.querySelector('#category-pills .pill-btn.active');
      const activeCatStyle = activeCatPill ? getComputedStyle(activeCatPill) : null;
      return {
        shellAttr: document.documentElement.dataset.shell,
        shellHistory: window.__shellHistory || [],
        sidebarHidden: getComputedStyle(document.querySelector('#local-sidebar')).display === 'none',
        topbarVisible: getComputedStyle(document.querySelector('header.site-topbar')).display !== 'none',
        navBadgeText: document.querySelector('#nav-free-badge')?.textContent?.trim() || '',
        guestBannerText: document.querySelector('#online-guest-banner-text')?.textContent?.trim() || '',
        footerVisible: getComputedStyle(document.querySelector('footer.site-footer')).display !== 'none',
        footerText: document.querySelector('footer.site-footer').innerText,
        guestBannerVisible: !document.querySelector('#online-guest-banner').hidden,
        hasClearBtn: Boolean(document.querySelector('#btn-catalog-clear')),
        catNavAboveControls: catNavRect.bottom <= controlsRect.top + 1,
        catPillMinimalUnderline: Boolean(activeCatStyle && activeCatStyle.borderRadius === '0px' && activeCatStyle.backgroundColor === 'rgba(0, 0, 0, 0)'),
        cardCount: document.querySelectorAll('#catalog-grid .entry-card').length,
        firstCardBtnText: document.querySelector('#catalog-grid .entry-card .btn-to-studio')?.textContent?.trim() || '',
        studioTabLabel: document.querySelector('.tab-btn[data-tab="studio"]')?.textContent?.trim() || '',
        studioHiddenForGuest,
        authOpenedForStudio,
        infoOpen,
        infoHasFreeDecl: /免费/.test(infoText),
        infoHasLocalMention: /单机|离线|网盘/.test(infoText + privacyText),
        authHasRefund: /退款/.test(authLegalText),
        rulesOpen,
        rulesLen: rulesText.trim().length,
        hasGoogleBtn: !!document.querySelector('#btn-google-login'),
        hasCreditsBtn: !!document.querySelector('#btn-credits'),
      };
    `);
    assert.equal(guestUi.shellAttr, "online");
    assert.deepEqual(guestUi.shellHistory, ["online"], "Online mode must NEVER transiently flip data-shell to local during boot");
    assert.equal(guestUi.sidebarHidden, true);
    assert.equal(guestUi.topbarVisible, true);
    assert.equal(guestUi.footerVisible, true);
    assert.equal(guestUi.hasClearBtn, false, "Redundant catalog clear-filters button must be removed");
    assert.equal(guestUi.catNavAboveControls, true, "Online category nav must sit cleanly above the search/filter bar");
    assert.equal(guestUi.catPillMinimalUnderline, true, "Online category nav items must use borderless minimal underline styling");
    assert.equal(guestUi.navBadgeText, "公开精选 · 持续更新", "Top nav badge must reflect curated public showcase rather than all-site free claims");
    assert.ok(guestUi.guestBannerText.includes("角色设定") && guestUi.guestBannerText.includes("每期更新") && guestUi.guestBannerText.includes("登录"), "Guest banner must mention free character presets, synced updates, and trial/invited studio");
    assert.ok(
      guestUi.footerText.includes("角色设定") &&
        guestUi.footerText.includes("每期更新") &&
        guestUi.footerText.includes("站内无在线交易") &&
        !guestUi.footerText.includes("全站免费查阅") &&
        !guestUi.footerText.includes("无充值无付费") &&
        !guestUi.footerText.includes("support@jingji.cn") &&
        guestUi.footerText.includes("京ICP备2026999999号"),
      "Footer must accurately state free character showcase scope, synced updates, trial/invite studio, and no on-site checkout"
    );
    assert.equal(guestUi.guestBannerVisible, true);
    assert.equal(guestUi.cardCount, 6);
    assert.equal(guestUi.firstCardBtnText, "送入工作台", "Guest cards should keep original studio button label and prompt login on click");
    assert.equal(guestUi.studioTabLabel, "提示词工作台", "Online & local studio tab names must be unified");
    assert.equal(guestUi.studioHiddenForGuest, true, "Unauthenticated guest must NOT be able to open Studio");
    assert.equal(guestUi.authOpenedForStudio, true, "Clicking Studio as guest must prompt login modal");
    assert.equal(guestUi.infoOpen, true);
    assert.equal(guestUi.infoHasFreeDecl, true);
    assert.equal(guestUi.infoHasLocalMention, false, "Online terms & privacy must NOT mention local/offline edition");
    assert.equal(guestUi.authHasRefund, false, "Auth modal must NOT mention 退款");
    assert.equal(guestUi.rulesOpen, true);
    assert.ok(guestUi.rulesLen > 80, "Terms & Safety modal must render full text, not empty");
    assert.equal(guestUi.hasGoogleBtn, false);
    assert.equal(guestUi.hasCreditsBtn, false);

    // 2. Member signs in via 6-box Email email OTP
    await browser.evalJs(`
      document.querySelector('#btn-guest-open-auth').click();
      await new Promise(r => setTimeout(r, 80));
      const emailInp = document.querySelector('#otp-email');
      emailInp.value = 'buyer-v2@example.cn';
      emailInp.dispatchEvent(new Event('input'));
      document.querySelector('#btn-send-otp').click();
      for (let i = 0; i < 40; i++) {
        if (!document.querySelector('#form-otp-verify').hidden) break;
        await new Promise(r => setTimeout(r, 60));
      }
    `);
    assert.ok(sentMails.length >= 1);
    const buyerOtp = sentMails.at(-1).code;

    const memberUi = await browser.evalJs(`
      const inviteVisible = Boolean(document.querySelector('#otp-invite-code'));
      const boxes = [...document.querySelectorAll('.otp-digit-box')];
      const digits = ${JSON.stringify(buyerOtp)}.split('');
      boxes.forEach((b, idx) => { b.value = digits[idx] || ''; b.dispatchEvent(new Event('input')); });
      document.querySelector('#btn-verify-otp').click();
      for (let i = 0; i < 50; i++) {
        if (!document.querySelector('#modal-auth').open && document.querySelectorAll('#catalog-grid .entry-card').length >= 8) break;
        await new Promise(r => setTimeout(r, 60));
      }
      document.querySelector('.tab-btn[data-tab="studio"]').click();
      await new Promise(r => setTimeout(r, 150));
      document.querySelector('#btn-generate-candidates').click();
      await new Promise(r => setTimeout(r, 150));
      return {
        inviteVisible,
        guestBannerHidden: document.querySelector('#online-guest-banner').hidden,
        tasksTabHidden: document.querySelector('.tab-btn[data-tab="tasks"]').hidden,
        adminTabHidden: document.querySelector('.tab-btn[data-tab="admin"]').hidden,
        aiDraftHidden: document.querySelector('#studio-ai-draft-label').hidden,
        genControlsHidden: document.querySelector('#step3-card .gen-controls').hidden,
        candCount: document.querySelectorAll('#candidates-grid .cand-card').length,
      };
    `);
    assert.equal(memberUi.inviteVisible, false);
    assert.equal(memberUi.guestBannerHidden, true);
    assert.equal(memberUi.tasksTabHidden, true, "Regular member must NOT see Tasks tab");
    assert.equal(memberUi.adminTabHidden, true, "Regular member must NOT see Admin tab");
    assert.equal(memberUi.aiDraftHidden, true, "Regular member must NOT see AI Draft toggle");
    assert.equal(memberUi.genControlsHidden, true, "Regular member must NOT see cloud image generation controls");
    assert.equal(memberUi.candCount, 4, "Regular member CAN compose & copy studio candidates");

    // 3. Logout -> Admin logs in -> verifies Tasks, Admin and member list
    await browser.evalJs(`
      document.querySelector('#btn-user-avatar').click();
      await new Promise(r => setTimeout(r, 60));
      document.querySelector('#menu-logout').click();
      for (let i = 0; i < 40; i++) {
        if (!document.querySelector('#btn-account').hidden) break;
        await new Promise(r => setTimeout(r, 60));
      }
      document.querySelector('#btn-account').click();
      await new Promise(r => setTimeout(r, 80));
      const emailInp = document.querySelector('#otp-email');
      emailInp.value = 'owner@example.cn';
      emailInp.dispatchEvent(new Event('input'));
      document.querySelector('#btn-send-otp').click();
      for (let i = 0; i < 40; i++) {
        if (!document.querySelector('#form-otp-verify').hidden) break;
        await new Promise(r => setTimeout(r, 60));
      }
    `);
    const adminOtp = sentMails.at(-1).code;

    const adminUi = await browser.evalJs(`
      const inviteHiddenForAdmin = !document.querySelector('#otp-invite-code');
      const boxes = [...document.querySelectorAll('.otp-digit-box')];
      const digits = ${JSON.stringify(adminOtp)}.split('');
      boxes.forEach((b, idx) => { b.value = digits[idx] || ''; b.dispatchEvent(new Event('input')); });
      document.querySelector('#btn-verify-otp').click();
      for (let i = 0; i < 50; i++) {
        if (!document.querySelector('#modal-auth').open && !document.querySelector('.tab-btn[data-tab="admin"]').hidden) break;
        await new Promise(r => setTimeout(r, 60));
      }
      document.querySelector('.tab-btn[data-tab="admin"]').click();
      await new Promise(r => setTimeout(r, 200));
      document.querySelector('#btn-admin-tab-invites').click();
      await new Promise(r => setTimeout(r, 200));
      return {
        inviteHiddenForAdmin,
        tasksTabVisible: !document.querySelector('.tab-btn[data-tab="tasks"]').hidden,
        adminTabVisible: !document.querySelector('.tab-btn[data-tab="admin"]').hidden,
        usersVisible: document.querySelector('#admin-users-list').textContent.includes('buyer-v2@example.cn'),
      };
    `);
    assert.equal(adminUi.inviteHiddenForAdmin, true, "Admin must NOT be asked for an invite code");
    assert.equal(adminUi.tasksTabVisible, true);
    assert.equal(adminUi.adminTabVisible, true);
    assert.ok(adminUi.usersVisible);

    // 4. Narrow viewport 720x520 overflow check in online mode
    await browser.setViewport(720, 520);
    const narrow = await browser.evalJs(`
      document.querySelector('.tab-btn[data-tab="catalog"]').click();
      await new Promise(r => setTimeout(r, 200));
      const tabs = [...document.querySelectorAll('.site-nav [role="tab"]')];
      const catalog = tabs.find(btn => btn.dataset.tab === 'catalog');
      const firstCard = document.querySelector('#catalog-grid .entry-card');
      window.scrollTo(0, 420);
      const readingY = window.scrollY;
      document.querySelector('#nav-tab-intro').click();
      catalog.click();
      const restoredY = window.scrollY;
      catalog.click();
      return {
        tabOrder: tabs.map(btn => btn.dataset.tab),
        readingY, restoredY, reselectedY: window.scrollY,
        sameCard: firstCard !== null && document.querySelector('#catalog-grid .entry-card') === firstCard,
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);
    assert.deepEqual(narrow.tabOrder, ["catalog", "studio", "tasks", "admin", "intro"]);
    assert.ok(narrow.readingY > 0);
    assert.equal(narrow.restoredY, narrow.readingY);
    assert.equal(narrow.reselectedY, 0);
    assert.ok(narrow.sameCard);
    assert.equal(narrow.overflowX, false);

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("catalog keeps complete rows, reading position, and candidate dialog focus", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-catalog-return-"));
  const app = await createApp({ mode: "local", port: 0, dataDir });
  const { url } = await app.start();
  const browser = await launchBrowserSession();
  try {
    for (let i = 0; i < 77; i++) {
      app.store.createEntry({ title: `翻页测试角色 ${i}`, category: "character", body: "角色造型提示词", published: true });
    }
    for (const width of [1366, 820]) {
      await browser.setViewport(width, 900);
      await browser.navigate(url + "/?viewport=" + width + "#catalog");
      const result = await browser.evalJs(`
        const byId = id => document.getElementById(id);
        const grid = byId("catalog-grid");
        const cards = () => [...grid.querySelectorAll(".entry-card")];
        const waitFor = async (read) => {
          for (let i = 0; i < 100; i++) {
            if (read()) return;
            await new Promise(resolve => setTimeout(resolve, 50));
          }
          throw new Error("Catalog condition timed out: " + read + " | " + byId("btn-catalog-load-more").textContent + " | cards " + cards().length);
        };
        await waitFor(() => cards().length > 0);
        byId("catalog-search").value = "翻页测试角色";
        byId("catalog-search").dispatchEvent(new Event("input", { bubbles: true }));
        await waitFor(() => cards().length === 36 && byId("btn-catalog-load-more").textContent.includes("/ 77"));
        const firstPage = cards().length;
        const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
        byId("btn-catalog-load-more").click();
        await waitFor(() => cards().length === 72);
        const card = cards()[52];
        card.scrollIntoView({ block: "center" });
        const previousY = window.scrollY;
        card.querySelector(".entry-thumb-wrap").click();
        await waitFor(() => byId("modal-entry").open);
        const detailFocus = document.activeElement.id;
        byId("btn-detail-studio").click();
        await waitFor(() => byId("modal-candidate").open);
        const candidateFocus = document.activeElement.id;
        byId("btn-candidate-done").click();
        await waitFor(() => document.activeElement.id === "studio-output-heading");
        const top = byId("step3-card").getBoundingClientRect().top;
        document.querySelector('[data-local-cat=""]').click();
        await waitFor(() => !byId("panel-catalog").hidden);
        const readingDelta = Math.abs(window.scrollY - previousY);
        const kept = cards()[52] === card && cards().length === 72 && byId("catalog-search").value === "翻页测试角色";
        byId("btn-catalog-load-more").click();
        await waitFor(() => cards().length === 77);
        const icon = document.querySelector('link[rel="apple-touch-icon"]');
        const bitmap = await createImageBitmap(await (await fetch(icon.href)).blob());
        return { firstPage, columns, detailFocus, candidateFocus, top, readingDelta, kept,
          exhausted: byId("catalog-more-wrap").hidden, iconSize: [bitmap.width, bitmap.height] };
      `);
      assert.equal(result.firstPage, 36);
      if (width === 1366) assert.equal(result.columns, 3);
      assert.equal(result.detailFocus, "entry-modal-title");
      assert.equal(result.candidateFocus, "cand-modal-title");
      assert.ok(result.top >= 0 && result.top <= 225, JSON.stringify(result));
      assert.ok(result.readingDelta <= 2, JSON.stringify(result));
      assert.ok(result.kept && result.exhausted);
      assert.deepEqual(result.iconSize, [180, 180]);
    }
    assert.deepEqual(browser.pageErrors, []);
  } finally {
    await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("local mode UI: #tasks load-more pagination matches catalog, preserves DOM/scroll continuity, and filters cleanly", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-tasks-more-"));
  const app = await createApp({ mode: "local", port: 0, dataDir });
  const { url } = await app.start();
  const browser = await launchBrowserSession();

  try {
    for (let i = 1; i <= 55; i++) {
      app.store.createTask({
        mode: "image",
        status: "succeeded",
        title: `生图记录 ${i}`,
        prompt: `古风侠女立绘提示词 ${i}`,
        model: "gpt-2",
        params: { title: `生图记录 ${i}`, prompt: `古风侠女立绘提示词 ${i}` },
      });
    }
    for (let i = 1; i <= 45; i++) {
      app.store.createTask({
        mode: "agent_goal_generate",
        status: "succeeded",
        title: `AI 起草 ${i}`,
        prompt: `起草需求 ${i}`,
        model: "anthropic/claude-sonnet-4.6",
        params: { title: `AI 起草 ${i}`, goal: `起草需求 ${i}` },
        output: { text: `生成文案 ${i}` },
      });
    }

    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/#tasks`);

    // 1. Initial #tasks (default filter: image) shows 36 cards + visible Load More button (36 / 55)
    const initial = await browser.evalJs(`
      for (let i = 0; i < 60; i++) {
        if (document.querySelectorAll('#tasks-grid .task-card').length === 36 && !document.querySelector('#tasks-more-wrap').hidden) break;
        await new Promise(r => setTimeout(r, 80));
      }
      window.__firstTaskCard = document.querySelector('#tasks-grid .task-card');
      window.scrollTo(0, 600);
      await new Promise(r => setTimeout(r, 40));
      return {
        panelVisible: !document.querySelector('#panel-tasks').hidden,
        cardCount: document.querySelectorAll('#tasks-grid .task-card').length,
        moreWrapHidden: document.querySelector('#tasks-more-wrap').hidden,
        moreBtnText: document.querySelector('#btn-tasks-load-more').textContent.trim(),
        scrollBefore: window.scrollY,
      };
    `);
    assert.equal(initial.panelVisible, true);
    assert.equal(initial.cardCount, 36);
    assert.equal(initial.moreWrapHidden, false);
    assert.equal(initial.moreBtnText, "加载更多（已显示 36 / 55）");
    assert.ok(initial.scrollBefore > 0, "Expected non-zero scroll position before load more");

    // 2. Click Load More -> appends remaining 19 cards (55 total), hides button, preserves DOM identity & scroll
    const afterLoadMore = await browser.evalJs(`
      document.querySelector('#btn-tasks-load-more').click();
      for (let i = 0; i < 60; i++) {
        if (document.querySelectorAll('#tasks-grid .task-card').length === 55) break;
        await new Promise(r => setTimeout(r, 80));
      }
      return {
        cardCount: document.querySelectorAll('#tasks-grid .task-card').length,
        moreWrapHidden: document.querySelector('#tasks-more-wrap').hidden,
        sameFirstCardNode: document.querySelector('#tasks-grid .task-card') === window.__firstTaskCard,
        scrollAfter: window.scrollY,
      };
    `);
    assert.equal(afterLoadMore.cardCount, 55);
    assert.equal(afterLoadMore.moreWrapHidden, true);
    assert.equal(afterLoadMore.sameFirstCardNode, true, "Load more must preserve existing card DOM identity");
    assert.ok(afterLoadMore.scrollAfter > 0, "Load more must not reset scroll position to top");

    // 3. Click Refresh -> preserves all 55 loaded cards & DOM identity (does NOT collapse back to 36)
    const afterRefresh = await browser.evalJs(`
      document.querySelector('#btn-refresh-tasks').click();
      await new Promise(r => setTimeout(r, 300));
      return {
        cardCount: document.querySelectorAll('#tasks-grid .task-card').length,
        moreWrapHidden: document.querySelector('#tasks-more-wrap').hidden,
        sameFirstCardNode: document.querySelector('#tasks-grid .task-card') === window.__firstTaskCard,
      };
    `);
    assert.equal(afterRefresh.cardCount, 55, "Refresh must preserve expanded pages instead of collapsing to 40");
    assert.equal(afterRefresh.moreWrapHidden, true);
    assert.equal(afterRefresh.sameFirstCardNode, true);

    // 4. Switch to AI Draft / Polish (45 total) -> shows 36 + Load More (36 / 45) -> click -> 45 & hidden
    const agentFlow = await browser.evalJs(`
      const pills = [...document.querySelectorAll('#task-filter-pills .pill-btn')];
      pills[1].click(); // agent
      for (let i = 0; i < 60; i++) {
        if (document.querySelector('#btn-tasks-load-more').textContent.includes('/ 45')) break;
        await new Promise(r => setTimeout(r, 80));
      }
      const p1Count = document.querySelectorAll('#tasks-grid .task-card').length;
      const p1Text = document.querySelector('#btn-tasks-load-more').textContent.trim();
      const p1WrapHidden = document.querySelector('#tasks-more-wrap').hidden;
      document.querySelector('#btn-tasks-load-more').click();
      for (let i = 0; i < 60; i++) {
        if (document.querySelectorAll('#tasks-grid .task-card').length === 45) break;
        await new Promise(r => setTimeout(r, 80));
      }
      return {
        p1Count,
        p1Text,
        p1WrapHidden,
        p2Count: document.querySelectorAll('#tasks-grid .task-card').length,
        p2WrapHidden: document.querySelector('#tasks-more-wrap').hidden,
      };
    `);
    assert.equal(agentFlow.p1Count, 36);
    assert.equal(agentFlow.p1WrapHidden, false);
    assert.equal(agentFlow.p1Text, "加载更多（已显示 36 / 45）");
    assert.equal(agentFlow.p2Count, 45);
    assert.equal(agentFlow.p2WrapHidden, true);

    // 5. Studio recent image strip remains populated (9 image tasks = full 3x3 grid) even while #tasks filter is 'agent'
    const studioStrip = await browser.evalJs(`
      document.querySelector('.local-nav-item[data-local-tab="studio"]').click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#studio-tasks-strip .task-card').length === 9) break;
        await new Promise(r => setTimeout(r, 80));
      }
      return {
        stripCount: document.querySelectorAll('#studio-tasks-strip .task-card').length,
      };
    `);
    assert.equal(studioStrip.stripCount, 9, "Studio recent image queue strip must show 9 tasks to fill the 3x3 grid");

    // 6. Switch back to #tasks -> All filter (100 total) -> 36 -> 72 -> 100, and check narrow 720x520 viewport
    const allFlow = await browser.evalJs(`
      document.querySelector('.local-nav-item[data-local-tab="tasks"]').click();
      await new Promise(r => setTimeout(r, 150));
      const pills = [...document.querySelectorAll('#task-filter-pills .pill-btn')];
      pills[4].click(); // all
      for (let i = 0; i < 60; i++) {
        if (document.querySelector('#btn-tasks-load-more').textContent.includes('/ 100')) break;
        await new Promise(r => setTimeout(r, 80));
      }
      const p1Text = document.querySelector('#btn-tasks-load-more').textContent.trim();
      document.querySelector('#btn-tasks-load-more').click();
      for (let i = 0; i < 60; i++) {
        if (document.querySelectorAll('#tasks-grid .task-card').length === 72) break;
        await new Promise(r => setTimeout(r, 80));
      }
      const p2Text = document.querySelector('#btn-tasks-load-more').textContent.trim();
      document.querySelector('#btn-tasks-load-more').click();
      for (let i = 0; i < 60; i++) {
        if (document.querySelectorAll('#tasks-grid .task-card').length === 100) break;
        await new Promise(r => setTimeout(r, 80));
      }
      return {
        p1Text,
        p2Text,
        p3Count: document.querySelectorAll('#tasks-grid .task-card').length,
        p3WrapHidden: document.querySelector('#tasks-more-wrap').hidden,
      };
    `);
    assert.equal(allFlow.p1Text, "加载更多（已显示 36 / 100）");
    assert.equal(allFlow.p2Text, "加载更多（已显示 72 / 100）");
    assert.equal(allFlow.p3Count, 100);
    assert.equal(allFlow.p3WrapHidden, true);

    await browser.setViewport(720, 520);
    const narrow = await browser.evalJs(`
      const pills = [...document.querySelectorAll('#task-filter-pills .pill-btn')];
      pills[0].click(); // image (36 / 55)
      for (let i = 0; i < 60; i++) {
        if (!document.querySelector('#tasks-more-wrap').hidden && document.querySelector('#btn-tasks-load-more').textContent.includes('/ 55')) break;
        await new Promise(r => setTimeout(r, 80));
      }
      const btnRect = document.querySelector('#btn-tasks-load-more').getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
        btnVisible: btnRect.width > 0 && btnRect.height > 0,
      };
    `);
    assert.equal(narrow.overflowX, false);
    assert.equal(narrow.btnVisible, true);

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("image viewer geometry helpers: fit scale, minimap axis projection, and shade cutout", () => {
  // Large image fits down without exceeding viewport
  const sLarge = fitScaleForViewport(1280, 790, 2560, 1440, 32, 128);
  assert.ok(sLarge > 0 && sLarge < 0.5, `Expected scale < 0.5, got ${sLarge}`);
  // Small image is not upscaled beyond 1.0 when allowUpscale=false
  const sSmall = fitScaleForViewport(1280, 790, 400, 300, 32, 128);
  assert.equal(sSmall, 1);
  // Invalid dimensions return null
  assert.equal(fitScaleForViewport(0, 790, 800, 600), null);

  // Minimap axis projection: non-overflowing axis fills full map
  const noOver = projectMinimapAxis(0, 1200, 900, 150);
  assert.deepEqual(noOver, { start: 0, size: 150, end: 0 });
  // Overflowing axis at center produces symmetric start/end
  const centered = projectMinimapAxis(500, 1000, 2000, 160);
  assert.equal(centered.size, 80);
  assert.equal(centered.start, 40);
  assert.equal(centered.end, 40);
  // Clamped at far end
  const farEnd = projectMinimapAxis(1000, 1000, 2000, 160);
  assert.equal(farEnd.start + farEnd.size, 160);
  assert.equal(farEnd.end, 0);

  const clip = buildMinimapShadeClipPath(160, 100, 40, 20, 80, 50);
  assert.match(clip, /^polygon\(evenodd,/);
  assert.ok(clip.includes("40px 20px") && clip.includes("120px 70px"));
});

test("local mode UI: fullscreen in-page image viewer with minimap replaces new-tab open across #tasks, #catalog, and #studio", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-img-viewer-"));
  const app = await createApp({ mode: "local", port: 0, dataDir });
  const { url } = await app.start();
  const browser = await launchBrowserSession();

  try {
    const createdTask = app.store.createTask({
      mode: "image",
      status: "succeeded",
      title: "高清三视图测试成品",
      prompt: "测试全屏查看器与鸟瞰图交互",
      model: "gpt-2",
      imageId: "asset:multiview-character-sheet.webp",
      params: { title: "高清三视图测试成品", prompt: "测试全屏查看器与鸟瞰图交互" },
    });
    app.store.updateTask(createdTask.id, { publishedEntryId: "seed_char_jianzong" });

    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/#tasks`);

    // 1. From #tasks -> open #modal-task -> click magnifier main image & 'Full-screen Viewer' link
    const taskFlow = await browser.evalJs(`
      window.__windowOpenCalls = 0;
      const origOpen = window.open;
      window.open = (...args) => { window.__windowOpenCalls += 1; return origOpen.apply(window, args); };

      for (let i = 0; i < 60; i++) {
        if (document.querySelector('#tasks-grid .task-card img.task-thumb')) break;
        await new Promise(r => setTimeout(r, 80));
      }
      const taskCard = document.querySelector('#tasks-grid .task-card');
      window.__taskCardNode = taskCard;
      const taskMediaH = taskCard.querySelector('.task-media').getBoundingClientRect().height;
      const taskBodyH = taskCard.querySelector('.task-body').getBoundingClientRect().height;
      const taskSnippetDisplay = getComputedStyle(taskCard.querySelector('.task-snippet')).display;
      const taskCardChips = [...taskCard.querySelectorAll('.task-chips > *')].map(s => s.textContent.trim());
      taskCard.querySelector('.task-media').click();
      for (let i = 0; i < 40; i++) {
        const img = document.querySelector('#task-modal-img');
        if (document.querySelector('#modal-task').open && img && !img.hidden && img.complete && img.naturalWidth > 0) break;
        await new Promise(r => setTimeout(r, 60));
      }
      window.__taskModalImgNode = document.querySelector('#task-modal-img');
      const taskBody = document.querySelector('#modal-task .modal-body');
      taskBody.scrollTop = 48;
      const taskBodyScrollBefore = taskBody.scrollTop;

      const hasTaskOpenOrigBtn = Boolean(document.querySelector('#task-modal-open-orig'));
      const hasDetailOpenOrigBtn = Boolean(document.querySelector('#detail-open-orig'));
      const taskStageW = document.querySelector('#task-modal-stage-col').getBoundingClientRect().width;
      const taskInfoW = document.querySelector('#modal-task .detail-info-col').getBoundingClientRect().width;
      const taskTitleRect = document.querySelector('#task-modal-title').getBoundingClientRect();
      const taskStatusRect = document.querySelector('#task-modal-status').getBoundingClientRect();
      const taskCatStatusEl = document.querySelector('#task-modal-catalog-status');
      const taskCatStatusRect = taskCatStatusEl.getBoundingClientRect();
      const taskCatStatusText = taskCatStatusEl.textContent.trim();
      const taskBadgeTexts = [...document.querySelectorAll('#task-modal-badges > *')].map(s => s.textContent.trim());

      // Click main image (cursor: zoom-in) -> opens fullscreen in-page viewer above #modal-task
      document.querySelector('#task-modal-img').click();
      const viewerDlg = document.querySelector('#modal-image-viewer');
      for (let i = 0; i < 60; i++) {
        const vImg = viewerDlg.querySelector('.iv-img');
        if (viewerDlg.open && vImg && !vImg.hidden && vImg.naturalWidth > 0) break;
        await new Promise(r => setTimeout(r, 60));
      }

      const fitMinimapHidden = viewerDlg.querySelector('.iv-minimap').hidden;
      const fitActive = viewerDlg.querySelector('.iv-tb-text-btn').classList.contains('is-active');
      const hasEditButtons = Boolean(viewerDlg.querySelector('[data-edit], .ph-edit'));
      const viewerRect = viewerDlg.getBoundingClientRect();
      const openScrollbarGutter = getComputedStyle(document.documentElement).scrollbarGutter;
      const openClientWidth = document.documentElement.clientWidth;
      const openInnerWidth = window.innerWidth;

      // Open zoom preset dropdown -> choose 200% so image overflows viewport & minimap appears
      viewerDlg.querySelector('.iv-zoom-drop').click();
      await new Promise(r => setTimeout(r, 40));
      const preset200 = [...viewerDlg.querySelectorAll('.iv-zoom-menu-item')].find(b => b.textContent.trim() === '200%');
      preset200.click();
      await new Promise(r => setTimeout(r, 60));

      const minimapEl = viewerDlg.querySelector('.iv-minimap');
      const minimapShownAt200 = !minimapEl.hidden;
      const zoomInputValAt200 = viewerDlg.querySelector('.iv-zoom-input').value;
      const shadeClip = viewerDlg.querySelector('.iv-minimap-shade').style.clipPath || '';
      const transformBeforePan = viewerDlg.querySelector('.iv-img').style.transform;
      const vpBoxBefore = {
        left: parseFloat(viewerDlg.querySelector('.iv-minimap-viewport').style.left || '0'),
        top: parseFloat(viewerDlg.querySelector('.iv-minimap-viewport').style.top || '0'),
      };

      // Click top-left corner of minimap canvas -> pans image and moves minimap viewport box
      const mapCanvas = viewerDlg.querySelector('.iv-minimap-canvas');
      const mapRect = mapCanvas.getBoundingClientRect();
      mapCanvas.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 1,
        clientX: mapRect.left + 4, clientY: mapRect.top + 4,
      }));
      mapCanvas.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, cancelable: true, button: 0, buttons: 0, pointerId: 1,
        clientX: mapRect.left + 4, clientY: mapRect.top + 4,
      }));
      await new Promise(r => setTimeout(r, 40));

      const transformAfterPan = viewerDlg.querySelector('.iv-img').style.transform;
      const vpBoxAfter = {
        left: parseFloat(viewerDlg.querySelector('.iv-minimap-viewport').style.left || '0'),
        top: parseFloat(viewerDlg.querySelector('.iv-minimap-viewport').style.top || '0'),
      };

      // Drag minimap header -> repositions minimap panel cleanly inside stage
      const mapHeader = viewerDlg.querySelector('.iv-minimap-header');
      const headerRect = mapHeader.getBoundingClientRect();
      const mapLeftBeforeDrag = parseFloat(minimapEl.style.left || '0');
      mapHeader.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 2,
        clientX: headerRect.left + 10, clientY: headerRect.top + 8,
      }));
      mapHeader.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 2,
        clientX: headerRect.left - 110, clientY: headerRect.top - 50,
      }));
      mapHeader.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, cancelable: true, button: 0, buttons: 0, pointerId: 2,
        clientX: headerRect.left - 110, clientY: headerRect.top - 50,
      }));
      await new Promise(r => setTimeout(r, 30));
      const mapLeftAfterDrag = parseFloat(minimapEl.style.left || '0');

      // Hide minimap via its close button, then re-show via toolbar toggle button
      viewerDlg.querySelector('.iv-minimap-close').click();
      const minimapAfterClose = minimapEl.hidden;
      viewerDlg.querySelector('.iv-tb-minimap-btn').click();
      const minimapAfterToggleBack = !minimapEl.hidden;

      // Return to Fit -> minimap hides
      viewerDlg.querySelector('.iv-tb-text-btn').click();
      const minimapHiddenAfterFit = minimapEl.hidden;

      // Close fullscreen viewer -> underlying #modal-task stays open with preserved DOM & scroll
      viewerDlg.querySelector('.iv-close-btn').click();
      await new Promise(r => setTimeout(r, 40));

      const taskStillOpen = document.querySelector('#modal-task').open;
      const sameTaskImgNode = document.querySelector('#task-modal-img') === window.__taskModalImgNode;
      const sameTaskCardNode = document.querySelector('#tasks-grid .task-card') === window.__taskCardNode;
      const taskBodyScrollAfter = taskBody.scrollTop;
      const gutterWhileTaskOpen = getComputedStyle(document.documentElement).scrollbarGutter;
      const widthWhileTaskOpen = Math.round(document.documentElement.getBoundingClientRect().width);

      // Dragging text selection from inside .modal-card out onto backdrop must NOT close #modal-task
      const taskModal = document.querySelector('#modal-task');
      const taskCardEl = taskModal.querySelector('.modal-card');
      taskCardEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 600, clientY: 300 }));
      taskModal.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, clientX: 8, clientY: 8 }));
      const taskStaysOpenAfterDragOut = taskModal.open;

      // Clicking outside .modal-card on the #modal-task backdrop MUST close it and restore scrollbar-gutter: stable
      taskModal.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 8, clientY: 8 }));
      taskModal.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, clientX: 8, clientY: 8 }));
      await new Promise(r => setTimeout(r, 60));
      const taskClosedByBackdrop = !taskModal.open;
      const closedScrollbarGutter = getComputedStyle(document.documentElement).scrollbarGutter;

      return {
        windowOpenCalls: window.__windowOpenCalls,
        hasTaskOpenOrigBtn,
        hasDetailOpenOrigBtn,
        taskCardLastChip: taskCardChips[taskCardChips.length - 1] || '',
        taskStatusNearTitle: Math.abs(taskStatusRect.top - taskTitleRect.top) < 12 && (taskStatusRect.left - taskTitleRect.right) < 120,
        taskCatStatusSameRow: !taskCatStatusEl.hidden && Math.abs(taskCatStatusRect.top - taskStatusRect.top) < 12,
        taskCatStatusText,
        taskBadgesHasCatalogStatus: taskBadgeTexts.some(t => /词库/.test(t)),
        taskCardImgDominates: taskMediaH > taskBodyH,
        taskSnippetHidden: taskSnippetDisplay === 'none',
        taskStageWiderThanInfo: taskStageW > taskInfoW,
        viewerFullWidth: viewerRect.width,
        viewerFullHeight: viewerRect.height,
        openScrollbarGutter,
        openClientWidth,
        openInnerWidth,
        gutterWhileTaskOpen,
        widthWhileTaskOpen,
        taskStaysOpenAfterDragOut,
        taskClosedByBackdrop,
        closedScrollbarGutter,
        fitMinimapHidden,
        fitActive,
        hasEditButtons,
        minimapShownAt200,
        zoomInputValAt200,
        shadeClip,
        pannedChangedTransform: transformAfterPan !== transformBeforePan,
        pannedMovedViewport: vpBoxAfter.left < vpBoxBefore.left || vpBoxAfter.top < vpBoxBefore.top,
        mapDraggedLeft: mapLeftAfterDrag < mapLeftBeforeDrag - 40,
        minimapAfterClose,
        minimapAfterToggleBack,
        minimapHiddenAfterFit,
        taskStillOpen,
        sameTaskImgNode,
        sameTaskCardNode,
        taskBodyScrollBefore,
        taskBodyScrollAfter,
      };
    `);

    assert.equal(taskFlow.windowOpenCalls, 0, "Magnifier click must NOT call window.open");
    assert.equal(taskFlow.hasTaskOpenOrigBtn, false, "Redundant full-screen button in #modal-task must be removed");
    assert.equal(taskFlow.hasDetailOpenOrigBtn, false, "Redundant full-screen button in #modal-entry must be removed");
    assert.equal(taskFlow.taskCardLastChip, "✓ 已上架词库", "Catalog status must appear at the very end of task card chips and accurately show published status");
    assert.equal(taskFlow.taskStatusNearTitle, true, "#task-modal-status must sit right beside title on row 1, not flung far right");
    assert.equal(taskFlow.taskCatStatusSameRow, true, "Catalog publish status must sit alongside task status on row 1");
    assert.equal(taskFlow.taskCatStatusText, "✓ 已上架词库", "Published linked entry must NOT falsely show 待审词库中");
    assert.equal(taskFlow.taskBadgesHasCatalogStatus, false, "Content tag row must NOT mix in catalog publish status");
    assert.equal(taskFlow.taskCardImgDominates, true, "Task image card artwork area must dominate over bottom caption");
    assert.equal(taskFlow.taskSnippetHidden, true, "Task image card must hide redundant prompt snippet on card face");
    assert.equal(taskFlow.taskStageWiderThanInfo, true, "Detail modal artwork stage must be wider than right text column");
    assert.equal(taskFlow.viewerFullWidth, 1280);
    assert.equal(taskFlow.viewerFullHeight, 790);
    assert.equal(taskFlow.openScrollbarGutter, "auto", "Fullscreen viewer must hide root scrollbar gutter");
    assert.equal(taskFlow.openClientWidth, taskFlow.openInnerWidth, "Fullscreen viewer must cover full viewport width with zero scrollbar gap");
    assert.equal(taskFlow.gutterWhileTaskOpen, "auto", "Regular modal backdrop must also hide root scrollbar gutter while open");
    assert.equal(taskFlow.widthWhileTaskOpen, taskFlow.openInnerWidth, "Regular modal backdrop must cover 100% viewport width");
    assert.equal(taskFlow.taskStaysOpenAfterDragOut, true, "Dragging from inside modal card out onto backdrop must NOT close modal");
    assert.equal(taskFlow.taskClosedByBackdrop, true, "Clicking outside modal card on backdrop must close #modal-task");
    assert.equal(taskFlow.closedScrollbarGutter, "stable", "Closing the last open dialog must restore root scrollbar-gutter: stable");
    assert.equal(taskFlow.fitMinimapHidden, true, "Minimap should be hidden in fit mode");
    assert.equal(taskFlow.fitActive, true);
    assert.equal(taskFlow.hasEditButtons, false);
    assert.equal(taskFlow.minimapShownAt200, true, "Minimap must appear when zoomed beyond viewport");
    assert.equal(taskFlow.zoomInputValAt200, "200%");
    assert.match(taskFlow.shadeClip, /^polygon\(evenodd,/);
    assert.equal(taskFlow.pannedChangedTransform, true, "Clicking minimap must pan the image");
    assert.equal(taskFlow.pannedMovedViewport, true, "Clicking minimap top-left must move minimap viewport box");
    assert.equal(taskFlow.mapDraggedLeft, true, "Dragging minimap header must reposition minimap");
    assert.equal(taskFlow.minimapAfterClose, true);
    assert.equal(taskFlow.minimapAfterToggleBack, true);
    assert.equal(taskFlow.minimapHiddenAfterFit, true);
    assert.equal(taskFlow.taskStillOpen, true, "Underlying #modal-task must remain open after closing viewer");
    assert.equal(taskFlow.sameTaskImgNode, true, "#task-modal-img DOM identity must be preserved");
    assert.equal(taskFlow.sameTaskCardNode, true, "#tasks card DOM identity must be preserved");
    assert.equal(taskFlow.taskBodyScrollAfter, taskFlow.taskBodyScrollBefore);

    // 2. Multi-image entry detail (#catalog -> #modal-entry) + studio layout zoom (#studio -> #modal-layout-zoom)
    const multiFlow = await browser.evalJs(`
      document.querySelector('#local-side-nav [data-local-cat=""]').click();
      for (let i = 0; i < 50; i++) {
        if (document.querySelectorAll('#catalog-grid .entry-card').length >= 8) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const charCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find(c =>
        c.querySelector('.entry-title')?.textContent?.includes('青岚剑宗')
      );
      const catalogImgH = charCard.querySelector('.entry-thumb-wrap').getBoundingClientRect().height;
      const catalogBodyH = charCard.querySelector('.entry-body').getBoundingClientRect().height;
      const catalogSnippetHidden = getComputedStyle(charCard.querySelector('.entry-snippet')).display === 'none';
      charCard.querySelector('.entry-thumb-wrap').click();
      for (let i = 0; i < 40; i++) {
        const img = document.querySelector('#detail-main-img');
        if (document.querySelector('#modal-entry').open && img && !img.hidden && img.naturalWidth > 0) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const hasSummaryWrap = Boolean(document.querySelector('#entry-detail-summary-wrap'));
      const badgesInHeader = Boolean(document.querySelector('#modal-entry .modal-head #entry-detail-badges'));
      const stageStickyPos = getComputedStyle(document.querySelector('#modal-entry .detail-stage-sticky')).position;
      const promptCardBorder = getComputedStyle(document.querySelector('#modal-entry .detail-prompt-card')).borderTopWidth;
      const promptHeadTitleRect = document.querySelector('#modal-entry .detail-prompt-head .detail-box-title-group').getBoundingClientRect();
      const promptHeadActionsRect = document.querySelector('#modal-entry .detail-prompt-head .detail-box-actions').getBoundingClientRect();
      const promptHeadSingleRow = Math.abs(promptHeadTitleRect.top - promptHeadActionsRect.top) < 12;
      document.querySelector('#detail-main-img').click();
      const viewerDlg = document.querySelector('#modal-image-viewer');
      for (let i = 0; i < 40; i++) {
        if (viewerDlg.open && !viewerDlg.querySelector('.iv-img').hidden) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const initialPager = viewerDlg.querySelector('.iv-tb-index').textContent.trim();
      viewerDlg.querySelector('.iv-arrow-next').click();
      for (let i = 0; i < 40; i++) {
        if (viewerDlg.querySelector('.iv-tb-index').textContent.trim() === '2 / 2' && !viewerDlg.querySelector('.iv-img').hidden) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const nextPager = viewerDlg.querySelector('.iv-tb-index').textContent.trim();
      const syncedDetailCaption = document.querySelector('#detail-img-caption').textContent.trim();
      viewerDlg.querySelector('.iv-close-btn').click();
      await new Promise(r => setTimeout(r, 40));
      const entryModal = document.querySelector('#modal-entry');
      const entryGutterWhileOpen = getComputedStyle(document.documentElement).scrollbarGutter;
      entryModal.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 6, clientY: 6 }));
      entryModal.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, clientX: 6, clientY: 6 }));
      await new Promise(r => setTimeout(r, 40));
      const entryClosedByBackdrop = !entryModal.open;

      // Studio step-1 layout zoom modal -> click layout image opens fullscreen viewer
      document.querySelector('.local-nav-item[data-local-tab="studio"]').click();
      await new Promise(r => setTimeout(r, 150));
      document.querySelector('.layout-zoom-btn').click();
      await new Promise(r => setTimeout(r, 100));
      document.querySelector('#layout-zoom-img').click();
      for (let i = 0; i < 40; i++) {
        if (viewerDlg.open && !viewerDlg.querySelector('.iv-img').hidden) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const layoutViewerOpen = viewerDlg.open;
      const layoutPager = viewerDlg.querySelector('.iv-tb-index').textContent.trim();
      return {
        windowOpenCalls: window.__windowOpenCalls,
        catalogImgDominates: catalogImgH > catalogBodyH,
        catalogSnippetHidden,
        hasSummaryWrap,
        badgesInHeader,
        stageStickyPos,
        promptCardBorder,
        promptHeadSingleRow,
        initialPager,
        nextPager,
        syncedDetailCaption,
        entryGutterWhileOpen,
        entryClosedByBackdrop,
        layoutViewerOpen,
        layoutPager,
      };
    `);

    assert.equal(multiFlow.windowOpenCalls, 0);
    assert.equal(multiFlow.catalogImgDominates, true, "Catalog card cover artwork must dominate over bottom caption");
    assert.equal(multiFlow.catalogSnippetHidden, true, "Catalog card face must hide dense prompt snippet");
    assert.equal(multiFlow.hasSummaryWrap, false, "Redundant summary block must be removed from entry detail modal");
    assert.equal(multiFlow.badgesInHeader, true, "Detail metadata tags must live in the modal header right beneath the title");
    assert.equal(multiFlow.stageStickyPos, "sticky", "Left image stage must stay top-aligned & sticky on desktop");
    assert.equal(multiFlow.promptCardBorder, "1px", "Prompt box must be a unified single bordered card");
    assert.equal(multiFlow.promptHeadSingleRow, true, "Prompt header title, layout selector, and copy button must fit cleanly on one row at 1280px");
    assert.equal(multiFlow.initialPager, "1 / 2");
    assert.equal(multiFlow.nextPager, "2 / 2");
    assert.equal(multiFlow.syncedDetailCaption, "2 / 2");
    assert.equal(multiFlow.entryGutterWhileOpen, "auto", "#modal-entry backdrop must cover scrollbar gutter");
    assert.equal(multiFlow.entryClosedByBackdrop, true, "Clicking outside #modal-entry card must close it");
    assert.equal(multiFlow.layoutViewerOpen, true);
    assert.match(multiFlow.layoutPager, /^1 \/ \d+$/);

    // 3. Dark theme + narrow 720x520 viewport bounds, monochrome B&W contrast & zero overflow check
    await browser.setViewport(720, 520);
    const narrowDark = await browser.evalJs(`
      const lightAccent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toLowerCase();
      const primaryBtn = document.querySelector('#btn-studio-mix-generate') || document.querySelector('.btn-primary');
      const lightPrimaryBg = primaryBtn ? getComputedStyle(primaryBtn).backgroundColor : '';
      const lightPrimaryColor = primaryBtn ? getComputedStyle(primaryBtn).color : '';

      document.documentElement.dataset.theme = 'dark';
      const darkAccent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toLowerCase();
      const darkPrimaryBg = primaryBtn ? getComputedStyle(primaryBtn).backgroundColor : '';
      const darkPrimaryColor = primaryBtn ? getComputedStyle(primaryBtn).color : '';

      const viewerDlg = document.querySelector('#modal-image-viewer');
      const zoomInput = viewerDlg.querySelector('.iv-zoom-input');
      zoomInput.focus();
      zoomInput.value = '220';
      zoomInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await new Promise(r => setTimeout(r, 80));
      const mmRect = viewerDlg.querySelector('.iv-minimap').getBoundingClientRect();
      const tbRect = viewerDlg.querySelector('.iv-toolbar').getBoundingClientRect();
      const closeRect = viewerDlg.querySelector('.iv-close-btn').getBoundingClientRect();
      const hasForbidden = /Waffo|CreatPlane|WinOS/i.test(viewerDlg.innerText);
      viewerDlg.querySelector('.iv-close-btn').click();
      await new Promise(r => setTimeout(r, 40));
      const layoutModal = document.querySelector('#modal-layout-zoom');
      layoutModal.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 6, clientY: 6 }));
      layoutModal.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, clientX: 6, clientY: 6 }));
      await new Promise(r => setTimeout(r, 40));
      const layoutClosedByBackdrop = !layoutModal.open;

      // Narrow 720x520 detail modal check: zero overlap between image stage & info column, and uniform gender tag styling
      document.documentElement.dataset.theme = 'light';
      document.querySelector('#local-side-nav [data-local-cat=""]')?.click();
      await new Promise(r => setTimeout(r, 120));
      const narrowCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find(c =>
        c.querySelector('.entry-title')?.textContent?.includes('青岚剑宗')
      );
      narrowCard?.querySelector('.entry-thumb-wrap')?.click();
      for (let i = 0; i < 40; i++) {
        const img = document.querySelector('#detail-main-img');
        if (document.querySelector('#modal-entry').open && img && !img.hidden && img.naturalWidth > 0) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const narrowStageRect = document.querySelector('#modal-entry .detail-stage-col').getBoundingClientRect();
      const narrowInfoRect = document.querySelector('#modal-entry .detail-info-col').getBoundingClientRect();
      const narrowGenderChip = document.querySelector('#entry-detail-badges .is-female, #entry-detail-badges .is-male');
      const narrowNeutralChip = [...document.querySelectorAll('#entry-detail-badges .entry-meta-chip')].find(
        el => !el.classList.contains('is-female') && !el.classList.contains('is-male')
      );
      const genderMatchesNeutralBg = narrowGenderChip && narrowNeutralChip
        ? getComputedStyle(narrowGenderChip).backgroundColor === getComputedStyle(narrowNeutralChip).backgroundColor
        : true;
      const genderMatchesNeutralColor = narrowGenderChip && narrowNeutralChip
        ? getComputedStyle(narrowGenderChip).color === getComputedStyle(narrowNeutralChip).color
        : true;
      document.querySelector('#modal-entry')?.close();

      return {
        lightAccent,
        lightPrimaryBg,
        lightPrimaryColor,
        darkAccent,
        darkPrimaryBg,
        darkPrimaryColor,
        layoutClosedByBackdrop,
        narrowDetailNoOverlap: narrowInfoRect.top >= narrowStageRect.bottom - 1,
        genderMatchesNeutralBg,
        genderMatchesNeutralColor,
        minimapVisible: mmRect.width > 0 && mmRect.height > 0,
        minimapInBounds: mmRect.left >= 0 && mmRect.top >= 0 && mmRect.right <= 721 && mmRect.bottom <= 521,
        toolbarInBounds: tbRect.left >= 0 && tbRect.right <= 721 && tbRect.bottom <= 521,
        closeInBounds: closeRect.right <= 721 && closeRect.top >= 0,
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
        hasForbidden,
      };
    `);

    assert.equal(narrowDark.lightAccent, "#111111", "Light theme primary accent must be luxury obsidian black");
    assert.equal(narrowDark.lightPrimaryBg, "rgb(17, 17, 17)");
    assert.equal(narrowDark.lightPrimaryColor, "rgb(255, 255, 255)");
    assert.equal(narrowDark.darkAccent, "#f5f5f5", "Dark theme primary accent must be luxury chalk white");
    assert.equal(narrowDark.darkPrimaryBg, "rgb(245, 245, 245)");
    assert.equal(narrowDark.darkPrimaryColor, "rgb(17, 17, 17)", "Dark mode primary button text must be high-contrast black on white");
    assert.equal(narrowDark.layoutClosedByBackdrop, true, "Clicking outside #modal-layout-zoom card must close it");
    assert.equal(narrowDark.narrowDetailNoOverlap, true, "At 720x520, detail info/tags column must sit cleanly below image stage with zero overlap");
    assert.equal(narrowDark.genderMatchesNeutralBg, true, "Gender tag background must match sibling metadata tags");
    assert.equal(narrowDark.genderMatchesNeutralColor, true, "Gender tag text color must match sibling metadata tags");

    assert.equal(narrowDark.minimapVisible, true, "Minimap must remain visible on 720x520 narrow viewport");
    assert.equal(narrowDark.minimapInBounds, true, "Minimap must stay clamped inside 720x520 viewport");
    assert.equal(narrowDark.toolbarInBounds, true, "Toolbar must stay inside 720x520 viewport");
    assert.equal(narrowDark.closeInBounds, true, "Close button must stay inside 720x520 viewport");
    assert.equal(narrowDark.overflowX, false, "No horizontal overflow on 720x520");
    assert.equal(narrowDark.hasForbidden, false);

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("browser UI: desktop mode official email OTP login gate, private workspace unlock, official link, continuity & logout", async () => {
  const onlineDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-desk-online-"));
  const desktopDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-desk-local-"));
  const sentMails = [];

  const onlineApp = await createApp({
    mode: "online",
    port: 0,
    dataDir: onlineDir,
    skipDotEnv: true,
    adminEmails: "boss@example.com",
    siteUrl: "https://official.example.cn",
    mailTransport: async (mail) => sentMails.push(mail),
  });

  let desktopApp = null;
  let browser = null;
  try {
    const { url: onlineUrl } = await onlineApp.start();

    desktopApp = await createApp({
      mode: "desktop",
      port: 0,
      dataDir: desktopDir,
      skipDotEnv: true,
      authServerUrl: onlineUrl,
      officialSiteUrl: "https://official.example.cn",
    });
    const { url: desktopUrl } = await desktopApp.start();

    browser = await launchBrowserSession();
    await browser.setViewport(1280, 790);
    await browser.navigate(desktopUrl);

    // 1. Desktop login gate blocks workspace before login, shows official link & desktop privacy policy
    const gateState = await browser.evalJs(`
      const gate = document.querySelector('#desktop-auth-gate');
      const officialLink = document.querySelector('#desktop-gate-official-link');
      const catalogCards = document.querySelectorAll('#catalog-grid .entry-card').length;
      document.querySelector('#desktop-auth-gate [data-info-doc="privacy"]').click();
      await new Promise(r => setTimeout(r, 80));
      const privacyOpen = document.querySelector('#modal-info').open;
      const privacyText = document.querySelector('#info-modal-body').textContent;
      document.querySelector('#modal-info').close();
      return {
        gateVisible: !gate.hidden,
        officialHref: officialLink.getAttribute('href'),
        officialHidden: officialLink.hidden,
        catalogCards,
        privacyOpen,
        privacyMentionsLocalData: privacyText.includes('data/'),
      };
    `);
    assert.equal(gateState.gateVisible, true);
    assert.equal(gateState.officialHidden, false);
    assert.equal(gateState.officialHref, "https://official.example.cn");
    assert.equal(gateState.catalogCards, 0, "No local entries should render before official email login");
    assert.equal(gateState.privacyOpen, true);
    assert.equal(gateState.privacyMentionsLocalData, true);

    // 2. Request OTP from desktop gate
    await browser.evalJs(`
      const input = document.querySelector('#desktop-otp-email');
      input.value = 'deskuser@example.com';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#btn-desktop-send-otp').click();
      for (let i = 0; i < 40; i++) {
        if (!document.querySelector('#form-desktop-otp-verify').hidden) break;
        await new Promise(r => setTimeout(r, 50));
      }
    `);
    assert.ok(sentMails.length >= 1, "Online server must send OTP mail for desktop login");
    const otpCode = sentMails.at(-1).code;

    // 3. Complete 6-box email OTP and verify private workspace unlocks cleanly
    const unlocked = await browser.evalJs(`
      const code = ${JSON.stringify(otpCode)};
      const boxes = Array.from(document.querySelectorAll('.desktop-otp-digit'));
      boxes.forEach((b, i) => {
        b.value = code[i];
        b.dispatchEvent(new Event('input', { bubbles: true }));
      });
      document.querySelector('#btn-desktop-verify-otp').click();
      for (let i = 0; i < 60; i++) {
        if (document.querySelector('#desktop-auth-gate').hidden && document.querySelectorAll('#catalog-grid .entry-card').length > 0) break;
        await new Promise(r => setTimeout(r, 80));
      }
      const sideOfficial = document.querySelector('#btn-desktop-official-site');
      const accCard = document.querySelector('#desktop-account-card');
      const accPop = document.querySelector('#local-account-popover');
      const emailText = document.querySelector('#desktop-account-email').textContent.trim();
      const statusText = document.querySelector('#desktop-account-status').textContent.trim();
      const firstCardRef = document.querySelector('#catalog-grid .entry-card');
      window.scrollTo(0, 140);
      const scrollBefore = window.scrollY;
      // Click compact avatar bar to open upward popover, verify bounds, then trigger Recheck
      accCard.click();
      await new Promise(r => setTimeout(r, 60));
      const popOpen = !accPop.hidden;
      const popRect = accPop.getBoundingClientRect();
      const popInBounds = popRect.top >= 0 && popRect.left >= 0 && popRect.bottom <= 791 && popRect.right <= 1281;
      document.querySelector('#btn-desktop-recheck').click();
      await new Promise(r => setTimeout(r, 200));
      const popClosedAfterRecheck = accPop.hidden;
      const sameCardIdentity = document.querySelector('#catalog-grid .entry-card') === firstCardRef;
      const scrollAfter = window.scrollY;
      return {
        gateHidden: document.querySelector('#desktop-auth-gate').hidden,
        cardsCount: document.querySelectorAll('#catalog-grid .entry-card').length,
        sideOfficialVisible: !sideOfficial.hidden,
        sideOfficialHref: sideOfficial.getAttribute('href'),
        accCardVisible: !accCard.hidden,
        popOpen,
        popInBounds,
        popClosedAfterRecheck,
        emailText,
        statusText,
        sameCardIdentity,
        scrollPreserved: Math.abs(scrollAfter - scrollBefore) <= 2,
        overflowDesktop: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);
    assert.equal(unlocked.gateHidden, true);
    assert.ok(unlocked.cardsCount >= 4);
    assert.equal(unlocked.sideOfficialVisible, true);
    assert.equal(unlocked.sideOfficialHref, "https://official.example.cn");
    assert.equal(unlocked.accCardVisible, true);
    assert.equal(unlocked.popOpen, true, "Clicking compact avatar bar must open drop-up account popover");
    assert.equal(unlocked.popInBounds, true, "Drop-up account popover must stay inside viewport bounds");
    assert.equal(unlocked.popClosedAfterRecheck, true, "Rechecking license must close drop-up popover cleanly");
    assert.equal(unlocked.emailText, "deskuser@example.com");
    assert.ok(unlocked.statusText.length > 0);
    assert.equal(unlocked.sameCardIdentity, true, "Rechecking account must preserve catalog DOM node identity");
    assert.equal(unlocked.scrollPreserved, true, "Rechecking account must preserve scroll position");
    assert.equal(unlocked.overflowDesktop, false);

    // 4. Narrow 720x520 viewport check + open popover & logout cleanly returns to login gate
    await browser.setViewport(720, 520);
    const afterLogout = await browser.evalJs(`
      const overflowNarrow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
      document.querySelector('#desktop-account-card').click();
      await new Promise(r => setTimeout(r, 50));
      document.querySelector('#btn-desktop-logout').click();
      for (let i = 0; i < 40; i++) {
        if (!document.querySelector('#desktop-auth-gate').hidden) break;
        await new Promise(r => setTimeout(r, 60));
      }
      return {
        overflowNarrow,
        gateVisibleAgain: !document.querySelector('#desktop-auth-gate').hidden,
        accCardHiddenAgain: document.querySelector('#desktop-account-card').hidden,
      };
    `);
    assert.equal(afterLogout.overflowNarrow, false);
    assert.equal(afterLogout.gateVisibleAgain, true);
    assert.equal(afterLogout.accCardHiddenAgain, true);

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    if (desktopApp) await desktopApp.close();
    await onlineApp.close();
    fs.rmSync(onlineDir, { recursive: true, force: true });
    fs.rmSync(desktopDir, { recursive: true, force: true });
  }
});

test("browser UI: online guest-public showcase, clickable ICP link, admin detail & console toggles with continuity", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-guestpub-"));
  const sentMails = [];
  const app = await createApp({
    mode: "online",
    port: 0,
    dataDir,
    skipDotEnv: true,
    adminEmails: "owner@example.cn",
    icpRecord: "粤ICP备2026110561号",
    mailTransport: async (mail) => sentMails.push(mail),
  });

  let browser = null;
  try {
    const { url } = await app.start();

    // Mark 2 seeded entries as guest_public=1 so online visitors see real free entries
    const allEntries = app.store.listEntries({ limit: 10 }, "", { includeDrafts: false });
    assert.ok(allEntries.items.length >= 3);
    app.store.batchSetGuestPublic([allEntries.items[0].id, allEntries.items[1].id], true);

    browser = await launchBrowserSession();
    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/?from=xhs`);

    // 1. Unauthenticated guest sees live banner count, clickable ICP link, 2 free cards & full prompt modal
    const guestCheck = await browser.evalJs(`
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#catalog-grid .entry-card').length === 2) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const bannerText = document.querySelector('#online-guest-banner-text').textContent;
      const icpLink = document.querySelector('#footer-compliance-line a.footer-icp-link');
      const cards = document.querySelectorAll('#catalog-grid .entry-card');
      const firstBadge = cards[0].querySelector('.entry-guest-public-badge');
      const firstCardRef = cards[0];
      const likeBtn = firstCardRef.querySelector('.btn-like');
      const likeBefore = likeBtn.textContent.trim();
      likeBtn.click();
      for (let i = 0; i < 30; i++) {
        if (likeBtn.textContent.includes('♥')) break;
        await new Promise(r => setTimeout(r, 40));
      }
      const likeAfter = likeBtn.textContent.trim();
      const authOpenAfterLike = document.querySelector('#modal-auth').open;
      const sameCardAfterLike = document.querySelectorAll('#catalog-grid .entry-card')[0] === firstCardRef;

      const firstCta = cards[0].querySelector('.btn-to-studio');
      firstCta.click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelector('#modal-entry').open) break;
        await new Promise(r => setTimeout(r, 40));
      }
      const modalOpen = document.querySelector('#modal-entry').open;
      const detailLikeText = document.querySelector('#btn-detail-like').textContent.trim();
      const promptLen = document.querySelector('#entry-detail-body').textContent.trim().length;
      document.querySelector('#btn-detail-copy-inline')?.click();
      await new Promise(r => setTimeout(r, 40));
      // Clicking Favorite as guest must still open login modal
      document.querySelector('#btn-detail-fav').click();
      await new Promise(r => setTimeout(r, 60));
      const authOpenAfterFav = document.querySelector('#modal-auth').open;
      document.querySelector('#modal-auth').close();
      await new Promise(r => setTimeout(r, 40));
      // Clicking Send to Studio as guest must open auth modal cleanly (NOT candidate modal)
      document.querySelector('#btn-detail-studio').click();
      await new Promise(r => setTimeout(r, 80));
      const authOpen = document.querySelector('#modal-auth').open;
      const candOpen = document.querySelector('#modal-candidate').open;
      return {
        bannerText,
        icpHref: icpLink?.getAttribute('href') || '',
        icpText: icpLink?.textContent?.trim() || '',
        cardsCount: cards.length,
        badgeVisible: firstBadge ? !firstBadge.hidden : false,
        likeBefore,
        likeAfter,
        authOpenAfterLike,
        sameCardAfterLike,
        detailLikeText,
        authOpenAfterFav,
        modalOpen,
        promptLen,
        authOpen,
        candOpen,
      };
    `);

    assert.equal(guestCheck.cardsCount, 2);
    assert.ok(guestCheck.bannerText.includes("2"));
    assert.equal(guestCheck.icpHref, "https://beian.miit.gov.cn/");
    assert.equal(guestCheck.icpText, "粤ICP备2026110561号");
    assert.equal(guestCheck.badgeVisible, true);
    assert.ok(guestCheck.likeBefore.includes("♡"));
    assert.equal(guestCheck.likeAfter, "♥ 1", "Guest must be able to like a public card directly without login");
    assert.equal(guestCheck.authOpenAfterLike, false, "Liking a free public card as guest must NOT open login modal");
    assert.equal(guestCheck.sameCardAfterLike, true, "Guest like must preserve keyed catalog card DOM identity");
    assert.equal(guestCheck.detailLikeText, "♥ 1", "Detail modal must reflect the guest like state");
    assert.equal(guestCheck.authOpenAfterFav, true, "Favoriting as guest must still prompt login");
    assert.equal(guestCheck.modalOpen, true);
    assert.ok(guestCheck.promptLen > 20, "Guest must see full prompt text on free public entry");
    assert.equal(guestCheck.authOpen, true, "Send to Studio as guest must prompt email login");
    assert.equal(guestCheck.candOpen, false, "Candidate modal must NOT open for unauthenticated guest");

    // 1b. Reload page as guest -> HttpOnly jj_guest_id cookie keeps liked state persisted
    await browser.navigate(url);
    const guestReloadCheck = await browser.evalJs(`
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#catalog-grid .entry-card').length === 2) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const cards = [...document.querySelectorAll('#catalog-grid .entry-card')];
      const likedTexts = cards.map((c) => c.querySelector('.btn-like').textContent.trim());
      document.querySelector('#btn-account')?.click();
      for (let i = 0; i < 20; i++) {
        if (document.querySelector('#modal-auth')?.open) break;
        await new Promise(r => setTimeout(r, 40));
      }
      return { likedTexts };
    `);
    assert.ok(guestReloadCheck.likedTexts.includes("♥ 1"), "Guest like must persist across page reload via jj_guest_id cookie");

    // 2. Admin signs in via email OTP and verifies detail toggle & admin console manager preserve continuity
    await browser.evalJs(`
      const input = document.querySelector('#otp-email');
      input.value = 'owner@example.cn';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#btn-send-otp').click();
      for (let i = 0; i < 40; i++) {
        if (!document.querySelector('#form-otp-verify').hidden) break;
        await new Promise(r => setTimeout(r, 50));
      }
    `);
    const adminCode = sentMails.at(-1).code;
    const adminCheck = await browser.evalJs(`
      const code = ${JSON.stringify(adminCode)};
      const boxes = Array.from(document.querySelectorAll('.otp-digit-box'));
      boxes.forEach((b, i) => {
        b.value = code[i];
        b.dispatchEvent(new Event('input', { bubbles: true }));
      });
      document.querySelector('#btn-verify-otp').click();
      for (let i = 0; i < 50; i++) {
        if (!document.querySelector('#modal-auth').open && document.querySelectorAll('#catalog-grid .entry-card').length >= 3) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const totalCards = document.querySelectorAll('#catalog-grid .entry-card').length;
      const firstCardRef = document.querySelector('#catalog-grid .entry-card');
      firstCardRef.querySelector('.entry-thumb-wrap').click();
      await new Promise(r => setTimeout(r, 80));
      const gpBtn = document.querySelector('#btn-detail-guest-public');
      const wasPressed = gpBtn.getAttribute('aria-pressed');
      gpBtn.click();
      for (let i = 0; i < 40; i++) {
        if (gpBtn.getAttribute('aria-pressed') !== wasPressed) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const modalStayedOpen = document.querySelector('#modal-entry').open;
      const afterPressed = gpBtn.getAttribute('aria-pressed');
      const sameCardRef = document.querySelector('#catalog-grid .entry-card') === firstCardRef;
      document.querySelector('#modal-entry').close();

      // Open Admin Console -> Official Catalog (guest-public manager) & verify invites jump button
      document.querySelector('.tab-btn[data-tab="admin"]').click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#admin-gp-list .admin-gp-row').length >= 1) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const gpBadgeText = document.querySelector('#admin-gp-count-badge').textContent.trim();
      const firstRowRef = document.querySelector('#admin-gp-list .admin-gp-row');
      const cb = firstRowRef.querySelector('.admin-gp-check');
      cb.click();
      const sameRowAfterCheck = document.querySelector('#admin-gp-list .admin-gp-row') === firstRowRef;
      const batchOffEnabled = !document.querySelector('#btn-admin-gp-batch-off').disabled;
      const jumpInvitesVisible = !document.querySelector('#btn-admin-jump-invites').hidden;
      document.querySelector('#btn-admin-jump-invites').click();
      await new Promise(r => setTimeout(r, 80));
      const invitesViewOpen = !document.querySelector('#admin-view-invites').hidden;
      // Open Admin -> Traffic & Clicks Analytics tab and verify tracked Xiaohongshu source, KPIs & keyed continuity
      const analyticsTabBtn = document.querySelector('#btn-admin-tab-analytics');
      const analyticsTabVisible = Boolean(analyticsTabBtn && !analyticsTabBtn.hidden);
      analyticsTabBtn?.click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#admin-analytics-kpis .analytics-kpi-card').length === 6) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const firstKpiRef = document.querySelector('#admin-analytics-kpis .analytics-kpi-card');
      const analyticsKpiCount = document.querySelectorAll('#admin-analytics-kpis .analytics-kpi-card').length;
      const analyticsSourcesText = document.querySelector('#admin-analytics-sources')?.textContent || '';
      const analyticsTopText = document.querySelector('#admin-analytics-top-entries')?.textContent || '';
      const analyticsPromoCount = document.querySelectorAll('#admin-analytics-promo-links .analytics-promo-btn').length;
      document.querySelector('#admin-analytics-range-pills [data-analytics-days="1"]')?.click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelectorAll('#admin-analytics-trend .analytics-trend-row').length === 1) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const sameKpiRefAfterRange = document.querySelector('#admin-analytics-kpis .analytics-kpi-card') === firstKpiRef;
      const analyticsTrendDays1 = document.querySelectorAll('#admin-analytics-trend .analytics-trend-row').length;
      // Switch back to moderation for narrow viewport check, and verify Online Guide/FAQ (opened via footer Support link) has zero API Key mentions
      document.querySelector('[data-footer-tab="guide"]').click();
      await new Promise(r => setTimeout(r, 80));
      const onlineGuideText = document.querySelector('#panel-guide')?.textContent || '';
      const onlineFaqCount = document.querySelectorAll('#guide-faq-list .guide-faq-item').length;
      const onlineGuideHasApiKey = /API\s*Key|Yir\.ai|RunningHub|8787/i.test(onlineGuideText);
      document.querySelector('.tab-btn[data-tab="admin"]').click();
      await new Promise(r => setTimeout(r, 60));
      document.querySelector('[data-admin-tab="analytics"]').click();
      await new Promise(r => setTimeout(r, 80));
      return {
        totalCards,
        wasPressed,
        afterPressed,
        modalStayedOpen,
        sameCardRef,
        gpBadgeText,
        sameRowAfterCheck,
        batchOffEnabled,
        jumpInvitesVisible,
        invitesViewOpen,
        analyticsTabVisible,
        analyticsKpiCount,
        analyticsHasXhs: analyticsSourcesText.includes('小红书'),
        analyticsHasTop: analyticsTopText.trim().length > 0,
        analyticsPromoCount,
        sameKpiRefAfterRange,
        analyticsTrendDays1,
        onlineFaqCount,
        onlineGuideHasApiKey,
        overflowDesktop: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);

    assert.ok(adminCheck.totalCards >= 3);
    assert.notEqual(adminCheck.afterPressed, adminCheck.wasPressed);
    assert.equal(adminCheck.modalStayedOpen, true, "Toggling guest-public must keep detail modal open");
    assert.equal(adminCheck.sameCardRef, true, "Toggling guest-public must preserve catalog card DOM identity");
    assert.ok(adminCheck.gpBadgeText.length > 0);
    assert.equal(adminCheck.sameRowAfterCheck, true, "Checking a row in admin manager must preserve row DOM identity");
    assert.equal(adminCheck.batchOffEnabled, true);
    assert.equal(adminCheck.jumpInvitesVisible, true);
    assert.equal(adminCheck.invitesViewOpen, true);
    assert.equal(adminCheck.analyticsTabVisible, true, "Online admin must see Traffic & Clicks Analytics tab");
    assert.equal(adminCheck.analyticsKpiCount, 6);
    assert.equal(adminCheck.analyticsHasXhs, true, "Analytics must attribute ?from=xhs visitor to 小红书");
    assert.equal(adminCheck.analyticsHasTop, true, "Analytics must rank opened/copied hot cards");
    assert.equal(adminCheck.analyticsPromoCount, 4);
    assert.equal(adminCheck.sameKpiRefAfterRange, true, "Switching analytics range must preserve keyed KPI card DOM identity");
    assert.equal(adminCheck.analyticsTrendDays1, 1);
    assert.equal(adminCheck.onlineFaqCount, 4, "Online mode Guide must show 4 clean online FAQs");
    assert.equal(adminCheck.onlineGuideHasApiKey, false, "Online mode Guide/FAQ must NOT mention API Key, Yir.ai, RunningHub, or local port 8787");
    assert.equal(adminCheck.overflowDesktop, false);

    // 3. Narrow 720x520 check on admin analytics & guest-public manager
    await browser.setViewport(720, 520);
    const overflowNarrow = await browser.evalJs(
      `return document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;`
    );
    assert.equal(overflowNarrow, false, "Admin analytics panel must have zero horizontal overflow at 720x520");

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("browser UI: opening detail modal while scrolled preserves full-height sticky sidebar in portrait/desktop & mobile bar in narrow", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-sticky-modal-"));
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true });
  let browser;
  try {
    const { url } = await app.start();
    browser = await launchBrowserSession();

    // 1. Tall portrait viewport (1080x1920) on #studio
    await browser.setViewport(1080, 1920);
    await browser.navigate(`${url}/#studio`);

    const portrait = await browser.evalJs(`
      // Generate candidates so Step 3 cards exist and studio page is tall enough to scroll deeply
      document.querySelector('#btn-generate-candidates')?.click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#candidates-grid .cand-card').length >= 1) break;
        await new Promise(r => setTimeout(r, 60));
      }
      document.querySelector('#studio-root').style.minHeight = '4200px';
      window.scrollTo(0, 1500);
      await new Promise(r => setTimeout(r, 80));

      const sidebarEl = document.querySelector('#local-sidebar');
      const scrollBefore = window.scrollY;
      const beforeRect = sidebarEl.getBoundingClientRect();

      // Open candidate detail modal (#modal-candidate)
      document.querySelector('#candidates-grid .cand-card')?.click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelector('#modal-candidate')?.open) break;
        await new Promise(r => setTimeout(r, 40));
      }
      await new Promise(r => setTimeout(r, 80));

      const scrollWhileOpen = window.scrollY;
      const openRect = sidebarEl.getBoundingClientRect();
      const openGutter = getComputedStyle(document.documentElement).scrollbarGutter;
      const openDocWidth = Math.round(document.documentElement.getBoundingClientRect().width);
      const openInnerWidth = window.innerWidth;
      const bodyOv = [getComputedStyle(document.body).overflowX, getComputedStyle(document.body).overflowY];

      document.querySelector('#modal-candidate').close();
      await new Promise(r => setTimeout(r, 80));
      const scrollAfterClose = window.scrollY;
      const afterRect = sidebarEl.getBoundingClientRect();
      const closedGutter = getComputedStyle(document.documentElement).scrollbarGutter;

      return {
        scrollBefore,
        scrollWhileOpen,
        scrollAfterClose,
        beforeRect: { top: Math.round(beforeRect.top), bottom: Math.round(beforeRect.bottom), height: Math.round(beforeRect.height) },
        openRect: { top: Math.round(openRect.top), bottom: Math.round(openRect.bottom), height: Math.round(openRect.height) },
        afterRect: { top: Math.round(afterRect.top), bottom: Math.round(afterRect.bottom), height: Math.round(afterRect.height) },
        openGutter,
        closedGutter,
        openDocWidth,
        openInnerWidth,
        bodyOv,
      };
    `);

    assert.equal(portrait.scrollBefore, 1500);
    assert.equal(portrait.scrollWhileOpen, portrait.scrollBefore, "Opening modal must not shift window.scrollY");
    assert.equal(portrait.scrollAfterClose, portrait.scrollBefore, "Closing modal must preserve window.scrollY");
    assert.equal(portrait.beforeRect.top, 0);
    assert.equal(portrait.beforeRect.height, 1920);
    assert.equal(portrait.openRect.top, 0, "Sidebar must stay pinned to top: 0 when modal opens in portrait viewport");
    assert.equal(portrait.openRect.bottom, 1920, "Sidebar must span full viewport height (bottom === 1920) while modal is open");
    assert.equal(portrait.openRect.height, 1920, "Sidebar height must remain 100% of portrait viewport");
    assert.equal(portrait.afterRect.top, 0);
    assert.equal(portrait.afterRect.height, 1920);
    assert.equal(portrait.openGutter, "auto");
    assert.equal(portrait.closedGutter, "stable");
    assert.equal(portrait.openDocWidth, portrait.openInnerWidth, "Backdrop must cover 100% viewport width");
    assert.deepEqual(portrait.bodyOv, ["clip", "visible"], "Body must clip horizontal overflow without creating a vertical scroll container");

    // 2. Desktop viewport (1280x790) scrolled past 100vh
    await browser.setViewport(1280, 790);
    const desktop = await browser.evalJs(`
      window.scrollTo(0, 1200);
      await new Promise(r => setTimeout(r, 80));
      const yBefore = window.scrollY;
      document.querySelector('#candidates-grid .cand-card')?.click();
      await new Promise(r => setTimeout(r, 80));
      const openRect = document.querySelector('#local-sidebar').getBoundingClientRect();
      const yOpen = window.scrollY;
      document.querySelector('#modal-candidate').close();
      await new Promise(r => setTimeout(r, 80));
      return {
        yBefore,
        yOpen,
        top: Math.round(openRect.top),
        bottom: Math.round(openRect.bottom),
        height: Math.round(openRect.height),
      };
    `);
    assert.equal(desktop.yOpen, desktop.yBefore, "Desktop scrollY must stay preserved when modal opens");
    assert.equal(desktop.top, 0, "Desktop sidebar must remain pinned to top: 0 when scrolled past 100vh");
    assert.equal(desktop.bottom, 790, "Desktop sidebar must span full 790px viewport height while modal is open");

    // 3. Narrow viewport (720x520) sticky mobile top bar
    await browser.setViewport(720, 520);
    const narrow = await browser.evalJs(`
      window.scrollTo(0, 900);
      await new Promise(r => setTimeout(r, 80));
      const yBefore = window.scrollY;
      document.querySelector('#candidates-grid .cand-card')?.click();
      await new Promise(r => setTimeout(r, 80));
      const barTopOpen = Math.round(document.querySelector('#local-mobile-bar').getBoundingClientRect().top);
      const yOpen = window.scrollY;
      document.querySelector('#modal-candidate').close();
      await new Promise(r => setTimeout(r, 80));
      return {
        yBefore,
        yOpen,
        barTopOpen,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);
    assert.equal(narrow.yOpen, narrow.yBefore, "Narrow scrollY must stay preserved when modal opens");
    assert.equal(narrow.barTopOpen, 0, "Sticky #local-mobile-bar must remain pinned to top: 0 while modal is open");
    assert.equal(narrow.horizOverflow, false, "Narrow viewport must keep zero horizontal overflow");

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("browser UI: 4-subject Scene (S01-S04) & Prop (P01-P04) Studio, Detail layout switch & Send-to-Studio at 1280x790 & 720x520", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-4subject-"));
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true });
  let browser;
  try {
    const { url } = await app.start();

    // Seed published Scene & Prop Master Recipes + learned parts tied to seed_scene_rainroof & seed_prop_sword
    const postJson = async (pathname, body) => {
      const res = await fetch(`${url}${pathname}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      assert.ok(res.ok, `POST ${pathname} failed (${res.status}): ${JSON.stringify(json)}`);
      return json;
    };

    await postJson("/api/v1/prompts/admin/recipes", {
      slug: "ui-scene-rainroof",
      subjectType: "scene",
      labelZh: "雨夜戏楼宽银幕",
      labelEn: "Rainy Opera Roof Wide",
      layoutId: "scene-hero-wide",
      theme: "古风仙侠",
      style: "电影写实",
      backdrop: "cinematic-dark",
      previewImageId: "asset:multiview-scene-hero.webp",
      status: "published",
      extraKeywords: ["潮湿青瓦倒影", "霓虹灯笼冷暖撞色"],
      summaryZh: "电影宽银幕古风雨夜场景配方",
    });

    await postJson("/api/v1/prompts/admin/recipes", {
      slug: "ui-prop-jadesword",
      subjectType: "prop",
      labelZh: "寒霜青玉金缮剑",
      labelEn: "Frost Jade Kintsugi Sword",
      layoutId: "prop-dual-state",
      theme: "古风仙侠",
      style: "半写实国漫",
      backdrop: "white-clean",
      previewImageId: "asset:multiview-prop-dual.webp",
      status: "published",
      extraKeywords: ["天青冰裂釉", "熔金镶边剑鞘"],
      summaryZh: "古风仙侠高工艺兵器配方",
    });

    await postJson("/api/v1/prompts/admin/parts/batch", {
      sourceType: "catalog_entry",
      sourceRef: "seed_scene_rainroof",
      items: [
        {
          subjectType: "scene",
          slotKey: "architecture",
          title: "重檐戏楼飞檐",
          description: "重檐歇山顶朱漆戏楼飞檐，屋脊瑞兽清晰可见",
          theme: "古风仙侠",
        },
        {
          subjectType: "scene",
          slotKey: "lighting",
          title: "冷月暖灯对冲",
          description: "冷青月光与戏楼暖橙灯笼在雨雾中形成体积光对冲",
          theme: "古风仙侠",
        },
      ],
    });

    await postJson("/api/v1/prompts/admin/parts/batch", {
      sourceType: "catalog_entry",
      sourceRef: "seed_prop_sword",
      items: [
        {
          subjectType: "prop",
          slotKey: "form",
          title: "汉剑双刃修长轮廓",
          description: "修长八面汉剑造型，剑身细窄挺拔并带收腰弧线",
          theme: "古风仙侠",
        },
        {
          subjectType: "prop",
          slotKey: "material",
          title: "寒霜青玉镶熔金",
          description: "半透寒霜青玉嵌乌银云纹护手与细金缮熔金裂脉",
          theme: "古风仙侠",
        },
      ],
    });

    browser = await launchBrowserSession();

    // 1. Desktop 1280x790: Studio 4-subject switching, layout assets, SVG slot icons, multi-select append, recipes, candidates
    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/#studio`);

    const studioCheck = await browser.evalJs(`
      const waitUntil = async (fn, tries = 50, delay = 60) => {
        for (let i = 0; i < tries; i++) {
          if (fn()) return true;
          await new Promise((r) => setTimeout(r, delay));
        }
        return false;
      };

      const waitImagesLoaded = async (selector) => {
        await waitUntil(() => {
          const imgs = [...document.querySelectorAll(selector)];
          return imgs.length > 0 && imgs.every((img) => img.complete && img.naturalWidth > 0);
        }, 60, 60);
        const imgs = [...document.querySelectorAll(selector)];
        return {
          count: imgs.length,
          broken: imgs.filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.src),
        };
      };

      const tabs = [...document.querySelectorAll('#studio-subject-tabs [data-studio-subject]')].map((b) => b.dataset.studioSubject);

      // --- Switch to SCENE ---
      document.querySelector('#studio-subject-tabs [data-studio-subject="scene"]').click();
      await waitUntil(() => document.querySelectorAll('#layout-grid .layout-card').length === 4);
      const sceneImgs = await waitImagesLoaded('#layout-grid .layout-card img');
      const sceneLayoutCodes = [...document.querySelectorAll('#layout-grid .layout-card')].map((c) => c.textContent.trim().slice(0, 3));
      const sceneSlotCards = [...document.querySelectorAll('#slots-grid .slot-card')];
      const sceneSlotSvgs = sceneSlotCards.filter((c) => Boolean(c.querySelector('.slot-icon svg'))).length;
      const sceneRecipesText = document.querySelector('#master-recipe-pills')?.textContent || '';

      // Multi-select append on first Scene slot while checking keyed card identity
      const firstSceneCard = sceneSlotCards[0];
      const ta = firstSceneCard.querySelector('textarea');
      ta.value = '';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      const appendBtn = firstSceneCard.querySelector('.btn-slot-append');
      appendBtn.click();
      await new Promise((r) => setTimeout(r, 40));
      const sel = firstSceneCard.querySelector('select');
      const realOpts = [...sel.options].filter((o) => Boolean(o.value));
      sel.value = realOpts[0].value;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 40));
      sel.value = realOpts[1].value;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 40));
      const sceneSameCardRef = document.querySelector('#slots-grid .slot-card') === firstSceneCard;
      const sceneStackedText = firstSceneCard.querySelector('textarea').value;
      const sceneMultiLabel = sel.dataset.multiLabel || '';
      const sceneChipCount = firstSceneCard.querySelectorAll('.slot-selected-chips .slot-chip').length;

      // Generate 4 scene candidates
      document.querySelector('#btn-generate-candidates').click();
      await waitUntil(() => document.querySelectorAll('#candidates-grid .cand-card').length >= 4);
      const sceneCandCount = document.querySelectorAll('#candidates-grid .cand-card').length;
      const sceneCandPills = document.querySelectorAll('#candidates-grid .cand-pill.is-scene').length;

      // --- Switch to PROP ---
      document.querySelector('#studio-subject-tabs [data-studio-subject="prop"]').click();
      await waitUntil(() => (document.querySelector('#layout-grid')?.textContent || '').includes('P01'));
      const propImgs = await waitImagesLoaded('#layout-grid .layout-card img');
      const propLayoutCodes = [...document.querySelectorAll('#layout-grid .layout-card')].map((c) => c.textContent.trim().slice(0, 3));
      const propSlotCards = [...document.querySelectorAll('#slots-grid .slot-card')];
      const propSlotSvgs = propSlotCards.filter((c) => Boolean(c.querySelector('.slot-icon svg'))).length;
      const propRecipesText = document.querySelector('#master-recipe-pills')?.textContent || '';

      // Generate 4 prop candidates
      document.querySelector('#btn-generate-candidates').click();
      await waitUntil(() => document.querySelectorAll('#candidates-grid .cand-pill.is-prop').length >= 4);
      const propCandCount = document.querySelectorAll('#candidates-grid .cand-card').length;
      const propCandPills = document.querySelectorAll('#candidates-grid .cand-pill.is-prop').length;

      return {
        tabs,
        sceneImgs,
        sceneLayoutCodes,
        sceneSlotCount: sceneSlotCards.length,
        sceneSlotSvgs,
        sceneHasRecipe: sceneRecipesText.includes('雨夜戏楼宽银幕'),
        sceneNoPropLeak: !sceneRecipesText.includes('寒霜青玉金缮剑'),
        sceneSameCardRef,
        sceneStackedBoth: sceneStackedText.includes(realOpts[0].value) && sceneStackedText.includes(realOpts[1].value),
        sceneMultiLabelHasSep: sceneMultiLabel.includes('、'),
        sceneChipCount,
        sceneCandCount,
        sceneCandPills,
        propImgs,
        propLayoutCodes,
        propSlotCount: propSlotCards.length,
        propSlotSvgs,
        propHasRecipe: propRecipesText.includes('寒霜青玉金缮剑'),
        propNoSceneLeak: !propRecipesText.includes('雨夜戏楼宽银幕'),
        propCandCount,
        propCandPills,
        overflowDesktop: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);

    assert.deepEqual(studioCheck.tabs, ["character", "monster", "scene", "prop"]);
    assert.equal(studioCheck.sceneImgs.count, 4);
    assert.deepEqual(studioCheck.sceneImgs.broken, []);
    assert.deepEqual(studioCheck.sceneLayoutCodes, ["S01", "S02", "S03", "S04"]);
    assert.equal(studioCheck.sceneSlotCount, 6);
    assert.equal(studioCheck.sceneSlotSvgs, 6);
    assert.equal(studioCheck.sceneHasRecipe, true, "Scene studio must show published Scene Master Recipe");
    assert.equal(studioCheck.sceneNoPropLeak, true, "Scene studio must not mix Prop Master Recipes");
    assert.equal(studioCheck.sceneSameCardRef, true, "Multi-select append must preserve keyed slot card DOM identity");
    assert.equal(studioCheck.sceneStackedBoth, true, "Multi-select append must stack both selected presets into textarea");
    assert.equal(studioCheck.sceneMultiLabelHasSep, true, "Multi-select summary label must join selections with 、");
    assert.equal(studioCheck.sceneChipCount, 2, "Multi-select append must display 2 selected chips");
    assert.equal(studioCheck.sceneCandCount, 4);
    assert.ok(studioCheck.sceneCandPills >= 4);

    assert.equal(studioCheck.propImgs.count, 4);
    assert.deepEqual(studioCheck.propImgs.broken, []);
    assert.deepEqual(studioCheck.propLayoutCodes, ["P01", "P02", "P03", "P04"]);
    assert.equal(studioCheck.propSlotCount, 6);
    assert.equal(studioCheck.propSlotSvgs, 6);
    assert.equal(studioCheck.propHasRecipe, true, "Prop studio must show published Prop Master Recipe");
    assert.equal(studioCheck.propNoSceneLeak, true, "Prop studio must not mix Scene Master Recipes");
    assert.equal(studioCheck.propCandCount, 8, "Candidate queue preserves 4 scene + 4 prop cards across subject switches");
    assert.equal(studioCheck.propCandPills, 4);
    assert.equal(studioCheck.overflowDesktop, false);

    // 2. Detail modal layout switching + Send-to-Studio for Scene & Prop, plus Admin 5 subject pills
    const flowCheck = await browser.evalJs(`
      const waitUntil = async (fn, tries = 50, delay = 60) => {
        for (let i = 0; i < tries; i++) {
          if (fn()) return true;
          await new Promise((r) => setTimeout(r, delay));
        }
        return false;
      };

      const clickCatalogCat = async (labelZh) => {
        document.querySelector('[data-local-tab="catalog"]')?.click();
        await waitUntil(() => !document.querySelector('#panel-catalog')?.hidden);
        const pill = [...document.querySelectorAll('#category-pills .pill-btn')].find(
          (b) => (b.querySelector('.pill-label')?.textContent || '').trim() === labelZh
        );
        pill.click();
        await new Promise((r) => setTimeout(r, 150));
      };

      // --- Scene Detail S01 -> S02 -> Send to Studio ---
      await clickCatalogCat('场景');
      await waitUntil(() => (document.querySelector('#catalog-grid')?.textContent || '').includes('雨夜戏楼飞檐'));
      const sceneCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find((c) => c.textContent.includes('雨夜戏楼飞檐'));
      (sceneCard.querySelector('.entry-info-click') || sceneCard).click();
      await waitUntil(() => document.querySelector('#modal-entry')?.open);
      const sceneSel = document.querySelector('#entry-detail-layout-select');
      const sceneSelVisible = !sceneSel.hidden;
      const sceneSelOptCount = sceneSel.options.length;
      sceneSel.value = 'scene-four-angles';
      sceneSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const sceneBodyAfterS02 = document.querySelector('#entry-detail-body').textContent;
      document.querySelector('#btn-detail-studio').click();
      await waitUntil(() => !document.querySelector('#panel-studio')?.hidden);
      const studioSubjectAfterSceneSend = document.querySelector('#studio-subject-tabs .pill-btn.active')?.dataset?.studioSubject;

      // --- Prop Detail -> P02 -> Send to Studio ---
      await clickCatalogCat('道具');
      await waitUntil(() => (document.querySelector('#catalog-grid')?.textContent || '').includes('寒霜青玉佩剑'));
      const propCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find((c) => c.textContent.includes('寒霜青玉佩剑'));
      (propCard.querySelector('.entry-info-click') || propCard).click();
      await waitUntil(() => document.querySelector('#modal-entry')?.open);
      const propSel = document.querySelector('#entry-detail-layout-select');
      const propSelVisible = !propSel.hidden;
      const propSelOptCount = propSel.options.length;
      propSel.value = 'prop-three';
      propSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const propBodyAfterP02 = document.querySelector('#entry-detail-body').textContent;
      document.querySelector('#btn-detail-studio').click();
      await waitUntil(() => !document.querySelector('#panel-studio')?.hidden);
      const studioSubjectAfterPropSend = document.querySelector('#studio-subject-tabs .pill-btn.active')?.dataset?.studioSubject;

      // --- Admin Master Recipes 5-subject pills ---
      document.querySelector('[data-local-admin="recipes"]')?.click();
      await waitUntil(() => document.querySelectorAll('#admin-recipes-subject-pills .pill-btn').length === 5);
      const adminSubjPills = [...document.querySelectorAll('#admin-recipes-subject-pills .pill-btn')].map((b) => b.textContent.trim());
      // Click Scene pill (index 3)
      document.querySelectorAll('#admin-recipes-subject-pills .pill-btn')[3].click();
      await waitUntil(() => {
        const t = document.querySelector('#admin-recipes-list')?.textContent || '';
        return t.includes('雨夜戏楼宽银幕') && !t.includes('寒霜青玉金缮剑');
      });
      const adminSceneListText = document.querySelector('#admin-recipes-list').textContent;
      // Click Prop pill (index 4)
      document.querySelectorAll('#admin-recipes-subject-pills .pill-btn')[4].click();
      await waitUntil(() => {
        const t = document.querySelector('#admin-recipes-list')?.textContent || '';
        return t.includes('寒霜青玉金缮剑') && !t.includes('雨夜戏楼宽银幕');
      });
      const adminPropListText = document.querySelector('#admin-recipes-list').textContent;

      return {
        sceneSelVisible,
        sceneSelOptCount,
        sceneBodyHasS02: sceneBodyAfterS02.includes('四机位空间设定板'),
        sceneBodyNoS01Stack: !sceneBodyAfterS02.includes('单一连续广角构图'),
        studioSubjectAfterSceneSend,
        propSelVisible,
        propSelOptCount,
        propBodyHasP02: propBodyAfterP02.includes('道具标准三视图'),
        studioSubjectAfterPropSend,
        adminSubjPills,
        adminSubjPillsCount: adminSubjPills.length,
        adminSceneListText,
        adminPropListText,
        adminSceneOk: adminSceneListText.includes('雨夜戏楼宽银幕') && !adminSceneListText.includes('寒霜青玉金缮剑'),
        adminPropOk: adminPropListText.includes('寒霜青玉金缮剑') && !adminPropListText.includes('雨夜戏楼宽银幕'),
      };
    `);

    assert.equal(flowCheck.sceneSelVisible, true, "Scene detail modal must expose layout switcher");
    assert.equal(flowCheck.sceneSelOptCount, 4);
    assert.equal(flowCheck.sceneBodyHasS02, true);
    assert.equal(flowCheck.sceneBodyNoS01Stack, true);
    assert.equal(flowCheck.studioSubjectAfterSceneSend, "scene");
    assert.equal(flowCheck.propSelVisible, true, "Prop detail modal must expose layout switcher");
    assert.equal(flowCheck.propSelOptCount, 4);
    assert.equal(flowCheck.propBodyHasP02, true);
    assert.equal(flowCheck.studioSubjectAfterPropSend, "prop");
    assert.equal(flowCheck.adminSubjPillsCount, 5);
    assert.equal(flowCheck.adminSceneOk, true, `adminScene mismatch: pills=${JSON.stringify(flowCheck.adminSubjPills)} sceneText=${JSON.stringify(flowCheck.adminSceneListText.slice(0, 200))} errs=${JSON.stringify(browser.pageErrors)}`);
    assert.equal(flowCheck.adminPropOk, true, `adminProp mismatch: propText=${JSON.stringify(flowCheck.adminPropListText.slice(0, 200))}`);

    // 3. Narrow viewport 720x520 continuity & zero horizontal overflow across all 4 studio tabs
    await browser.setViewport(720, 520);
    await browser.navigate(`${url}/#studio`);
    const narrowCheck = await browser.evalJs(`
      const results = {};
      for (const subj of ['character', 'monster', 'scene', 'prop']) {
        document.querySelector('#studio-subject-tabs [data-studio-subject="' + subj + '"]').click();
        await new Promise((r) => setTimeout(r, 80));
        results[subj] = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
      }
      return results;
    `);
    assert.deepEqual(narrowCheck, { character: false, monster: false, scene: false, prop: false });

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("browser UI: Save as Master Recipe modal layout, live swatches continuity & preview-required publish gate at 1280x790 and 720x520", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-recipe-gate-"));
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true });
  let browser;
  try {
    const { url } = await app.start();
    const mediaDir = path.join(dataDir, "media");
    const thumbsDir = path.join(mediaDir, "thumbs");
    fs.mkdirSync(thumbsDir, { recursive: true });
    const tinyPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8b8AAAAASUVORK5CYII=",
      "base64"
    );
    fs.writeFileSync(path.join(mediaDir, "img_rcp_gate01.png"), tinyPng);
    fs.writeFileSync(path.join(thumbsDir, "img_rcp_gate01.png"), tinyPng);
    app.store.upsertMedia({
      id: "img_rcp_gate01",
      filename: "img_rcp_gate01.png",
      mime: "image/png",
      sizeBytes: tinyPng.length,
      width: 1,
      height: 1,
      thumbFilename: "thumbs/img_rcp_gate01.png",
      thumbMime: "image/png",
      thumbSizeBytes: tinyPng.length,
      sha256: "b".repeat(64),
      source: "generated",
    });

    browser = await launchBrowserSession();
    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/#studio`);

    // 1. Open Save as Master Recipe modal from Studio & verify sectioned layout, spacing, gate lock & live swatch continuity
    const desktopCheck = await browser.evalJs(`
      const firstFlavor = document.querySelector('#flavor-group-genre button');
      firstFlavor?.click();
      await new Promise((r) => setTimeout(r, 60));
      document.querySelector('#btn-save-studio-recipe').click();
      await new Promise((r) => setTimeout(r, 120));

      const dlg = document.querySelector('#modal-recipe-edit');
      const sections = [...dlg.querySelectorAll('.recipe-edit-section, #recipe-edit-status-box')].map((el) => {
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
      });
      const sectionGaps = [];
      for (let i = 1; i < sections.length; i++) {
        sectionGaps.push(sections[i].top - sections[i - 1].bottom);
      }

      const statusSel = document.querySelector('#recipe-edit-status');
      const pubOpt = document.querySelector('#recipe-edit-status-published-opt');
      const statusBox = document.querySelector('#recipe-edit-status-box');
      const saveGoBtn = document.querySelector('#btn-recipe-edit-save-go');
      const swatchesInput = document.querySelector('#recipe-edit-swatches');
      const modalBody = dlg.querySelector('.modal-body');

      modalBody.scrollTop = 120;
      swatchesInput.focus({ preventScroll: true });
      const scrollBefore = modalBody.scrollTop;
      swatchesInput.value = '#1A2B3C, #D4AF37, #EFE5D1';
      swatchesInput.setSelectionRange(swatchesInput.value.length, swatchesInput.value.length);
      swatchesInput.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 40));

      const sameInputRef = document.querySelector('#recipe-edit-swatches') === swatchesInput;
      const focusKept = document.activeElement === swatchesInput;
      const scrollAfter = modalBody.scrollTop;
      const swatchPills = [...document.querySelectorAll('#recipe-edit-swatches-preview .recipe-swatch-pill code')].map((c) => c.textContent.trim());

      document.querySelector('#recipe-edit-label-zh').value = '霜青金缮门禁测试';
      return {
        isOpen: dlg.open,
        sectionCount: sections.length,
        minGap: Math.min(...sectionGaps),
        statusValue: statusSel.value,
        statusDisabled: statusSel.disabled,
        pubOptDisabled: pubOpt.disabled,
        gateMode: statusBox.dataset.gate,
        saveGoVisible: !saveGoBtn.hidden,
        sameInputRef,
        focusKept,
        scrollKept: scrollAfter === scrollBefore,
        swatchPills,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);

    assert.equal(desktopCheck.isOpen, true);
    assert.equal(desktopCheck.sectionCount, 4, "Modal should render 3 grouped form sections + 1 status gate box");
    assert.ok(desktopCheck.minGap >= 10, `Expected clear vertical spacing between sections, got ${desktopCheck.minGap}px`);
    assert.equal(desktopCheck.statusValue, "pending", "New studio recipe must default to pending/draft");
    assert.equal(desktopCheck.statusDisabled, true, "New recipe status must be locked until preview sample is generated");
    assert.equal(desktopCheck.pubOptDisabled, true, "Published option must be disabled before preview sample exists");
    assert.equal(desktopCheck.gateMode, "locked");
    assert.equal(desktopCheck.saveGoVisible, true, "Saving from Studio must offer direct jump to Master Recipes");
    assert.equal(desktopCheck.sameInputRef, true);
    assert.equal(desktopCheck.focusKept, true, "Live swatch preview must not steal input focus");
    assert.equal(desktopCheck.scrollKept, true, "Live swatch preview must preserve modal scroll position");
    assert.deepEqual(desktopCheck.swatchPills, ["#1A2B3C", "#D4AF37", "#EFE5D1"]);
    assert.equal(desktopCheck.horizOverflow, false);

    // 2. Narrow viewport 720x520 check while modal is open
    await browser.setViewport(720, 520);
    const narrowModal = await browser.evalJs(`
      await new Promise((r) => setTimeout(r, 80));
      const dlg = document.querySelector('#modal-recipe-edit');
      const cardRect = dlg.querySelector('.modal-card').getBoundingClientRect();
      return {
        open: dlg.open,
        cardFitsWidth: cardRect.width <= window.innerWidth,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);
    assert.equal(narrowModal.open, true);
    assert.equal(narrowModal.cardFitsWidth, true);
    assert.equal(narrowModal.horizOverflow, false);

    // 3. Click "Save & Go Render Sample" -> lands on Master Recipes Draft tab with publish button disabled until sample exists
    await browser.setViewport(1280, 790);
    const afterSaveGo = await browser.evalJs(`
      document.querySelector('#btn-recipe-edit-save-go').click();
      for (let i = 0; i < 50; i++) {
        const cards = [...document.querySelectorAll('#admin-recipes-list .recipe-review-card')];
        if (!document.querySelector('#modal-recipe-edit').open && cards.some((c) => c.textContent.includes('霜青金缮门禁测试'))) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const card = [...document.querySelectorAll('#admin-recipes-list .recipe-review-card')].find((c) =>
        c.textContent.includes('霜青金缮门禁测试')
      );
      const approveBtn = card?.querySelector('.btn-recipe-approve');
      const genBtn = card?.querySelector('.btn-recipe-gen-preview');
      const adminVisible = !document.querySelector('#admin-view-recipes').hidden;
      const approveAllHidden = document.querySelector('#btn-admin-recipes-approve-all').hidden;
      return {
        adminVisible,
        foundCard: Boolean(card),
        cardStatus: card?.dataset.status || '',
        approveDisabled: Boolean(approveBtn?.disabled),
        genIsPrimary: Boolean(genBtn?.classList.contains('btn-primary')),
        approveAllHidden,
      };
    `);
    assert.equal(afterSaveGo.adminVisible, true, "Save & Go must navigate straight to Master Recipes");
    assert.equal(afterSaveGo.foundCard, true, "Newly saved draft recipe must appear in Master Recipes draft tab");
    assert.equal(afterSaveGo.cardStatus, "pending");
    assert.equal(afterSaveGo.approveDisabled, true, "Publish button must be disabled before preview sample is generated");
    assert.equal(afterSaveGo.genIsPrimary, true, "Generate sample button must be emphasized as primary CTA");
    assert.equal(afterSaveGo.approveAllHidden, true, "Batch publish button must stay hidden when no draft has preview samples");

    // 4. Attach sample preview image -> verify edit modal unlocks Published + shows cover thumbnail, and publishing succeeds
    const listRes = await fetch(`${url}/api/v1/prompts/admin/recipes?status=pending`).then((r) => r.json());
    const createdRec = listRes.data.items.find((r) => r.labelZh === "霜青金缮门禁测试");
    assert.ok(createdRec?.id);
    const attachRes = await fetch(`${url}/api/v1/prompts/admin/recipes/${createdRec.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ previewImageId: "img_rcp_gate01", previewImageIds: ["img_rcp_gate01"] }),
    });
    assert.equal(attachRes.status, 200);

    const unlockedCheck = await browser.evalJs(`
      document.querySelector('#btn-admin-refresh-recipes').click();
      for (let i = 0; i < 40; i++) {
        const card = [...document.querySelectorAll('#admin-recipes-list .recipe-review-card')].find((c) =>
          c.textContent.includes('霜青金缮门禁测试')
        );
        if (card && !card.querySelector('.btn-recipe-approve')?.disabled) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const card = [...document.querySelectorAll('#admin-recipes-list .recipe-review-card')].find((c) =>
        c.textContent.includes('霜青金缮门禁测试')
      );
      const approveEnabled = !card.querySelector('.btn-recipe-approve').disabled;
      card.querySelector('.btn-recipe-edit').click();
      await new Promise((r) => setTimeout(r, 100));
      const gateModeReady = document.querySelector('#recipe-edit-status-box').dataset.gate;
      const thumbVisible = !document.querySelector('#recipe-edit-preview-thumb').hidden;
      const pubOptEnabled = !document.querySelector('#recipe-edit-status-published-opt').disabled;
      document.querySelector('#recipe-edit-status').value = 'published';
      document.querySelector('#btn-recipe-edit-submit').click();
      for (let i = 0; i < 40; i++) {
        if (!document.querySelector('#modal-recipe-edit').open) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      await new Promise((r) => setTimeout(r, 120));
      return { approveEnabled, gateModeReady, thumbVisible, pubOptEnabled };
    `);

    assert.equal(unlockedCheck.approveEnabled, true, "Card publish button must enable once preview image exists");
    assert.equal(unlockedCheck.gateModeReady, "ready");
    assert.equal(unlockedCheck.thumbVisible, true, "Edit modal must show cover preview thumbnail when sampled");
    assert.equal(unlockedCheck.pubOptEnabled, true, "Published option must unlock once preview image exists");

    const pubCheck = await fetch(`${url}/api/v1/prompts/recipes`).then((r) => r.json());
    assert.ok(pubCheck.data.items.some((r) => r.id === createdRec.id), "Sampled recipe must be published to Studio");

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("browser UI: Publish-to-Catalog modal uses 2-column artwork+metadata layout, live char count continuity & responsive narrow stacking", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-publish-modal-"));
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true });
  let browser;
  try {
    const { url } = await app.start();
    app.store.createTask({
      mode: "image",
      status: "succeeded",
      title: "霜瓷仪仗灵犬",
      prompt: "制作一张横向 16:9 怪物详细概念设定板。头部白瓷面壳，裂纹釉泛冷白高光。",
      model: "gpt-2",
      imageId: "asset:multiview-monster-breakdown.webp",
      params: {
        title: "霜瓷仪仗灵犬",
        prompt: "制作一张横向 16:9 怪物详细概念设定板。头部白瓷面壳，裂纹釉泛冷白高光。",
        category: "monster",
        theme: "现代怪谈",
        bodyType: "人形妖魔",
        sizeTier: "精英坐骑",
      },
    });

    browser = await launchBrowserSession();
    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/#tasks`);

    // 1. Desktop 1280x790: open Publish-to-Catalog modal from finished task
    const desktop = await browser.evalJs(`
      for (let i = 0; i < 60; i++) {
        if (document.querySelector('#tasks-grid .task-card')) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      document.querySelector('#tasks-grid .task-card .btn-publish-task')?.click();
      await new Promise((r) => setTimeout(r, 140));

      const dlg = document.querySelector('#modal-entry');
      const cardRect = dlg.querySelector('.modal-card').getBoundingClientRect();
      const mediaRect = document.querySelector('#entry-admin-controls').getBoundingClientRect();
      const fieldsRect = dlg.querySelector('.entry-submit-fields-col').getBoundingClientRect();
      const thumbRect = document.querySelector('#entry-attached-image-thumb').getBoundingClientRect();
      const uploadEmptyHidden = document.querySelector('#entry-upload-empty').hidden;
      const bodyEl = document.querySelector('#entry-body');
      const countBefore = document.querySelector('#entry-body-charcount').textContent.trim();

      // Verify live char count update preserves textarea DOM identity, focus, selection & scroll
      bodyEl.focus();
      const pos = bodyEl.value.length;
      bodyEl.value += ' 补充冷暖轮廓光细节。';
      bodyEl.setSelectionRange(pos + 2, pos + 6);
      bodyEl.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 40));

      const sameBodyRef = document.querySelector('#entry-body') === bodyEl;
      const focusKept = document.activeElement === bodyEl;
      const selKept = bodyEl.selectionStart === pos + 2 && bodyEl.selectionEnd === pos + 6;
      const countAfter = document.querySelector('#entry-body-charcount').textContent.trim();

      return {
        open: dlg.open,
        mode: dlg.dataset.mode,
        cardWidth: Math.round(cardRect.width),
        twoColSideBySide: mediaRect.right < fieldsRect.left && Math.abs(mediaRect.top - fieldsRect.top) < 12,
        thumbHeight: Math.round(thumbRect.height),
        uploadEmptyHidden,
        sameBodyRef,
        focusKept,
        selKept,
        countBefore,
        countAfter,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);

    assert.equal(desktop.open, true);
    assert.equal(desktop.mode, "submit");
    assert.ok(desktop.cardWidth <= 1062, `Publish modal should be focused (~1060px), got ${desktop.cardWidth}px`);
    assert.equal(desktop.twoColSideBySide, true, "Desktop publish modal must place media column beside metadata form");
    assert.ok(desktop.thumbHeight >= 140, `Expected prominent artwork preview (>=140px tall), got ${desktop.thumbHeight}px`);
    assert.equal(desktop.uploadEmptyHidden, true);
    assert.equal(desktop.sameBodyRef, true);
    assert.equal(desktop.focusKept, true);
    assert.equal(desktop.selKept, true);
    assert.notEqual(desktop.countAfter, desktop.countBefore, "Live char count must update as prompt body changes");
    assert.equal(desktop.horizOverflow, false);

    // 2. Removing attached artwork reveals clean upload dropzone without layout break
    const afterRemove = await browser.evalJs(`
      document.querySelector('#btn-entry-remove-attached-img').click();
      await new Promise((r) => setTimeout(r, 50));
      return {
        attachedHidden: document.querySelector('#entry-attached-image-wrap').hidden,
        uploadEmptyVisible: !document.querySelector('#entry-upload-empty').hidden,
      };
    `);
    assert.equal(afterRemove.attachedHidden, true);
    assert.equal(afterRemove.uploadEmptyVisible, true);

    // 3. Narrow viewport 720x520 stacks cleanly to single column with zero horizontal overflow
    await browser.setViewport(720, 520);
    const narrow = await browser.evalJs(`
      await new Promise((r) => setTimeout(r, 80));
      const mediaRect = document.querySelector('#entry-admin-controls').getBoundingClientRect();
      const fieldsRect = document.querySelector('#modal-entry .entry-submit-fields-col').getBoundingClientRect();
      return {
        stackedVertically: fieldsRect.top >= mediaRect.bottom - 2,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);
    assert.equal(narrow.stackedVertically, true, "Narrow viewport must stack media card above form fields");
    assert.equal(narrow.horizOverflow, false);

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("browser UI: Master Recipes ephemeral preview subject options, lightbox sync, DOM continuity & layout dropdown alignment at 1280x790 and 720x520", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-recipe-opts-"));
  const TINY_PNG_A = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+X3cAAAAASUVORK5CYII=",
    "base64"
  );
  const TINY_PNG_B = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64"
  );
  const capturedPrompts = [];
  let imgCallCount = 0;

  const app = await createApp({
    mode: "local",
    port: 0,
    dataDir,
    skipDotEnv: true,
    fetchImpl: async (reqUrl, init) => {
      const target = String(reqUrl || "");
      if (target.includes("/images/generations")) {
        let parsed = {};
        try {
          parsed = JSON.parse(String(init?.body || "{}"));
        } catch {}
        capturedPrompts.push(String(parsed?.input?.prompt || parsed?.prompt || ""));
        imgCallCount += 1;
        const b64 = (imgCallCount % 2 === 1 ? TINY_PNG_A : TINY_PNG_B).toString("base64");
        return new Response(JSON.stringify({ data: [{ b64_json: b64 }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });

  let browser;
  try {
    const { url } = await app.start();
    // Configure local provider key so preview image generation executes against our mock fetchImpl
    const keyRes = await fetch(`${url}/api/v1/prompts/admin/ai-config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ yirApiKey: "test-key-local" }),
    });
    assert.equal(keyRes.status, 200);

    // Seed one character recipe (with existing preview image so lightbox can open) and one monster recipe
    const charRes = await fetch(`${url}/api/v1/prompts/admin/recipes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: "test-char-bjd-align",
        subjectType: "character",
        labelZh: "樱瓷轻纱测试",
        labelEn: "Sakura Porcelain Test",
        summaryZh: "测试角色配方样图试跑与排版对齐",
        theme: "仙侠修仙",
        style: "3D国漫半写实",
        layout: "角色单人全身精绘",
        backdropId: "light-studio",
        contrastFormula: "奶油釉感半写实人偶棚拍材质，柔焦纱层与通透光泽。",
        swatches: ["#FCE7F3", "#FFF8F6", "#D9A7B8"],
        status: "pending",
      }),
    });
    assert.equal(charRes.status, 201);
    const charRec = (await charRes.json()).data;
    const charPatch = await fetch(`${url}/api/v1/prompts/admin/recipes/${charRec.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        previewImageId: "asset:multiview-character-sheet.webp",
        previewImageIds: ["asset:multiview-character-sheet.webp"],
      }),
    });
    assert.equal(charPatch.status, 200);

    const monsterRes = await fetch(`${url}/api/v1/prompts/admin/recipes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: "test-monster-obsidian",
        subjectType: "monster",
        labelZh: "黑曜骨甲测试",
        labelEn: "Obsidian Bone Test",
        summaryZh: "测试异兽配方隐藏性别年龄选择",
        theme: "山海志怪",
        style: "东方神话厚涂",
        layout: "三视图+拆解",
        backdropId: "dark-studio",
        contrastFormula: "黑曜岩与青铜裂纹生物硬表面质感。",
        swatches: ["#1C1917", "#64748B", "#C2410C"],
        status: "pending",
      }),
    });
    assert.equal(monsterRes.status, 201);
    const monsterRec = (await monsterRes.json()).data;
    const monsterPatch = await fetch(`${url}/api/v1/prompts/admin/recipes/${monsterRec.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        previewImageId: "asset:multiview-monster-breakdown.webp",
        previewImageIds: ["asset:multiview-monster-breakdown.webp"],
      }),
    });
    assert.equal(monsterPatch.status, 200);
    assert.ok(charRec?.id && monsterRec?.id);

    browser = await launchBrowserSession();
    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/#admin`);

    // 1. Desktop 1280x790: switch to Master Recipes, verify options bar, DOM continuity, filter hiding & lightbox sync
    const desktop = await browser.evalJs(`
      for (let i = 0; i < 60; i++) {
        if (document.querySelector('[data-local-nav="admin:recipes"], [data-admin-tab="recipes"]')) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const navBtn = document.querySelector('[data-local-nav="admin:recipes"]') || document.querySelector('[data-admin-tab="recipes"]');
      navBtn?.click();
      for (let i = 0; i < 60; i++) {
        if (!document.querySelector('#admin-view-recipes').hidden && document.querySelectorAll('#admin-recipes-status-pills button').length >= 2) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const statusBtns = [...document.querySelectorAll('#admin-recipes-status-pills button')];
      const draftStatusBtn = statusBtns.find((b) => /草稿|待审|Draft|Pending/i.test(b.textContent || ''));
      draftStatusBtn?.click();
      for (let i = 0; i < 60; i++) {
        const cards = [...document.querySelectorAll('#admin-recipes-list .recipe-review-card')];
        if (cards.some((c) => c.textContent.includes('樱瓷轻纱测试')) && cards.some((c) => c.textContent.includes('黑曜骨甲测试'))) break;
        await new Promise((r) => setTimeout(r, 60));
      }

      const bar = document.querySelector('#admin-recipe-preview-opts');
      const genderSel = document.querySelector('#admin-recipe-preview-gender');
      const ageSel = document.querySelector('#admin-recipe-preview-age');
      const subjInput = document.querySelector('#admin-recipe-preview-subject');
      const genderTrigger = document.querySelector('[data-select-for="admin-recipe-preview-gender"]');
      const ageTrigger = document.querySelector('[data-select-for="admin-recipe-preview-age"]');

      // Scroll slightly so non-zero scroll continuity is tested
      window.scrollTo(0, 60);
      const scrollBefore = window.scrollY;

      // Change preview subject controls & verify DOM identity, focus, selection, scroll continuity
      genderSel.value = '男';
      genderSel.dispatchEvent(new Event('change', { bubbles: true }));
      ageSel.value = '少年';
      ageSel.dispatchEvent(new Event('change', { bubbles: true }));
      subjInput.focus();
      subjInput.value = '银发剑修';
      subjInput.setSelectionRange(1, 3);
      subjInput.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 40));

      const continuity = {
        sameInputRef: document.querySelector('#admin-recipe-preview-subject') === subjInput,
        focusKept: document.activeElement === subjInput,
        selKept: subjInput.selectionStart === 1 && subjInput.selectionEnd === 3,
        scrollKept: window.scrollY === scrollBefore,
        genderTriggerText: genderTrigger?.textContent?.trim() || '',
        ageTriggerText: ageTrigger?.textContent?.trim() || '',
        barRectWidth: Math.round(bar.getBoundingClientRect().width),
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };

      // Switch subject filter to monster -> gender/age triggers hide while subjectNote stays visible
      const subjBtns = [...document.querySelectorAll('#admin-recipes-subject-pills button')];
      const monsterFilterBtn = subjBtns.find((b) => /怪物|Monster/i.test(b.textContent || ''));
      monsterFilterBtn?.click();
      await new Promise((r) => setTimeout(r, 150));
      const monsterFilterState = {
        genderHidden: Boolean(genderTrigger?.hidden),
        ageHidden: Boolean(ageTrigger?.hidden),
        subjVisible: !subjInput.hidden,
      };

      // Switch back to all
      const allFilterBtn = subjBtns.find((b) => /全部|All/i.test(b.textContent || ''));
      allFilterBtn?.click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#admin-recipes-list .recipe-review-card').length >= 2) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      const allFilterState = {
        genderVisible: !genderTrigger?.hidden,
        ageVisible: !ageTrigger?.hidden,
      };

      // Click generate preview on character card -> verify options sent without mutating recipe
      const charCard = [...document.querySelectorAll('#admin-recipes-list .recipe-review-card')].find((c) =>
        c.textContent.includes('樱瓷轻纱测试')
      );
      charCard.querySelector('.btn-recipe-gen-preview').click();
      await new Promise((r) => setTimeout(r, 400));

      // Open preview lightbox on character card -> verify modal options synced & editing syncs back cleanly
      const charCard2 = [...document.querySelectorAll('#admin-recipes-list .recipe-review-card')].find((c) =>
        c.textContent.includes('樱瓷轻纱测试')
      );
      charCard2.querySelector('.recipe-stage-img')?.click();
      await new Promise((r) => setTimeout(r, 120));
      const modalPreview = document.querySelector('#modal-recipe-preview');
      const modalOpts = document.querySelector('#recipe-preview-modal-opts');
      const modalGenderTrigger = document.querySelector('[data-select-for="recipe-preview-modal-gender"]');
      const modalAgeTrigger = document.querySelector('[data-select-for="recipe-preview-modal-age"]');
      const modalSubj = document.querySelector('#recipe-preview-modal-subject');
      const lightboxChar = {
        open: modalPreview.open,
        optsVisible: !modalOpts.hidden,
        genderVal: document.querySelector('#recipe-preview-modal-gender').value,
        ageVal: document.querySelector('#recipe-preview-modal-age').value,
        subjVal: modalSubj.value,
        genderVisible: !modalGenderTrigger?.hidden,
        ageVisible: !modalAgeTrigger?.hidden,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
      modalSubj.focus();
      modalSubj.value = '青衣书生';
      modalSubj.setSelectionRange(0, 2);
      modalSubj.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 40));
      const lightboxSyncBack = {
        focusKept: document.activeElement === modalSubj,
        selKept: modalSubj.selectionStart === 0 && modalSubj.selectionEnd === 2,
        toolbarSynced: subjInput.value === '青衣书生',
      };
      modalPreview.close();
      await new Promise((r) => setTimeout(r, 60));

      // Open preview lightbox on monster card -> gender/age triggers hidden, subjectNote visible
      const monsterCard = [...document.querySelectorAll('#admin-recipes-list .recipe-review-card')].find((c) =>
        c.textContent.includes('黑曜骨甲测试')
      );
      monsterCard.querySelector('.recipe-stage-img')?.click();
      await new Promise((r) => setTimeout(r, 120));
      const lightboxMonster = {
        open: modalPreview.open,
        genderHidden: Boolean(modalGenderTrigger?.hidden),
        ageHidden: Boolean(modalAgeTrigger?.hidden),
        subjVisible: !modalSubj.hidden,
      };
      modalPreview.close();
      await new Promise((r) => setTimeout(r, 60));

      // Open recipe edit modal -> check pixel alignment of 推荐版面 with 归属题材 and 展示底调 with 推荐画风
      charCard2.querySelector('.btn-recipe-edit').click();
      await new Promise((r) => setTimeout(r, 120));
      const rTheme = document.querySelector('[data-select-for="recipe-edit-theme"]').getBoundingClientRect();
      const rStyle = document.querySelector('[data-select-for="recipe-edit-style"]').getBoundingClientRect();
      const rLayout = document.querySelector('[data-select-for="recipe-edit-layout"]').getBoundingClientRect();
      const rBackdrop = document.querySelector('[data-select-for="recipe-edit-backdrop"]').getBoundingClientRect();
      const editModalDesktop = {
        open: document.querySelector('#modal-recipe-edit').open,
        theme: { left: Math.round(rTheme.left), width: Math.round(rTheme.width) },
        layout: { left: Math.round(rLayout.left), width: Math.round(rLayout.width) },
        style: { left: Math.round(rStyle.left), width: Math.round(rStyle.width) },
        backdrop: { left: Math.round(rBackdrop.left), width: Math.round(rBackdrop.width) },
        twoColSideBySide: rTheme.right < rStyle.left && rLayout.right < rBackdrop.left,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };

      return {
        continuity,
        monsterFilterState,
        allFilterState,
        lightboxChar,
        lightboxSyncBack,
        lightboxMonster,
        editModalDesktop,
      };
    `);

    assert.equal(desktop.continuity.sameInputRef, true);
    assert.equal(desktop.continuity.focusKept, true);
    assert.equal(desktop.continuity.selKept, true);
    assert.equal(desktop.continuity.scrollKept, true);
    assert.match(desktop.continuity.genderTriggerText, /男/);
    assert.match(desktop.continuity.ageTriggerText, /少年/);
    assert.ok(desktop.continuity.barRectWidth > 400);
    assert.equal(desktop.continuity.horizOverflow, false);

    assert.equal(desktop.monsterFilterState.genderHidden, true);
    assert.equal(desktop.monsterFilterState.ageHidden, true);
    assert.equal(desktop.monsterFilterState.subjVisible, true);
    assert.equal(desktop.allFilterState.genderVisible, true);
    assert.equal(desktop.allFilterState.ageVisible, true);

    assert.ok(capturedPrompts.length >= 1, "Clicking Generate Sample must trigger preview generation");
    assert.match(capturedPrompts[0], /男性/);
    assert.match(capturedPrompts[0], /少年/);
    assert.match(capturedPrompts[0], /银发剑修/);
    const reloadedRec = app.store.getRecipe(charRec.id);
    assert.equal(reloadedRec.gender, undefined, "Ephemeral preview options must never lock gender onto recipe");
    assert.doesNotMatch(String(reloadedRec.contrastFormula || ""), /男性|银发剑修/);

    assert.equal(desktop.lightboxChar.open, true);
    assert.equal(desktop.lightboxChar.optsVisible, true);
    assert.equal(desktop.lightboxChar.genderVal, "男");
    assert.equal(desktop.lightboxChar.ageVal, "少年");
    assert.equal(desktop.lightboxChar.subjVal, "银发剑修");
    assert.equal(desktop.lightboxChar.genderVisible, true);
    assert.equal(desktop.lightboxChar.ageVisible, true);
    assert.equal(desktop.lightboxChar.horizOverflow, false);
    assert.equal(desktop.lightboxSyncBack.focusKept, true);
    assert.equal(desktop.lightboxSyncBack.selKept, true);
    assert.equal(desktop.lightboxSyncBack.toolbarSynced, true);

    assert.equal(desktop.lightboxMonster.open, true);
    assert.equal(desktop.lightboxMonster.genderHidden, true);
    assert.equal(desktop.lightboxMonster.ageHidden, true);
    assert.equal(desktop.lightboxMonster.subjVisible, true);

    assert.equal(desktop.editModalDesktop.open, true);
    assert.equal(desktop.editModalDesktop.twoColSideBySide, true);
    assert.ok(Math.abs(desktop.editModalDesktop.layout.left - desktop.editModalDesktop.theme.left) <= 1, "推荐版面 left must align with 归属题材");
    assert.ok(Math.abs(desktop.editModalDesktop.layout.width - desktop.editModalDesktop.theme.width) <= 1, "推荐版面 width must align with 归属题材");
    assert.ok(Math.abs(desktop.editModalDesktop.backdrop.left - desktop.editModalDesktop.style.left) <= 1, "展示底调 left must align with 推荐画风");
    assert.ok(Math.abs(desktop.editModalDesktop.backdrop.width - desktop.editModalDesktop.style.width) <= 1, "展示底调 width must align with 推荐画风");
    assert.equal(desktop.editModalDesktop.horizOverflow, false);

    // 2. Narrow viewport 720x520: edit modal single-column alignment, then close modal & check options bar + continuity + lightbox
    await browser.setViewport(720, 520);
    const narrow = await browser.evalJs(`
      await new Promise((r) => setTimeout(r, 100));
      const editDlg = document.querySelector('#modal-recipe-edit');
      const cardRect = editDlg.querySelector('.modal-card').getBoundingClientRect();
      const rTheme = document.querySelector('[data-select-for="recipe-edit-theme"]').getBoundingClientRect();
      const rLayout = document.querySelector('[data-select-for="recipe-edit-layout"]').getBoundingClientRect();
      const editModalNarrow = {
        open: editDlg.open,
        cardFitsWidth: cardRect.width <= window.innerWidth + 1,
        theme: { left: Math.round(rTheme.left), width: Math.round(rTheme.width) },
        layout: { left: Math.round(rLayout.left), width: Math.round(rLayout.width) },
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
      editDlg.close();
      await new Promise((r) => setTimeout(r, 80));

      const subjInput = document.querySelector('#admin-recipe-preview-subject');
      subjInput.focus();
      subjInput.value = '云游女侠';
      subjInput.setSelectionRange(1, 3);
      subjInput.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 40));

      const barNarrow = {
        sameInputRef: document.querySelector('#admin-recipe-preview-subject') === subjInput,
        focusKept: document.activeElement === subjInput,
        selKept: subjInput.selectionStart === 1 && subjInput.selectionEnd === 3,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };

      const charCard = [...document.querySelectorAll('#admin-recipes-list .recipe-review-card')].find((c) =>
        c.textContent.includes('樱瓷轻纱测试')
      );
      charCard.querySelector('.recipe-stage-img')?.click();
      await new Promise((r) => setTimeout(r, 100));
      const previewDlg = document.querySelector('#modal-recipe-preview');
      const previewRect = previewDlg.querySelector('.modal-card').getBoundingClientRect();
      const lightboxNarrow = {
        open: previewDlg.open,
        cardFitsWidth: previewRect.width <= window.innerWidth + 1,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
      previewDlg.close();

      return { editModalNarrow, barNarrow, lightboxNarrow };
    `);

    assert.equal(narrow.editModalNarrow.open, true);
    assert.equal(narrow.editModalNarrow.cardFitsWidth, true);
    assert.ok(Math.abs(narrow.editModalNarrow.layout.left - narrow.editModalNarrow.theme.left) <= 1, "Narrow 推荐版面 left must match 归属题材");
    assert.ok(Math.abs(narrow.editModalNarrow.layout.width - narrow.editModalNarrow.theme.width) <= 1, "Narrow 推荐版面 width must match 归属题材");
    assert.equal(narrow.editModalNarrow.horizOverflow, false);

    assert.equal(narrow.barNarrow.sameInputRef, true);
    assert.equal(narrow.barNarrow.focusKept, true);
    assert.equal(narrow.barNarrow.selKept, true);
    assert.equal(narrow.barNarrow.horizOverflow, false);

    assert.equal(narrow.lightboxNarrow.open, true);
    assert.equal(narrow.lightboxNarrow.cardFitsWidth, true);
    assert.equal(narrow.lightboxNarrow.horizOverflow, false);

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("browser UI (1280x790 & 720x520): 36-emotion picker in Studio + lossless emotion switcher in Entry/Task/Candidate modals", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-emotion-"));
  const TINY_PNG = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082",
    "hex"
  );
  const fakeFetch = async (targetUrl) => {
    if (String(targetUrl).includes("/images/generations")) {
      return new Response(
        JSON.stringify({ data: [{ b64_json: TINY_PNG.toString("base64") }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response("not found", { status: 404 });
  };
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true, fetchImpl: fakeFetch });
  let browser = null;
  try {
    const { url } = await app.start();

    // Configure Yir API key so we can seed a real succeeded image task
    await fetch(`${url}/api/v1/prompts/admin/ai-config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ yirApiKey: "sk-test-emotion" }),
    });

    // Seed 1 published character recipe
    const recRes = await fetch(`${url}/api/v1/prompts/admin/recipes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: "emotion-ui-test-recipe",
        subjectType: "character",
        labelZh: "雾瓷情绪测试配方",
        labelEn: "Misty Emotion Test Recipe",
        summaryZh: "用于验证情绪与大师配方正交叠加",
        theme: "现代都市",
        style: "半写实国漫",
        layoutId: "character-sheet",
        backdropId: "light-studio",
        contrastFormula: "冷白奶油瓷肌 × 蓬松暗棕发丝 × 雾灰柔光影棚",
        swatches: ["#F8F4F5", "#D8C4C8", "#5E626A"],
        status: "pending",
      }),
    });
    assert.equal(recRes.status, 201);
    const recId = (await recRes.json()).data.id;
    const patchRecRes = await fetch(`${url}/api/v1/prompts/admin/recipes/${recId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        previewImageId: "asset:multiview-character-sheet.webp",
        previewImageIds: ["asset:multiview-character-sheet.webp"],
        status: "published",
      }),
    });
    assert.equal(patchRecRes.status, 200);

    // Seed 1 character entry & 1 monster entry in catalog
    const charPromptOrig =
      "角色全身立绘加面部特写设定图，16:9 横版展示。现代都市，冷白瓷肌少女，白色针织短裙，柔光冷灰影棚背景，无文字水印。";
    const charEntryRes = await fetch(`${url}/api/v1/prompts/admin/entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "雾瓷测试角色条目",
        category: "character",
        body: charPromptOrig,
        tags: ["测试角色"],
        meta: { theme: "现代都市", gender: "女", style: "半写实国漫" },
      }),
    });
    assert.equal(charEntryRes.status, 201);

    const monsterPromptOrig =
      "异兽概念设定图，三视图加局部拆解。玄黑细密叠鳞，霜白冰晶兽角，深灰无缝影棚底，无文字。";
    const monsterEntryRes = await fetch(`${url}/api/v1/prompts/admin/entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "寒鳞测试异兽条目",
        category: "monster",
        body: monsterPromptOrig,
        tags: ["测试异兽"],
        meta: { theme: "山海志怪", style: "东方神话厚涂" },
      }),
    });
    assert.equal(monsterEntryRes.status, 201);

    // Seed 1 succeeded character image task whose prompt ALREADY has a legacy V2 emotion (认真思索)
    const v2TaskPromptOrig = [
      "制作一张横向 16:9 角色四视图。左侧约三分之一为面部特写，右侧按正面、标准侧面、背面并排放置三个全身像。整张图只呈现这四个视图。",
      "",
      "人物身份：现代都市少女主角定妆展示。",
      "面部神情与情绪（请清晰自然地呈现在左侧面部大特写与右侧正面像中）：表情情绪为【认真思索】：眉头轻拧，目光专注。",
      "发型与穿搭设定：燕麦灰双面羊绒大衣。",
    ].join("\n");
    const taskRes = await fetch(`${url}/api/v1/prompts/tasks/image`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: "emotion-ui-task-1",
        modelKey: "gpt-2",
        items: [
          {
            prompt: v2TaskPromptOrig,
            title: "雾瓷测试生图任务",
            category: "character",
            layoutKey: "character-sheet",
            resolution: "1K",
            aspectRatio: "16:9",
          },
        ],
      }),
    });
    assert.equal(taskRes.status, 202);
    const taskId = (await taskRes.json()).data?.jobs?.[0]?.id;
    assert.ok(taskId);
    const taskDeadline = Date.now() + 5000;
    while (Date.now() < taskDeadline) {
      const st = await fetch(`${url}/api/v1/prompts/tasks/${taskId}`);
      const stJson = await st.json();
      if (stJson?.data?.status === "succeeded") break;
      await new Promise((r) => setTimeout(r, 40));
    }

    // Verify atlas asset is served with 200 OK
    const atlasRes = await fetch(`${url}/assets/emotion-atlas-36.webp`);
    assert.equal(atlasRes.status, 200);

    browser = await launchBrowserSession();
    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/#studio`);

    // 1. Desktop 1280x790: Studio Step 2 inline expandable 36-emotion visual cards (no secondary modal) + orthogonality + rotate + Candidate/Entry/Task modals
    const desktop = await browser.evalJs(`
      for (let i = 0; i < 80; i++) {
        if (document.querySelector('#studio-emotion-bar') && document.querySelectorAll('#mixer-emotion-cards .emotion-visual-card').length === 9) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const noSecondaryModal = !document.querySelector('#modal-emotion-picker');
      const emotionBar = document.querySelector('#studio-emotion-bar');
      const emotionRow = emotionBar?.closest('[data-char-only="true"]');
      const toggleBtn = document.querySelector('#btn-toggle-all-emotions');
      const groupTabs = document.querySelector('#emotion-group-tabs');
      const charVisible = Boolean(emotionRow && !emotionRow.hidden && emotionBar.offsetParent !== null);
      const collapsedCardCount = document.querySelectorAll('#mixer-emotion-cards .emotion-visual-card').length;
      const groupTabsHiddenInitially = Boolean(groupTabs?.hidden);
      const firstCollapsedCard = document.querySelector('#mixer-emotion-cards .emotion-visual-card');
      const firstRecipeCard = document.querySelector('#master-recipe-pills .recipe-visual-card');
      const cardCompactSmallerThanRecipe = Boolean(
        firstCollapsedCard &&
        firstRecipeCard &&
        firstCollapsedCard.getBoundingClientRect().width < firstRecipeCard.getBoundingClientRect().width &&
        firstCollapsedCard.getBoundingClientRect().width <= 110
      );
      const firstCollapsedTitle = firstCollapsedCard?.querySelector('.emotion-visual-title')?.textContent?.trim() || '';
      const firstCollapsedCode = firstCollapsedCard?.querySelector('.emotion-visual-code')?.textContent?.trim() || '';
      const firstSpriteBg = firstCollapsedCard?.querySelector('.emotion-visual-sprite')?.style?.backgroundImage || '';
      const cardSelRadius = firstCollapsedCard?.querySelector('.emotion-visual-selected')
        ? getComputedStyle(firstCollapsedCard.querySelector('.emotion-visual-selected')).borderRadius
        : '';

      // Switch to monster -> emotion row must hide, then back to character -> visible again
      document.querySelector('[data-studio-subject="monster"]')?.click();
      await new Promise((r) => setTimeout(r, 80));
      const monsterHidden = Boolean(emotionRow?.hidden && emotionBar.offsetParent === null);
      document.querySelector('[data-studio-subject="character"]')?.click();
      await new Promise((r) => setTimeout(r, 80));
      const charRestored = Boolean(emotionRow && !emotionRow.hidden && emotionBar.offsetParent !== null);

      // Activate our published character recipe to verify emotion does NOT clear active recipe
      const expandRecipesBtn = document.querySelector('#btn-toggle-all-recipes');
      if (expandRecipesBtn && !expandRecipesBtn.hidden) {
        expandRecipesBtn.click();
        await new Promise((r) => setTimeout(r, 60));
      }
      const recipeBtn = [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')].find((b) =>
        b.textContent.includes('雾瓷情绪测试配方')
      );
      recipeBtn?.click();
      await new Promise((r) => setTimeout(r, 60));
      const recipeActiveBefore = Boolean(recipeBtn?.classList.contains('active'));

      // Scroll page non-zero, keep DOM ref, expand inline to all 36 cards
      window.scrollTo(0, 180);
      await new Promise((r) => setTimeout(r, 40));
      const scrollBeforeExpand = window.scrollY;
      const smileCardRefBefore = document.querySelector('#mixer-emotion-cards [data-emotion-id="smile"]');
      toggleBtn.click();
      await new Promise((r) => setTimeout(r, 80));

      const tabCount = groupTabs.querySelectorAll('button').length;
      const groupTabsVisibleExpanded = !groupTabs.hidden;
      const expandedCardCount = document.querySelectorAll('#mixer-emotion-cards .emotion-visual-card').length;
      const sameSmileCardRefAfterExpand = document.querySelector('#mixer-emotion-cards [data-emotion-id="smile"]') === smileCardRefBefore;

      // Filter by group 2 inline -> 6 cards
      groupTabs.querySelectorAll('button')[1]?.click();
      await new Promise((r) => setTimeout(r, 60));
      const filteredCardCount = document.querySelectorAll('#mixer-emotion-cards .emotion-visual-card').length;

      // Switch back to All and select bashful (低眸害羞) inline
      groupTabs.querySelectorAll('button')[0]?.click();
      await new Promise((r) => setTimeout(r, 60));
      document.querySelector('#mixer-emotion-cards [data-emotion-id="bashful"]')?.click();
      await new Promise((r) => setTimeout(r, 60));

      // Collapse back -> 9 cards with bashful visibly pinned & active
      toggleBtn.click();
      await new Promise((r) => setTimeout(r, 60));

      const afterPick = {
        sameBarRef: document.querySelector('#studio-emotion-bar') === emotionBar,
        sameBtnRef: document.querySelector('#btn-toggle-all-emotions') === toggleBtn,
        scrollKept: Math.abs(window.scrollY - scrollBeforeExpand) <= 4,
        collapsedAgainCount: document.querySelectorAll('#mixer-emotion-cards .emotion-visual-card').length,
        collapsedGroupTabsHidden: Boolean(groupTabs.hidden),
        bashfulPinnedActive: Boolean(
          document.querySelector('#mixer-emotion-cards [data-emotion-id="bashful"]')?.classList.contains('active')
        ),
        recipeStillActive: Boolean(
          [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')].find((b) =>
            b.textContent.includes('雾瓷情绪测试配方')
          )?.classList.contains('active')
        ),
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };

      // Clicking already-active card toggles it off back to Auto
      document.querySelector('#mixer-emotion-cards [data-emotion-id="bashful"]')?.click();
      await new Promise((r) => setTimeout(r, 50));
      const toggledOffAutoActive = Boolean(
        [...document.querySelectorAll('#mixer-emotion-modes button')][0]?.classList.contains('active')
      );

      // Test E00 · 无表情 pill in Step 2 mode bar: activates cleanly without disturbing 9-card grid or recipe
      const noExprPill = [...document.querySelectorAll('#mixer-emotion-modes button')].find((b) =>
        /E00/.test(b.textContent || '')
      );
      noExprPill?.click();
      await new Promise((r) => setTimeout(r, 50));
      const noExprModeActive = Boolean(noExprPill?.classList.contains('active'));
      const noExprCardCountStable = document.querySelectorAll('#mixer-emotion-cards .emotion-visual-card').length === 9;

      // Switch to Rotate mode and generate 4 candidates -> 4 distinct emotions
      const rotatePill = [...document.querySelectorAll('#mixer-emotion-modes button')].find((b) =>
        /自动轮换|Rotate/i.test(b.textContent || '')
      );
      rotatePill?.click();
      await new Promise((r) => setTimeout(r, 50));
      const countSel = document.querySelector('#mix-gen-count');
      if (countSel) {
        countSel.value = '4';
        countSel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      document.querySelector('#btn-generate-candidates')?.click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#candidates-grid .cand-card').length >= 4) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      const candEmotionBadges = [...document.querySelectorAll('#candidates-grid .cand-card .cand-pill.is-emotion')]
        .map((el) => el.textContent.trim())
        .filter(Boolean);
      const emoMatches = new Set(candEmotionBadges);

      // Open candidate modal -> test #cand-modal-layout-select + #cand-modal-emotion-select (E01-E36 codes, rounded-square trigger thumb, layout-scoped rewrite)
      document.querySelector('#candidates-grid .cand-card')?.click();
      await new Promise((r) => setTimeout(r, 100));
      const candDlg = document.querySelector('#modal-candidate');
      const candLayoutSel = document.querySelector('#cand-modal-layout-select');
      const candLayoutTrigger = document.querySelector('[data-select-for="cand-modal-layout-select"]');
      const candEmoSel = document.querySelector('#cand-modal-emotion-select');
      const candEmoTrigger = document.querySelector('[data-select-for="cand-modal-emotion-select"]');
      const candFinalEl = document.querySelector('#final-prompt');
      const candCharcountText = document.querySelector('#cand-modal-charcount')?.textContent?.trim() || '';
      const candLayoutVisible = Boolean(candLayoutTrigger && !candLayoutTrigger.hidden);
      const candLayoutOptionCount = candLayoutSel ? candLayoutSel.options.length : 0;
      const candOptionCount = candEmoSel.options.length;
      const candAtlasOptionCount = [...candEmoSel.options].filter((o) => o.dataset.atlasSrc).length;
      const candCodeOptionCount = [...candEmoSel.options].filter((o) => /^E\\d{2}$/.test(o.dataset.code || '')).length;
      // Ensure layout starts on R02 (character-sheet) then pick E22 contempt
      candLayoutSel.value = 'character-sheet';
      candLayoutSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      candEmoSel.value = 'contempt';
      candEmoSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const candAfterContempt = candFinalEl.value;
      const candTriggerThumbEl = candEmoTrigger?.querySelector('.ui-select-trigger-thumb.is-atlas:not([hidden])');
      const candTriggerHasAtlas = Boolean(candTriggerThumbEl);
      const candTriggerThumbRadius = candTriggerThumbEl ? getComputedStyle(candTriggerThumbEl).borderRadius : '';
      const candTriggerCodeText = candEmoTrigger?.querySelector('.ui-select-trigger-code:not([hidden])')?.textContent?.trim() || '';
      const candR02ScopedLeftOnly = candAfterContempt.includes('仅应用于左侧放大特写人物的面部表情');
      // Switch candidate modal layout R02 -> R12 -> emotion scope must auto-rewrite to single hero & card pill updates
      candLayoutSel.value = 'character-hero-poster';
      candLayoutSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const candAfterR12 = candFinalEl.value;
      const candR12ScopedHero = candAfterR12.includes('应用于单人全身主立绘') && !candAfterR12.includes('左侧放大特写');
      const candCardPillAfterR12 = document.querySelector('#candidates-grid .cand-card .cand-layout-pill')?.textContent?.trim() || '';
      // Switch candidate modal layout R12 -> R07 -> emotion scope rewrites to closeups without headless front conflict
      candLayoutSel.value = 'character-five-profile';
      candLayoutSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const candAfterR07 = candFinalEl.value;
      const candR07ScopedCloseups = candAfterR07.includes('仅应用于各面部特写视图') && !candAfterR07.includes('全身正面视图');
      // Verify manual textarea editing preserves DOM identity, focus & selection while syncing controls
      candFinalEl.focus();
      candFinalEl.setSelectionRange(2, 6);
      candFinalEl.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 40));
      const candEditorFocusKept =
        document.activeElement === candFinalEl &&
        document.querySelector('#final-prompt') === candFinalEl &&
        candFinalEl.selectionStart === 2 &&
        candFinalEl.selectionEnd === 6;
      // Switch candidate modal emotion to E00 No Expression -> verifies E00 neutral directive + inline cleanup
      candEmoSel.value = 'no-expression';
      candEmoSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const candAfterE00 = candFinalEl.value;
      const candE00CodeText = candEmoTrigger?.querySelector('.ui-select-trigger-code:not([hidden])')?.textContent?.trim() || '';
      candEmoSel.value = '';
      candEmoSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const candAfterClear = candFinalEl.value;
      const candTriggerThumbHidden = Boolean(
        !candEmoTrigger?.querySelector('.ui-select-trigger-thumb') ||
        candEmoTrigger.querySelector('.ui-select-trigger-thumb').hidden
      );
      candDlg.close();
      await new Promise((r) => setTimeout(r, 60));

      // Navigate to Catalog -> open character entry detail modal & test lossless emotion + layout switching
      (document.querySelector('[data-local-cat=""]') || document.querySelector('.tab-btn[data-tab="catalog"]'))?.click();
      for (let i = 0; i < 60; i++) {
        if ([...document.querySelectorAll('#catalog-grid .entry-card')].some((c) => c.textContent.includes('雾瓷测试角色条目'))) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const charCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find((c) =>
        c.textContent.includes('雾瓷测试角色条目')
      );
      (charCard?.querySelector('.entry-clickable') || charCard)?.click();
      await new Promise((r) => setTimeout(r, 120));

      const entryDlg = document.querySelector('#modal-entry');
      const entryBody = document.querySelector('#entry-detail-body');
      const entryEmoSel = document.querySelector('#entry-detail-emotion-select');
      const entryEmoTrigger = document.querySelector('[data-select-for="entry-detail-emotion-select"]');
      const entryLayoutSel = document.querySelector('#entry-detail-layout-select');
      const origLayoutVal = entryLayoutSel.value;
      const origDetailText = entryBody.textContent;
      const entryEmoVisible = Boolean(entryEmoTrigger && !entryEmoTrigger.hidden);
      const entryOptCount = entryEmoSel.options.length;

      // Open custom-select popover to verify atlas option thumbs & E01-E36 code badges render
      entryEmoTrigger.click();
      await new Promise((r) => setTimeout(r, 80));
      const popAtlasCount = document.querySelectorAll('.ui-select-popover .ui-select-opt-thumb.is-atlas').length;
      const popECodeCount = [...document.querySelectorAll('.ui-select-popover .ui-select-opt-code')]
        .filter((el) => /^E\\d{2}$/.test(el.textContent.trim())).length;
      const blushOptBtn = document.querySelector('.ui-select-popover .ui-select-option[data-value="blush"]');
      blushOptBtn?.click();
      await new Promise((r) => setTimeout(r, 80));
      const entryAfterBlush = entryBody.textContent;
      const entrySameBodyNode = document.querySelector('#entry-detail-body') === entryBody;
      const entryTriggerThumb = entryEmoTrigger.querySelector('.ui-select-trigger-thumb.is-atlas:not([hidden])');
      const entryTriggerAtlasVisible = Boolean(entryTriggerThumb);
      const entryTriggerCode = entryEmoTrigger.querySelector('.ui-select-trigger-code:not([hidden])')?.textContent?.trim() || '';
      const entryTriggerRadius = entryTriggerThumb ? getComputedStyle(entryTriggerThumb).borderRadius : '';

      // Combine with layout switch (character-three), then restore both -> byte-for-byte original
      entryLayoutSel.value = 'character-three';
      entryLayoutSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const entryCombined = entryBody.textContent;

      entryLayoutSel.value = origLayoutVal;
      entryLayoutSel.dispatchEvent(new Event('change', { bubbles: true }));
      entryEmoSel.value = '';
      entryEmoSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const entryRestored = entryBody.textContent;
      const entryThumbHiddenAfterRestore = Boolean(
        !entryEmoTrigger.querySelector('.ui-select-trigger-thumb') ||
        entryEmoTrigger.querySelector('.ui-select-trigger-thumb').hidden
      );

      // Test send-to-studio carrying selected emotion
      entryEmoSel.value = 'contempt';
      entryEmoSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      document.querySelector('#btn-detail-studio')?.click();
      await new Promise((r) => setTimeout(r, 120));
      const carriedCandVal = document.querySelector('#cand-modal-emotion-select')?.value || '';
      const carriedCandPrompt = document.querySelector('#final-prompt')?.value || '';
      if (document.querySelector('#modal-candidate')?.open) document.querySelector('#modal-candidate').close();
      await new Promise((r) => setTimeout(r, 60));

      // Open monster entry -> emotion select MUST be hidden
      (document.querySelector('[data-local-cat=""]') || document.querySelector('.tab-btn[data-tab="catalog"]'))?.click();
      for (let i = 0; i < 60; i++) {
        if ([...document.querySelectorAll('#catalog-grid .entry-card')].some((c) => c.textContent.includes('寒鳞测试异兽条目'))) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const monsterCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find((c) =>
        c.textContent.includes('寒鳞测试异兽条目')
      );
      (monsterCard?.querySelector('.entry-clickable') || monsterCard)?.click();
      await new Promise((r) => setTimeout(r, 120));
      const monsterEntryEmoHidden = Boolean(document.querySelector('[data-select-for="entry-detail-emotion-select"]')?.hidden);
      // Send monster entry to Studio -> candidate modal must expose M01-M05 layout switcher while hiding emotion select
      document.querySelector('#btn-detail-studio')?.click();
      await new Promise((r) => setTimeout(r, 120));
      const monCandLayoutSel = document.querySelector('#cand-modal-layout-select');
      const monCandLayoutTrig = document.querySelector('[data-select-for="cand-modal-layout-select"]');
      const monCandEmoTrig = document.querySelector('[data-select-for="cand-modal-emotion-select"]');
      const monsterCandLayoutVisible = Boolean(monCandLayoutTrig && !monCandLayoutTrig.hidden);
      const monsterCandLayoutInitialVal = monCandLayoutSel ? monCandLayoutSel.value : 'ERR';
      const monsterCandLayoutCount = monCandLayoutSel ? monCandLayoutSel.options.length : 0;
      const monsterCandEmoHidden = Boolean(monCandEmoTrig?.hidden);
      monCandLayoutSel.value = 'monster-four';
      monCandLayoutSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const monsterCandSwitchedPrompt = document.querySelector('#final-prompt')?.value || '';
      if (document.querySelector('#modal-candidate')?.open) document.querySelector('#modal-candidate').close();
      await new Promise((r) => setTimeout(r, 60));
      // Restore character subject so subsequent Studio checks run on character mode
      document.querySelector('[data-studio-subject="character"]')?.click();
      await new Promise((r) => setTimeout(r, 60));

      // Navigate to Tasks -> open character image task -> verify lossless task modal emotion switch
      (document.querySelector('[data-local-tab="tasks"]') || document.querySelector('.tab-btn[data-tab="tasks"]'))?.click();
      for (let i = 0; i < 60; i++) {
        if ([...document.querySelectorAll('#tasks-grid .task-card, #tasks-list .task-card')].some((c) => c.textContent.includes('雾瓷测试生图任务'))) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const taskCard = [...document.querySelectorAll('#tasks-grid .task-card, #tasks-list .task-card')].find((c) =>
        c.textContent.includes('雾瓷测试生图任务')
      );
      (taskCard?.querySelector('.entry-clickable') || taskCard)?.click();
      await new Promise((r) => setTimeout(r, 120));
      const taskDlg = document.querySelector('#modal-task');
      const taskPromptEl = document.querySelector('#task-modal-prompt-text');
      const taskEmoSel = document.querySelector('#task-modal-emotion-select');
      const taskEmoTrigger = document.querySelector('[data-select-for="task-modal-emotion-select"]');
      const taskOrigPrompt = taskPromptEl.textContent;
      const taskEmoVisible = Boolean(taskEmoTrigger && !taskEmoTrigger.hidden);
      const taskAutoDetectedVal = taskEmoSel.value;
      const taskAutoDetectedTriggerHasAtlas = Boolean(taskEmoTrigger?.querySelector('.ui-select-trigger-thumb.is-atlas:not([hidden])'));
      taskEmoSel.value = 'laugh';
      taskEmoSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const taskAfterLaugh = taskPromptEl.textContent;
      const taskSameNode = document.querySelector('#task-modal-prompt-text') === taskPromptEl;
      const taskLaughLines = taskAfterLaugh.split('\\n');
      const taskLaughRightAfterLayout = Boolean(
        taskLaughLines[0]?.includes('角色四视图') &&
        taskLaughLines[2]?.startsWith('面部表情与情绪（开怀大笑）：') &&
        !taskAfterLaugh.includes('认真思索')
      );
      taskEmoSel.value = '__clear__';
      taskEmoSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const taskAfterClear = taskPromptEl.textContent;
      taskEmoSel.value = 'thoughtful';
      taskEmoSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const taskRestored = taskPromptEl.textContent;
      taskDlg.close();

      return {
        noSecondaryModal,
        charVisible,
        collapsedCardCount,
        groupTabsHiddenInitially,
        cardCompactSmallerThanRecipe,
        firstCollapsedTitle,
        firstCollapsedCode,
        cardSelRadius,
        monsterHidden,
        charRestored,
        recipeActiveBefore,
        tabCount,
        groupTabsVisibleExpanded,
        expandedCardCount,
        sameSmileCardRefAfterExpand,
        firstSpriteBg,
        filteredCardCount,
        afterPick,
        toggledOffAutoActive,
        noExprModeActive,
        noExprCardCountStable,
        distinctRotatedEmotions: emoMatches.size,
        candLayoutVisible,
        candCharcountText,
        candLayoutOptionCount,
        candOptionCount,
        candAtlasOptionCount,
        candCodeOptionCount,
        candAfterContempt,
        candTriggerHasAtlas,
        candTriggerThumbRadius,
        candTriggerCodeText,
        candR02ScopedLeftOnly,
        candR12ScopedHero,
        candCardPillAfterR12,
        candR07ScopedCloseups,
        candEditorFocusKept,
        candAfterE00,
        candE00CodeText,
        candAfterClear,
        candTriggerThumbHidden,
        entryEmoVisible,
        entryOptCount,
        popAtlasCount,
        popECodeCount,
        entrySameBodyNode,
        entryTriggerAtlasVisible,
        entryTriggerCode,
        entryTriggerRadius,
        entryAfterBlush,
        entryCombined,
        entryRestoredExact: entryRestored === origDetailText,
        entryThumbHiddenAfterRestore,
        carriedCandVal,
        carriedCandHasContempt: carriedCandPrompt.includes('面部表情与情绪（轻蔑冷笑）'),
        monsterEntryEmoHidden,
        monsterCandLayoutVisible,
        monsterCandLayoutInitialVal,
        monsterCandLayoutCount,
        monsterCandEmoHidden,
        monsterCandSwitchedHasFour: monsterCandSwitchedPrompt.includes('四视图') || monsterCandSwitchedPrompt.includes('2×2'),
        taskEmoVisible,
        taskAutoDetectedVal,
        taskAutoDetectedTriggerHasAtlas,
        taskSameNode,
        taskLaughRightAfterLayout,
        taskClearRemovedEmotion: !taskAfterClear.includes('认真思索') && !taskAfterClear.includes('面部神情与情绪'),
        taskRestoredExact: taskRestored === taskOrigPrompt,
      };
    `);

    assert.equal(desktop.noSecondaryModal, true, "Secondary #modal-emotion-picker must be removed in favor of inline cards");
    assert.equal(desktop.charVisible, true);
    assert.equal(desktop.collapsedCardCount, 9);
    assert.equal(desktop.groupTabsHiddenInitially, true);
    assert.equal(desktop.cardCompactSmallerThanRecipe, true, "Compact 9-col emotion cards must stay smaller than Master Recipe cards");
    assert.equal(desktop.firstCollapsedTitle, "温柔微笑");
    assert.equal(desktop.firstCollapsedCode, "E01", "Step 2 emotion cards must show top-left E01-E36 code matching R01");
    assert.equal(desktop.cardSelRadius, "999px", "Step 2 emotion card top-right checkmark must remain circular");
    assert.equal(desktop.monsterHidden, true);
    assert.equal(desktop.charRestored, true);
    assert.equal(desktop.recipeActiveBefore, true);
    assert.equal(desktop.tabCount, 7);
    assert.equal(desktop.groupTabsVisibleExpanded, true);
    assert.equal(desktop.expandedCardCount, 36);
    assert.equal(desktop.sameSmileCardRefAfterExpand, true, "Expanding inline must preserve keyed DOM node identity");
    assert.ok(desktop.firstSpriteBg.includes("emotion-atlas-36.webp"));
    assert.equal(desktop.filteredCardCount, 6);
    assert.equal(desktop.afterPick.sameBarRef, true);
    assert.equal(desktop.afterPick.sameBtnRef, true);
    assert.equal(desktop.afterPick.scrollKept, true);
    assert.equal(desktop.afterPick.collapsedAgainCount, 9);
    assert.equal(desktop.afterPick.collapsedGroupTabsHidden, true);
    assert.equal(desktop.afterPick.bashfulPinnedActive, true, "Selected emotion outside featured 6 must stay visible & highlighted when collapsed");
    assert.equal(desktop.afterPick.recipeStillActive, true, "Selecting emotion must NOT clear active Master Style Recipe");
    assert.equal(desktop.afterPick.horizOverflow, false);
    assert.equal(desktop.toggledOffAutoActive, true);
    assert.equal(desktop.noExprModeActive, true, "Step 2 emotion mode bar must expose E00 · 无表情");
    assert.equal(desktop.noExprCardCountStable, true, "Selecting E00 must keep 9-card visual grid intact");
    assert.equal(desktop.distinctRotatedEmotions, 4);

    assert.equal(desktop.candLayoutVisible, true, "Candidate modal must show multiview layout switcher");
    assert.ok(/^\d+\s*(?:字|chars)$/.test(desktop.candCharcountText), `Candidate modal charcount must be formatted (not detail.charCount), got: ${desktop.candCharcountText}`);
    assert.equal(desktop.candLayoutOptionCount, 12, "Character candidate modal layout switcher must expose all 12 R01-R12 layouts");
    assert.equal(desktop.candOptionCount, 38);
    assert.equal(desktop.candAtlasOptionCount, 36);
    assert.equal(desktop.candCodeOptionCount, 37, "All 37 emotions (E00-E36) in dropdown must carry E00-E36 code");
    assert.ok(desktop.candAfterContempt.includes("面部表情与情绪（轻蔑冷笑）："));
    assert.equal(desktop.candTriggerHasAtlas, true);
    assert.equal(desktop.candTriggerThumbRadius, "4px", "Dropdown trigger emotion avatar must be rounded square (4px)");
    assert.equal(desktop.candTriggerCodeText, "E22", "Contempt must display E22 code badge in trigger");
    assert.equal(desktop.candR02ScopedLeftOnly, true, "R02 must scope emotion to left close-up only");
    assert.equal(desktop.candR12ScopedHero, true, "Switching candidate modal R02 -> R12 must rewrite emotion scope to single hero");
    assert.ok(desktop.candCardPillAfterR12.includes("R12"), "Switching candidate layout must sync Step 3 card pill");
    assert.equal(desktop.candR07ScopedCloseups, true, "Switching candidate modal -> R07 must rewrite emotion scope to close-ups only");
    assert.equal(desktop.candEditorFocusKept, true, "Manual textarea edit must preserve DOM identity, focus and selection");
    assert.ok(desktop.candAfterE00.includes("面部表情与情绪（无表情）："), "Selecting E00 in candidate modal must apply neutral baseline directive");
    assert.equal(desktop.candE00CodeText, "E00", "E00 must display E00 code badge in trigger");
    assert.ok(!desktop.candAfterClear.includes("面部表情与情绪（"));
    assert.equal(desktop.candTriggerThumbHidden, true);

    assert.equal(desktop.entryEmoVisible, true);
    assert.equal(desktop.entryOptCount, 38);
    assert.equal(desktop.popAtlasCount, 36);
    assert.equal(desktop.popECodeCount, 37, "Dropdown popover options must render E00-E36 code badges");
    assert.equal(desktop.entrySameBodyNode, true);
    assert.equal(desktop.entryTriggerAtlasVisible, true);
    assert.equal(desktop.entryTriggerCode, "E07", "Blush must display E07 code badge in entry trigger");
    assert.equal(desktop.entryTriggerRadius, "4px", "Entry detail emotion trigger avatar must be rounded square (4px)");
    assert.ok(desktop.entryAfterBlush.includes("面部表情与情绪（羞涩脸红）："));
    assert.ok(desktop.entryCombined.includes("三视图") && desktop.entryCombined.includes("羞涩脸红") && desktop.entryCombined.includes("应用于全身正面视图"));
    assert.equal(desktop.entryRestoredExact, true);
    assert.equal(desktop.entryThumbHiddenAfterRestore, true);
    assert.equal(desktop.carriedCandVal, "contempt");
    assert.equal(desktop.carriedCandHasContempt, true);
    assert.equal(desktop.monsterEntryEmoHidden, true);
    assert.equal(desktop.monsterCandLayoutVisible, true, "Monster candidate modal must display multiview layout switcher");
    assert.equal(desktop.monsterCandLayoutInitialVal, "", "Layout-less prompt sent to Studio must show 原词 (empty value) instead of falsely defaulting to a preset layout");
    assert.ok(desktop.monsterCandLayoutCount >= 5, "Monster candidate modal layout switcher must include all 5 M01-M05 layouts");
    assert.equal(desktop.monsterCandEmoHidden, true, "Monster candidate modal must keep character emotion select hidden");
    assert.equal(desktop.monsterCandSwitchedHasFour, true, "Monster candidate modal layout switch must update prompt to M03 4-view");

    assert.equal(desktop.taskEmoVisible, true);
    assert.equal(desktop.taskAutoDetectedVal, "thoughtful", "Task modal must auto-detect existing emotion instead of showing 保持原情绪");
    assert.equal(desktop.taskAutoDetectedTriggerHasAtlas, true);
    assert.equal(desktop.taskSameNode, true);
    assert.equal(desktop.taskLaughRightAfterLayout, true, "Switching emotion must strip old emotion & place new emotion right after view layout");
    assert.equal(desktop.taskClearRemovedEmotion, true);
    assert.equal(desktop.taskRestoredExact, true);

    // 2. Narrow viewport 720x520: verify Studio inline expandable emotion cards & Entry detail emotion switcher fit without overflow
    await browser.setViewport(720, 520);
    const narrow = await browser.evalJs(`
      await new Promise((r) => setTimeout(r, 80));
      (document.querySelector('[data-local-tab="studio"]') || document.querySelector('.tab-btn[data-tab="studio"]'))?.click();
      await new Promise((r) => setTimeout(r, 100));
      const toggleBtn = document.querySelector('#btn-toggle-all-emotions');
      const collapsedCountNarrow = document.querySelectorAll('#mixer-emotion-cards .emotion-visual-card').length;
      toggleBtn.click();
      await new Promise((r) => setTimeout(r, 80));
      const expandedNarrow = {
        collapsedCountNarrow,
        expandedCount: document.querySelectorAll('#mixer-emotion-cards .emotion-visual-card').length,
        gridFitsWidth: document.querySelector('#mixer-emotion-cards').getBoundingClientRect().width <= window.innerWidth + 1,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
      document.querySelector('#mixer-emotion-cards [data-emotion-id="wink"]')?.click();
      await new Promise((r) => setTimeout(r, 60));
      const studioAfterPickNarrow = {
        winkActive: Boolean(document.querySelector('#mixer-emotion-cards [data-emotion-id="wink"]')?.classList.contains('active')),
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
      toggleBtn.click();
      await new Promise((r) => setTimeout(r, 60));

      // Verify character candidate modal dual selects fit without overflow at 720x520
      const charCandCardN = [...document.querySelectorAll('#candidates-grid .cand-card')].find((c) =>
        /^R\\d{2}\\b/.test(c.querySelector('.cand-layout-pill')?.textContent?.trim() || '')
      );
      charCandCardN?.click();
      await new Promise((r) => setTimeout(r, 100));
      const candDlgN = document.querySelector('#modal-candidate');
      const candRectN = candDlgN.querySelector('.modal-card').getBoundingClientRect();
      const candLayTrigN = document.querySelector('[data-select-for="cand-modal-layout-select"]');
      const candEmoTrigN = document.querySelector('[data-select-for="cand-modal-emotion-select"]');
      const candNarrow = {
        open: candDlgN.open,
        cardFitsWidth: candRectN.width <= window.innerWidth + 1,
        bothTriggersVisible: Boolean(candLayTrigN && !candLayTrigN.hidden && candEmoTrigN && !candEmoTrigN.hidden),
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
      candDlgN.close();
      await new Promise((r) => setTimeout(r, 60));

      (document.querySelector('[data-local-cat=""]') || document.querySelector('.tab-btn[data-tab="catalog"]'))?.click();
      for (let i = 0; i < 60; i++) {
        if ([...document.querySelectorAll('#catalog-grid .entry-card')].some((c) => c.textContent.includes('雾瓷测试角色条目'))) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const charCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find((c) =>
        c.textContent.includes('雾瓷测试角色条目')
      );
      (charCard?.querySelector('.entry-clickable') || charCard)?.click();
      await new Promise((r) => setTimeout(r, 100));
      const entryDlg = document.querySelector('#modal-entry');
      const entryRect = entryDlg.querySelector('.modal-card').getBoundingClientRect();
      const entryBody = document.querySelector('#entry-detail-body');
      const origText = entryBody.textContent;
      const emoSel = document.querySelector('#entry-detail-emotion-select');
      emoSel.value = 'confused';
      emoSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const switchedText = entryBody.textContent;
      emoSel.value = '';
      emoSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const restoredText = entryBody.textContent;
      const entryNarrow = {
        open: entryDlg.open,
        cardFitsWidth: entryRect.width <= window.innerWidth + 1,
        sameBodyNode: document.querySelector('#entry-detail-body') === entryBody,
        switchedHasConfused: switchedText.includes('面部表情与情绪（疑惑不解）：'),
        restoredExact: restoredText === origText,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
      entryDlg.close();
      return { expandedNarrow, studioAfterPickNarrow, candNarrow, entryNarrow };
    `);

    assert.equal(narrow.expandedNarrow.collapsedCountNarrow, 9);
    assert.equal(narrow.expandedNarrow.expandedCount, 36);
    assert.equal(narrow.expandedNarrow.gridFitsWidth, true);
    assert.equal(narrow.expandedNarrow.horizOverflow, false);
    assert.equal(narrow.studioAfterPickNarrow.winkActive, true);
    assert.equal(narrow.studioAfterPickNarrow.horizOverflow, false);
    assert.equal(narrow.candNarrow.open, true);
    assert.equal(narrow.candNarrow.cardFitsWidth, true);
    assert.equal(narrow.candNarrow.bothTriggersVisible, true);
    assert.equal(narrow.candNarrow.horizOverflow, false);
    assert.equal(narrow.entryNarrow.open, true);
    assert.equal(narrow.entryNarrow.cardFitsWidth, true);
    assert.equal(narrow.entryNarrow.sameBodyNode, true);
    assert.equal(narrow.entryNarrow.switchedHasConfused, true);
    assert.equal(narrow.entryNarrow.restoredExact, true);
    assert.equal(narrow.entryNarrow.horizOverflow, false);

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("browser UI (1280x790 & 720x520): strict 真人写实 style isolation, Master Recipe theme/style filtering, switch cleanup & DOM continuity", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-realism-"));
  const capturedDistillBodies = [];
  const fakeFetch = async (u, init) => {
    if (String(u).endsWith("/chat/completions")) {
      const body = JSON.parse(String(init?.body || "{}"));
      capturedDistillBodies.push(String(body?.messages?.[0]?.content || ""));
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  labelZh: "绛金凤缎 · 宫仪实拍",
                  labelEn: "Crimson Gold Phoenix Silk",
                  badgeZh: "宫仪实拍",
                  badgeEn: "Imperial Real",
                  contrastFormula: "深黛紫织金缎面 × 手工金丝刺绣 × 柔光棚拍氛围",
                  theme: "古风仙侠",
                  style: "半写实国漫",
                  layoutId: "character-sheet",
                  backdropId: "light-studio",
                  backdropPrompt: "柔和均匀棚拍柔光",
                  flavorIds: ["oriental-xianxia-beauty", "top-cg-render", "fine-skin-sss"],
                  customFlavors: ["深黛紫缎面暗金凤纹", "冷白细腻皮肤毛孔可见"],
                  paletteSwatches: ["#2F1F3A", "#C7A45C", "#1E1626", "#9E3A47", "#E6D5B8"],
                  palettePrompt: "主辅色盘「绛金凤仪」：60%深黛紫，25%薄纱烟紫，10%暗金织纹，5%点翠鎏金",
                  suitability: { level: "high", reason: "材质色盘完整" },
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response("not found", { status: 404 });
  };
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true, fetchImpl: fakeFetch });
  let browser = null;
  try {
    const { url } = await app.start();

    // Seed BJD / 半写实国漫 custom_parts at index 0 + one realistic and one BJD published recipe
    await fetch(`${url}/api/v1/prompts/admin/parts/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [
          {
            subjectType: "character",
            slotKey: "surface",
            shortLabel: "BJD冷白瓷肌磨皮",
            description: "透亮冷白象牙瓷肌奶油柔焦磨皮质感，营造高级的BJD收藏质感",
            theme: "",
            gender: "",
            style: "半写实国漫",
          },
          {
            subjectType: "character",
            slotKey: "demeanor",
            shortLabel: "伪BJD高折叠脸模",
            description: "伪BJD高折叠度短下庭精致脸模，玻璃感双眸",
            theme: "",
            gender: "",
            style: "半写实国漫",
          },
          {
            subjectType: "character",
            slotKey: "makeup",
            shortLabel: "BJD分层珍珠妆",
            description: "BJD式细腻分层妆感，淡蓝色玻璃感双眸清澈如冻湖",
            theme: "古风仙侠",
            gender: "女",
            style: "半写实国漫",
          },
          {
            subjectType: "character",
            slotKey: "build",
            shortLabel: "BJD精密关节体态",
            description: "比例带有BJD收藏娃娃的精密关节感与高定人偶般的精致体态",
            theme: "古风仙侠",
            gender: "女",
            style: "半写实国漫",
          },
        ],
      }),
    });

    await fetch(`${url}/api/v1/prompts/admin/recipes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: "ui-test-bjd-guoman",
        subjectType: "character",
        labelZh: "雾瓷测试 · BJD国漫",
        theme: "现代都市",
        style: "半写实国漫",
        layoutId: "character-sheet",
        flavorIds: ["bjd-features", "top-cg-render", "fine-skin-sss"],
        customFlavors: ["冷白瓷肌柔焦磨皮", "伪BJD高折叠脸模"],
        previewImageId: "asset:multiview-character-sheet.webp",
        status: "published",
        sortOrder: 1,
      }),
    });
    await fetch(`${url}/api/v1/prompts/admin/recipes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: "ui-test-real-modern",
        subjectType: "character",
        labelZh: "都市胶片 · 写实棚拍",
        theme: "现代都市",
        style: "真人写实",
        layoutId: "character-sheet",
        flavorIds: ["photoreal-85mm", "photoreal-skin", "photoreal-fabric-light"],
        customFlavors: ["85mm 中画幅实拍真实肤质与自然光学阴影"],
        previewImageId: "asset:multiview-character-sheet.webp",
        status: "published",
        sortOrder: 2,
      }),
    });

    browser = await launchBrowserSession();
    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/#studio`);

    const desktop = await browser.evalJs(`
      for (let i = 0; i < 80; i++) {
        const cards = document.querySelectorAll('#master-recipe-pills .recipe-visual-card');
        if (cards.length > 0 && [...cards].some((c) => c.textContent.includes('都市胶片'))) break;
        await new Promise((r) => setTimeout(r, 60));
      }

      const clickPill = (containerSel, text) => {
        const btn = [...document.querySelectorAll(containerSel + ' button')].find((b) => b.textContent.trim() === text);
        btn?.click();
        return Boolean(btn);
      };

      // 1. Activate BJD 半写实国漫 recipe first -> style syncs to 半写实国漫
      const bjdCard = [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')].find((c) =>
        c.textContent.includes('雾瓷测试')
      );
      bjdCard?.click();
      await new Promise((r) => setTimeout(r, 80));
      const styleAfterBjdRecipe = [...document.querySelectorAll('#mixer-style-pills button.active')][0]?.textContent?.trim() || '';
      const filterNoteAfterBjd = document.querySelector('#master-recipe-filter-note')?.textContent?.trim() || '';

      // 2. Now user switches Art Style to 真人写实 -> MUST unbind BJD recipe, clear all BJD/CG flavors, filter recipes & replace BJD slots
      window.scrollTo(0, 140);
      await new Promise((r) => setTimeout(r, 40));
      const scrollBeforeSwitch = window.scrollY;
      clickPill('#mixer-style-pills', '真人写实');
      await new Promise((r) => setTimeout(r, 120));

      const realCards = [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')];
      const realCardTexts = realCards.map((c) => c.textContent.trim());
      const renderChipsText = [...document.querySelectorAll('#flavor-group-render .flavor-chip')].map((b) => b.textContent.trim());
      const craftChipsText = [...document.querySelectorAll('#flavor-group-craft .flavor-chip')].map((b) => b.textContent.trim());
      const activeFlavorsAfterSwitch = document.querySelectorAll('.flavor-chip.active').length;
      const customFlavorTagsAfterSwitch = document.querySelectorAll('#custom-flavor-tags .custom-flavor-tag').length;
      const slotValuesAfterReal = [...document.querySelectorAll('#slots-grid textarea')].map((t) => t.value);

      // 3. Also filter by Theme = 古风仙侠 -> only 古风仙侠 · 真人写实 recipes shown, toggle all-themes button appears
      clickPill('#mixer-theme-pills', '古风仙侠');
      await new Promise((r) => setTimeout(r, 100));
      const xianxiaRealTexts = [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')].map((c) => c.textContent.trim());
      const toggleAllThemesBtn = document.querySelector('#btn-recipe-toggle-all-themes');
      const toggleBtnVisible = Boolean(toggleAllThemesBtn && !toggleAllThemesBtn.hidden);
      const firstXianxiaNode = document.querySelector('#master-recipe-pills .recipe-visual-card');
      toggleAllThemesBtn?.click();
      await new Promise((r) => setTimeout(r, 100));
      const expandedAllThemeRealTexts = [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')].map((c) => c.textContent.trim());
      const preservedKeyedCard = document.querySelector('#master-recipe-pills .recipe-visual-card') === firstXianxiaNode;

      // 4. Generate 4 candidates in 真人写实 -> verify ZERO BJD/瓷肌/SSS/PBR/国漫 leakage in generated prompts
      document.querySelector('#btn-generate-candidates')?.click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#candidates-grid .cand-card').length >= 4) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      document.querySelector('#candidates-grid .cand-card')?.click();
      await new Promise((r) => setTimeout(r, 80));
      const generatedPrompt = document.querySelector('#final-prompt')?.value || '';
      if (document.querySelector('#modal-candidate')?.open) document.querySelector('#modal-candidate').close();

      return {
        crossToggleHiddenNoKey: Boolean(document.querySelector('#studio-recipe-cross-style-label')?.hidden),
        styleAfterBjdRecipe,
        filterNoteAfterBjd,
        scrollKeptOnSwitch: Math.abs(window.scrollY - scrollBeforeSwitch) <= 80,
        realCardTexts,
        renderChipsText,
        craftChipsText,
        activeFlavorsAfterSwitch,
        customFlavorTagsAfterSwitch,
        slotValuesAfterReal,
        xianxiaRealTexts,
        toggleBtnVisible,
        expandedAllThemeRealTexts,
        preservedKeyedCard,
        generatedPrompt,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);

    assert.equal(desktop.crossToggleHiddenNoKey, true, "AI Convert toggle must stay hidden when no LLM key is configured");
    assert.equal(desktop.styleAfterBjdRecipe, "半写实国漫", "Clicking a 半写实国漫 recipe must sync Art Style pill");
    assert.ok(desktop.filterNoteAfterBjd.includes("半写实国漫"), "Filter bar must display active style status");
    assert.ok(desktop.realCardTexts.length >= 2, "真人写实 filter must surface realistic recipes");
    assert.ok(desktop.realCardTexts.every((t) => t.includes("真人写实") && !t.includes("雾瓷测试")), "No 半写实国漫/BJD recipes may appear under 真人写实");
    assert.ok(desktop.renderChipsText.includes("85mm 电影实拍肌理") && desktop.renderChipsText.includes("真实自然肤质毛孔"));
    assert.ok(!desktop.renderChipsText.includes("BJD 人偶五官") && !desktop.renderChipsText.includes("冷白瓷肌与次表面散射") && !desktop.renderChipsText.includes("融合顶级 CG 角色渲染"));
    assert.ok(desktop.craftChipsText.includes("实拍面料与真实光影层次") && !desktop.craftChipsText.includes("四档 PBR 反光阶梯"));
    assert.equal(desktop.activeFlavorsAfterSwitch, 0, "Switching from BJD recipe to 真人写实 must clear old recipe flavor chips");
    assert.equal(desktop.customFlavorTagsAfterSwitch, 0, "Switching from BJD recipe to 真人写实 must clear old recipe custom flavors");
    for (const val of desktop.slotValuesAfterReal) {
      const affirm = val.replace(/(?:严禁|拒绝|绝非|不是|不要|避免|无|亦非|不夸大成|绝不)[^，,。；;（(）)\n]{0,28}/gu, "");
      assert.ok(!/(?:BJD|瓷肌|次表面散射|玻璃感双眸|四档 PBR|九头身)/iu.test(affirm), `Slot leaked non-realistic text: ${val}`);
    }
    assert.ok(desktop.xianxiaRealTexts.length >= 1 && desktop.xianxiaRealTexts.every((t) => t.includes("古风仙侠") && t.includes("真人写实")));
    assert.equal(desktop.toggleBtnVisible, true, "All-themes toggle must appear when other realistic themes exist");
    assert.ok(desktop.expandedAllThemeRealTexts.some((t) => t.includes("都市胶片")), "Toggling all themes must show cross-theme 真人写实 recipes");
    assert.ok(desktop.expandedAllThemeRealTexts.every((t) => !t.includes("雾瓷测试")), "All-themes toggle must still strictly preserve 真人写实 style boundary");
    assert.equal(desktop.preservedKeyedCard, true, "Keyed DOM card identity must be preserved across theme expansion");
    assert.ok(desktop.generatedPrompt.includes("美术风格（真人写实）"));
    const genAffirm = desktop.generatedPrompt.replace(/(?:严禁|拒绝|绝非|不是|不要|避免|无|亦非|不夸大成|绝不)[^，,。；;（(）)\n]{0,40}/gu, "");
    assert.ok(!/(?:BJD|冷白瓷肌|次表面散射|四档 PBR|半写实国漫)/iu.test(genAffirm), "Generated 真人写实 prompt must have zero CG/BJD leakage");
    assert.equal(desktop.horizOverflow, false);

    // Narrow viewport 720x520 check
    await browser.setViewport(720, 520);
    const narrow = await browser.evalJs(`
      await new Promise((r) => setTimeout(r, 80));
      const bar = document.querySelector('#master-recipe-filter-bar');
      const rect = bar?.getBoundingClientRect();
      return {
        barVisible: Boolean(bar && !bar.hidden),
        fitsWidth: Boolean(rect && rect.right <= window.innerWidth + 2),
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);
    assert.equal(narrow.barVisible, true);
    assert.equal(narrow.fitsWidth, true);
    assert.equal(narrow.horizOverflow, false);

    // Phase 2: Configure LLM key -> toggle appears (default OFF keeps strict theme+style filter; ON shows all recipes & routes generation to AI Draft via OR semantics)
    await fetch(`${url}/api/v1/prompts/admin/ai-config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: "sk-ui-cross-style-test", chatModelId: "gpt-5.4" }),
    });
    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/?phase=2#studio`);
    const crossUi = await browser.evalJs(`
      for (let i = 0; i < 80; i++) {
        const cards = document.querySelectorAll('#master-recipe-pills .recipe-visual-card');
        if (cards.length > 0 && [...cards].some((c) => c.textContent.includes('都市胶片'))) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const clickPill = (containerSel, text) => {
        const btn = [...document.querySelectorAll(containerSel + ' button')].find((b) => b.textContent.trim() === text);
        btn?.click();
        return Boolean(btn);
      };

      // Filter to 现代都市 + 真人写实 -> toggle is visible & default OFF, so ONLY native 现代都市·真人写实 recipes show!
      clickPill('#mixer-theme-pills', '现代都市');
      clickPill('#mixer-style-pills', '真人写实');
      await new Promise((r) => setTimeout(r, 140));

      const crossLabel = document.querySelector('#studio-recipe-cross-style-label');
      const crossToggle = document.querySelector('#studio-recipe-cross-style-toggle');
      const crossToggleVisibleWithKey = Boolean(crossLabel && !crossLabel.hidden);
      const crossToggleDefaultOff = Boolean(crossToggle && !crossToggle.checked);
      const strictDefaultTitles = [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')]
        .map((c) => c.querySelector('.recipe-visual-title')?.textContent?.trim() || '');
      const genBtnBeforeToggle = document.querySelector('#btn-generate-candidates')?.textContent?.trim() || '';

      // Check ✨ AI转画风（全配方） -> unlocks ALL recipes (native first, cross-style badged ✨ AI转写实) AND switches generate button to AI Draft even with bottom AI Draft unchecked!
      crossToggle.checked = true;
      crossToggle.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 120));

      const cardsAfterCrossOn = [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')];
      const titlesOrder = cardsAfterCrossOn.map((c) => c.querySelector('.recipe-visual-title')?.textContent?.trim() || '');
      const bjdCrossCard = cardsAfterCrossOn.find((c) => c.textContent.includes('雾瓷测试'));
      const bjdHasCrossClass = Boolean(bjdCrossCard?.classList.contains('is-cross-style'));
      const bjdBadgeText = bjdCrossCard?.querySelector('.recipe-visual-badge')?.textContent?.trim() || '';
      const filterNoteWithCross = document.querySelector('#master-recipe-filter-note')?.textContent?.trim() || '';
      const genBtnWithCrossOnly = document.querySelector('#btn-generate-candidates')?.textContent?.trim() || '';
      const bottomAiStillUnchecked = !document.querySelector('#studio-ai-draft-toggle')?.checked;

      // Click the cross-style card -> MUST keep style locked to 真人写实 & preserve keyed DOM card
      bjdCrossCard?.click();
      await new Promise((r) => setTimeout(r, 120));
      const styleAfterCrossClick = [...document.querySelectorAll('#mixer-style-pills button.active')][0]?.textContent?.trim() || '';
      const lockedCrossNote = document.querySelector('#master-recipe-filter-note')?.textContent?.trim() || '';
      const sameCrossCardNode = [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')].find((c) => c.textContent.includes('雾瓷测试')) === bjdCrossCard;
      const activeFlavorsOnCross = document.querySelectorAll('.flavor-chip.active').length;

      // Turn OFF ✨ AI转画风（全配方） -> MUST unbind cross-style recipe, restore strict theme+style filter & restore offline button
      crossToggle.checked = false;
      crossToggle.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 100));
      const activeRecipesAfterCrossOff = document.querySelectorAll('#master-recipe-pills .recipe-visual-card.active').length;
      const titlesAfterCrossOff = [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')]
        .map((c) => c.querySelector('.recipe-visual-title')?.textContent?.trim() || '');
      const genBtnAfterCrossOff = document.querySelector('#btn-generate-candidates')?.textContent?.trim() || '';

      // Check ONLY bottom AI Draft toggle -> Master Recipes STAY strictly filtered, generate button switches to AI Draft (OR semantics!)
      const aiToggle = document.querySelector('#studio-ai-draft-toggle');
      aiToggle.checked = true;
      aiToggle.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 80));
      const titlesWithBottomAiOnly = [...document.querySelectorAll('#master-recipe-pills .recipe-visual-card')]
        .map((c) => c.querySelector('.recipe-visual-title')?.textContent?.trim() || '');
      const genBtnWithBottomAiOnly = document.querySelector('#btn-generate-candidates')?.textContent?.trim() || '';

      // Turn off bottom AI Draft to test offline generation + live candidate modal compliance warning
      aiToggle.checked = false;
      aiToggle.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 80));

      document.querySelector('#btn-generate-candidates')?.click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#candidates-grid .cand-card').length >= 1) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      document.querySelector('#candidates-grid .cand-card')?.click();
      await new Promise((r) => setTimeout(r, 100));
      const warnInitiallyHidden = Boolean(document.querySelector('#cand-modal-style-warn')?.hidden);
      const ta = document.querySelector('#final-prompt');
      ta.focus();
      ta.value = ta.value + '\\n冷白瓷肌柔焦磨皮，伪BJD高折叠脸模';
      ta.setSelectionRange(ta.value.length, ta.value.length);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const warnVisibleAfterDirtyEdit = Boolean(document.querySelector('#cand-modal-style-warn') && !document.querySelector('#cand-modal-style-warn').hidden);
      const warnText = document.querySelector('#cand-modal-style-warn')?.textContent?.trim() || '';
      const focusKeptOnTextarea = document.activeElement === ta;
      if (document.querySelector('#modal-candidate')?.open) document.querySelector('#modal-candidate').close();

      return {
        crossToggleVisibleWithKey,
        crossToggleDefaultOff,
        strictDefaultTitles,
        genBtnBeforeToggle,
        titlesOrder,
        bjdHasCrossClass,
        bjdBadgeText,
        filterNoteWithCross,
        genBtnWithCrossOnly,
        bottomAiStillUnchecked,
        styleAfterCrossClick,
        lockedCrossNote,
        sameCrossCardNode,
        activeFlavorsOnCross,
        activeRecipesAfterCrossOff,
        titlesAfterCrossOff,
        genBtnAfterCrossOff,
        titlesWithBottomAiOnly,
        genBtnWithBottomAiOnly,
        warnInitiallyHidden,
        warnVisibleAfterDirtyEdit,
        warnText,
        focusKeptOnTextarea,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);

    assert.equal(crossUi.crossToggleVisibleWithKey, true, "AI Convert toggle must appear once LLM key is configured");
    assert.equal(crossUi.crossToggleDefaultOff, true, "AI Convert toggle must default to OFF");
    assert.deepEqual(crossUi.strictDefaultTitles, ["都市胶片 · 写实棚拍"], "Default OFF must strictly follow upper theme+style filters even when LLM key is configured");
    assert.ok(!crossUi.genBtnBeforeToggle.includes("AI 起草"), `Generate button should be offline mode by default, got: ${crossUi.genBtnBeforeToggle}`);
    const realIdx = crossUi.titlesOrder.findIndex((t) => t.includes("都市胶片"));
    const bjdIdx = crossUi.titlesOrder.findIndex((t) => t.includes("雾瓷测试"));
    assert.ok(realIdx >= 0 && bjdIdx > realIdx, `Native 真人写实 must rank before cross-style card when AI Convert is ON: ${JSON.stringify(crossUi.titlesOrder)}`);
    assert.equal(crossUi.bjdHasCrossClass, true, "Cross-style card must carry .is-cross-style class");
    assert.ok(crossUi.bjdBadgeText.includes("AI转写实"), `Cross-style badge expected AI转写实, got: ${crossUi.bjdBadgeText}`);
    assert.ok(crossUi.filterNoteWithCross.includes("AI 转画风"), `Filter note should show AI Convert status: ${crossUi.filterNoteWithCross}`);
    assert.ok(crossUi.genBtnWithCrossOnly.includes("AI"), `Checking AI Convert alone must switch generate button to AI Draft, got: ${crossUi.genBtnWithCrossOnly}`);
    assert.equal(crossUi.bottomAiStillUnchecked, true, "OR semantics: bottom AI Draft checkbox remains independent");
    assert.equal(crossUi.styleAfterCrossClick, "真人写实", "Clicking cross-style card must keep locked 真人写实 style");
    assert.ok(crossUi.lockedCrossNote.includes("跨画风转译"), `Locked cross-style note expected: ${crossUi.lockedCrossNote}`);
    assert.equal(crossUi.sameCrossCardNode, true, "Keyed DOM card node identity must be preserved when activating cross-style recipe");
    assert.equal(crossUi.activeFlavorsOnCross, 0, "CG/BJD flavor chips must remain stripped under 真人写实");
    assert.equal(crossUi.activeRecipesAfterCrossOff, 0, "Turning off AI Convert must unbind active cross-style recipe");
    assert.deepEqual(crossUi.titlesAfterCrossOff, ["都市胶片 · 写实棚拍"], "Turning off AI Convert must restore strict theme+style filter");
    assert.ok(!crossUi.genBtnAfterCrossOff.includes("AI 起草"), "Turning off both checkboxes must restore offline generate mode");
    assert.deepEqual(crossUi.titlesWithBottomAiOnly, ["都市胶片 · 写实棚拍"], "Checking bottom AI Draft alone keeps Master Recipes strictly filtered");
    assert.ok(crossUi.genBtnWithBottomAiOnly.includes("AI"), "Checking bottom AI Draft alone switches generate button to AI Draft");
    assert.equal(crossUi.warnInitiallyHidden, true, "Clean 真人写实 candidate must not trigger style warning");
    assert.equal(crossUi.warnVisibleAfterDirtyEdit, true, "Typing BJD/冷白瓷肌 in 真人写实 candidate must show live style warning");
    assert.ok(crossUi.warnText.includes("BJD") || crossUi.warnText.includes("瓷肌"), `Warning text should name violating term: ${crossUi.warnText}`);
    assert.equal(crossUi.focusKeptOnTextarea, true, "Live style audit warning must not steal focus from prompt textarea");
    assert.equal(crossUi.horizOverflow, false);

    // Narrow 720x520 check with AI Convert toggle visible
    await browser.setViewport(720, 520);
    const narrowWithToggle = await browser.evalJs(`
      await new Promise((r) => setTimeout(r, 80));
      const lbl = document.querySelector('#studio-recipe-cross-style-label');
      const rect = lbl?.getBoundingClientRect();
      return {
        visible: Boolean(lbl && !lbl.hidden),
        fitsWidth: Boolean(rect && rect.right <= window.innerWidth + 2),
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);
    assert.equal(narrowWithToggle.visible, true);
    assert.equal(narrowWithToggle.fitsWidth, true);
    assert.equal(narrowWithToggle.horizOverflow, false);

    // Phase 3: Admin Recipes Distiller carries #admin-recipe-distill-style & auto-inherits source entry's 真人写实 style
    await fetch(`${url}/api/v1/prompts/admin/entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "黛金凤仪测试卡",
        category: "character",
        theme: "古风仙侠",
        style: "真人写实",
        meta: { theme: "古风仙侠", style: "真人写实" },
        body: "深黛紫宫廷礼服，暗金凤纹，青年女子肤色冷白且保留真实毛孔与细微绒感，柔和棚拍柔光。",
      }),
    });
    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/?phase=3#catalog`);
    const distillUi = await browser.evalJs(`
      for (let i = 0; i < 60; i++) {
        const cards = document.querySelectorAll('#catalog-grid .entry-card');
        if ([...cards].some((c) => c.textContent.includes('黛金凤仪测试卡'))) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const targetCard = [...document.querySelectorAll('#catalog-grid .entry-card')].find((c) => c.textContent.includes('黛金凤仪测试卡'));
      (targetCard?.querySelector('.entry-thumb-wrap') || targetCard)?.click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelector('#modal-entry')?.open && document.querySelector('#btn-detail-distill-recipe') && !document.querySelector('#btn-detail-distill-recipe').hidden) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      document.querySelector('#btn-detail-distill-recipe')?.click();
      for (let i = 0; i < 60; i++) {
        const box = document.querySelector('#admin-recipe-draft-box');
        if (box && !box.hidden && box.textContent.includes('绛金凤缎')) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const distillStyleVal = document.querySelector('#admin-recipe-distill-style')?.value || '';
      const draftBoxText = document.querySelector('#admin-recipe-draft-box')?.textContent?.trim() || '';
      const learnBtnText = document.querySelector('#btn-detail-learn')?.textContent?.trim() || '';
      const distillBtnText = document.querySelector('#btn-detail-distill-recipe')?.textContent?.trim() || '';
      return {
        distillStyleVal,
        draftBoxText,
        learnBtnText,
        distillBtnText,
        horizOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);
    assert.equal(distillUi.distillStyleVal, "真人写实", "Distiller style select must auto-inherit 真人写实 from catalog entry");
    assert.ok(distillUi.learnBtnText.startsWith("✨") && distillUi.distillBtnText.startsWith("✨"), `Extract Parts & Distill Recipe buttons must share ✨ icon: ${distillUi.learnBtnText} / ${distillUi.distillBtnText}`);
    assert.ok(distillUi.draftBoxText.includes("真人写实") && !distillUi.draftBoxText.includes("半写实国漫"), `Distilled draft card must lock 真人写实, got: ${distillUi.draftBoxText}`);
    assert.ok(capturedDistillBodies.some((s) => s.includes("画风锁定指令") && s.includes("真人写实")), "Backend distill LLM prompt must receive 真人写实 lock instruction");
    assert.equal(distillUi.horizOverflow, false);

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("browser UI (1280x790 & 720x520): online Product Intro tab, 6-chapter video sync, removed contact links & local mode isolation", async () => {
  const onlineDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-online-intro-"));
  const localDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-local-intro-"));
  const onlineApp = await createApp({
    mode: "online",
    port: 0,
    dataDir: onlineDir,
    skipDotEnv: true,
    supportEmail: "help@demo.cn",
  });
  const localApp = await createApp({
    mode: "local",
    port: 0,
    dataDir: localDir,
    skipDotEnv: true,
  });
  let browser;
  try {
    const { url: onlineUrl } = await onlineApp.start();
    const { url: localUrl } = await localApp.start();
    browser = await launchBrowserSession();
    await browser.setViewport(1280, 790);

    // 1. Online mode desktop 1280x790: catalog remains default landing screen; topbar exposes Product Intro & Contact
    await browser.navigate(`${onlineUrl}/`);
    const desktopCheck = await browser.evalJs(`
      for (let i = 0; i < 60; i++) {
        if (document.querySelectorAll('#catalog-grid .entry-card').length > 0) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const defaultCatalogActive = document.querySelector('.tab-btn[data-tab="catalog"]')?.getAttribute('aria-selected') === 'true';
      const defaultIntroHidden = Boolean(document.querySelector('#panel-intro')?.hidden);
      const navIntroVisible = getComputedStyle(document.querySelector('#nav-tab-intro')).display !== 'none';
      const navGuideInTopbar = Boolean(document.querySelector('.site-nav [data-tab="guide"]'));
      const footerGuideBtnPresent = Boolean(document.querySelector('.site-footer [data-footer-tab="guide"]'));
      const contactRemoved = !document.querySelector('#btn-online-contact, #modal-contact, #footer-support-email, [data-info-doc="contact"]');
      const guestWatchDemoVisible = getComputedStyle(document.querySelector('#btn-guest-watch-demo')).display !== 'none';

      // Switch to Product Intro tab via guest banner CTA, verify video DOM & 6-chapter seeking without remount
      document.querySelector('#btn-guest-watch-demo').click();
      await new Promise((r) => setTimeout(r, 140));
      const introPanelVisible = !document.querySelector('#panel-intro')?.hidden;
      const videoRef = document.querySelector('#intro-demo-video');
      const videoSrc = videoRef?.getAttribute('src') || '';
      const videoPoster = videoRef?.getAttribute('poster') || '';
      const chapterCount = document.querySelectorAll('#intro-chapter-list [data-intro-seek]').length;
      const featureCount = document.querySelectorAll('#panel-intro .intro-feature-item').length;
      const faqCount = document.querySelectorAll('#panel-intro .intro-faq-list details').length;
      const introContactCtaCount = document.querySelectorAll('#panel-intro [data-open-contact], #panel-intro .intro-cta-card').length;

      document.querySelector('#intro-chapter-list [data-intro-seek="24.6"]').click();
      await new Promise((r) => setTimeout(r, 120));
      const sameVideoRef = document.querySelector('#intro-demo-video') === videoRef;
      const ch25Active = document.querySelector('#intro-chapter-list [data-intro-seek="24.6"]')?.getAttribute('aria-current') === 'true';
      const ch0Active = document.querySelector('#intro-chapter-list [data-intro-seek="0"]')?.getAttribute('aria-current');

      const overflowDesktop = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;

      return {
        defaultCatalogActive,
        defaultIntroHidden,
        navIntroVisible,
        navGuideInTopbar,
        footerGuideBtnPresent,
        contactRemoved,
        guestWatchDemoVisible,
        introPanelVisible,
        videoSrc,
        videoPoster,
        chapterCount,
        featureCount,
        faqCount,
        introContactCtaCount,
        sameVideoRef,
        ch25Active,
        ch0Active,
        overflowDesktop,
      };
    `);

    assert.equal(desktopCheck.defaultCatalogActive, true, "Catalog must remain default landing screen");
    assert.equal(desktopCheck.defaultIntroHidden, true);
    assert.equal(desktopCheck.navIntroVisible, true);
    assert.equal(desktopCheck.navGuideInTopbar, false, "Online topbar must stay focused on 3 primary tabs without Guide");
    assert.equal(desktopCheck.footerGuideBtnPresent, true, "Footer Support column must provide direct link to full #panel-guide");
    assert.equal(desktopCheck.contactRemoved, true);
    assert.equal(desktopCheck.guestWatchDemoVisible, true);
    assert.equal(desktopCheck.introPanelVisible, true);
    assert.equal(desktopCheck.videoSrc, "/assets/online/jingji-demo.mp4");
    assert.equal(desktopCheck.videoPoster, "/assets/online/jingji-demo-poster.webp");
    assert.equal(desktopCheck.chapterCount, 6);
    assert.equal(desktopCheck.featureCount, 5);
    assert.equal(desktopCheck.faqCount, 4);
    assert.equal(desktopCheck.introContactCtaCount, 0, "Product intro must not link to the removed contact modal");
    assert.equal(desktopCheck.sameVideoRef, true, "Chapter seek must preserve <video> DOM identity");
    assert.equal(desktopCheck.ch25Active, true);
    assert.equal(desktopCheck.ch0Active, null);
    assert.equal(desktopCheck.overflowDesktop, false);

    // 2. Narrow 720x520 check on Product Intro & Contact modal
    await browser.setViewport(720, 520);
    const narrowCheck = await browser.evalJs(`
      await new Promise((r) => setTimeout(r, 80));
      const overflowIntro720 = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
      return {
        overflowIntro720,
      };
    `);
    assert.equal(narrowCheck.overflowIntro720, false, "Product Intro must have zero horizontal overflow at 720x520");

    // 3. Local mode isolation: online-only Intro tab & Contact button must be hidden and #intro hash must stay on catalog
    await browser.setViewport(1280, 790);
    await browser.navigate(`${localUrl}/#intro`);
    const localCheck = await browser.evalJs(`
      for (let i = 0; i < 50; i++) {
        if (document.documentElement.dataset.shell === 'local' && document.querySelectorAll('#catalog-grid .entry-card').length > 0) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      return {
        shell: document.documentElement.dataset.shell,
        navIntroHidden: getComputedStyle(document.querySelector('#nav-tab-intro')).display === 'none',
        contactBtnHidden: !document.querySelector('#btn-online-contact'),
        introPanelHidden: Boolean(document.querySelector('#panel-intro')?.hidden),
        catalogVisible: !document.querySelector('#panel-catalog')?.hidden,
        videoSrcAttr: document.querySelector('#intro-demo-video')?.getAttribute('src') || '',
      };
    `);
    assert.equal(localCheck.shell, "local");
    assert.equal(localCheck.navIntroHidden, true);
    assert.equal(localCheck.contactBtnHidden, true);
    assert.equal(localCheck.introPanelHidden, true);
    assert.equal(localCheck.catalogVisible, true);
    assert.equal(localCheck.videoSrcAttr, "", "Local mode must never attach online demo video URL");

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await onlineApp.close();
    await localApp.close();
    fs.rmSync(onlineDir, { recursive: true, force: true });
    fs.rmSync(localDir, { recursive: true, force: true });
  }
});

test("browser UI (1280x790 & 720x520): existing trial accounts, trial banner, 1K lock, quota decrement & admin upgrade", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-trial-"));
  const sentMails = [];
  const tinyPngBuf = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
  );
  const mockFetch = async (url) => {
    const target = String(url);
    if (target.endsWith("/images/generations")) {
      return new Response(
        JSON.stringify({
          id: "yir_job_ui_01",
          status: "succeeded",
          result: { files: [{ url: "https://gateway.yir.ai/v1/files/f_ui/content" }] },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (target.endsWith("/jobs/yir_job_ui_01")) {
      return new Response(
        JSON.stringify({
          id: "yir_job_ui_01",
          status: "succeeded",
          result: { files: [{ url: "https://gateway.yir.ai/v1/files/f_ui/content" }] },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (target.endsWith("/files/f_ui/content")) {
      return new Response(tinyPngBuf, { status: 200, headers: { "Content-Type": "image/png" } });
    }
    return new Response("Not Found", { status: 404 });
  };

  const app = await createApp({
    mode: "online",
    port: 0,
    dataDir,
    skipDotEnv: true,
    adminEmails: "admin@trial-ui.cn",
    fetchImpl: mockFetch,
    mailTransport: async (mail) => {
      sentMails.push(mail);
    },
  });
  let browser = null;

  try {
    const { url } = await app.start();
    browser = await launchBrowserSession();

    await browser.setViewport(1280, 790);
    await browser.navigate(url);

    // 1. Admin logs in via UI OTP
    await browser.evalJs(`
      document.querySelector('#btn-guest-open-auth').click();
      const emailInput = document.querySelector('#otp-email');
      emailInput.value = 'admin@trial-ui.cn';
      emailInput.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#btn-send-otp').click();
    `);
    await new Promise((r) => setTimeout(r, 250));
    const adminOtp = sentMails.at(-1)?.code || "";
    assert.equal(adminOtp.length, 6);

    await browser.evalJs(`
      const code = ${JSON.stringify(adminOtp)};
      const boxes = Array.from(document.querySelectorAll('.otp-digit-box'));
      boxes.forEach((b, i) => {
        b.value = code[i] || '';
        b.dispatchEvent(new Event('input', { bubbles: true }));
      });
      document.querySelector('#btn-verify-otp').click();
    `);
    await new Promise((r) => setTimeout(r, 350));

    // Configure Yir and seed an existing trial account
    await browser.evalJs(`
      const sess = await (await fetch('/api/v1/account/session')).json();
      await fetch('/api/v1/prompts/admin/ai-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': sess.data.csrf },
        body: JSON.stringify({ yirApiKey: 'sk-ui-trial-key', yirBaseUrl: 'https://gateway.yir.ai/v1', chatModel: 'gpt-4.1-mini' })
      });

      await fetch('/api/v1/account/logout', { method: 'POST', headers: { 'X-CSRF-Token': sess.data.csrf } });
    `);
    app.store.db.prepare(`INSERT INTO users(email, role, created_at, expires_at, trial_image_limit, trial_ai_limit)
                          VALUES (?, 'trial', ?, ?, ?, ?)`).run("buyer@trial-ui.cn", Date.now(), Date.now() + 72 * 3600000, 10, 20);

    // 2. Existing trial user signs in with email OTP
    await browser.navigate(url);
    await browser.evalJs(`
      document.querySelector('#btn-guest-open-auth').click();
      const emailInput = document.querySelector('#otp-email');
      emailInput.value = 'buyer@trial-ui.cn';
      emailInput.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#btn-send-otp').click();
    `);
    await new Promise((r) => setTimeout(r, 250));
    const trialOtp = sentMails.at(-1)?.code || "";
    assert.equal(trialOtp.length, 6);

    await browser.evalJs(`
      const code = ${JSON.stringify(trialOtp)};

      const boxes = Array.from(document.querySelectorAll('.otp-digit-box'));
      boxes.forEach((b, i) => {
        b.value = code[i] || '';
        b.dispatchEvent(new Event('input', { bubbles: true }));
      });
      document.querySelector('#btn-verify-otp').click();
    `);
    await new Promise((r) => setTimeout(r, 450));

    // 3. Verify trial banner, Studio 1K lock, quota text, hidden Yir balance, and live quota decrement
    const trialUi = await browser.evalJs(`
      const banner = document.querySelector('#trial-status-banner');
      const bannerVisible = Boolean(banner && !banner.hidden);
      const bannerBefore = document.querySelector('#trial-status-text')?.textContent || '';
      const yirBarHidden = Boolean(document.querySelector('#local-yir-balance-bar')?.hidden);

      document.querySelector('[data-tab="studio"]').click();
      await new Promise((r) => setTimeout(r, 250));

      const resOpts = Array.from(document.querySelectorAll('#gen-resolution option')).map((o) => ({ val: o.value, txt: o.textContent }));
      const countEl = document.querySelector('#mix-gen-count');
      if (countEl) {
        countEl.value = '1';
        countEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
      document.querySelector('#btn-generate-candidates').click();
      await new Promise((r) => setTimeout(r, 250));

      const quoteTextBefore = document.querySelector('#gen-quote-text')?.textContent || '';
      const overflow1280 = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;

      const genDisabled = Boolean(document.querySelector('#btn-generate')?.disabled);
      document.querySelector('#btn-generate').click();
      await new Promise((r) => setTimeout(r, 600));
      const bannerAfter = document.querySelector('#trial-status-text')?.textContent || '';
      const toastText = document.querySelector('#toast-region')?.textContent || '';
      const tasksRes = await (await fetch('/api/v1/prompts/tasks')).json();

      return { bannerVisible, bannerBefore, bannerAfter, yirBarHidden, resOpts, quoteTextBefore, overflow1280, genDisabled, toastText, firstTask: tasksRes?.data?.items?.[0] || null };
    `);

    assert.equal(trialUi.bannerVisible, true, "Trial status banner must be visible for trial user");
    assert.ok(trialUi.bannerBefore.includes("10/10"), `Expected 10/10 quota in banner, got: ${trialUi.bannerBefore}`);
    assert.equal(trialUi.yirBarHidden, true, "Admin Yir balance bar must stay hidden for trial user");
    assert.equal(trialUi.resOpts.length, 1, "Trial user resolution must be locked to 1K only");
    assert.equal(trialUi.resOpts[0].val, "1K");
    assert.ok(trialUi.quoteTextBefore.includes("10"), `Quote text must show trial free quota, got: ${trialUi.quoteTextBefore}`);
    assert.ok(!trialUi.quoteTextBefore.includes("$"), `Quote text must NOT show USD pricing for trial user: ${trialUi.quoteTextBefore}`);
    assert.ok(trialUi.bannerAfter.includes("9/10"), `Expected quota to decrement to 9/10 after 1 image (genDisabled=${trialUi.genDisabled}, task=${JSON.stringify(trialUi.firstTask?.status)}:${trialUi.firstTask?.errorMessage}), got: ${trialUi.bannerAfter}`);
    assert.equal(trialUi.overflow1280, false, "Zero horizontal overflow at 1280x790");

    // 4. Narrow viewport 720x520 overflow check
    await browser.setViewport(720, 520);
    const overflow720 = await browser.evalJs(`
      await new Promise((r) => setTimeout(r, 100));
      return document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
    `);
    assert.equal(overflow720, false, "Zero horizontal overflow at 720x520 for trial user");

    // 5. Admin logs back in and one-click upgrades trial user to permanent member
    app.store.db.prepare("UPDATE email_otps SET created_at = created_at - 120000 WHERE email = ?").run("admin@trial-ui.cn");
    await browser.setViewport(1280, 790);
    await browser.evalJs(`
      const sess = await (await fetch('/api/v1/account/session')).json();
      await fetch('/api/v1/account/logout', { method: 'POST', headers: { 'X-CSRF-Token': sess.data.csrf } });
    `);
    await browser.navigate(url);
    await browser.evalJs(`
      document.querySelector('#btn-guest-open-auth').click();
      const emailInput = document.querySelector('#otp-email');
      emailInput.value = 'admin@trial-ui.cn';
      emailInput.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#btn-send-otp').click();
    `);
    await new Promise((r) => setTimeout(r, 250));
    const adminOtp2 = sentMails.at(-1)?.code || "";
    await browser.evalJs(`
      const code = ${JSON.stringify(adminOtp2)};
      const boxes = Array.from(document.querySelectorAll('.otp-digit-box'));
      boxes.forEach((b, i) => {
        b.value = code[i] || '';
        b.dispatchEvent(new Event('input', { bubbles: true }));
      });
      document.querySelector('#btn-verify-otp').click();
    `);
    await new Promise((r) => setTimeout(r, 350));

    const upgradeCheck = await browser.evalJs(`
      document.querySelector('.tab-btn[data-tab="admin"]').click();
      await new Promise((r) => setTimeout(r, 200));
      document.querySelector('#btn-admin-tab-invites').click();
      await new Promise((r) => setTimeout(r, 300));
      const rows = Array.from(document.querySelectorAll('#admin-users-list .list-row'));
      const trialRow = rows.find((r) => r.textContent.includes('buyer@trial-ui.cn'));
      const hadUpgradeBtn = Boolean(trialRow?.querySelector('.btn-usr-upgrade') && !trialRow.querySelector('.btn-usr-upgrade').hidden);
      const hadExtendBtn = Boolean(trialRow?.querySelector('.btn-usr-extend') && !trialRow.querySelector('.btn-usr-extend').hidden);
      trialRow?.querySelector('.btn-usr-upgrade')?.click();
      await new Promise((r) => setTimeout(r, 350));
      const afterRow = Array.from(document.querySelectorAll('#admin-users-list .list-row')).find((r) => r.textContent.includes('buyer@trial-ui.cn'));
      return {
        hadUpgradeBtn,
        hadExtendBtn,
        roleAfter: afterRow?.querySelector('.usr-role')?.textContent?.trim() || '',
      };
    `);
    assert.equal(upgradeCheck.hadUpgradeBtn, true);
    assert.equal(upgradeCheck.hadExtendBtn, true);
    assert.equal(upgradeCheck.roleAfter, "MEMBER", "One-click upgrade must convert trial user to MEMBER");

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("browser UI: Collection Planner keyed DOM continuity, single-row swap & multi-wave expansion at 1280x790 and 720x520", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-planner-"));
  let expandCalls = 0;
  const mockFetch = async (targetUrl, init = {}) => {
    if (String(targetUrl).endsWith("/chat/completions")) {
      const reqBody = JSON.parse(String(init?.body || "{}"));
      const sysTxt = String(reqBody?.messages?.[0]?.content || "");
      const userTxt = String(reqBody?.messages?.[1]?.content || "");
      if (sysTxt.includes("商业合集企划师")) {
        if (userTxt.includes("被替换的原条目")) {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      item: {
                        title: "碎瓷金缮白发人偶",
                        gender: "女",
                        track: "暗黑异色",
                        paletteName: "象牙白×金缮金",
                        paletteSwatches: ["#ECE9E2", "#C5A15B", "#3B3732"],
                        anchor: "象牙白裂纹丝缎配极细金缮描金边",
                      },
                    }),
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        const items = [
          { title: "月光鸢尾花仙子", gender: "女", track: "梦幻高定", paletteName: "雾紫×银白", paletteSwatches: ["#D7D4EC", "#8B84B8", "#3F3A61"], anchor: "透明吹制玻璃鸢尾细冠" },
          { title: "焦糖茶会千金", gender: "女", track: "梦幻高定", paletteName: "象牙白×焦糖", paletteSwatches: ["#F2E6D8", "#B98B63", "#5E422E"], anchor: "法式折边蕾丝配焦糖丝带" },
          { title: "雪绒天鹅湖公主", gender: "女", track: "梦幻高定", paletteName: "纯白×珍珠银", paletteSwatches: ["#F5F6FA", "#CFD6E2", "#6A7285"], anchor: "雪白轻羽薄纱芭蕾舞裙" },
          { title: "青瓷釉色宋风少女", gender: "女", track: "东方瓷韵", paletteName: "天青×月白", paletteSwatches: ["#B9D3CE", "#F2F4F2", "#476A64"], anchor: "天青罗纱宋制褙子配白玉簪" },
          { title: "朱砂鎏金新中式花嫁", gender: "女", track: "东方瓷韵", paletteName: "暗朱红×鎏金", paletteSwatches: ["#B83B3B", "#C8A054", "#F0DDD6"], anchor: "织金轻纱霞帔与微缩流苏冠" },
          { title: "白狐雪衣谪仙公子", gender: "男", track: "东方瓷韵", paletteName: "月白×霜银", paletteSwatches: ["#EEF1F6", "#B7C2D1", "#444C5C"], anchor: "月白银纹广袖道袍配雪狐轻绒领" },
          { title: "绯红丝绒血族大小姐", gender: "女", track: "暗黑异色", paletteName: "暗酒红×黑蕾丝", paletteSwatches: ["#7D2E42", "#262228", "#D4B68A"], anchor: "酒红哑光丝绒礼服配红宝石胸针" },
          { title: "白金圣殿银发王子", gender: "男", track: "暗黑异色", paletteName: "象牙白×冷铂金", paletteSwatches: ["#F1EDE4", "#C8B08A", "#383D4A"], anchor: "象牙白金线宫廷礼服露球形关节手腕" },
        ];
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ collectionTitle: "收藏级 BJD · 8套测试合集", items }) } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      // Agent batch expansion (waves of 4)
      expandCalls += 1;
      const matchedTitles = [...userTxt.matchAll(/^\d+\.\s*标题：([^（\n—]+)/gmu)].map((m) => m[1].trim());
      const outTitles = matchedTitles.length ? matchedTitles : [`扩写角色${expandCalls}A`, `扩写角色${expandCalls}B`];
      const text = outTitles
        .map(
          (t) =>
            `标题：${t}\n高精度收藏级BJD娃娃设定，面部轮廓纤长精致，玻璃感双眸清澈透亮，发丝如真发与娃娃植发结合，唯美克制高定礼服剪裁干净，瓷白肌肤配精密球形关节，干净浅冷灰白无缝背景。`
        )
        .join("\n===VARIANT===\n");
      return new Response(
        JSON.stringify({ choices: [{ message: { content: text } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error(`Unexpected fetch: ${targetUrl}`);
  };

  const app = await createApp({
    mode: "local",
    port: 0,
    dataDir,
    skipDotEnv: true,
    fetchImpl: mockFetch,
  });
  const { url } = await app.start();
  let browser;

  try {
    await fetch(`${url}/api/v1/prompts/admin/ai-config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: "sk-llm-ui-key", chatModelId: "openai/gpt-5.4" }),
    });

    browser = await launchBrowserSession();
    await browser.setViewport(1280, 790);
    await browser.navigate(url);
    await new Promise((r) => setTimeout(r, 350));

    const res1280 = await browser.evalJs(`
      document.querySelector('.tab-btn[data-tab="studio"]').click();
      await new Promise((r) => setTimeout(r, 250));
      const openBtn = document.querySelector('#btn-open-collection-planner');
      const openBtnVisible = Boolean(openBtn && !openBtn.hidden && !openBtn.disabled);
      openBtn.click();
      await new Promise((r) => setTimeout(r, 150));

      const dlg = document.querySelector('#modal-collection-planner');
      const dlgOpen = Boolean(dlg && dlg.open);
      const countSel = document.querySelector('#planner-count');
      countSel.value = '8';
      countSel.dispatchEvent(new Event('change', { bubbles: true }));
      const topicEl = document.querySelector('#planner-topic');
      topicEl.value = '收藏级 BJD 高定';
      topicEl.dispatchEvent(new Event('input', { bubbles: true }));

      document.querySelector('#btn-planner-generate').click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#planner-rows .planner-row').length === 8) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      const rows = Array.from(document.querySelectorAll('#planner-rows .planner-row'));
      const initialCount = rows.length;

      // Scroll body to non-zero, focus row 0 title input with selection & edit inline
      const bodyEl = document.querySelector('#planner-modal-body');
      bodyEl.scrollTop = 90;
      const scrollBefore = bodyEl.scrollTop;
      const row0Before = rows[0];
      const row1Before = rows[1];
      const title0 = row0Before.querySelector('.planner-input-title');
      title0.focus();
      title0.value = '月光鸢尾·改';
      title0.setSelectionRange(2, 5);
      title0.dispatchEvent(new Event('input', { bubbles: true }));
      const focusKeptAfterEdit = document.activeElement === title0;
      const selAfterEdit = [title0.selectionStart, title0.selectionEnd];

      // Trigger single-row swap on row 1 — must update row 1 in-place without rebuilding row 0 or resetting scroll
      row1Before.querySelector('.btn-planner-swap').click();
      for (let i = 0; i < 40; i++) {
        if (row1Before.querySelector('.planner-input-title').value === '碎瓷金缮白发人偶') break;
        await new Promise((r) => setTimeout(r, 80));
      }
      const rowsAfterSwap = Array.from(document.querySelectorAll('#planner-rows .planner-row'));
      const row0SameIdentity = rowsAfterSwap[0] === row0Before;
      const row1SameIdentity = rowsAfterSwap[1] === row1Before;
      const row1NewTitle = rowsAfterSwap[1].querySelector('.planner-input-title').value;
      const scrollAfterSwap = bodyEl.scrollTop;
      const overflowModal1280 = bodyEl.scrollWidth > bodyEl.clientWidth + 2;

      return {
        openBtnVisible,
        dlgOpen,
        initialCount,
        focusKeptAfterEdit,
        selAfterEdit,
        row0SameIdentity,
        row1SameIdentity,
        row1NewTitle,
        scrollBefore,
        scrollAfterSwap,
        overflowModal1280,
      };
    `);

    assert.equal(res1280.openBtnVisible, true);
    assert.equal(res1280.dlgOpen, true);
    assert.equal(res1280.initialCount, 8);
    assert.equal(res1280.focusKeptAfterEdit, true, "Typing into planner row must keep active focus");
    assert.deepEqual(res1280.selAfterEdit, [2, 5], "Typing into planner row must keep selection range");
    assert.equal(res1280.row0SameIdentity, true, "Sibling row 0 DOM identity must remain intact after row 1 swap");
    assert.equal(res1280.row1SameIdentity, true, "Swapped row 1 DOM identity must be updated in place");
    assert.equal(res1280.row1NewTitle, "碎瓷金缮白发人偶");
    assert.ok(res1280.scrollBefore > 0 && Math.abs(res1280.scrollAfterSwap - res1280.scrollBefore) <= 4, "Modal scrollTop must remain stable across single-row swap");
    assert.equal(res1280.overflowModal1280, false, "Zero horizontal overflow in planner modal at 1280x790");

    // Narrow viewport 720x520 responsiveness while modal is open
    await browser.setViewport(720, 520);
    const overflow720 = await browser.evalJs(`
      await new Promise((r) => setTimeout(r, 120));
      const bodyEl = document.querySelector('#planner-modal-body');
      return {
        modalOverflow: bodyEl.scrollWidth > bodyEl.clientWidth + 2,
        pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      };
    `);
    assert.equal(overflow720.modalOverflow, false, "Zero modal horizontal overflow at 720x520");
    assert.equal(overflow720.pageOverflow, false, "Zero page horizontal overflow at 720x520");

    // Expand all 8 planned sets in 2 waves of 4 into Step 3
    await browser.setViewport(1280, 790);
    const expanded = await browser.evalJs(`
      document.querySelector('#btn-planner-expand').click();
      for (let i = 0; i < 80; i++) {
        const dlg = document.querySelector('#modal-collection-planner');
        if (!dlg.open && document.querySelectorAll('#candidates-grid .cand-card').length === 8) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      const cards = Array.from(document.querySelectorAll('#candidates-grid .cand-card'));
      return {
        dlgClosed: !document.querySelector('#modal-collection-planner').open,
        cardCount: cards.length,
        titles: cards.map((c) => c.querySelector('.cand-headline')?.textContent?.trim() || ''),
      };
    `);
    assert.equal(expanded.dlgClosed, true, "Planner modal must close cleanly after expansion completes");
    assert.equal(expanded.cardCount, 8, "All 8 planned sets must be expanded into Step 3 cards");
    assert.ok(expanded.titles.some((t) => t.includes("月光鸢尾·改")), "Edited row title must propagate to expanded Step 3 card");
    assert.ok(expanded.titles.some((t) => t.includes("碎瓷金缮白发人偶")), "Swapped row title must propagate to expanded Step 3 card");
    assert.equal(expandCalls, 2, "8 planned sets must expand in exactly 2 waves of 4");

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("browser UI: multi-select export ZIP in #catalog and #tasks preserves DOM identity & scroll at 1280x790 and 720x520", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-ui-export-"));
  const TINY_PNG = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082",
    "hex"
  );
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true });
  const { url } = await app.start();
  let browser;
  try {
    const mediaDir = path.join(dataDir, "media");
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.writeFileSync(path.join(mediaDir, "img_uiexp01.png"), TINY_PNG);
    app.store.upsertMedia({
      id: "img_uiexp01",
      filename: "img_uiexp01.png",
      mime: "image/png",
      sizeBytes: TINY_PNG.length,
      width: 1,
      height: 1,
      sha256: "uiexp_sha_01",
      source: "generated",
    });
    for (let i = 1; i <= 4; i++) {
      app.store.createEntry({
        title: `导出测试角色0${i}`,
        category: "character",
        theme: "西方奇幻",
        style: "半写实国漫",
        body: `导出测试角色 0${i} 的完整提示词内容。`,
        images: ["img_uiexp01"],
        published: true,
      });
    }
    app.store.createTask({
      mode: "image",
      status: "succeeded",
      modelId: "gpt-2",
      ownerUserKey: "local",
      params: { title: "导出测试任务01", prompt: "任务导出的完整提示词内容。", aspectRatio: "16:9", resolution: "1K" },
      imageId: "img_uiexp01",
    });

    browser = await launchBrowserSession();
    await browser.setViewport(1280, 790);
    await browser.navigate(url);
    await new Promise((r) => setTimeout(r, 350));

    const catCheck = await browser.evalJs(`
      const btn = document.querySelector('#btn-catalog-select-mode');
      const btnVisible = Boolean(btn && !btn.hidden);
      const firstCardBefore = document.querySelector('#catalog-grid .entry-card');
      window.scrollTo(0, 60);
      const scrollBefore = window.scrollY;
      btn.click();
      await new Promise((r) => setTimeout(r, 100));
      const sameIdentityAfterToggle = document.querySelector('#catalog-grid .entry-card') === firstCardBefore;
      const barVisible = !document.querySelector('#export-selection-bar').hidden;

      // Click first card thumbnail in select mode -> toggles selection instead of opening detail modal
      firstCardBefore.querySelector('.entry-thumb-wrap').click();
      await new Promise((r) => setTimeout(r, 80));
      const detailModalOpen = Boolean(document.querySelector('#modal-entry')?.open);
      const cardSelected = firstCardBefore.classList.contains('is-export-selected');
      const countText = document.querySelector('#export-selected-count')?.textContent || '';
      const scrollAfter = window.scrollY;

      // Trigger real ZIP download
      const nameInput = document.querySelector('#export-bundle-name');
      nameInput.value = 'UI测试导出包';
      document.querySelector('#btn-export-zip').click();
      await new Promise((r) => setTimeout(r, 400));
      const toastText = document.querySelector('#toast-region')?.textContent || '';
      const overflow1280 = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;

      return {
        btnVisible,
        sameIdentityAfterToggle,
        barVisible,
        detailModalOpen,
        cardSelected,
        countText,
        scrollBefore,
        scrollAfter,
        toastText,
        overflow1280,
      };
    `);

    assert.equal(catCheck.btnVisible, true);
    assert.equal(catCheck.sameIdentityAfterToggle, true, "Toggling catalog select mode must preserve card DOM identity");
    assert.equal(catCheck.barVisible, true);
    assert.equal(catCheck.detailModalOpen, false, "Clicking card in select mode must select instead of opening detail modal");
    assert.equal(catCheck.cardSelected, true);
    assert.ok(catCheck.countText.includes("1"));
    assert.equal(catCheck.scrollAfter, catCheck.scrollBefore, "Select mode toggle & picking must not reset scroll");
    assert.ok(catCheck.toastText.includes("1"), `Expected export success toast, got: ${catCheck.toastText}`);
    assert.equal(catCheck.overflow1280, false);

    // Narrow 720x520 overflow check while floating bar is visible
    await browser.setViewport(720, 520);
    const overflow720 = await browser.evalJs(`
      await new Promise((r) => setTimeout(r, 120));
      const bar = document.querySelector('#export-selection-bar');
      const rect = bar.getBoundingClientRect();
      return {
        pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
        barFitsWidth: rect.right <= 722 && rect.left >= -2,
      };
    `);
    assert.equal(overflow720.pageOverflow, false, "Zero page overflow at 720x520");
    assert.equal(overflow720.barFitsWidth, true, "Floating export bar must fit cleanly inside 720px viewport");

    // Tasks multi-select export check
    await browser.setViewport(1280, 790);
    const taskCheck = await browser.evalJs(`
      document.querySelector('.tab-btn[data-tab="tasks"]').click();
      for (let i = 0; i < 30; i++) {
        if (document.querySelector('#tasks-grid .task-card')) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      const tCardBefore = document.querySelector('#tasks-grid .task-card');
      const tBtn = document.querySelector('#btn-tasks-select-mode');
      tBtn.click();
      await new Promise((r) => setTimeout(r, 80));
      const sameTaskIdentity = document.querySelector('#tasks-grid .task-card') === tCardBefore;
      tCardBefore.querySelector('.task-media').click();
      await new Promise((r) => setTimeout(r, 80));
      const taskSelected = tCardBefore.classList.contains('is-export-selected');
      document.querySelector('#btn-export-zip').click();
      await new Promise((r) => setTimeout(r, 400));
      const toastText = document.querySelector('#toast-region')?.textContent || '';
      return { sameTaskIdentity, taskSelected, toastText };
    `);
    assert.equal(taskCheck.sameTaskIdentity, true, "Toggling tasks select mode must preserve task card DOM identity");
    assert.equal(taskCheck.taskSelected, true);
    assert.ok(taskCheck.toastText.includes("1"), `Expected tasks export success toast, got: ${taskCheck.toastText}`);

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("browser UI: Studio 01-05 aligned zones, collapsible large blocks & Parts Library grouped by source card at 1280x790 and 720x520", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-studio0105-ui-"));
  const app = await createApp({ dataDir, mode: "local", port: 0, host: "127.0.0.1", skipDotEnv: true });
  const { url } = await app.start();
  let browser;
  try {
    // Seed 2 catalog entries with images & learned parts linked to them + 1 orphan part
    const tinyPng = Buffer.from(
      "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082",
      "hex"
    );
    const mediaDir = path.join(dataDir, "media");
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.writeFileSync(path.join(mediaDir, "img_ui0105.png"), tinyPng);
    app.store.upsertMedia({
      id: "img_ui0105",
      filename: "img_ui0105.png",
      mime: "image/png",
      sizeBytes: tinyPng.length,
      width: 1,
      height: 1,
      sha256: "ui0105_sha_01",
      source: "generated",
    });
    const entry1 = app.store.createEntry({
      category: "character",
      title: "冰灰珍珠人鱼公主",
      body: "全身三视图。银白长发配冰灰薄纱礼服与珍珠妆。",
      theme: "西方奇幻",
      gender: "女",
      style: "半写实国漫",
      images: ["img_ui0105"],
      published: true,
    });
    const entry2 = app.store.createEntry({
      category: "character",
      title: "黑金荆棘玫瑰千金",
      body: "全身三视图。茶黑微卷长发配黑丝绒金绣礼服。",
      theme: "西方奇幻",
      gender: "女",
      style: "半写实国漫",
      images: [],
      published: true,
    });
    app.store.insertPartsBatch({
      items: [
        {
          subjectType: "character",
          slotKey: "hair",
          shortLabel: "贝冠银白长发",
          description: "银白长发半束半散，额前薄雾空气刘海配贝壳珍珠王冠",
          theme: "西方奇幻",
          gender: "女",
          style: "半写实国漫",
        },
        {
          subjectType: "character",
          slotKey: "clothing",
          shortLabel: "冰灰薄纱礼服",
          description: "轻盈柔雾透明冰灰薄纱短上衣配A字缎面长裙",
          theme: "西方奇幻",
          gender: "女",
          style: "半写实国漫",
        },
      ],
      sourceType: "catalog_entry",
      sourceRef: entry1.id,
    });
    app.store.insertPartsBatch({
      items: [
        {
          subjectType: "character",
          slotKey: "clothing",
          shortLabel: "黑金丝绒束腰裙",
          description: "哑光黑色丝绒短款束腰配古董金玫瑰刺绣黑纱裙摆",
          theme: "西方奇幻",
          gender: "女",
          style: "半写实国漫",
        },
      ],
      sourceType: "catalog_entry",
      sourceRef: entry2.id,
    });
    app.store.insertPartsBatch({
      items: [
        {
          subjectType: "character",
          slotKey: "hair",
          shortLabel: "独立空气碎发",
          description: "自然蓬松高颅顶冷白侧逆光碎发",
          theme: "现代都市",
          gender: "女",
          style: "半写实国漫",
        },
      ],
      sourceType: "external_prompt",
      sourceRef: "",
    });

    browser = await launchBrowserSession();
    await browser.setViewport(1280, 790);
    await browser.navigate(`${url}/#studio`);

    // 1. Desktop 1280x790 Studio 01-06 alignment, always-visible template, top-right expand alignment & collapsible blocks
    const studioRes = await browser.evalJs(`
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#layout-grid .layout-card').length >= 12) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const badgeIds = ['#step1-card', '#step2-card', '#step3-outfit-card', '#step4-emotion-card', '#step4-generate-card', '#step3-card'];
      const badges = badgeIds.map((sel) => {
        const el = document.querySelector(sel + ' .step-badge');
        const r = el ? el.getBoundingClientRect() : null;
        return { sel, text: el?.textContent?.trim() || '', left: r ? Math.round(r.left) : -1 };
      });
      const alignedLeft = badges.every((b) => b.left >= 0 && Math.abs(b.left - badges[0].left) <= 2);
      const hasLegacyStepPill = Boolean(document.querySelector('#step1-card .step-pill'));

      // 01: Template text is always visible by default; no toggle button and no duplicate summary span
      const hasTplToggleBtn = Boolean(document.querySelector('#btn-toggle-layout-tpl'));
      const hasDupTplSummary = Boolean(document.querySelector('#layout-tpl-summary'));
      const tplFullEl = document.querySelector('#layout-tpl-full');
      const tplFullVisibleByDefault = Boolean(tplFullEl && !tplFullEl.hidden && tplFullEl.textContent.trim().length > 10);

      // 01/02/03/04 top-right whole-card fold buttons align vertically along the same right edge
      const topRightIds = ['#btn-collapse-step1', '#btn-collapse-step2', '#btn-toggle-studio-slots', '#btn-collapse-step4'];
      const topRightRects = topRightIds
        .map((sel) => document.querySelector(sel))
        .filter((el) => el && !el.hidden)
        .map((el) => Math.round(el.getBoundingClientRect().right));
      const topRightAligned = topRightRects.length === 4 && topRightRects.every((r) => Math.abs(r - topRightRects[0]) <= 3);

      // List expand-all buttons stay cleanly BELOW their respective grids (not in top-right header)
      const layoutBtnRect = document.querySelector('#btn-toggle-all-layouts').getBoundingClientRect();
      const layoutGridRect = document.querySelector('#layout-grid').getBoundingClientRect();
      const layoutExpandBelowGrid = layoutBtnRect.top >= layoutGridRect.bottom - 2;
      const emoBtnRect = document.querySelector('#btn-toggle-all-emotions').getBoundingClientRect();
      const emoGridRect = document.querySelector('#mixer-emotion-cards').getBoundingClientRect();
      const emoExpandBelowGrid = emoBtnRect.top >= emoGridRect.bottom - 2;

      // Folding 01 / 02 / 04 hides bodies and reveals live summaries, then unfolds cleanly preserving DOM identity
      document.querySelector('#btn-collapse-step1').click();
      document.querySelector('#btn-collapse-step2').click();
      document.querySelector('#btn-collapse-step4').click();
      await new Promise((r) => setTimeout(r, 60));
      const s1FoldedOk = Boolean(document.querySelector('#step1-body').hidden && !document.querySelector('#step1-collapsed-summary').hidden && document.querySelector('#step1-collapsed-summary').textContent.trim().length > 0);
      const s2FoldedOk = Boolean(document.querySelector('#step2-body').hidden && !document.querySelector('#step2-collapsed-summary').hidden);
      const s4FoldedOk = Boolean(document.querySelector('#studio-emotion-row').hidden && !document.querySelector('#step4-collapsed-summary').hidden);
      document.querySelector('#btn-collapse-step1').click();
      document.querySelector('#btn-collapse-step2').click();
      document.querySelector('#btn-collapse-step4').click();
      await new Promise((r) => setTimeout(r, 60));

      // 01: Filters are radio pills (zero selects) and Age & Style sit on distinct stacked rows
      const charSelectCount = document.querySelectorAll('#mixer-character-choices select').length;
      const ageRect = document.querySelector('#mixer-age-pills').getBoundingClientRect();
      const styleRect = document.querySelector('#mixer-style-pills').getBoundingClientRect();
      const ageAndStyleSeparateRows = styleRect.top >= ageRect.bottom - 1;

      // 01: Layouts start collapsed to 1 row (6 visible, 6 folded) and expand in-place preserving DOM identity
      const allLayouts = [...document.querySelectorAll('#layout-grid .layout-card')];
      const firstLayoutNode = allLayouts[0];
      const visibleLayoutsBefore = allLayouts.filter((c) => !c.classList.contains('is-folded-extra')).length;
      const layoutToggleBtn = document.querySelector('#btn-toggle-all-layouts');
      layoutToggleBtn.click();
      await new Promise((r) => setTimeout(r, 60));
      const visibleLayoutsAfter = [...document.querySelectorAll('#layout-grid .layout-card')].filter((c) => !c.classList.contains('is-folded-extra')).length;
      const sameLayoutNodeAfterExpand = document.querySelector('#layout-grid .layout-card') === firstLayoutNode;
      layoutToggleBtn.click(); // restore compact row
      await new Promise((r) => setTimeout(r, 40));

      // 02: Fine-tune block starts collapsed; expand -> click flavor -> collapse keeps live summary & DOM identity
      const finetuneBody = document.querySelector('#studio-finetune-body');
      const finetuneCollapsedInitially = Boolean(finetuneBody.hidden);
      const firstFlavorBefore = document.querySelector('#flavor-group-genre button');
      document.querySelector('#btn-toggle-aesthetic-finetune').click();
      await new Promise((r) => setTimeout(r, 60));
      const finetuneExpandedOk = !finetuneBody.hidden;
      const sameFlavorNode = document.querySelector('#flavor-group-genre button') === firstFlavorBefore;
      firstFlavorBefore.click();
      await new Promise((r) => setTimeout(r, 60));
      document.querySelector('#btn-toggle-aesthetic-finetune').click();
      await new Promise((r) => setTimeout(r, 60));
      const finetuneSummaryAfter = document.querySelector('#studio-finetune-summary')?.textContent?.trim() || '';

      // 03: Standalone Outfit card starts collapsed; expand -> lock -> collapse shows removable chip -> unlock
      const slotsBody = document.querySelector('#studio-slots-body');
      const slotsCollapsedInitially = Boolean(slotsBody.hidden);
      const firstSlotCardBefore = document.querySelector('#slots-grid .slot-card');
      document.querySelector('#btn-toggle-studio-slots').click();
      await new Promise((r) => setTimeout(r, 60));
      const slotsExpandedOk = !slotsBody.hidden;
      const sameSlotNode = document.querySelector('#slots-grid .slot-card') === firstSlotCardBefore;
      firstSlotCardBefore.querySelector('.btn-lock').click();
      await new Promise((r) => setTimeout(r, 60));
      document.querySelector('#btn-toggle-studio-slots').click();
      await new Promise((r) => setTimeout(r, 60));
      const lockedChipCount = document.querySelectorAll('#studio-slots-locked-summary .studio-locked-chip').length;
      // Direct unlock from collapsed bar preserves scrollTop
      window.scrollTo(0, 220);
      const scrollBeforeUnlock = Math.round(window.scrollY);
      document.querySelector('#studio-slots-locked-summary .studio-locked-chip-unlock')?.click();
      await new Promise((r) => setTimeout(r, 60));
      const lockedChipCountAfterUnlock = document.querySelectorAll('#studio-slots-locked-summary .studio-locked-chip').length;
      const scrollAfterUnlock = Math.round(window.scrollY);

      // 04: Standalone Emotion card visible for Character
      const emotionVisibleForChar = !document.querySelector('#step4-emotion-card').hidden;

      // 05: 3-mode cards sync cleanly with AI draft toggle & CTA
      const freeBtn = document.querySelector('#btn-gen-mode-free');
      const aiBtn = document.querySelector('#btn-gen-mode-ai');
      const plannerBtn = document.querySelector('#btn-open-collection-planner');
      const allThreeModesVisible = Boolean(!freeBtn.hidden && !aiBtn.hidden && !plannerBtn.hidden);
      aiBtn.click();
      await new Promise((r) => setTimeout(r, 60));
      const aiActiveAfterClick = aiBtn.classList.contains('is-active') && Boolean(document.querySelector('#studio-ai-draft-toggle')?.checked);
      freeBtn.click();
      await new Promise((r) => setTimeout(r, 60));
      const freeActiveAfterClick = freeBtn.classList.contains('is-active') && !document.querySelector('#studio-ai-draft-toggle')?.checked;

      // Monster subject hides 04 emotion card & renumbers 05/06 cleanly to 04/05
      document.querySelector('#studio-subject-tabs [data-studio-subject="monster"]').click();
      await new Promise((r) => setTimeout(r, 80));
      const emotionHiddenForMonster = Boolean(document.querySelector('#step4-emotion-card').hidden);
      const monsterBadges = ['#step1-card', '#step2-card', '#step3-outfit-card', '#step4-generate-card', '#step3-card']
        .map((sel) => document.querySelector(sel + ' .step-badge')?.textContent?.trim() || '');
      document.querySelector('#studio-subject-tabs [data-studio-subject="character"]').click();
      await new Promise((r) => setTimeout(r, 80));

      const overflow1280 = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
      return {
        badges: badges.map((b) => b.text),
        monsterBadges,
        alignedLeft,
        hasLegacyStepPill,
        hasTplToggleBtn,
        hasDupTplSummary,
        tplFullVisibleByDefault,
        topRightAligned,
        layoutExpandBelowGrid,
        emoExpandBelowGrid,
        s1FoldedOk,
        s2FoldedOk,
        s4FoldedOk,
        charSelectCount,
        ageAndStyleSeparateRows,
        visibleLayoutsBefore,
        visibleLayoutsAfter,
        sameLayoutNodeAfterExpand,
        finetuneCollapsedInitially,
        finetuneExpandedOk,
        sameFlavorNode,
        finetuneSummaryAfter,
        emotionVisibleForChar,
        slotsCollapsedInitially,
        slotsExpandedOk,
        sameSlotNode,
        lockedChipCount,
        lockedChipCountAfterUnlock,
        scrollDrift: Math.abs(scrollAfterUnlock - scrollBeforeUnlock),
        allThreeModesVisible,
        aiActiveAfterClick,
        freeActiveAfterClick,
        emotionHiddenForMonster,
        overflow1280,
      };
    `);

    assert.deepEqual(studioRes.badges, ["01", "02", "03", "04", "05", "06"]);
    assert.deepEqual(studioRes.monsterBadges, ["01", "02", "03", "04", "05"]);
    assert.equal(studioRes.alignedLeft, true, "All 01-06 badges must align vertically");
    assert.equal(studioRes.hasLegacyStepPill, false);
    assert.equal(studioRes.hasTplToggleBtn, false, "Template toggle button must be removed");
    assert.equal(studioRes.hasDupTplSummary, false, "Duplicate template summary text must be removed");
    assert.equal(studioRes.tplFullVisibleByDefault, true, "Full opening template text must show by default");
    assert.equal(studioRes.topRightAligned, true, "01/02/03/04 top-right whole-card fold buttons must align along the right edge");
    assert.equal(studioRes.layoutExpandBelowGrid, true, "01 expand-all layouts button must sit below layout grid");
    assert.equal(studioRes.emoExpandBelowGrid, true, "04 expand-all emotions button must sit below emotion grid");
    assert.equal(studioRes.s1FoldedOk, true, "01 card fold must collapse body and show active summary");
    assert.equal(studioRes.s2FoldedOk, true, "02 card fold must collapse body and show active summary");
    assert.equal(studioRes.s4FoldedOk, true, "04 card fold must collapse body and show active summary");
    assert.equal(studioRes.charSelectCount, 0, "01 filters must remain radio pills, zero dropdown selects");
    assert.equal(studioRes.ageAndStyleSeparateRows, true, "Age and Art Style must render on separate rows");
    assert.equal(studioRes.visibleLayoutsBefore, 6);
    assert.equal(studioRes.visibleLayoutsAfter, 12);
    assert.equal(studioRes.sameLayoutNodeAfterExpand, true);
    assert.equal(studioRes.finetuneCollapsedInitially, true);
    assert.equal(studioRes.finetuneExpandedOk, true);
    assert.equal(studioRes.sameFlavorNode, true);
    assert.ok(studioRes.finetuneSummaryAfter.includes("1"), `Expected active craft summary, got: ${studioRes.finetuneSummaryAfter}`);
    assert.equal(studioRes.emotionVisibleForChar, true);
    assert.equal(studioRes.slotsCollapsedInitially, true);
    assert.equal(studioRes.slotsExpandedOk, true);
    assert.equal(studioRes.sameSlotNode, true);
    assert.equal(studioRes.lockedChipCount, 1);
    assert.equal(studioRes.lockedChipCountAfterUnlock, 0);
    assert.ok(studioRes.scrollDrift <= 4, `Direct unlock must preserve scroll, drift=${studioRes.scrollDrift}`);
    assert.equal(studioRes.allThreeModesVisible, true);
    assert.equal(studioRes.aiActiveAfterClick, true);
    assert.equal(studioRes.freeActiveAfterClick, true);
    assert.equal(studioRes.emotionHiddenForMonster, true);
    assert.equal(studioRes.overflow1280, false);

    // 2. Parts Library: Default Grouped by Source Card -> collapse/expand -> inline edit DOM continuity -> Flat toggle -> two-step Clear Group
    const partsRes = await browser.evalJs(`
      document.querySelector('[data-local-admin="parts"]').click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#admin-learned-parts-list .parts-source-group').length === 3) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const groups = [...document.querySelectorAll('#admin-learned-parts-list .parts-source-group')];
      const groupCount = groups.length;
      const mermaidGroup = groups.find((g) => g.textContent.includes('冰灰珍珠人鱼公主'));
      const mermaidPartCount = mermaidGroup ? mermaidGroup.querySelectorAll('.learned-part-item').length : 0;
      const mermaidHasThumb = Boolean(mermaidGroup && !mermaidGroup.querySelector('.parts-group-thumb').hidden);
      const mermaidRowBefore = mermaidGroup?.querySelector('.learned-part-item');

      // Collapse & expand group preserves both group & inner row DOM identity
      mermaidGroup.querySelector('.parts-group-toggle-btn').click();
      await new Promise((r) => setTimeout(r, 50));
      const bodyHiddenAfterCollapse = Boolean(mermaidGroup.querySelector('.parts-group-body').hidden);
      mermaidGroup.querySelector('.parts-group-toggle-btn').click();
      await new Promise((r) => setTimeout(r, 50));
      const sameGroupNode = [...document.querySelectorAll('#admin-learned-parts-list .parts-source-group')].includes(mermaidGroup);
      const sameRowNodeAfterCollapse = mermaidGroup.querySelector('.learned-part-item') === mermaidRowBefore;

      // Switch to Flat view -> per-row source chip appears; switch back to Grouped
      document.querySelector('#admin-parts-view-toggle [data-parts-view="flat"]').click();
      await new Promise((r) => setTimeout(r, 60));
      const flatGroupCount = document.querySelectorAll('#admin-learned-parts-list .parts-source-group').length;
      const flatRowCount = document.querySelectorAll('#admin-learned-parts-list .learned-part-item').length;
      const flatSourceChipsVisible = [...document.querySelectorAll('#admin-learned-parts-list .learned-part-source-btn')].filter((b) => !b.hidden).length;
      document.querySelector('#admin-parts-view-toggle [data-parts-view="grouped"]').click();
      await new Promise((r) => setTimeout(r, 60));

      // Two-step Clear Group on 黑金荆棘玫瑰千金
      const roseGroup = [...document.querySelectorAll('#admin-learned-parts-list .parts-source-group')].find((g) => g.textContent.includes('黑金荆棘玫瑰千金'));
      const clearBtn = roseGroup.querySelector('.parts-group-clear-btn');
      clearBtn.click();
      await new Promise((r) => setTimeout(r, 50));
      const confirmArmed = clearBtn.classList.contains('is-confirming');
      clearBtn.click();
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('#admin-learned-parts-list .parts-source-group').length === 2) break;
        await new Promise((r) => setTimeout(r, 60));
      }
      const groupCountAfterClear = document.querySelectorAll('#admin-learned-parts-list .parts-source-group').length;
      const partsOverflow1280 = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
      return {
        groupCount,
        mermaidPartCount,
        mermaidHasThumb,
        bodyHiddenAfterCollapse,
        sameGroupNode,
        sameRowNodeAfterCollapse,
        flatGroupCount,
        flatRowCount,
        flatSourceChipsVisible,
        confirmArmed,
        groupCountAfterClear,
        partsOverflow1280,
      };
    `);

    assert.equal(partsRes.groupCount, 3, "2 linked catalog cards + 1 standalone group = 3 source groups");
    assert.equal(partsRes.mermaidPartCount, 2);
    assert.equal(partsRes.mermaidHasThumb, true);
    assert.equal(partsRes.bodyHiddenAfterCollapse, true);
    assert.equal(partsRes.sameGroupNode, true);
    assert.equal(partsRes.sameRowNodeAfterCollapse, true);
    assert.equal(partsRes.flatGroupCount, 0);
    assert.equal(partsRes.flatRowCount, 4);
    assert.equal(partsRes.flatSourceChipsVisible, 3);
    assert.equal(partsRes.confirmArmed, true);
    assert.equal(partsRes.groupCountAfterClear, 2);
    assert.equal(partsRes.partsOverflow1280, false);

    // 3. Narrow 720x520 overflow checks across BOTH Studio 01-05 and Grouped Parts Library
    await browser.setViewport(720, 520);
    const narrowRes = await browser.evalJs(`
      await new Promise((r) => setTimeout(r, 120));
      const partsOverflow720 = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
      document.querySelector('[data-local-tab="studio"]').click();
      await new Promise((r) => setTimeout(r, 180));
      const studioOverflow720 = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
      document.querySelector('#btn-toggle-studio-slots').click();
      await new Promise((r) => setTimeout(r, 100));
      const studioExpandedOverflow720 = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
      return { partsOverflow720, studioOverflow720, studioExpandedOverflow720 };
    `);
    assert.equal(narrowRes.partsOverflow720, false, "Grouped Parts Library must not overflow at 720x520");
    assert.equal(narrowRes.studioOverflow720, false, "Studio 01-05 must not overflow at 720x520");
    assert.equal(narrowRes.studioExpandedOverflow720, false, "Expanded Studio 03 slots must not overflow at 720x520");

    assert.deepEqual(browser.pageErrors, []);
    assert.deepEqual(browser.consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
