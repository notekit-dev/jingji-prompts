import {
  createApiClient,
  createThemeController,
  createTranslator,
  EpochGate,
  getAvatarInitials,
  getLocaleNativeLabel,
  ImeGuard,
  initShellPopovers,
  normalizeLocale,
  reconcileKeyedChildren,
} from "./shared/index.js";
import { initCustomSelects } from "./custom-select.js";
import { createImageViewer } from "./image-viewer.js";
import { getGuideContent } from "./data/guide-content.js";
import { DICTIONARIES, LAYOUT_EN_LABELS, SLOT_EN_LABELS } from "./i18n.js";
import {
  AESTHETIC_FLAVOR_GROUPS,
  AGE_BANDS,
  appendCandidates,
  applyCharacterEmotion,
  detectCharacterEmotion,
  syncTitleEmotionSuffix,
  applyCharacterLayout,
  applyStyleToPrompt,
  applySubjectLayout,
  assembleStudioPrompt,
  assembleSubjectPrompt,
  auditPromptStyleCompliance,
  blendMasterRecipes,
  buildAiDraftBlueprint,
  buildCatalogPrefillFromTask,
  buildCollectionAvoidList,
  buildDetailPromptForLayout,
  characterLayouts,
  characterStyleOptions,
  classifyMediaOrientation,
  COLOR_PALETTES,
  CORE_MOTIFS,
  createCandidateFromPrompt,
  createInitialMonsterSlotState,
  createInitialPropSlotState,
  createInitialSceneSlotState,
  createInitialSlotState,
  DEFAULT_CHARACTER_LAYOUT_ID,
  DEFAULT_MONSTER_LAYOUT_ID,
  DEFAULT_PROP_LAYOUT_ID,
  DEFAULT_SCENE_LAYOUT_ID,
  deriveTaskDisplayTitle,
  detectAnyLayout,
  detectCharacterLayout,
  detectPromptStyle,
  detectPromptSubjectType,
  EMOTION_ATLAS_COLS,
  EMOTION_ATLAS_ROWS,
  EMOTION_ATLAS_SRC,
  EMOTION_GROUPS,
  EMOTION_PRESETS,
  emotionAtlasBgPosition,
  extractAgentDraftVariantItems,
  extractAgentDraftVariants,
  extractSlotsFromPrompt,
  extractTaskCardMeta,
  filterFlavorIdsForStyle,
  filterMasterRecipes,
  findAnyLayout,
  findCharacterLayout,
  findEmotion,
  generateStudioCandidates,
  getDefaultLayoutId,
  getGoalPresetLabel,
  getGoalPresetsForSubject,
  getGoalPresetText,
  getLayoutsForSubject,
  getMonsterPoolForSlot,
  getPoolForSlot,
  getPropPoolForSlot,
  getScenePoolForSlot,
  getSlotSpecsForSubject,
  getStyleOptionsForSubject,
  isFlavorCompatibleWithStyle,
  isGoalPresetActive,
  isKnownMonsterSlotPreset,
  isKnownPropSlotPreset,
  isKnownSceneSlotPreset,
  isKnownSlotPreset,
  listPartThemes,
  MASTER_STYLE_RECIPES,
  mergeMasterRecipes,
  MAX_CANDIDATES,
  MAX_COMBO_RECIPES,
  normalizeCollectionPlanItem,
  MONSTER_LAYOUT_EN_LABELS,
  MONSTER_SLOT_EN_LABELS,
  MONSTER_VALUE_EN_MAP,
  monsterBodyTypes,
  monsterLayouts,
  monsterSizeTiers,
  monsterSlotSpecs,
  monsterStyleOptions,
  monsterThemeOptions,
  NO_EXPRESSION_PRESET,
  normalizeCanonicalStyle,
  normalizeStudioSubject,
  parseCustomFlavorInput,
  PRESENTATION_BACKDROPS,
  PROMPT_LENGTH_WARN_CHARS,
  PROP_LAYOUT_EN_LABELS,
  PROP_SLOT_EN_LABELS,
  PROP_VALUE_EN_MAP,
  propLayouts,
  propMaterialOptions,
  propSlotSpecs,
  QUICK_EMOTION_IDS,
  propStyleOptions,
  propThemeOptions,
  propTypeOptions,
  sanitizeCardTitle,
  sanitizeCustomFlavorsForStyle,
  randomizeUnlockedMonsterSlots,
  randomizeUnlockedPropSlots,
  randomizeUnlockedSceneSlots,
  randomizeUnlockedSlots,
  refreshCandidateMetadata,
  resolveDetailLayoutState,
  resolveEffectiveAspectRatio,
  resolveEmotionForCard,
  resolveRecommendedAspect,
  SCENE_LAYOUT_EN_LABELS,
  SCENE_SLOT_EN_LABELS,
  SCENE_VALUE_EN_MAP,
  sceneLayouts,
  sceneSlotSpecs,
  sceneStyleOptions,
  sceneThemeOptions,
  sceneTimeOptions,
  sceneTypeOptions,
  setDynamicStudioParts,
  shortlistRecipesForAiDraft,
  slotSpecs,
  STUDIO_SUBJECT_TYPES,
  summarizeSlotValue,
  toggleGoalPresetInText,
} from "./studio-logic.js";

const STORAGE_LOCALE_KEY = "jj.locale";
const CATEGORIES = ["", "character", "monster", "scene", "prop", "short_style", "voice"];

function detectInitialLocale() {
  try {
    const saved = localStorage.getItem(STORAGE_LOCALE_KEY);
    if (saved) return normalizeLocale(saved);
  } catch {
    // ignore
  }
  return "zh";
}

const i18n = createTranslator(DICTIONARIES, detectInitialLocale());
// `authEpoch` advances ONLY on auth identity transitions (login / logout / user change),
// never on routine refreshes (`sessionRefreshEpoch`), so polling `loadTasks()` never self-cancels.
const authEpoch = new EpochGate();
const sessionRefreshEpoch = new EpochGate();
const catalogEpoch = new EpochGate();
const tasksEpoch = new EpochGate();
const studioTasksEpoch = new EpochGate();
const adminEpoch = new EpochGate();
const adminRecipesEpoch = new EpochGate();
const adminGuestPublicEpoch = new EpochGate();
const adminLocalEntriesEpoch = new EpochGate();
const adminAnalyticsEpoch = new EpochGate();
const searchIme = new ImeGuard();

function captureTrafficAttribution() {
  let stored = { from: "", referrer: "" };
  try {
    const raw = sessionStorage.getItem("jj_traffic_src");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        stored = { from: String(parsed.from || ""), referrer: String(parsed.referrer || "") };
      }
    }
  } catch {
    // ignore
  }
  try {
    const params = new URLSearchParams(window.location.search || "");
    const paramFrom = String(params.get("from") || params.get("utm_source") || params.get("src") || "").trim().slice(0, 48);
    if (paramFrom) stored.from = paramFrom;
    if (!stored.referrer && document.referrer) {
      stored.referrer = String(document.referrer).trim().slice(0, 500);
    }
    if (stored.from || stored.referrer) {
      sessionStorage.setItem("jj_traffic_src", JSON.stringify(stored));
    }
  } catch {
    // ignore
  }
  return stored;
}

const trafficAttribution = captureTrafficAttribution();

function trackAnalyticsEvent(event, extra = {}) {
  if (state.appMode !== "online") return;
  try {
    fetch("/api/v1/analytics/event", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        event,
        entryId: String(extra.entryId || ""),
        from: trafficAttribution.from || "",
        referrer: trafficAttribution.referrer || "",
      }),
    }).catch(() => {});
  } catch {
    // non-fatal
  }
}

const INITIAL_SHELL_MODE = document.documentElement?.dataset?.shell === "online" ? "online" : "local";

const state = {
  appMode: INITIAL_SHELL_MODE,
  capabilities: {
    canManage: INITIAL_SHELL_MODE !== "online",
    canGenerate: INITIAL_SHELL_MODE !== "online",
    canManageInvites: false,
  },
  siteMeta: {
    siteName: "镜集 · 提示词设定库",
    supportEmail: "support@example.cn",
    icpRecord: "",
    officialSiteUrl: "",
  },
  desktopAuth: null,
  desktopOtpEmail: "",
  desktopOtpStep: "email",
  desktopOtpSending: false,
  desktopOtpVerifying: false,
  desktopOtpCooldownUntil: 0,
  desktopOtpTimerId: null,
  user: null,
  csrf: "",
  rules: null,
  studioConfig: null,
  activeTab: "catalog",
  adminSubtab: "moderation",
  otpEmail: "",
  otpStep: "email",
  otpSending: false,
  otpVerifying: false,
  otpCooldownUntil: 0,
  otpTimerId: null,
  detailImageIndex: 0,
  catalog: {
    category: "",
    theme: "",
    gender: "",
    bodyType: "",
    sizeTier: "",
    style: "",
    ageBand: "",
    ageCustom: false,
    ageMin: 0,
    ageMax: 120,
    model: "",
    modelVersion: "",
    q: "",
    sort: "newest",
    partsFilter: "",
    favorites: false,
    items: [],
    total: 0,
    scrollY: 0,
    offset: 0,
    loadingMore: false,
    facets: {
      categories: {},
      themes: [],
      genders: [],
      ageBands: [],
      bodyTypes: [],
      sizeTiers: [],
      styles: [],
      models: [],
      modelVersions: [],
      modelVersionsByModel: {},
    },
  },
  studio: {
    subjectType: "character",
    layoutId: DEFAULT_CHARACTER_LAYOUT_ID,
    layoutTplPreviewOpen: false,
    zoomingLayoutId: DEFAULT_CHARACTER_LAYOUT_ID,
    themeFilter: "",
    genderFilter: "",
    ageBandFilter: "",
    bodyTypeFilter: "",
    sizeTierFilter: "",
    sceneTypeFilter: "",
    sceneTimeFilter: "",
    propTypeFilter: "",
    propMaterialFilter: "",
    styleFilter: "",
    backdropId: "",
    flavorIds: [],
    customFlavors: [],
    motifId: "",
    paletteId: "",
    emotionId: "",
    emotionGroup: "all",
    emotionsExpanded: false,
    customPalettePrompt: "",
    customBackdropPrompt: "",
    activeRecipeId: "",
    activeRecipeIds: [],
    recipeMultiMode: false,
    recipeComboTruncated: false,
    recipesExpanded: false,
    recipeShowAllThemes: false,
    slots: createInitialSlotState(),
    goal: "",
    drafts: {
      character: null,
      monster: {
        layoutId: DEFAULT_MONSTER_LAYOUT_ID,
        themeFilter: "",
        bodyTypeFilter: "",
        sizeTierFilter: "",
        styleFilter: "",
        backdropId: "",
        customFlavors: [],
        customPalettePrompt: "",
        customBackdropPrompt: "",
        activeRecipeId: "",
        activeRecipeIds: [],
        recipeMultiMode: false,
        recipeComboTruncated: false,
        recipesExpanded: false,
        slots: createInitialMonsterSlotState(),
        goal: "",
      },
      scene: {
        layoutId: DEFAULT_SCENE_LAYOUT_ID,
        themeFilter: "",
        sceneTypeFilter: "",
        sceneTimeFilter: "",
        styleFilter: "",
        backdropId: "",
        customFlavors: [],
        customPalettePrompt: "",
        customBackdropPrompt: "",
        activeRecipeId: "",
        activeRecipeIds: [],
        recipeMultiMode: false,
        recipeComboTruncated: false,
        recipesExpanded: false,
        slots: createInitialSceneSlotState(),
        goal: "",
      },
      prop: {
        layoutId: DEFAULT_PROP_LAYOUT_ID,
        themeFilter: "",
        propTypeFilter: "",
        propMaterialFilter: "",
        styleFilter: "",
        backdropId: "",
        customFlavors: [],
        customPalettePrompt: "",
        customBackdropPrompt: "",
        activeRecipeId: "",
        activeRecipeIds: [],
        recipeMultiMode: false,
        recipeComboTruncated: false,
        recipesExpanded: false,
        slots: createInitialPropSlotState(),
        goal: "",
      },
    },
    aiDraftEnabled: false,
    recipeCrossStyleAi: false,
    aiAutoRecipe: true,
    layoutsExpanded: false,
    aestheticFinetuneExpanded: false,
    slotsExpanded: false,
    step1Collapsed: false,
    step2Collapsed: false,
    step4Collapsed: false,
    finalPrompt: "",
    genCount: 4,
    candidates: [],
    activeCandidateId: null,
    modelKey: "gpt-2",
    aspectRatio: "auto",
    resolution: "1K",
    imageSubmitting: false,
    pendingImageDraft: null,
    agentSubmitting: false,
    aiDrafting: false,
    aiPolishing: false,
    pendingAgentDrafts: {},
    planner: {
      epoch: 0,
      subjectType: "character",
      collectionTitle: "",
      rows: [],
      generating: false,
      replacingIds: new Set(),
      expanding: false,
      expandDone: 0,
      expandTotal: 0,
      expandWave: 0,
      expandWaves: 0,
    },
  },
  tasks: [],
  tasksTotal: 0,
  tasksAllTotal: 0,
  tasksOffset: 0,
  tasksLoadingMore: false,
  tasksHasActive: false,
  tasksExhausted: false,
  studioImageTasks: [],
  taskFilter: "image",
  activeTaskId: null,
  retryingTaskIds: new Set(),
  deletingTaskIds: new Set(),
  exportSelect: {
    catalogActive: false,
    tasksActive: false,
    catalogIds: new Set(),
    taskIds: new Set(),
    exporting: false,
  },
  pendingEntries: [],
  adminGuestPublic: {
    scope: "public",
    category: "",
    q: "",
    items: [],
    total: 0,
    guestPublicCount: 0,
    totalApprovedCount: 0,
    loadingMore: false,
    busy: false,
    selectedIds: new Set(),
  },
  adminLocalEntries: {
    category: "",
    q: "",
    items: [],
    total: 0,
    loadingMore: false,
  },
  adminAiConfig: null,
  adminConfigHealth: null,
  adminUsers: [],
  adminChatModels: [],
  adminChatModelDirty: false,
  adminImagePricesAutoSynced: false,
  adminParts: [],
  adminPartsTotal: 0,
  adminPartsUnfilteredTotal: 0,
  adminPartsSlotCounts: { all: 0 },
  adminExtractedParts: [],
  adminPartsExtracting: false,
  adminPartsSaving: false,
  adminPartsFilterSubject: "",
  adminPartsFilterSlot: "",
  adminPartsSearch: "",
  adminPartsViewMode: "grouped",
  adminPartsCollapsedGroups: new Set(),
  adminPartsClearConfirmKey: "",
  adminPartsDeletingGroupKey: "",
  adminEditingPartId: "",
  adminEditingPartDraft: null,
  adminPartEditSaving: false,
  adminLearnSourceType: "external_prompt",
  adminLearnSourceRef: "",
  adminLearnSourceStyle: "",
  adminLearnSourceTheme: "",
  dynamicRecipes: [],
  dynamicRecipeManagedSlugs: [],
  adminRecipes: [],
  adminRecipesCounts: { pending: 0, published: 0, rejected: 0, archived: 0, all: 0 },
  adminRecipesSubjectCounts: { all: 0, character: 0, monster: 0, scene: 0, prop: 0 },
  adminRecipesSubject: "all",
  adminRecipesStatus: INITIAL_SHELL_MODE === "online" ? "pending" : "published",
  adminRecipesStatusUserTouched: false,
  adminRecipesSearch: "",
  adminRecipeDistilling: false,
  adminRecipeSaving: false,
  adminRecipeDraft: null,
  adminRecipeDraftEngine: "",
  adminRecipeDraftDup: false,
  adminRecipeDraftSimilar: [],
  adminRecipeDraftVisionVerified: false,
  adminRecipeDraftSuitability: null,
  adminRecipeSourceType: "ai_distilled",
  adminRecipeSourceRef: "",
  adminRecipeSourceImageId: "",
  adminRecipeSourceThumbUrl: "",
  adminRecipeSourceTheme: "",
  adminRecipeSourceStyleHint: "",
  adminEditingRecipeId: "",
  adminEditingRecipeSourceType: "manual",
  adminEditingRecipeFlavorIds: [],
  adminRecipePreviewingIds: new Set(),
  adminRecipeBatchPreviewing: false,
  adminRecipePreviewOpts: { gender: "", ageBand: "", subjectNote: "" },
  recipePreviewPollTimer: null,
  activePreviewRecipeId: "",
  activePreviewRecipeObj: null,
  activePreviewImageIndex: 0,
  activePreviewAdminMode: false,
  entryModalMode: "detail",
  activeDetailEntry: null,
  detailLayoutEntryId: null,
  detailSelectedLayoutId: "",
  detailOriginalEmotionId: "",
  detailSelectedEmotionId: "",
  detailOriginalLayoutId: "",
  detailLayoutSubjectType: "character",
  taskModalLayoutJobId: null,
  taskModalSelectedLayoutId: "",
  taskModalOriginalEmotionId: "",
  taskModalSelectedEmotionId: "",
  taskModalOriginalLayoutId: "",
  taskModalLayoutSubjectType: "character",
  entrySubmitFromTask: false,
  entrySubmitAttachedImage: null,
  entrySubmitMetaExtra: null,
  entrySubmitting: false,
  lastVerifyEmail: "",
  adminKeyTest: { yir: null, rh: null },
  adminAnalytics: { days: 7, data: null, loading: false },
  yirBalance: null,
  yirBalanceLoading: false,
  pollTimer: null,
};

function cancelPollingAndInvalidateEpochs() {
  if (state.pollTimer) {
    clearTimeout(state.pollTimer);
    state.pollTimer = null;
  }
  authEpoch.invalidate();
  sessionRefreshEpoch.invalidate();
  tasksEpoch.invalidate();
  studioTasksEpoch.invalidate();
  catalogEpoch.invalidate();
  adminEpoch.invalidate();
  adminGuestPublicEpoch.invalidate();
  adminLocalEntriesEpoch.invalidate();
  adminAnalyticsEpoch.invalidate();
}

// Step 3 candidate tray starts empty until the user clicks Generate or imports a prompt.

function captureAuthContext() {
  const token = authEpoch.current();
  const userId = state.user?.id || null;
  return {
    token,
    userId,
    isStillCurrent: () => authEpoch.isCurrent(token) && (state.user?.id || null) === userId,
  };
}

const rawApi = createApiClient({ getCsrf: () => state.csrf });
async function api(path, options) {
  const authCtx = captureAuthContext();
  try {
    return await rawApi(path, options);
  } catch (err) {
    // Only reset session if the 401 belongs to the CURRENT active authEpoch & user (stale 401s never wipe a new session).
    if (
      err?.status === 401 &&
      authCtx.userId &&
      authCtx.isStillCurrent() &&
      !String(path || "").startsWith("/api/v1/account/login") &&
      !String(path || "").startsWith("/api/v1/account/email-otp/")
    ) {
      if (isDesktopMode()) {
        state.desktopAuth = {
          ...(state.desktopAuth || {}),
          authenticated: false,
          reason: err?.message || i18n.t("desktop.sessionExpired"),
        };
        resetUserSessionState({
          nextUser: null,
          nextCsrf: "",
          closeAuthModal: true,
          reloadData: false,
        });
      } else {
        const authShowingProfile = els.modalAuth.open && !els.authProfileView.hidden;
        resetUserSessionState({
          nextUser: null,
          nextCsrf: "",
          closeAuthModal: authShowingProfile,
          reloadData: true,
        });
      }
    }
    throw err;
  }
}

const $ = (id) => document.getElementById(id);

const els = {
  localSidebar: $("local-sidebar"),
  localSidebarBackdrop: $("local-sidebar-backdrop"),
  btnLocalSidebarOpen: $("btn-local-sidebar-open"),
  btnLocalSidebarClose: $("btn-local-sidebar-close"),
  localSideNav: $("local-side-nav"),
  localAccountWrap: $("local-account-wrap"),
  localAccountPopover: $("local-account-popover"),
  localAccountAvatar: $("local-account-avatar"),
  localPopAvatar: $("local-pop-avatar"),
  localPopName: $("local-pop-name"),
  localThemeCurrent: $("local-theme-current"),
  localLangCurrent: $("local-lang-current"),
  localPopDesktopGroup: $("local-pop-desktop-group"),
  localAuthDot: $("local-auth-dot"),
  btnLocalTheme: $("btn-local-theme"),
  btnLocalLang: $("btn-local-lang"),
  localStatusPill: $("local-status-pill"),
  btnDesktopOfficialSite: $("btn-desktop-official-site"),
  desktopAccountCard: $("desktop-account-card"),
  desktopAccountEmail: $("desktop-account-email"),
  desktopAccountStatus: $("desktop-account-status"),
  btnDesktopRecheck: $("btn-desktop-recheck"),
  btnDesktopLogout: $("btn-desktop-logout"),
  desktopAuthGate: $("desktop-auth-gate"),
  desktopAuthReason: $("desktop-auth-reason"),
  btnDesktopOtpBack: $("btn-desktop-otp-back"),
  desktopAuthSpacer: $("desktop-auth-spacer"),
  btnDesktopGateTheme: $("btn-desktop-gate-theme"),
  btnDesktopGateLang: $("btn-desktop-gate-lang"),
  desktopAuthStepEntry: $("desktop-auth-step-entry"),
  desktopAuthStepOtp: $("form-desktop-otp-verify"),
  formDesktopEmailOtp: $("form-desktop-email-otp"),
  desktopOtpEmail: $("desktop-otp-email"),
  btnDesktopSendOtp: $("btn-desktop-send-otp"),
  desktopGateOfficialLink: $("desktop-gate-official-link"),
  btnDesktopViewRules: $("btn-desktop-view-rules"),
  desktopOtpSentHint: $("desktop-otp-sent-hint"),
  desktopOtpDigitBoxes: Array.from(document.querySelectorAll(".desktop-otp-digit")),
  btnDesktopVerifyOtp: $("btn-desktop-verify-otp"),
  btnDesktopResendOtp: $("btn-desktop-resend-otp"),
  trialStatusBanner: $("trial-status-banner"),
  trialStatusTag: $("trial-status-tag"),
  trialStatusText: $("trial-status-text"),
  onlineGuestBanner: $("online-guest-banner"),
  onlineGuestBannerTag: $("online-guest-banner-tag"),
  onlineGuestBannerText: $("online-guest-banner-text"),
  btnGuestOpenAuth: $("btn-guest-open-auth"),
  btnGuestWatchDemo: $("btn-guest-watch-demo"),
  navTabIntro: $("nav-tab-intro"),
  panelIntro: $("panel-intro"),
  introDemoSection: $("intro-demo-section"),
  introDemoVideo: $("intro-demo-video"),
  introPlayOverlay: $("intro-play-overlay"),
  introChapterBtns: Array.from(document.querySelectorAll("#intro-chapter-list [data-intro-seek]")),
  btnIntroPlayHero: $("btn-intro-play-hero"),
  btnIntroGoCatalog: $("btn-intro-go-catalog"),
  navTabTasks: document.querySelector('.tab-btn[data-tab="tasks"]'),
  navTabAdmin: document.querySelector('.tab-btn[data-tab="admin"]'),
  btnTheme: $("btn-theme"),
  langMenuWrap: $("lang-menu-wrap"),
  btnLang: $("btn-lang"),
  langPopover: $("lang-popover"),
  btnAccount: $("btn-account"),
  userMenuWrap: $("user-menu-wrap"),
  btnUserAvatar: $("btn-user-avatar"),
  userPopover: $("user-popover"),
  accAvatar: $("acc-avatar"),
  userPopAvatar: $("user-pop-avatar"),
  accName: $("acc-name"),
  accSub: $("acc-sub"),
  menuDashboard: $("menu-dashboard"),
  menuDashboardLabel: $("menu-dashboard-label"),
  menuProfile: $("menu-profile"),
  menuLang: $("menu-lang"),
  menuLangCurrent: $("menu-lang-current"),
  menuTheme: $("menu-theme"),
  menuThemeCurrent: $("menu-theme-current"),
  menuLogout: $("menu-logout"),
  footerComplianceLine: $("footer-compliance-line"),
  localYirBalanceBar: $("local-yir-balance-bar"),
  localYirBalanceLabel: $("local-yir-balance-label"),
  localYirBalanceVal: $("local-yir-balance-val"),
  btnLocalYirRefresh: $("btn-local-yir-refresh"),
  guideHeroBadge: $("guide-hero-badge"),
  guideHeroTitle: $("guide-hero-title"),
  guideHeroDesc: $("guide-hero-desc"),
  btnGuideJumpQuick: $("btn-guide-jump-quick"),
  btnGuideJumpModules: $("btn-guide-jump-modules"),
  btnGuideJumpFaq: $("btn-guide-jump-faq"),
  guideQuickTitle: $("guide-quick-title"),
  guideQuickGrid: $("guide-quick-grid"),
  guideModulesTitle: $("guide-modules-title"),
  guideModulesGrid: $("guide-modules-grid"),
  guideFaqTitle: $("guide-faq-title"),
  guideFaqList: $("guide-faq-list"),
  modalInfo: $("modal-info"),
  infoModalTitle: $("info-modal-title"),
  infoModalBody: $("info-modal-body"),
  catalogCountNum: $("catalog-count-num"),
  toastRegion: $("toast-region"),
  // Catalog
  categoryPills: $("category-pills"),
  catalogSearch: $("catalog-search"),
  catalogTheme: $("catalog-theme"),
  catalogSort: $("catalog-sort"),
  catalogPartsFilter: $("catalog-parts-filter"),
  btnFilterFav: $("btn-filter-fav"),
  btnCatalogSelectMode: $("btn-catalog-select-mode"),
  btnTasksSelectMode: $("btn-tasks-select-mode"),
  exportSelectionBar: $("export-selection-bar"),
  exportSelectedCount: $("export-selected-count"),
  btnExportSelectAll: $("btn-export-select-all"),
  btnExportClear: $("btn-export-clear"),
  exportBundleName: $("export-bundle-name"),
  btnExportZip: $("btn-export-zip"),
  btnExportExit: $("btn-export-exit"),
  catalogRoleFilters: $("catalog-role-filters"),
  catalogThemePills: $("catalog-theme-pills"),
  catalogGenderPills: $("catalog-gender-pills"),
  catalogStylePills: $("catalog-style-pills"),
  catalogAgePills: $("catalog-age-pills"),
  catalogCustomAge: $("catalog-custom-age"),
  catalogAgeLo: $("catalog-age-lo"),
  catalogAgeHi: $("catalog-age-hi"),
  catalogAgeOutput: $("catalog-age-output"),
  catalogModelPills: $("catalog-model-pills"),
  catalogVersionRow: $("catalog-version-row"),
  catalogVersionPills: $("catalog-version-pills"),
  catalogMonsterFilters: $("catalog-monster-filters"),
  catalogMonsterThemePills: $("catalog-monster-theme-pills"),
  catalogBodyTypePills: $("catalog-body-type-pills"),
  catalogSizeTierPills: $("catalog-size-tier-pills"),
  catalogMonsterStylePills: $("catalog-monster-style-pills"),
  catalogMonsterModelPills: $("catalog-monster-model-pills"),
  catalogMonsterVersionRow: $("catalog-monster-version-row"),
  catalogMonsterVersionPills: $("catalog-monster-version-pills"),
  catalogMeta: $("catalog-meta"),
  catalogGrid: $("catalog-grid"),
  catalogMoreWrap: $("catalog-more-wrap"),
  btnCatalogLoadMore: $("btn-catalog-load-more"),
  catalogEmpty: $("catalog-empty"),
  // Studio
  studioSubtitle: $("studio-subtitle"),
  studioSubjectTabs: $("studio-subject-tabs"),
  step1Card: $("step1-card"),
  step1Title: $("step1-title"),
  step1Desc: $("step1-desc"),
  step1Body: $("step1-body"),
  step1CollapsedSummary: $("step1-collapsed-summary"),
  btnCollapseStep1: $("btn-collapse-step1"),
  btnToggleAllLayouts: $("btn-toggle-all-layouts"),
  layoutGrid: $("layout-grid"),
  btnToggleLayoutTpl: $("btn-toggle-layout-tpl"),
  layoutTplTitle: $("layout-tpl-title"),
  layoutTplSummary: $("layout-tpl-summary"),
  btnStep1ApplyAll: $("btn-step1-apply-all"),
  btnCopyLayoutTpl: $("btn-copy-layout-tpl"),
  layoutTplFull: $("layout-tpl-full"),
  modalLayoutZoom: $("modal-layout-zoom"),
  layoutZoomTitle: $("layout-zoom-title"),
  btnLayoutZoomPrev: $("btn-layout-zoom-prev"),
  layoutZoomIndex: $("layout-zoom-index"),
  btnLayoutZoomNext: $("btn-layout-zoom-next"),
  layoutZoomImg: $("layout-zoom-img"),
  layoutZoomViews: $("layout-zoom-views"),
  layoutZoomDetail: $("layout-zoom-detail"),
  layoutZoomPrompt: $("layout-zoom-prompt"),
  btnLayoutZoomCopy: $("btn-layout-zoom-copy"),
  btnLayoutZoomSelect: $("btn-layout-zoom-select"),
  step2Card: $("step2-card"),
  step2Title: $("step2-title"),
  step2Desc: $("step2-desc"),
  step2Body: $("step2-body"),
  step2CollapsedSummary: $("step2-collapsed-summary"),
  btnCollapseStep2: $("btn-collapse-step2"),
  mixerCharacterChoices: $("mixer-character-choices"),
  mixerMonsterChoices: $("mixer-monster-choices"),
  mixerSceneChoices: $("mixer-scene-choices"),
  mixerPropChoices: $("mixer-prop-choices"),
  mixerThemePills: $("mixer-theme-pills"),
  mixerGenderPills: $("mixer-gender-pills"),
  mixGenderMixHint: $("mix-gender-mix-hint"),
  mixerAgePills: $("mixer-age-pills"),
  mixerStylePills: $("mixer-style-pills"),
  aestheticWorkbench: $("aesthetic-workbench"),
  aestheticWbTitle: $("aesthetic-wb-title"),
  aestheticActiveBadge: $("aesthetic-active-badge"),
  studioAestheticFinetune: $("studio-aesthetic-finetune"),
  studioFinetuneSummary: $("studio-finetune-summary"),
  btnToggleAestheticFinetune: $("btn-toggle-aesthetic-finetune"),
  studioFinetuneBody: $("studio-finetune-body"),
  step3OutfitCard: $("step3-outfit-card"),
  step3OutfitTitle: $("step3-outfit-title"),
  step3OutfitDesc: $("step3-outfit-desc"),
  step4EmotionCard: $("step4-emotion-card"),
  step4CollapsedSummary: $("step4-collapsed-summary"),
  btnCollapseStep4: $("btn-collapse-step4"),
  studioEmotionRow: $("studio-emotion-row"),
  studioSlotsDrawer: $("studio-slots-drawer"),
  studioSlotsDrawerTitle: $("studio-slots-drawer-title"),
  studioSlotsLockedSummary: $("studio-slots-locked-summary"),
  btnToggleStudioSlots: $("btn-toggle-studio-slots"),
  studioSlotsBody: $("studio-slots-body"),
  step4GenerateCard: $("step4-generate-card"),
  stepGenBadge: $("step-gen-badge"),
  stepOutputBadge: $("step-output-badge"),
  studioGenModeBar: $("studio-gen-mode-bar"),
  btnGenModeFree: $("btn-gen-mode-free"),
  btnGenModeAi: $("btn-gen-mode-ai"),
  studioRecipeCrossStyleLabel: $("studio-recipe-cross-style-label"),
  studioRecipeCrossStyleToggle: $("studio-recipe-cross-style-toggle"),
  studioRecipeMultiLabel: $("studio-recipe-multi-label"),
  studioRecipeMultiToggle: $("studio-recipe-multi-toggle"),
  btnSaveStudioRecipe: $("btn-save-studio-recipe"),
  btnClearAesthetics: $("btn-clear-aesthetics"),
  masterRecipeFilterBar: $("master-recipe-filter-bar"),
  masterRecipeFilterNote: $("master-recipe-filter-note"),
  btnRecipeToggleAllThemes: $("btn-recipe-toggle-all-themes"),
  masterRecipePills: $("master-recipe-pills"),
  studioRecipeComboBar: $("studio-recipe-combo-bar"),
  masterRecipeEmptyHint: $("master-recipe-empty-hint"),
  btnToggleAllRecipes: $("btn-toggle-all-recipes"),
  mixerBackdropPills: $("mixer-backdrop-pills"),
  flavorGroupGenre: $("flavor-group-genre"),
  flavorGroupRender: $("flavor-group-render"),
  flavorGroupCraft: $("flavor-group-craft"),
  customFlavorTags: $("custom-flavor-tags"),
  customFlavorInput: $("custom-flavor-input"),
  btnAddCustomFlavor: $("btn-add-custom-flavor"),
  mixerMotifPills: $("mixer-motif-pills"),
  mixerPalettePills: $("mixer-palette-pills"),
  mixerEmotionModes: $("mixer-emotion-modes"),
  emotionGroupTabs: $("emotion-group-tabs"),
  mixerEmotionCards: $("mixer-emotion-cards"),
  btnToggleAllEmotions: $("btn-toggle-all-emotions"),
  mixerMonsterThemePills: $("mixer-monster-theme-pills"),
  mixerBodyTypePills: $("mixer-body-type-pills"),
  mixerSizeTierPills: $("mixer-size-tier-pills"),
  mixerMonsterStylePills: $("mixer-monster-style-pills"),
  mixerSceneThemePills: $("mixer-scene-theme-pills"),
  mixerSceneTypePills: $("mixer-scene-type-pills"),
  mixerSceneTimePills: $("mixer-scene-time-pills"),
  mixerSceneStylePills: $("mixer-scene-style-pills"),
  mixerPropThemePills: $("mixer-prop-theme-pills"),
  mixerPropTypePills: $("mixer-prop-type-pills"),
  mixerPropMaterialPills: $("mixer-prop-material-pills"),
  mixerPropStylePills: $("mixer-prop-style-pills"),
  mixSlotsCaption: document.querySelector(".mix-slots-wrap .mix-slots-caption"),
  btnMixerRandom: $("btn-mixer-random"),
  btnMixerUnlock: $("btn-mixer-unlock"),
  slotsGrid: $("slots-grid"),
  studioGoal: $("studio-goal"),
  studioGoalPresets: $("studio-goal-presets"),
  btnClearGoal: $("btn-clear-goal"),
  studioAiDraftLabel: $("studio-ai-draft-label"),
  studioAiDraftToggle: $("studio-ai-draft-toggle"),
  studioAiDraftText: $("studio-ai-draft-text"),
  studioAiAutoRecipeRow: $("studio-ai-auto-recipe-row"),
  studioAiAutoRecipeToggle: $("studio-ai-auto-recipe-toggle"),
  studioAiDraftHint: $("studio-ai-draft-hint"),
  studioDraftProgress: $("studio-draft-progress"),
  btnAgentPolish: $("btn-agent-polish"),
  btnCandUndoPolish: $("btn-cand-undo-polish"),
  mixLayoutIndicator: $("mix-layout-indicator"),
  mixGenCount: $("mix-gen-count"),
  btnOpenCollectionPlanner: $("btn-open-collection-planner"),
  btnGenerateCandidates: $("btn-generate-candidates"),
  modalCollectionPlanner: $("modal-collection-planner"),
  plannerContextBadge: $("planner-context-badge"),
  plannerModalBody: $("planner-modal-body"),
  plannerTopic: $("planner-topic"),
  plannerCount: $("planner-count"),
  plannerRatioWrap: $("planner-ratio-wrap"),
  plannerRatio: $("planner-ratio"),
  plannerAvoidExisting: $("planner-avoid-existing"),
  plannerAvoidExistingLabel: $("planner-avoid-existing-label"),
  btnPlannerGenerate: $("btn-planner-generate"),
  plannerSummaryBar: $("planner-summary-bar"),
  plannerCollectionTitle: $("planner-collection-title"),
  plannerRowsMeta: $("planner-rows-meta"),
  btnPlannerAddRow: $("btn-planner-add-row"),
  plannerEmpty: $("planner-empty"),
  plannerRows: $("planner-rows"),
  plannerExpandProgress: $("planner-expand-progress"),
  btnPlannerExpand: $("btn-planner-expand"),
  step3Card: $("step3-card"),
  candidatesSummaryPill: $("candidates-summary-pill"),
  btnApplyLayoutAll: $("btn-apply-layout-all"),
  btnAppendCandidates: $("btn-append-candidates"),
  btnClearCandidates: $("btn-clear-candidates"),
  candidatesGrid: $("candidates-grid"),
  candidatesEmpty: $("candidates-empty"),
  modalCandidate: $("modal-candidate"),
  candModalTitle: $("cand-modal-title"),
  btnCandRename: $("btn-cand-rename"),
  candRenameBox: $("cand-rename-box"),
  candRenameInput: $("cand-rename-input"),
  btnCandRenameSave: $("btn-cand-rename-save"),
  btnCandRenameCancel: $("btn-cand-rename-cancel"),
  candModalBadges: $("cand-modal-badges"),
  candSlotsSection: $("cand-slots-section"),
  candModalSlots: $("cand-modal-slots"),
  candModalNoSlots: $("cand-modal-no-slots"),
  candModalStylePills: $("cand-modal-style-pills"),
  candModalLayoutSelect: $("cand-modal-layout-select"),
  candModalEmotionSelect: $("cand-modal-emotion-select"),
  btnCandSyncLocked: $("btn-cand-sync-locked"),
  btnCandSyncAll: $("btn-cand-sync-all"),
  candModalSelectCb: $("cand-modal-select-cb"),
  candPolishGoal: $("cand-polish-goal"),
  candModalCharcount: $("cand-modal-charcount"),
  candModalLengthWarn: $("cand-modal-length-warn"),
  candModalStyleWarn: $("cand-modal-style-warn"),
  btnRebuildPrompt: $("btn-rebuild-prompt"),
  btnCopyPrompt: $("btn-copy-prompt"),
  finalPrompt: $("final-prompt"),
  btnSelectAllCards: $("btn-select-all-cards"),
  btnClearSelectedCards: $("btn-clear-selected-cards"),
  checkoutHintText: $("checkout-hint-text"),
  studioLengthWarn: $("studio-length-warn"),
  genModel: $("gen-model"),
  genAspect: $("gen-aspect"),
  genResolution: $("gen-resolution"),
  genQuoteText: $("gen-quote-text"),
  btnGenerate: $("btn-generate"),
  studioTasksStrip: $("studio-tasks-strip"),
  studioTasksEmpty: $("studio-tasks-empty"),
  btnRefreshTasksInline: $("btn-refresh-tasks-inline"),
  // Tasks
  taskFilterPills: $("task-filter-pills"),
  btnRefreshTasks: $("btn-refresh-tasks"),
  tasksGrid: $("tasks-grid"),
  tasksMoreWrap: $("tasks-more-wrap"),
  btnTasksLoadMore: $("btn-tasks-load-more"),
  tasksEmpty: $("tasks-empty"),
  // Task modal
  modalTask: $("modal-task"),
  taskModalTitle: $("task-modal-title"),
  btnTaskRename: $("btn-task-rename"),
  taskRenameBox: $("task-rename-box"),
  taskRenameInput: $("task-rename-input"),
  btnTaskRenameSave: $("btn-task-rename-save"),
  btnTaskRenameCancel: $("btn-task-rename-cancel"),
  taskModalStatus: $("task-modal-status"),
  taskModalCatalogStatus: $("task-modal-catalog-status"),
  taskModalLayout: $("task-modal-layout"),
  taskModalStageCol: $("task-modal-stage-col"),
  taskModalImg: $("task-modal-img"),
  taskModalStagePlaceholder: $("task-modal-stage-placeholder"),
  taskModalBadges: $("task-modal-badges"),
  taskModalError: $("task-modal-error"),
  taskModalOutputWrap: $("task-modal-output-wrap"),
  taskModalOutputCharcount: $("task-modal-output-charcount"),
  taskModalOutputText: $("task-modal-output-text"),
  btnTaskCopyOutput: $("btn-task-copy-output"),
  taskModalPromptWrap: $("task-modal-prompt-wrap"),
  taskModalPromptLabel: $("task-modal-prompt-label"),
  taskModalPromptCharcount: $("task-modal-prompt-charcount"),
  taskModalLayoutSelect: $("task-modal-layout-select"),
  taskModalEmotionSelect: $("task-modal-emotion-select"),
  taskModalPromptText: $("task-modal-prompt-text"),
  btnTaskCopyPrompt: $("btn-task-copy-prompt"),
  btnTaskModalCancel: $("btn-task-modal-cancel"),
  btnTaskModalDelete: $("btn-task-modal-delete"),
  btnTaskModalRetry: $("btn-task-modal-retry"),
  taskModalFootMeta: $("task-modal-foot-meta"),
  btnTaskDownload: $("btn-task-download"),
  btnTaskLearn: $("btn-task-learn"),
  btnTaskDistillRecipe: $("btn-task-distill-recipe"),
  btnTaskPublishCatalog: $("btn-task-publish-catalog"),
  btnTaskSendStudio: $("btn-task-send-studio"),
  // Admin
  btnAdminTabModeration: $("btn-admin-tab-moderation"),
  btnAdminTabHealth: $("btn-admin-tab-health"),
  adminGuestPublicCard: $("admin-guest-public-card"),
  adminPendingCard: $("admin-pending-card"),
  adminLocalEntriesCard: $("admin-local-entries-card"),
  adminLocalEntriesCount: $("admin-local-entries-count"),
  btnAdminLocalEntriesRefresh: $("btn-admin-local-entries-refresh"),
  btnAdminLocalCreateEntry: $("btn-admin-local-create-entry"),
  adminLocalEntriesCategory: $("admin-local-entries-category"),
  adminLocalEntriesSearch: $("admin-local-entries-search"),
  adminLocalEntriesList: $("admin-local-entries-list"),
  adminLocalEntriesMoreWrap: $("admin-local-entries-more-wrap"),
  btnAdminLocalEntriesLoadMore: $("btn-admin-local-entries-load-more"),
  adminLocalEntriesEmpty: $("admin-local-entries-empty"),
  adminRecipesDistillDesc: $("admin-recipes-distill-desc"),
  adminRecipesListTitle: $("admin-recipes-list-title"),
  adminHealthTitle: $("admin-health-title"),
  recipeEditStatusLabel: $("recipe-edit-status-label"),
  recipeEditStatusPendingOpt: $("recipe-edit-status-pending-opt"),
  recipeEditStatusPublishedOpt: $("recipe-edit-status-published-opt"),
  recipeEditStatusArchivedOpt: $("recipe-edit-status-archived-opt"),
  recipeEditStatusRejectedOpt: $("recipe-edit-status-rejected-opt"),
  studioStep4Desc: $("studio-step4-desc"),
  adminGpCountBadge: $("admin-gp-count-badge"),
  btnAdminJumpInvites: $("btn-admin-jump-invites"),
  btnAdminGpRefresh: $("btn-admin-gp-refresh"),
  adminGpScopePills: $("admin-gp-scope-pills"),
  adminGpCategory: $("admin-gp-category"),
  adminGpSearch: $("admin-gp-search"),
  adminGpRecentCount: $("admin-gp-recent-count"),
  btnAdminGpRecentOn: $("btn-admin-gp-recent-on"),
  adminGpSelectAll: $("admin-gp-select-all"),
  adminGpSelectedText: $("admin-gp-selected-text"),
  btnAdminGpBatchOn: $("btn-admin-gp-batch-on"),
  btnAdminGpBatchOff: $("btn-admin-gp-batch-off"),
  adminGpList: $("admin-gp-list"),
  adminGpMoreWrap: $("admin-gp-more-wrap"),
  btnAdminGpLoadMore: $("btn-admin-gp-load-more"),
  adminGpEmpty: $("admin-gp-empty"),
  adminPendingList: $("admin-pending-list"),
  adminPendingEmpty: $("admin-pending-empty"),
  btnAdminRefreshPending: $("btn-admin-refresh-pending"),
  btnAdminCreateEntry: $("btn-admin-create-entry"),
  adminLearnSubject: $("admin-learn-subject"),
  adminLearnPrompt: $("admin-learn-prompt"),
  adminLearnAiStatus: $("admin-learn-ai-status"),
  btnAdminLearnGoAi: $("btn-admin-learn-go-ai"),
  btnAdminExtractParts: $("btn-admin-extract-parts"),
  btnAdminMergeParts: $("btn-admin-merge-parts"),
  btnAdminSaveParts: $("btn-admin-save-parts"),
  adminLearnExtracted: $("admin-learn-extracted"),
  adminLearnedPartsCount: $("admin-learned-parts-count"),
  adminPartsViewToggle: $("admin-parts-view-toggle"),
  adminPartsFilterSubject: $("admin-parts-filter-subject"),
  adminPartsSlotPills: $("admin-parts-slot-pills"),
  adminPartsSearch: $("admin-parts-search"),
  btnAdminRefreshParts: $("btn-admin-refresh-parts"),
  adminLearnedPartsList: $("admin-learned-parts-list"),
  adminLearnedPartsEmpty: $("admin-learned-parts-empty"),
  adminTabRecipesBadge: $("admin-tab-recipes-badge"),
  adminRecipeDistillSubject: $("admin-recipe-distill-subject"),
  adminRecipeDistillStyle: $("admin-recipe-distill-style"),
  adminRecipeDistillInput: $("admin-recipe-distill-input"),
  adminRecipeSourceImgBar: $("admin-recipe-source-img-bar"),
  adminRecipeSourceThumb: $("admin-recipe-source-thumb"),
  adminRecipeVisionToggle: $("admin-recipe-vision-toggle"),
  btnAdminRecipeClearSourceImg: $("btn-admin-recipe-clear-source-img"),
  adminRecipeAiStatus: $("admin-recipe-ai-status"),
  btnAdminRecipeGoAi: $("btn-admin-recipe-go-ai"),
  btnAdminNewRecipe: $("btn-admin-new-recipe"),
  btnAdminDistillRecipe: $("btn-admin-distill-recipe"),
  adminRecipeDistillHint: $("admin-recipe-distill-hint"),
  adminRecipeDraftBox: $("admin-recipe-draft-box"),
  adminRecipesTotalBadge: $("admin-recipes-total-badge"),
  adminRecipesSubjectPills: $("admin-recipes-subject-pills"),
  adminRecipesStatusPills: $("admin-recipes-status-pills"),
  adminRecipesSearch: $("admin-recipes-search"),
  btnAdminRecipesPreviewBatch: $("btn-admin-recipes-preview-batch"),
  btnAdminRecipesApproveAll: $("btn-admin-recipes-approve-all"),
  btnAdminRefreshRecipes: $("btn-admin-refresh-recipes"),
  adminRecipePreviewOptsBar: $("admin-recipe-preview-opts"),
  adminRecipePreviewGender: $("admin-recipe-preview-gender"),
  adminRecipePreviewAge: $("admin-recipe-preview-age"),
  adminRecipePreviewSubject: $("admin-recipe-preview-subject"),
  adminRecipesList: $("admin-recipes-list"),
  adminRecipesEmpty: $("admin-recipes-empty"),
  modalRecipePreview: $("modal-recipe-preview"),
  recipePreviewModalTitle: $("recipe-preview-modal-title"),
  recipePreviewModalMeta: $("recipe-preview-modal-meta"),
  recipePreviewModalImg: $("recipe-preview-modal-img"),
  recipePreviewModalThumbs: $("recipe-preview-modal-thumbs"),
  recipePreviewModalFormula: $("recipe-preview-modal-formula"),
  recipePreviewModalSwatches: $("recipe-preview-modal-swatches"),
  recipePreviewModalOpts: $("recipe-preview-modal-opts"),
  recipePreviewModalGender: $("recipe-preview-modal-gender"),
  recipePreviewModalAge: $("recipe-preview-modal-age"),
  recipePreviewModalSubject: $("recipe-preview-modal-subject"),
  btnRecipePreviewSetCover: $("btn-recipe-preview-set-cover"),
  btnRecipePreviewRemoveImg: $("btn-recipe-preview-remove-img"),
  btnRecipePreviewTry: $("btn-recipe-preview-try"),
  btnRecipePreviewGenMore: $("btn-recipe-preview-gen-more"),
  btnRecipePreviewApprove: $("btn-recipe-preview-approve"),
  modalRecipeEdit: $("modal-recipe-edit"),
  recipeEditModalTitle: $("recipe-edit-modal-title"),
  recipeEditHeadBadge: $("recipe-edit-head-badge"),
  formRecipeEdit: $("form-recipe-edit"),
  recipeEditSubject: $("recipe-edit-subject"),
  recipeEditMonsterRow: $("recipe-edit-monster-row"),
  recipeEditBodyType: $("recipe-edit-body-type"),
  recipeEditSizeTier: $("recipe-edit-size-tier"),
  recipeEditLabelZh: $("recipe-edit-label-zh"),
  recipeEditLabelEn: $("recipe-edit-label-en"),
  recipeEditBadgeZh: $("recipe-edit-badge-zh"),
  recipeEditTheme: $("recipe-edit-theme"),
  recipeEditStyle: $("recipe-edit-style"),
  recipeEditLayout: $("recipe-edit-layout"),
  recipeEditBackdrop: $("recipe-edit-backdrop"),
  recipeEditStatus: $("recipe-edit-status"),
  recipeEditStatusBox: $("recipe-edit-status-box"),
  recipeEditPreviewThumb: $("recipe-edit-preview-thumb"),
  recipeEditGateBadge: $("recipe-edit-gate-badge"),
  recipeEditGateDesc: $("recipe-edit-gate-desc"),
  recipeEditContrast: $("recipe-edit-contrast"),
  recipeEditCustomFlavors: $("recipe-edit-custom-flavors"),
  recipeEditSwatches: $("recipe-edit-swatches"),
  recipeEditSwatchesPreview: $("recipe-edit-swatches-preview"),
  recipeEditSort: $("recipe-edit-sort"),
  recipeEditPalettePrompt: $("recipe-edit-palette-prompt"),
  recipeEditBackdropPrompt: $("recipe-edit-backdrop-prompt"),
  recipeEditFootHint: $("recipe-edit-foot-hint"),
  btnRecipeEditSubmit: $("btn-recipe-edit-submit"),
  btnRecipeEditSaveGo: $("btn-recipe-edit-save-go"),
  adminRhKeyStatus: $("admin-rh-key-status"),
  adminRhKey: $("admin-rh-key"),
  adminRhTestResult: $("admin-rh-test-result"),
  btnAdminTestRh: $("btn-admin-test-rh"),
  btnAdminClearRh: $("btn-admin-clear-rh"),
  adminYirKeyStatus: $("admin-yir-key-status"),
  adminYirKey: $("admin-yir-key"),
  adminYirTestResult: $("admin-yir-test-result"),
  btnAdminTestYir: $("btn-admin-test-yir"),
  btnAdminClearYir: $("btn-admin-clear-yir"),
  adminYirStrategy: $("admin-yir-strategy"),
  adminYirMaxCost: $("admin-yir-max-cost"),
  adminChatModel: $("admin-chat-model"),
  adminChatModelMeta: $("admin-chat-model-meta"),
  btnAdminFetchLlms: $("btn-admin-fetch-llms"),
  btnAdminFetchImagePrices: $("btn-admin-fetch-image-prices"),
  adminAiPresetsRows: $("admin-ai-presets-rows"),
  btnAdminSaveAi: $("btn-admin-save-ai"),
  btnAdminTabInvites: $("btn-admin-tab-invites"),
  adminViewInvites: $("admin-view-invites"),
  btnAdminRefreshInvites: $("btn-admin-refresh-invites"),
  adminUsersList: $("admin-users-list"),
  btnAdminTabAnalytics: $("btn-admin-tab-analytics"),
  adminViewAnalytics: $("admin-view-analytics"),
  adminAnalyticsRangePills: $("admin-analytics-range-pills"),
  btnAdminRefreshAnalytics: $("btn-admin-refresh-analytics"),
  adminAnalyticsKpis: $("admin-analytics-kpis"),
  adminAnalyticsRangeLabel: $("admin-analytics-range-label"),
  adminAnalyticsTrend: $("admin-analytics-trend"),
  adminAnalyticsSources: $("admin-analytics-sources"),
  adminAnalyticsSourcesEmpty: $("admin-analytics-sources-empty"),
  adminAnalyticsPromoLinks: $("admin-analytics-promo-links"),
  adminAnalyticsTopEntries: $("admin-analytics-top-entries"),
  adminAnalyticsTopEmpty: $("admin-analytics-top-empty"),
  adminHealthMeta: $("admin-health-meta"),
  adminHealthSummary: $("admin-health-summary"),
  adminHealthList: $("admin-health-list"),
  btnAdminRefreshHealth: $("btn-admin-refresh-health"),
  // Modals
  modalAuth: $("modal-auth"),
  authProfileHead: $("auth-profile-head"),
  authModalTitle: $("auth-modal-title"),
  authGuestViews: $("auth-guest-views"),
  btnOtpBack: $("btn-otp-back"),
  authTopSpacer: $("auth-top-spacer"),
  authStepEntry: $("auth-step-entry"),
  authStepOtp: $("form-otp-verify"),
  formEmailOtp: $("form-email-otp"),
  otpEmail: $("otp-email"),
  btnSendOtp: $("btn-send-otp"),
  otpSentHint: $("otp-sent-hint"),
  otpDigitGrid: $("otp-digit-grid"),
  otpDigitBoxes: Array.from(document.querySelectorAll(".otp-digit-box")),
  btnVerifyOtp: $("btn-verify-otp"),
  btnResendOtp: $("btn-resend-otp"),
  btnQuickViewRules: $("btn-quick-view-rules"),
  authProfileView: $("auth-profile-view"),
  modalRules: $("modal-rules"),
  rulesModalTitle: $("rules-modal-title"),
  rulesModalVersion: $("rules-modal-version"),
  rulesModalSections: $("rules-modal-sections"),
  btnRulesAgree: $("btn-rules-agree"),
  profileSummary: $("profile-summary"),
  formProfile: $("form-profile"),
  profileNickname: $("profile-nickname"),
  btnLogout: $("btn-logout"),
  studioCheckoutControls: document.querySelector("#step3-card .gen-controls"),
  studioStep4Card: document.querySelector("#studio-tasks-strip")?.closest(".panel-card"),
  // Entry modal
  modalEntry: $("modal-entry"),
  entryModalTitle: $("entry-modal-title"),
  btnEntryRename: $("btn-entry-rename"),
  entryRenameBox: $("entry-rename-box"),
  entryRenameInput: $("entry-rename-input"),
  btnEntryRenameSave: $("btn-entry-rename-save"),
  btnEntryRenameCancel: $("btn-entry-rename-cancel"),
  entryDetailView: $("entry-detail-view"),
  detailMainImg: $("detail-main-img"),
  detailNoImg: $("detail-no-img"),
  detailStageBar: $("detail-stage-bar"),
  detailImgCaption: $("detail-img-caption"),
  entryDetailImages: $("entry-detail-images"),
  entryDetailBadges: $("entry-detail-badges"),
  entryDetailCharcount: $("entry-detail-charcount"),
  entryDetailLayoutSelect: $("entry-detail-layout-select"),
  entryDetailEmotionSelect: $("entry-detail-emotion-select"),
  entryDetailBody: $("entry-detail-body"),
  entryDetailFoot: $("entry-detail-foot"),
  entrySubmitFoot: $("entry-submit-foot"),
  entrySubmitHeadBadge: $("entry-submit-head-badge"),
  entrySubmitFootHint: $("entry-submit-foot-hint"),
  btnEntrySubmitConfirm: $("btn-entry-submit-confirm"),
  btnDetailLike: $("btn-detail-like"),
  btnDetailFav: $("btn-detail-fav"),
  btnDetailGuestPublic: $("btn-detail-guest-public"),
  btnDetailDelete: $("btn-detail-delete"),
  btnDetailCopyInline: $("btn-detail-copy-inline"),
  btnDetailLearn: $("btn-detail-learn"),
  btnDetailDistillRecipe: $("btn-detail-distill-recipe"),
  btnDetailCopy: $("btn-detail-copy"),
  btnDetailStudio: $("btn-detail-studio"),
  formEntrySubmit: $("form-entry-submit"),
  entrySubmitNotice: $("entry-submit-notice"),
  entryCategory: $("entry-category"),
  entryTheme: $("entry-theme"),
  entryCharacterMetaRow: $("entry-character-meta-row"),
  entryGender: $("entry-gender"),
  entryAgeBand: $("entry-age-band"),
  entryAge: $("entry-age"),
  entryMonsterMetaRow: $("entry-monster-meta-row"),
  entryBodyType: $("entry-body-type"),
  entrySizeTier: $("entry-size-tier"),
  entryStyle: $("entry-style"),
  entryModel: $("entry-model"),
  entryModelVersion: $("entry-model-version"),
  entryTitle: $("entry-title"),
  entryBody: $("entry-body"),
  entryBodyCharcount: $("entry-body-charcount"),
  entryAdminControls: $("entry-admin-controls"),
  entryMediaStatusPill: $("entry-media-status-pill"),
  entryAttachedImageWrap: $("entry-attached-image-wrap"),
  entryAttachedImageThumb: $("entry-attached-image-thumb"),
  entryAttachedImageTitle: $("entry-attached-image-title"),
  entryAttachedImageMeta: $("entry-attached-image-meta"),
  btnEntryRemoveAttachedImg: $("btn-entry-remove-attached-img"),
  entryUploadEmpty: $("entry-upload-empty"),
  entryFileTriggerLabel: $("entry-file-trigger-label"),
  entryLocalFileChip: $("entry-local-file-chip"),
  entryLocalFileName: $("entry-local-file-name"),
  btnEntryClearLocalFile: $("btn-entry-clear-local-file"),
  entryImageFile: $("entry-image-file"),
  entryGuestPublicWrap: $("entry-guest-public-wrap"),
  entryGuestPublic: $("entry-guest-public"),
  modalImageViewer: $("modal-image-viewer"),
};

const imageViewer = createImageViewer({
  dialog: els.modalImageViewer,
  translate: (key, vars) => i18n.t(key, vars),
});

function openTaskModalFullscreenViewer(trigger = els.taskModalImg) {
  const job = findTaskById(state.activeTaskId);
  const imgData = job?.output?.image;
  const url = imgData?.url || imgData?.thumbUrl || els.taskModalImg?.getAttribute("src") || "";
  if (!url) return;
  const title = els.taskModalTitle?.textContent?.trim() || els.taskModalImg?.alt || "";
  imageViewer.open({
    images: [{ url, title }],
    startIndex: 0,
    trigger,
  });
}

function openDetailModalFullscreenViewer(trigger = els.detailMainImg) {
  const entry = state.activeDetailEntry;
  const entryImages = Array.isArray(entry?.images) ? entry.images : [];
  const title = entry?.title || els.entryModalTitle?.textContent?.trim() || "";
  const images = entryImages.length
    ? entryImages
        .map((im) => ({ url: im?.url || im?.thumbUrl || "", title }))
        .filter((im) => Boolean(im.url))
    : (() => {
        const fallback = els.detailMainImg?.getAttribute("src") || "";
        return fallback ? [{ url: fallback, title }] : [];
      })();
  if (!images.length) return;
  const entryId = entry?.id || "";
  imageViewer.open({
    images,
    startIndex: state.detailImageIndex || 0,
    trigger,
    onChange: (nextIdx) => {
      if (entryId && els.modalEntry?.open && state.activeDetailEntry?.id === entryId) {
        renderDetailPreviewImage(state.activeDetailEntry, nextIdx);
      }
    },
  });
}

function openRecipePreviewFullscreenViewer(trigger = els.recipePreviewModalImg) {
  const latest = state.activePreviewRecipeObj;
  const loc = i18n.getLocale();
  const prefix = latest?.code ? `${latest.code} · ` : "";
  const title = latest
    ? `${prefix}${loc === "zh" ? latest.labelZh : latest.labelEn || latest.labelZh}`
    : els.recipePreviewModalTitle?.textContent?.trim() || "";
  const gallery =
    Array.isArray(latest?.previewImages) && latest.previewImages.length
      ? latest.previewImages
      : latest?.previewOriginalUrl || latest?.previewThumbUrl
        ? [{ originalUrl: latest.previewOriginalUrl || latest.previewThumbUrl, thumbUrl: latest.previewThumbUrl }]
        : [];
  const images = gallery.length
    ? gallery
        .map((g) => ({ url: g.originalUrl || g.thumbUrl || "", title }))
        .filter((g) => Boolean(g.url))
    : (() => {
        const fallback = els.recipePreviewModalImg?.getAttribute("src") || "";
        return fallback ? [{ url: fallback, title }] : [];
      })();
  if (!images.length) return;
  imageViewer.open({
    images,
    startIndex: state.activePreviewImageIndex || 0,
    trigger,
    onChange: (nextIdx) => {
      if (els.modalRecipePreview?.open) {
        state.activePreviewImageIndex = nextIdx;
        syncRecipePreviewModal();
      }
    },
  });
}

function openLayoutZoomFullscreenViewer(trigger = els.layoutZoomImg) {
  const list = getLayoutsForSubject(state.studio.subjectType);
  if (!list.length) return;
  const loc = i18n.getLocale();
  const images = list
    .filter((item) => Boolean(item?.image))
    .map((item) => {
      const en = getLayoutEnInfo(item.id);
      const label = loc === "zh" ? item.label : en?.label || item.label;
      return {
        id: item.id,
        url: `./assets/${item.image}`,
        title: `${item.order} · ${label}`,
      };
    });
  if (!images.length) return;
  const startIndex = Math.max(
    0,
    images.findIndex((item) => item.id === state.studio.zoomingLayoutId)
  );
  imageViewer.open({
    images,
    startIndex,
    trigger,
    onChange: (nextIdx) => {
      const next = images[nextIdx];
      if (next?.id && els.modalLayoutZoom?.open) {
        state.studio.zoomingLayoutId = next.id;
        syncLayoutZoomModal();
      }
    },
  });
}

function createInlineTitleRenamer({
  titleEl,
  btnEl,
  boxEl,
  inputEl,
  saveBtn,
  cancelBtn,
  canOpen = () => true,
  getCurrentTitle,
  onSave,
}) {
  let open = false;
  let saving = false;
  let composing = false;

  function close() {
    open = false;
    saving = false;
    if (boxEl) boxEl.hidden = true;
    if (titleEl) titleEl.hidden = false;
    if (btnEl) btnEl.hidden = !canOpen();
    if (saveBtn) saveBtn.disabled = false;
  }

  function start() {
    if (!canOpen() || !boxEl || !inputEl) return;
    open = true;
    if (titleEl) titleEl.hidden = true;
    if (btnEl) btnEl.hidden = true;
    boxEl.hidden = false;
    inputEl.placeholder = i18n.t("detail.renamePlaceholder");
    inputEl.value = String(getCurrentTitle() || "").trim();
    inputEl.focus();
    inputEl.select();
  }

  async function commit() {
    if (!open || saving) return;
    const nextTitle = String(inputEl?.value || "").trim();
    if (!nextTitle) {
      inputEl?.focus();
      return;
    }
    saving = true;
    if (saveBtn) saveBtn.disabled = true;
    try {
      await onSave(nextTitle);
      close();
    } catch (err) {
      saving = false;
      if (saveBtn) saveBtn.disabled = false;
      showToast(err?.message || String(err), true);
    }
  }

  btnEl?.addEventListener("click", () => start());
  cancelBtn?.addEventListener("click", () => close());
  saveBtn?.addEventListener("click", () => commit());
  inputEl?.addEventListener("compositionstart", () => {
    composing = true;
  });
  inputEl?.addEventListener("compositionend", () => {
    composing = false;
  });
  inputEl?.addEventListener("keydown", (e) => {
    if (composing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  });

  return {
    open: start,
    close,
    isOpen: () => open,
  };
}

const entryTitleRenamer = createInlineTitleRenamer({
  titleEl: els.entryModalTitle,
  btnEl: els.btnEntryRename,
  boxEl: els.entryRenameBox,
  inputEl: els.entryRenameInput,
  saveBtn: els.btnEntryRenameSave,
  cancelBtn: els.btnEntryRenameCancel,
  canOpen: () =>
    state.entryModalMode === "detail" &&
    isAdmin() &&
    Boolean(state.activeDetailEntry?.id) &&
    !state.activeDetailEntry?.redacted,
  getCurrentTitle: () => state.activeDetailEntry?.title || "",
  onSave: async (nextTitle) => {
    const entry = state.activeDetailEntry;
    if (!entry?.id) return;
    const authCtx = captureAuthContext();
    const updated = await api(`/api/v1/prompts/admin/entries/${encodeURIComponent(entry.id)}`, {
      method: "PATCH",
      body: { title: nextTitle },
    });
    if (!authCtx.isStillCurrent()) return;
    const finalTitle = updated?.title || nextTitle;
    entry.title = finalTitle;
    const cached = state.catalog.items.find((x) => x.id === entry.id);
    if (cached) cached.title = finalTitle;
    const cachedLe = state.adminLocalEntries.items.find((x) => x.id === entry.id);
    if (cachedLe) {
      cachedLe.title = finalTitle;
      syncAdminLocalEntriesView();
    }
    const cachedGp = state.adminGuestPublic.items.find((x) => x.id === entry.id);
    if (cachedGp) {
      cachedGp.title = finalTitle;
      syncAdminGuestPublicView();
    }
    els.entryModalTitle.textContent = finalTitle;
    syncCatalogGrid();
    showToast(i18n.t("detail.renamedToast"));
  },
});

const taskTitleRenamer = createInlineTitleRenamer({
  titleEl: els.taskModalTitle,
  btnEl: els.btnTaskRename,
  boxEl: els.taskRenameBox,
  inputEl: els.taskRenameInput,
  saveBtn: els.btnTaskRenameSave,
  cancelBtn: els.btnTaskRenameCancel,
  canOpen: () => canGenerate() && Boolean(state.activeTaskId),
  getCurrentTitle: () => {
    const job = findTaskById(state.activeTaskId);
    if (!job) return "";
    return extractTaskCardMeta(job).title || job.params?.title || "";
  },
  onSave: async (nextTitle) => {
    const job = findTaskById(state.activeTaskId);
    if (!job?.id) return;
    const authCtx = captureAuthContext();
    const updated = await api(`/api/v1/prompts/tasks/${encodeURIComponent(job.id)}`, {
      method: "PATCH",
      body: { title: nextTitle },
    });
    if (!authCtx.isStillCurrent()) return;
    if (updated) {
      upsertLocalTask(updated);
    } else if (job.params) {
      job.params.title = nextTitle;
    }
    syncTaskModal();
    syncTasksViews();
    showToast(i18n.t("detail.renamedToast"));
  },
});

const candTitleRenamer = createInlineTitleRenamer({
  titleEl: els.candModalTitle,
  btnEl: els.btnCandRename,
  boxEl: els.candRenameBox,
  inputEl: els.candRenameInput,
  saveBtn: els.btnCandRenameSave,
  cancelBtn: els.btnCandRenameCancel,
  canOpen: () => Boolean(getActiveCandidate()),
  getCurrentTitle: () => {
    const active = getActiveCandidate();
    return active?.customTitle || active?.headline || "";
  },
  onSave: async (nextTitle) => {
    const active = getActiveCandidate();
    if (!active) return;
    const clean = nextTitle.slice(0, 120);
    active.customTitle = clean;
    active.headline = clean;
    syncCandidateModal();
    syncCandidates();
    showToast(i18n.t("detail.renamedToast"));
  },
});

function isDesktopMode() {
  return state.appMode === "desktop";
}

function isLocalMode() {
  return state.appMode !== "online";
}

function isAdmin() {
  if (state.appMode === "local") return true;
  if (state.appMode === "desktop") return Boolean(state.user);
  return Boolean(state.user && (state.user.role === "admin" || state.user.role === "super_admin"));
}

function canGenerate() {
  if (state.appMode === "local") return true;
  if (state.appMode === "desktop") return Boolean(state.user);
  return Boolean(state.capabilities?.canGenerate) || isAdmin();
}

function isTrialUser() {
  return state.appMode === "online" && Boolean(state.capabilities?.isTrial || state.user?.role === "trial");
}

function getTrialQuota() {
  if (!isTrialUser()) return null;
  return state.user?.trialQuota || state.studioConfig?.trialQuota || null;
}

function applyTrialQuotaPatch(nextQuota) {
  if (!nextQuota || typeof nextQuota !== "object") return;
  if (state.user && state.user.role === "trial") {
    state.user = { ...state.user, trialQuota: nextQuota };
  }
  if (state.studioConfig) {
    state.studioConfig = { ...state.studioConfig, trialQuota: nextQuota };
  }
  syncTrialStatusBanner();
  syncStudioResolutionSelect();
  syncStudioQuoteAndAgentButtons();
}

function syncTrialStatusBanner() {
  if (!els.trialStatusBanner) return;
  const trial = isTrialUser();
  els.trialStatusBanner.hidden = !trial;
  if (!trial) return;
  const q = getTrialQuota();
  const now = Date.now();
  const expiresAt = Number(q?.expiresAt || state.user?.expiresAt || 0);
  const expired = Boolean(q?.expired || (expiresAt > 0 && expiresAt <= now));
  const hoursLeft = expiresAt > now ? Math.max(1, Math.ceil((expiresAt - now) / (60 * 60 * 1000))) : 0;
  const imgLim = Number(q?.imageLimit ?? 10);
  const imgRem = Number(q?.imagesRemaining ?? Math.max(0, imgLim - Number(q?.imagesUsed ?? 0)));
  const aiLim = Number(q?.aiLimit ?? 20);
  const aiRem = Number(q?.aiRemaining ?? Math.max(0, aiLim - Number(q?.aiUsed ?? 0)));
  els.trialStatusBanner.classList.toggle("is-expired", expired);
  els.trialStatusBanner.classList.toggle("is-low", !expired && (imgRem <= 2 || hoursLeft <= 6));
  if (els.trialStatusTag) {
    els.trialStatusTag.textContent = i18n.t("trial.tag");
  }
  if (els.trialStatusText) {
    els.trialStatusText.textContent = expired
      ? i18n.t("trial.bannerExpired")
      : i18n.t("trial.bannerText", {
          hours: hoursLeft,
          imgRem,
          imgLim,
          aiRem,
          aiLim,
        });
  }
}

function closeLocalSidebarDrawer() {
  els.localSidebar?.classList.remove("is-open");
  if (els.localSidebarBackdrop) els.localSidebarBackdrop.hidden = true;
}

function openLocalSidebarDrawer() {
  els.localSidebar?.classList.add("is-open");
  if (els.localSidebarBackdrop) els.localSidebarBackdrop.hidden = false;
}

function syncFavFilterButton() {
  if (!els.btnFilterFav) return;
  const favCount = Number(state.catalog.facets?.favoritesCount || 0);
  const active = Boolean(state.catalog.favorites);
  const baseLabel = i18n.t("catalog.favorites");
  const countSuffix = favCount > 0 ? ` (${favCount})` : "";
  els.btnFilterFav.textContent = `${active ? "★ " : ""}${baseLabel}${countSuffix}`;
  els.btnFilterFav.className = active ? "btn btn-secondary btn-sm" : "btn btn-ghost btn-sm";
  els.btnFilterFav.setAttribute("aria-pressed", String(active));
}

function syncLocalSidebarActive() {
  syncFavFilterButton();
  if (!els.localSideNav) return;
  const counts = state.catalog.facets?.categories || {};
  const totalApproved = Object.values(counts).reduce((sum, n) => sum + Number(n || 0), 0);
  const isCatalog = state.activeTab === "catalog";

  for (const btn of els.localSideNav.querySelectorAll("[data-local-cat]")) {
    const cat = btn.dataset.localCat || "";
    const active = isCatalog && state.catalog.category === cat;
    btn.classList.toggle("active", active);
    const cnt = cat ? Number(counts[cat] || 0) : totalApproved;
    let badge = btn.querySelector(".local-nav-count");
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "local-nav-count";
      btn.appendChild(badge);
    }
    badge.textContent = cnt > 0 ? String(cnt) : "";
    badge.hidden = cnt <= 0;
  }
  for (const btn of els.localSideNav.querySelectorAll("[data-local-tab]")) {
    btn.classList.toggle("active", state.activeTab === btn.dataset.localTab);
  }
  for (const btn of els.localSideNav.querySelectorAll("[data-local-admin]")) {
    btn.classList.toggle("active", state.activeTab === "admin" && state.adminSubtab === btn.dataset.localAdmin);
  }
}

function setAdminSubtab(subtab) {
  const valid = new Set(["moderation", "parts", "recipes", "ai-config", "invites", "analytics", "health"]);
  let next = valid.has(subtab) ? subtab : "moderation";
  if ((next === "invites" || next === "analytics") && isLocalMode()) next = "ai-config";
  state.adminSubtab = next;
  for (const b of document.querySelectorAll("[data-admin-tab]")) {
    b.className = b.dataset.adminTab === state.adminSubtab ? "pill-btn active" : "pill-btn";
  }
  const viewMap = {
    moderation: $("admin-view-moderation"),
    parts: $("admin-view-parts"),
    recipes: $("admin-view-recipes"),
    "ai-config": $("admin-view-ai-config"),
    invites: $("admin-view-invites"),
    analytics: $("admin-view-analytics"),
    health: $("admin-view-health"),
  };
  for (const [k, el] of Object.entries(viewMap)) {
    if (el) el.hidden = state.adminSubtab !== k;
  }
  if (isAdmin()) {
    if (state.adminSubtab === "moderation") {
      if (isLocalMode()) loadAdminLocalEntries();
      else loadAdminGuestPublic();
    }
    if (state.adminSubtab === "parts") loadAdminParts();
    if (state.adminSubtab === "recipes") loadAdminRecipes();
    if (state.adminSubtab === "invites" && !isLocalMode()) loadAdminUsers();
    if (state.adminSubtab === "analytics" && !isLocalMode()) loadAdminAnalytics();
    if (state.adminSubtab === "health") loadAdminConfigHealth();
  }
  syncLocalSidebarActive();
}

function closeLocalAccountPopover() {
  if (els.localAccountPopover) els.localAccountPopover.hidden = true;
  if (els.desktopAccountCard) els.desktopAccountCard.setAttribute("aria-expanded", "false");
}

function toggleLocalAccountPopover() {
  if (!els.localAccountPopover) return;
  const willOpen = els.localAccountPopover.hidden;
  els.localAccountPopover.hidden = !willOpen;
  if (els.desktopAccountCard) els.desktopAccountCard.setAttribute("aria-expanded", String(willOpen));
}

function syncDesktopAuthUi() {
  const desktop = isDesktopMode();
  document.documentElement.dataset.desktop = desktop ? "1" : "0";
  const officialUrl = String(state.siteMeta?.officialSiteUrl || state.desktopAuth?.officialSiteUrl || "").trim();

  if (els.btnDesktopOfficialSite) {
    els.btnDesktopOfficialSite.hidden = !desktop || !officialUrl;
    if (officialUrl) els.btnDesktopOfficialSite.href = officialUrl;
  }
  if (els.desktopGateOfficialLink) {
    els.desktopGateOfficialLink.hidden = !officialUrl;
    if (officialUrl) els.desktopGateOfficialLink.href = officialUrl;
  }
  if (els.localStatusPill) {
    els.localStatusPill.textContent = i18n.t(desktop ? "desktop.statusPill" : "local.statusPill");
  }
  if (els.localPopDesktopGroup) {
    els.localPopDesktopGroup.hidden = !(desktop && Boolean(state.user));
  }
  if (els.desktopAccountCard) {
    const showCard = !desktop || Boolean(state.user);
    els.desktopAccountCard.hidden = !showCard;
    if (!showCard) closeLocalAccountPopover();
    if (desktop && state.user) {
      const displayName = state.user.email || state.user.username || "";
      const initials = getAvatarInitials(state.user.username || displayName || "U");
      if (els.localAccountAvatar) els.localAccountAvatar.textContent = initials;
      if (els.localPopAvatar) els.localPopAvatar.textContent = initials;
      if (els.localPopName) els.localPopName.textContent = displayName;
      if (els.desktopAccountEmail) {
        els.desktopAccountEmail.textContent = displayName;
        els.desktopAccountEmail.title = state.user.email || "";
      }
      if (els.desktopAccountStatus) {
        const isOffline = Boolean(state.desktopAuth?.offline);
        const hours = Math.max(1, Math.ceil(Number(state.desktopAuth?.graceRemainingMs || 0) / (60 * 60 * 1000)));
        els.desktopAccountStatus.textContent = isOffline
          ? i18n.t("desktop.statusOffline", { hours })
          : i18n.t("desktop.statusOnline");
        els.desktopAccountStatus.classList.toggle("is-offline", isOffline);
        if (els.localAuthDot) els.localAuthDot.classList.toggle("is-offline", isOffline);
      }
    } else if (!desktop) {
      const localLabel = i18n.t("local.modeLabel");
      const localSub = i18n.t("local.modeSub");
      const badgeChar = i18n.getLocale().startsWith("zh") ? "镜" : "J";
      if (els.localAccountAvatar) els.localAccountAvatar.textContent = badgeChar;
      if (els.localPopAvatar) els.localPopAvatar.textContent = badgeChar;
      if (els.localPopName) els.localPopName.textContent = localLabel;
      if (els.desktopAccountEmail) {
        els.desktopAccountEmail.textContent = localLabel;
        els.desktopAccountEmail.title = localLabel;
      }
      if (els.desktopAccountStatus) {
        els.desktopAccountStatus.textContent = localSub;
        els.desktopAccountStatus.classList.remove("is-offline");
      }
      if (els.localAuthDot) els.localAuthDot.classList.remove("is-offline");
    }
  }
  if (els.desktopAuthGate) {
    const showGate = desktop && !state.user;
    const wasHidden = els.desktopAuthGate.hidden;
    els.desktopAuthGate.hidden = !showGate;
    if (els.desktopAuthReason) {
      const reason = String(state.desktopAuth?.reason || "").trim();
      els.desktopAuthReason.textContent = reason;
      els.desktopAuthReason.hidden = !reason;
    }
    if (showGate && wasHidden) {
      setDesktopOtpStep(state.desktopOtpEmail ? "code" : "email");
      if (state.desktopOtpStep === "code") {
        const firstEmpty = (els.desktopOtpDigitBoxes || []).find((b) => !b.value) || els.desktopOtpDigitBoxes?.[0];
        firstEmpty?.focus();
      } else {
        els.desktopOtpEmail?.focus();
      }
    }
  }
}

function syncOnlineGuestBanner() {
  if (!els.onlineGuestBanner) return;
  const local = isLocalMode();
  els.onlineGuestBanner.hidden = local || Boolean(state.user);
  if (els.onlineGuestBanner.hidden) return;
  const publicCount = Number(state.catalog.facets?.guestPublicCount ?? 0);
  const totalCount = Number(state.catalog.facets?.totalApprovedCount ?? 0);
  if (els.onlineGuestBannerTag) {
    els.onlineGuestBannerTag.textContent = i18n.t(publicCount > 0 ? "guest.openTag" : "guest.freeTag");
  }
  if (els.onlineGuestBannerText) {
    els.onlineGuestBannerText.textContent =
      publicCount > 0
        ? i18n.t("guest.bannerLive", { publicCount, totalCount: Math.max(publicCount, totalCount) })
        : i18n.t("guest.bannerTitle");
  }
}

function applyShellMode() {
  const local = isLocalMode();
  document.documentElement.dataset.shell = local ? "local" : "online";
  syncOnlineGuestBanner();
  syncTrialStatusBanner();
  syncStudioResolutionSelect();
  syncOnlineIntro();
  syncDesktopAuthUi();
  const allowGen = canGenerate();
  const allowAdmin = isAdmin();
  if (els.navTabIntro) els.navTabIntro.hidden = local;
  if (els.btnGuestWatchDemo) els.btnGuestWatchDemo.hidden = local;
  if (els.navTabTasks) els.navTabTasks.hidden = !allowGen;
  if (els.navTabAdmin) els.navTabAdmin.hidden = !allowAdmin;
  if (els.btnAdminTabInvites) {
    els.btnAdminTabInvites.hidden = local || !allowAdmin;
  }
  if (els.btnAdminTabAnalytics) {
    els.btnAdminTabAnalytics.hidden = local || !allowAdmin;
  }
  if (els.btnAdminJumpInvites) {
    els.btnAdminJumpInvites.hidden = local || !allowAdmin;
  }
  if (els.adminGuestPublicCard) {
    els.adminGuestPublicCard.hidden = local;
  }
  if (els.adminPendingCard) {
    els.adminPendingCard.hidden = local;
  }
  if (els.adminLocalEntriesCard) {
    els.adminLocalEntriesCard.hidden = !local;
  }
  if (els.entryGuestPublicWrap) {
    els.entryGuestPublicWrap.hidden = local;
  }
  if (!state.adminRecipesStatusUserTouched) {
    state.adminRecipesStatus = local ? "published" : "pending";
  }
  if (els.btnAdminTabModeration) {
    els.btnAdminTabModeration.textContent = i18n.t(local ? "admin.tabModerationLocal" : "admin.tabModeration");
  }
  if (els.btnAdminTabHealth) {
    els.btnAdminTabHealth.textContent = i18n.t(local ? "admin.tabHealthLocal" : "admin.tabHealth");
  }
  if (els.adminHealthTitle) {
    els.adminHealthTitle.textContent = i18n.t(local ? "admin.healthTitleLocal" : "admin.healthTitle");
  }
  if (els.adminHealthMeta) {
    els.adminHealthMeta.textContent = i18n.t(local ? "admin.healthDescLocal" : "admin.healthDesc");
  }
  if (els.studioStep4Desc) {
    els.studioStep4Desc.textContent = i18n.t(local ? "studio.step4DescLocal" : "studio.step4Desc");
  }
  if (els.btnSaveStudioRecipe) {
    els.btnSaveStudioRecipe.textContent = i18n.t(local ? "studio.saveAsRecipeBtnLocal" : "studio.saveAsRecipeBtn");
  }
  if (els.adminRecipesDistillDesc) {
    els.adminRecipesDistillDesc.textContent = i18n.t(local ? "admin.recipesDistillDescLocal" : "admin.recipesDistillDesc");
  }
  if (els.adminRecipesListTitle) {
    els.adminRecipesListTitle.textContent = i18n.t(local ? "admin.recipesListTitleLocal" : "admin.recipesListTitle");
  }
  if (els.recipeEditStatusLabel) {
    els.recipeEditStatusLabel.textContent = i18n.t(local ? "admin.recipeFieldStatusLocal" : "admin.recipeFieldStatus");
  }
  if (els.recipeEditStatusPendingOpt) {
    els.recipeEditStatusPendingOpt.textContent = i18n.t(local ? "admin.recipeStatusOptDraftLocal" : "admin.recipeStatusTagPending");
  }
  if (els.modalRecipeEdit?.open) {
    syncRecipeEditGateUi();
    syncRecipeEditSwatchesPreview();
  }
  if (els.adminLocalEntriesSearch) {
    els.adminLocalEntriesSearch.placeholder = i18n.t("admin.localEntriesSearchPlaceholder");
  }
  if (els.catalogPartsFilter) {
    els.catalogPartsFilter.hidden = !allowAdmin;
    if (!allowAdmin && state.catalog.partsFilter) {
      state.catalog.partsFilter = "";
      els.catalogPartsFilter.value = "";
    }
  }
  if (els.footerComplianceLine) {
    const base = i18n.t("footer.complianceNote");
    const icp = String(state.siteMeta?.icpRecord || "").trim();
    const sig = `${base}||${icp}`;
    if (els.footerComplianceLine.dataset.renderSig !== sig) {
      els.footerComplianceLine.dataset.renderSig = sig;
      els.footerComplianceLine.replaceChildren();
      els.footerComplianceLine.appendChild(document.createTextNode(icp ? `${base} · ` : base));
      if (icp) {
        const a = document.createElement("a");
        a.className = "footer-icp-link";
        a.href = "https://beian.miit.gov.cn/";
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = icp;
        els.footerComplianceLine.appendChild(a);
      }
    }
  }
  if (els.studioCheckoutControls) els.studioCheckoutControls.hidden = !allowGen;
  if (els.studioStep4Card) els.studioStep4Card.hidden = !allowGen;
  if (els.studioAiDraftLabel) els.studioAiDraftLabel.hidden = !allowGen;
  if (els.btnAgentPolish) els.btnAgentPolish.hidden = !allowGen;
  if (!allowGen && state.activeTab === "tasks") {
    switchTab("catalog");
  }
  if (!allowAdmin && state.activeTab === "admin") {
    switchTab("catalog");
  }
  syncGuidePanel();
  if (!local && !state.user && state.activeTab === "studio") {
    switchTab("catalog");
  }
  syncLocalSidebarActive();
}

function showToast(message, isError = false) {
  const node = document.createElement("div");
  node.className = isError ? "toast error" : "toast";
  node.textContent = message;
  els.toastRegion.appendChild(node);
  setTimeout(() => node.remove(), 4200);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(i18n.t("common.copied"));
  } catch {
    showToast(i18n.t("common.copied"));
  }
}

function newIdemKey(prefix) {
  const rand = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${rand}`.slice(0, 120);
}

// ---------- I18N & HEADER SYNC (In-place, zero full-root rebuild) ----------

function syncStaticI18n() {
  const loc = i18n.getLocale();
  document.documentElement.lang = loc === "zh" ? "zh-CN" : "en";
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const key = node.getAttribute("data-i18n");
    if (key) node.textContent = i18n.t(key);
  }
  shellPopovers?.syncLangMenu();
  syncThemeUi();
  if (els.menuLangCurrent) els.menuLangCurrent.textContent = getLocaleNativeLabel(loc);
  if (els.localLangCurrent) els.localLangCurrent.textContent = getLocaleNativeLabel(loc);
  els.catalogSearch.placeholder = i18n.t("catalog.searchPlaceholder");
  els.studioGoal.placeholder = i18n.t(
    state.studio.subjectType === "monster"
      ? "studio.monsterGoalPlaceholder"
      : state.studio.subjectType === "scene"
        ? "studio.sceneGoalPlaceholder"
        : state.studio.subjectType === "prop"
          ? "studio.propGoalPlaceholder"
          : "studio.goalPlaceholder"
  );
  if (els.candPolishGoal) els.candPolishGoal.placeholder = i18n.t("studio.polishGoalPlaceholder");
  if (els.customFlavorInput) els.customFlavorInput.placeholder = i18n.t("studio.customFlavorPlaceholder");
  if (els.adminRhKey) els.adminRhKey.placeholder = i18n.t("admin.rhKeyPlaceholder");
  if (els.adminYirKey) els.adminYirKey.placeholder = i18n.t("admin.yirKeyPlaceholder");
  if (els.adminLearnPrompt) els.adminLearnPrompt.placeholder = i18n.t("admin.partsPromptPlaceholder");
  if (els.adminPartsSearch) els.adminPartsSearch.placeholder = i18n.t("catalog.searchPlaceholder");
  if (els.adminRecipeDistillInput) els.adminRecipeDistillInput.placeholder = i18n.t("admin.recipesDistillPlaceholder");
  if (els.adminRecipesSearch) els.adminRecipesSearch.placeholder = i18n.t("catalog.searchPlaceholder");
  if (els.adminGpSearch) els.adminGpSearch.placeholder = i18n.t("admin.gpSearchPlaceholder");
  if (els.otpEmail) els.otpEmail.placeholder = i18n.t("auth.emailPlaceholder");
  syncOtpCooldownUi();
  syncOtpButtons();
  if (state.otpStep === "code" && els.otpSentHint) {
    els.otpSentHint.textContent = i18n.t("auth.otpSentTo", { email: state.otpEmail || els.otpEmail?.value?.trim() || "" });
  }
  syncCategoryPills();
  syncCatalogThemeOptions();
  syncCatalogRoleFilters();
  syncHeaderAccount();
  applyShellMode();
  syncYirBalanceUi();
  syncGuidePanel();
  imageViewer.refreshLabels();
  syncStudioSubjectUi();
  syncCandidates();
  if (els.modalCandidate?.open) syncCandidateModal();
  syncStudioModelSelect();
  syncStudioQuoteAndAgentButtons();
  syncCatalogGrid();
  syncTaskFilterPills();
  syncTasksViews();
  if (els.modalTask?.open) syncTaskModal();
  if (els.modalEntry?.open && state.entryModalMode === "detail" && state.activeDetailEntry) {
    syncEntryDetailModal();
  }
  syncAdminViews();
  if (state.user && els.modalAuth?.open && !els.authProfileView.hidden) {
    renderProfileSummary();
  }
  if (state.rules) syncRulesModal();
}

function syncHeaderAccount() {
  if (!state.user) {
    if (els.btnAccount) {
      els.btnAccount.hidden = false;
      els.btnAccount.textContent = i18n.t("common.signIn");
    }
    if (els.userMenuWrap) els.userMenuWrap.hidden = true;
    shellPopovers?.closeAll();
    if (els.btnFilterFav) els.btnFilterFav.hidden = true;
    syncExportSelectionUi();
    applyShellMode();
    return;
  }

  const displayName = state.user.nickname || state.user.username;
  const initials = getAvatarInitials(state.user);

  if (els.btnAccount) els.btnAccount.hidden = true;
  if (els.userMenuWrap) els.userMenuWrap.hidden = false;
  if (els.accAvatar) els.accAvatar.textContent = initials;
  if (els.userPopAvatar) els.userPopAvatar.textContent = initials;
  if (els.accName) els.accName.textContent = displayName;
  if (els.accSub) {
    els.accSub.textContent = state.user.email || `@${state.user.username}`;
  }
  if (els.menuDashboard) {
    els.menuDashboard.hidden = !isAdmin() && !canGenerate();
  }
  if (els.menuDashboardLabel) {
    els.menuDashboardLabel.textContent = i18n.t(isAdmin() ? "menu.adminDashboard" : "menu.dashboard");
  }
  if (els.menuLangCurrent) {
    els.menuLangCurrent.textContent = getLocaleNativeLabel(i18n.getLocale());
  }
  if (els.btnFilterFav) els.btnFilterFav.hidden = false;
  syncExportSelectionUi();
  applyShellMode();
}

function syncGuidePanel() {
  if (!els.guideQuickGrid || !els.guideModulesGrid || !els.guideFaqList) return;
  const data = getGuideContent({
    locale: i18n.getLocale(),
    isLocal: isLocalMode(),
    isDesktop: isDesktopMode(),
    canManage: isAdmin(),
  });
  if (els.guideHeroBadge) els.guideHeroBadge.textContent = data.heroBadge;
  if (els.guideHeroTitle) els.guideHeroTitle.textContent = data.heroTitle;
  if (els.guideHeroDesc) els.guideHeroDesc.textContent = data.heroDesc;
  if (els.btnGuideJumpQuick) els.btnGuideJumpQuick.textContent = data.jumpQuick;
  if (els.btnGuideJumpModules) els.btnGuideJumpModules.textContent = data.jumpModules;
  if (els.btnGuideJumpFaq) els.btnGuideJumpFaq.textContent = data.jumpFaq;
  if (els.guideQuickTitle) els.guideQuickTitle.textContent = data.quickTitle;
  if (els.guideModulesTitle) els.guideModulesTitle.textContent = data.modulesTitle;
  if (els.guideFaqTitle) els.guideFaqTitle.textContent = data.faqTitle;

  const updateQuick = (card, item) => {
    card.querySelector(".guide-step-num").textContent = item.step;
    card.querySelector(".guide-quick-title-text").textContent = item.title;
    card.querySelector(".guide-quick-desc-text").textContent = item.desc;
  };
  reconcileKeyedChildren(els.guideQuickGrid, data.quickStart, {
    getKey: (item) => item.id,
    createNode: (item) => {
      const card = document.createElement("div");
      card.className = "guide-quick-card";
      const head = document.createElement("div");
      head.className = "guide-quick-head";
      const num = document.createElement("span");
      num.className = "guide-step-num";
      const h4 = document.createElement("h4");
      h4.className = "guide-quick-title-text";
      head.append(num, h4);
      const p = document.createElement("p");
      p.className = "guide-quick-desc-text";
      card.append(head, p);
      updateQuick(card, item);
      return card;
    },
    updateNode: updateQuick,
  });

  const updateModule = (card, mod) => {
    card.querySelector(".guide-step-num").textContent = mod.badge;
    card.querySelector(".guide-module-title").textContent = mod.title;
    card.querySelector(".guide-module-summary").textContent = mod.summary;

    const ul = card.querySelector(".guide-module-points");
    reconcileKeyedChildren(
      ul,
      (mod.points || []).map((txt, i) => ({ k: `${mod.id}-p-${i}`, txt })),
      {
        getKey: (x) => x.k,
        createNode: (x) => {
          const li = document.createElement("li");
          li.textContent = x.txt;
          return li;
        },
        updateNode: (li, x) => {
          li.textContent = x.txt;
        },
      }
    );

    const tipEl = card.querySelector(".guide-module-tip");
    if (mod.tip) {
      tipEl.hidden = false;
      tipEl.textContent = `${data.tipPrefix}${mod.tip}`;
    } else {
      tipEl.hidden = true;
      tipEl.textContent = "";
    }

    const actBtn = card.querySelector(".guide-module-go-btn");
    if (mod.action) {
      actBtn.hidden = false;
      actBtn.textContent = `${mod.action.label} →`;
      actBtn.dataset.actionType = mod.action.type;
      actBtn.dataset.actionTarget = mod.action.target;
    } else {
      actBtn.hidden = true;
    }

    const linksWrap = card.querySelector(".guide-module-links");
    const links = Array.isArray(mod.links) ? mod.links : [];
    reconcileKeyedChildren(linksWrap, links, {
      getKey: (l) => l.href,
      createNode: (l) => {
        const a = document.createElement("a");
        a.className = "btn btn-ghost btn-sm";
        a.href = l.href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = l.label;
        return a;
      },
      updateNode: (a, l) => {
        a.href = l.href;
        a.textContent = l.label;
      },
    });
  };
  reconcileKeyedChildren(els.guideModulesGrid, data.modules, {
    getKey: (m) => m.id,
    createNode: (m) => {
      const card = document.createElement("article");
      card.className = "guide-module-card";
      const head = document.createElement("div");
      head.className = "guide-module-head";
      const badge = document.createElement("span");
      badge.className = "guide-step-num";
      const h4 = document.createElement("h4");
      h4.className = "guide-module-title";
      head.append(badge, h4);
      const summary = document.createElement("p");
      summary.className = "guide-module-summary";
      const ul = document.createElement("ul");
      ul.className = "guide-module-points";
      const tip = document.createElement("div");
      tip.className = "guide-module-tip";
      const actions = document.createElement("div");
      actions.className = "guide-module-actions";
      const goBtn = document.createElement("button");
      goBtn.type = "button";
      goBtn.className = "btn btn-secondary btn-sm guide-module-go-btn";
      goBtn.addEventListener("click", () => {
        const typ = goBtn.dataset.actionType;
        const tgt = goBtn.dataset.actionTarget;
        if (typ === "admin") {
          setAdminSubtab(tgt || "ai-config");
          switchTab("admin", { syncHash: true });
        } else if (typ === "tab") {
          switchTab(tgt || "catalog", { syncHash: true });
        }
      });
      const linksWrap = document.createElement("span");
      linksWrap.className = "row-actions guide-module-links";
      actions.append(goBtn, linksWrap);
      card.append(head, summary, ul, tip, actions);
      updateModule(card, m);
      return card;
    },
    updateNode: updateModule,
  });

  const updateFaq = (det, item) => {
    det.querySelector(".guide-faq-summary").textContent = item.q;
    det.querySelector(".guide-faq-answer").textContent = item.a;
  };
  reconcileKeyedChildren(els.guideFaqList, data.faqs, {
    getKey: (item) => item.id,
    createNode: (item) => {
      const det = document.createElement("details");
      det.className = "guide-faq-item";
      const sum = document.createElement("summary");
      sum.className = "guide-faq-summary";
      const ans = document.createElement("p");
      ans.className = "guide-faq-answer";
      det.append(sum, ans);
      updateFaq(det, item);
      return det;
    },
    updateNode: updateFaq,
  });
}

function switchTab(tabName, { syncHash = false } = {}) {
  if (tabName === "intro" && isLocalMode()) tabName = "catalog";
  if (tabName === "studio" && !isLocalMode() && !state.user) {
    openAuthModal();
    if (state.activeTab !== "catalog") tabName = "catalog";
    else return;
  }
  if (tabName === "admin" && !isAdmin()) tabName = "catalog";
  if (tabName === "tasks" && !canGenerate()) tabName = "catalog";
  if (state.activeTab === "intro" && tabName !== "intro" && els.introDemoVideo && !els.introDemoVideo.paused) {
    els.introDemoVideo.pause();
  }
  const previousTab = state.activeTab;
  if (previousTab === "catalog" && tabName !== previousTab) state.catalog.scrollY = window.scrollY;
  state.activeTab = tabName;
  for (const btn of document.querySelectorAll(".tab-btn")) {
    btn.setAttribute("aria-selected", String(btn.dataset.tab === tabName));
  }
  for (const panel of document.querySelectorAll(".workspace-panel")) {
    panel.hidden = panel.dataset.panel !== tabName;
  }
  if (syncHash && window.location.hash !== `#${tabName}`) {
    try {
      window.history.replaceState(null, "", `#${tabName}`);
    } catch {
      // ignore
    }
  }
  if (tabName === "tasks" && state.user && canGenerate()) loadTasks();
  if (tabName === "studio") {
    trackAnalyticsEvent("studio_visit");
    if (state.user && canGenerate() && state.taskFilter !== "image") loadStudioImageTasks();
  }
  if (tabName === "admin" && isAdmin()) {
    setAdminSubtab(state.adminSubtab);
    loadAdminData();
  }
  syncLocalSidebarActive();
  closeLocalSidebarDrawer();
  syncExportSelectionUi();
  if (previousTab !== tabName) {
    window.scrollTo({ top: tabName === "catalog" ? state.catalog.scrollY : 0, behavior: "instant" });
  }
}

// ---------- CATALOG ----------

const CATALOG_MODEL_LABELS = {
  GPT: { zh: "OpenAI GPT Image", en: "OpenAI GPT Image" },
  NanoBanana: { zh: "Google Nano Banana", en: "Google Nano Banana" },
  Seedream: { zh: "Seedream", en: "Seedream" },
};

const CATALOG_VALUE_EN_MAP = {
  ...MONSTER_VALUE_EN_MAP,
  ...SCENE_VALUE_EN_MAP,
  ...PROP_VALUE_EN_MAP,
  "现代都市": "Modern Urban",
  "古风仙侠": "Xianxia / Historical",
  "西方奇幻": "Western Fantasy",
  "赛博科幻": "Cyberpunk / Sci-Fi",
  "民国复古": "Vintage Republic",
  "其他": "Other",
  "女": "Female",
  "男": "Male",
  "半写实国漫": "Semi-Realist Donghua",
  "真人写实": "Photorealistic",
  "3D 卡通": "3D Stylized",
  "儿童": "Child (0–12)",
  "少年": "Teen (13–17)",
  "青年": "Young Adult (18–34)",
  "中年": "Middle-Aged (35–59)",
  "老年": "Senior (60+)",
};

function syncCategoryPills() {
  const counts = state.catalog.facets?.categories || {};
  const totalApproved = Object.values(counts).reduce((sum, n) => sum + Number(n || 0), 0);
  const sync = (btn, cat) => {
    const labelSpan = btn.querySelector(".pill-label");
    const countSpan = btn.querySelector(".pill-count");
    labelSpan.textContent = i18n.t(cat ? `cat.${cat}` : "cat.all");
    const cnt = cat ? Number(counts[cat] || 0) : totalApproved;
    if (cnt > 0) {
      countSpan.textContent = String(cnt);
      countSpan.hidden = false;
    } else {
      countSpan.textContent = "";
      countSpan.hidden = true;
    }
    btn.className = state.catalog.category === cat ? "pill-btn active" : "pill-btn";
  };
  reconcileKeyedChildren(els.categoryPills, CATEGORIES, {
    getKey: (cat) => cat || "all",
    createNode: (cat) => {
      const btn = document.createElement("button");
      btn.type = "button";
      const labelSpan = document.createElement("span");
      labelSpan.className = "pill-label";
      const countSpan = document.createElement("span");
      countSpan.className = "pill-count";
      btn.append(labelSpan, countSpan);
      btn.addEventListener("click", () => {
        const prevCat = state.catalog.category;
        state.catalog.category = cat;
        if (prevCat !== cat && (prevCat === "character" || prevCat === "monster")) {
          state.catalog.gender = "";
          state.catalog.bodyType = "";
          state.catalog.sizeTier = "";
          state.catalog.style = "";
          state.catalog.ageBand = "";
          state.catalog.ageCustom = false;
          state.catalog.ageMin = 0;
          state.catalog.ageMax = 120;
          state.catalog.model = "";
          state.catalog.modelVersion = "";
          if (state.catalog.theme === "__other__") state.catalog.theme = "";
          if (els.catalogAgeLo) els.catalogAgeLo.value = "0";
          if (els.catalogAgeHi) els.catalogAgeHi.value = "120";
        }
        syncCategoryPills();
        syncCatalogThemeOptions();
        syncCatalogRoleFilters();
        loadCatalog();
      });
      sync(btn, cat);
      return btn;
    },
    updateNode: sync,
  });
  syncLocalSidebarActive();
}

function syncCatalogRoleFilters() {
  const isChar = state.catalog.category === "character";
  const isMonster = state.catalog.category === "monster";
  if (els.catalogRoleFilters) els.catalogRoleFilters.hidden = !isChar;
  if (els.catalogMonsterFilters) els.catalogMonsterFilters.hidden = !isMonster;
  if (els.catalogTheme) els.catalogTheme.hidden = isChar || isMonster;
  if ((!isChar && !isMonster) || (isChar && !els.catalogRoleFilters) || (isMonster && !els.catalogMonsterFilters)) return;

  const loc = i18n.getLocale();
  const allLabel = i18n.t("common.all");
  const trVal = (v) => (loc === "zh" ? v : CATALOG_VALUE_EN_MAP[v] || v);
  const facets = state.catalog.facets || {};

  if (isMonster) {
    // 1. Monster Theme
    const mThemeOrder = monsterThemeOptions.filter((t) => t !== "其他");
    const extraMThemes = (facets.themes || []).filter((t) => t && !mThemeOrder.includes(t) && t !== "其他");
    const mThemeItems = [
      { key: "__all__", val: "", label: allLabel },
      ...[...mThemeOrder, ...extraMThemes].map((t) => ({ key: t, val: t, label: trVal(t) })),
      { key: "__other__", val: "__other__", label: i18n.t("catalog.themeOther") },
    ];
    renderChoicePills(els.catalogMonsterThemePills, mThemeItems, {
      getActive: (it) => state.catalog.theme === it.val,
      onSelect: (it) => {
        state.catalog.theme = it.val;
        syncCatalogRoleFilters();
        loadCatalog();
      },
    });

    // 2. Monster Body Type
    const bodyList = [...new Set([...monsterBodyTypes, ...(facets.bodyTypes || [])])];
    renderChoicePills(
      els.catalogBodyTypePills,
      [{ key: "__all__", val: "", label: allLabel }, ...bodyList.map((b) => ({ key: b, val: b, label: trVal(b) }))],
      {
        getActive: (it) => state.catalog.bodyType === it.val,
        onSelect: (it) => {
          state.catalog.bodyType = it.val;
          syncCatalogRoleFilters();
          loadCatalog();
        },
      }
    );

    // 3. Monster Size Tier
    const sizeList = [...new Set([...monsterSizeTiers, ...(facets.sizeTiers || [])])];
    renderChoicePills(
      els.catalogSizeTierPills,
      [{ key: "__all__", val: "", label: allLabel }, ...sizeList.map((s) => ({ key: s, val: s, label: trVal(s) }))],
      {
        getActive: (it) => state.catalog.sizeTier === it.val,
        onSelect: (it) => {
          state.catalog.sizeTier = it.val;
          syncCatalogRoleFilters();
          loadCatalog();
        },
      }
    );

    // 4. Monster Art Style
    const styleOrder = ["半写实国漫", "真人写实", "3D 卡通"];
    const extraStyles = (facets.styles || []).filter((s) => s && !styleOrder.includes(s));
    renderChoicePills(
      els.catalogMonsterStylePills,
      [{ key: "__all__", val: "", label: allLabel }, ...[...styleOrder, ...extraStyles].map((s) => ({ key: s, val: s, label: trVal(s) }))],
      {
        getActive: (it) => state.catalog.style === it.val,
        onSelect: (it) => {
          state.catalog.style = it.val;
          syncCatalogRoleFilters();
          loadCatalog();
        },
      }
    );

    // 5. Generation Model + conditional Version (scoped strictly to monster image entries)
    const defaultModels = ["GPT", "NanoBanana"];
    const monsterFacetModels = facets.modelsByCategory?.monster || [];
    const modelList = [...new Set([...defaultModels, ...monsterFacetModels])];
    renderChoicePills(
      els.catalogMonsterModelPills,
      [
        { key: "__all__", val: "", label: allLabel },
        ...modelList.map((m) => ({
          key: m,
          val: m,
          label: CATALOG_MODEL_LABELS[m]?.[loc] || CATALOG_MODEL_LABELS[m]?.en || m,
        })),
      ],
      {
        getActive: (it) => state.catalog.model === it.val,
        onSelect: (it) => {
          state.catalog.model = it.val;
          state.catalog.modelVersion = "";
          syncCatalogRoleFilters();
          loadCatalog();
        },
      }
    );

    const mVersions = state.catalog.model
      ? facets.modelVersionsByCategoryModel?.monster?.[state.catalog.model] ||
        facets.modelVersionsByModel?.[state.catalog.model] ||
        []
      : [];
    if (els.catalogMonsterVersionRow) els.catalogMonsterVersionRow.hidden = !mVersions.length;
    if (mVersions.length && els.catalogMonsterVersionPills) {
      renderChoicePills(
        els.catalogMonsterVersionPills,
        [{ key: "__all__", val: "", label: allLabel }, ...mVersions.map((v) => ({ key: v, val: v, label: v }))],
        {
          getActive: (it) => state.catalog.modelVersion === it.val,
          onSelect: (it) => {
            state.catalog.modelVersion = it.val;
            syncCatalogRoleFilters();
            loadCatalog();
          },
        }
      );
    }
    return;
  }

  // 1. Theme (题材)
  const themeOrder = ["现代都市", "古风仙侠"];
  const extraThemes = (facets.themes || []).filter((t) => t && !themeOrder.includes(t) && t !== "其他");
  const themeItems = [
    { key: "__all__", val: "", label: allLabel },
    ...[...themeOrder, ...extraThemes].map((t) => ({ key: t, val: t, label: trVal(t) })),
    { key: "__other__", val: "__other__", label: i18n.t("catalog.themeOther") },
  ];
  renderChoicePills(els.catalogThemePills, themeItems, {
    getActive: (it) => state.catalog.theme === it.val,
    onSelect: (it) => {
      state.catalog.theme = it.val;
      syncCatalogRoleFilters();
      loadCatalog();
    },
  });

  // 2. Gender (性别)
  const genderOrder = ["女", "男"];
  const extraGenders = (facets.genders || []).filter((g) => g && !genderOrder.includes(g));
  const genderItems = [
    { key: "__all__", val: "", label: allLabel },
    ...[...genderOrder, ...extraGenders].map((g) => ({ key: g, val: g, label: trVal(g) })),
  ];
  renderChoicePills(els.catalogGenderPills, genderItems, {
    getActive: (it) => state.catalog.gender === it.val,
    onSelect: (it) => {
      state.catalog.gender = it.val;
      syncCatalogRoleFilters();
      loadCatalog();
    },
  });

  // 3. Art Style (画风)
  const styleOrder = ["半写实国漫", "真人写实", "3D 卡通"];
  const extraStyles = (facets.styles || []).filter((s) => s && !styleOrder.includes(s));
  const styleItems = [
    { key: "__all__", val: "", label: allLabel },
    ...[...styleOrder, ...extraStyles].map((s) => ({ key: s, val: s, label: trVal(s) })),
  ];
  renderChoicePills(els.catalogStylePills, styleItems, {
    getActive: (it) => state.catalog.style === it.val,
    onSelect: (it) => {
      state.catalog.style = it.val;
      syncCatalogRoleFilters();
      loadCatalog();
    },
  });

  // 4. Age (年龄: 全部 / 儿童 / 少年 / 青年 / 中年 / 老年 / 未标注 / 自定义)
  const ageKeys = ["儿童", "少年", "青年", "中年", "老年"];
  const ageItems = [
    { key: "__all__", val: "", custom: false, label: allLabel },
    ...ageKeys.map((a) => ({ key: a, val: a, custom: false, label: trVal(a) })),
    { key: "unknown", val: "unknown", custom: false, label: i18n.t("catalog.ageUnknown") },
    { key: "__custom__", val: "", custom: true, label: i18n.t("catalog.ageCustom") },
  ];
  renderChoicePills(els.catalogAgePills, ageItems, {
    getActive: (it) => (it.custom ? state.catalog.ageCustom : !state.catalog.ageCustom && state.catalog.ageBand === it.val),
    onSelect: (it) => {
      if (it.custom) {
        state.catalog.ageCustom = true;
        state.catalog.ageBand = "";
      } else {
        state.catalog.ageCustom = false;
        state.catalog.ageBand = it.val;
      }
      syncCatalogRoleFilters();
      loadCatalog();
    },
  });

  if (els.catalogCustomAge) {
    els.catalogCustomAge.hidden = !state.catalog.ageCustom;
  }
  if (els.catalogAgeOutput) {
    els.catalogAgeOutput.textContent = i18n.t("catalog.ageRangeFmt", {
      lo: state.catalog.ageMin,
      hi: state.catalog.ageMax,
    });
  }

  // 5. Generation Model (生成模型) + conditional Model Version (scoped strictly to character image entries)
  const defaultModels = ["GPT", "NanoBanana"];
  const charFacetModels = facets.modelsByCategory?.character || [];
  const modelList = [...new Set([...defaultModels, ...charFacetModels])];
  const modelItems = [
    { key: "__all__", val: "", label: allLabel },
    ...modelList.map((m) => ({
      key: m,
      val: m,
      label: CATALOG_MODEL_LABELS[m]?.[loc] || CATALOG_MODEL_LABELS[m]?.en || m,
    })),
  ];
  renderChoicePills(els.catalogModelPills, modelItems, {
    getActive: (it) => state.catalog.model === it.val,
    onSelect: (it) => {
      state.catalog.model = it.val;
      state.catalog.modelVersion = "";
      syncCatalogRoleFilters();
      loadCatalog();
    },
  });

  const versions = state.catalog.model
    ? facets.modelVersionsByCategoryModel?.character?.[state.catalog.model] ||
      facets.modelVersionsByModel?.[state.catalog.model] ||
      []
    : [];
  if (els.catalogVersionRow) {
    els.catalogVersionRow.hidden = !versions.length;
  }
  if (versions.length && els.catalogVersionPills) {
    const verItems = [
      { key: "__all__", val: "", label: allLabel },
      ...versions.map((v) => ({ key: v, val: v, label: v })),
    ];
    renderChoicePills(els.catalogVersionPills, verItems, {
      getActive: (it) => state.catalog.modelVersion === it.val,
      onSelect: (it) => {
        state.catalog.modelVersion = it.val;
        syncCatalogRoleFilters();
        loadCatalog();
      },
    });
  }
}

function syncCatalogThemeOptions() {
  const themes = ["", ...(state.catalog.facets.themes || [])];
  const current = state.catalog.theme;
  reconcileKeyedChildren(els.catalogTheme, themes, {
    getKey: (t) => t || "__all__",
    createNode: (t) => {
      const opt = document.createElement("option");
      opt.value = t;
      opt.textContent = t || i18n.t("catalog.allThemes");
      return opt;
    },
    updateNode: (opt, t) => {
      opt.value = t;
      opt.textContent = t || i18n.t("catalog.allThemes");
    },
  });
  els.catalogTheme.value = current;
}

function applyThumbOrientation(img, width, height, aspectHint = "") {
  if (!img) return;
  const setOrient = (w, h, hint) => {
    const orient = classifyMediaOrientation(w, h, hint);
    if (img.dataset.orient !== orient) img.dataset.orient = orient;
  };
  setOrient(width, height, aspectHint);
  if (!(Number(width) > 0 && Number(height) > 0)) {
    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setOrient(img.naturalWidth, img.naturalHeight, aspectHint);
    } else if (img.dataset.orientLoadBound !== "1") {
      img.dataset.orientLoadBound = "1";
      img.addEventListener("load", () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          setOrient(img.naturalWidth, img.naturalHeight, "");
        }
      });
    }
  }
}

function syncCatalogGrid() {
  els.catalogMeta.textContent = i18n.t("catalog.count", { count: state.catalog.total });
  if (els.catalogCountNum) els.catalogCountNum.textContent = String(state.catalog.total ?? 0);
  els.catalogEmpty.textContent = i18n.t(isLocalMode() ? "catalog.emptyLocal" : "catalog.empty");
  els.catalogEmpty.hidden = state.catalog.items.length > 0;
  if (els.catalogMoreWrap) {
    const hasMore = state.catalog.items.length < state.catalog.total;
    els.catalogMoreWrap.hidden = !hasMore;
    if (hasMore) {
      els.btnCatalogLoadMore.textContent = i18n.t("catalog.loadMore", {
        loaded: state.catalog.items.length,
        total: state.catalog.total,
      });
      els.btnCatalogLoadMore.disabled = Boolean(state.catalog.loadingMore);
    }
  }

  const updateCard = (card, item) => {
    const thumbWrap = card.querySelector(".entry-thumb-wrap");
    const firstImg = item.images?.[0];
    if (firstImg) {
      let img = thumbWrap.querySelector("img");
      if (!img) {
        thumbWrap.replaceChildren();
        img = document.createElement("img");
        img.className = "entry-thumb";
        img.loading = "lazy";
        thumbWrap.appendChild(img);
      }
      if (img.dataset.imgId !== firstImg.id) {
        img.src = firstImg.thumbUrl;
        img.alt = item.title;
        img.dataset.imgId = firstImg.id;
      }
      applyThumbOrientation(img, firstImg.width, firstImg.height, item.meta?.aspectRatio || "");
    } else if (!thumbWrap.querySelector(".entry-thumb-fallback")) {
      thumbWrap.replaceChildren();
      const fb = document.createElement("div");
      fb.className = "entry-thumb-fallback";
      fb.textContent = item.category;
      thumbWrap.appendChild(fb);
    }

    card.querySelector(".entry-cat").textContent = i18n.t(`cat.${item.category}`);
    const gpBadge = card.querySelector(".entry-guest-public-badge");
    if (gpBadge) {
      const showGp = !isLocalMode() && Boolean(item.guestPublic) && (!state.user || isAdmin());
      gpBadge.hidden = !showGp;
      if (showGp) gpBadge.textContent = i18n.t("guest.cardBadge");
    }
    const partsBadge = card.querySelector(".entry-parts-badge");
    const learnedCount = isAdmin() ? Number(item.learnedPartsCount || 0) : 0;
    if (partsBadge) {
      if (learnedCount > 0) {
        partsBadge.hidden = false;
        partsBadge.textContent = i18n.t("catalog.extractedBadge", { count: learnedCount });
      } else {
        partsBadge.hidden = true;
      }
    }
    const statusBadge = card.querySelector(".entry-status");
    if (item.moderationStatus !== "approved") {
      statusBadge.hidden = false;
      statusBadge.className = `badge entry-status status-${item.moderationStatus}`;
      statusBadge.textContent = item.moderationStatus;
    } else {
      statusBadge.hidden = true;
    }
    card.querySelector(".entry-title").textContent = item.title;
    const meta = item.meta || {};
    const chipsEl = card.querySelector(".entry-meta-chips");
    const chipItems = [];
    if (meta.theme) chipItems.push({ k: "theme", text: meta.theme });
    if (meta.bodyType) chipItems.push({ k: "bodyType", text: meta.bodyType });
    if (meta.sizeTier) chipItems.push({ k: "sizeTier", text: meta.sizeTier });
    if (typeof meta.age === "number") {
      chipItems.push({ k: "age", text: meta.ageEnd ? `${meta.age}–${meta.ageEnd}岁` : `${meta.age}岁` });
    }
    if (meta.style) chipItems.push({ k: "style", text: meta.style });
    if (meta.modelVersion || meta.model) chipItems.push({ k: "model", text: meta.modelVersion || meta.model });
    reconcileKeyedChildren(chipsEl, chipItems, {
      getKey: (c) => c.k,
      createNode: (c) => {
        const s = document.createElement("span");
        s.className = "entry-meta-chip";
        s.textContent = c.text;
        return s;
      },
      updateNode: (s, c) => {
        s.textContent = c.text;
      },
    });
    chipsEl.hidden = chipItems.length === 0;

    card.querySelector(".entry-snippet").textContent = meta.summary || item.summary || item.body;
    const likeBtn = card.querySelector(".btn-like");
    likeBtn.textContent = `${item.likedByMe ? "♥" : "♡"} ${item.likesCount}`;
    likeBtn.className = item.likedByMe ? "btn btn-sm btn-secondary btn-like" : "btn btn-sm btn-ghost btn-like";
    const favBtn = card.querySelector(".btn-fav");
    favBtn.textContent = item.favoritedByMe ? "★" : "☆";
    const studioBtn = card.querySelector(".btn-to-studio");
    const isGuestFreeCard = !isLocalMode() && !state.user && !item.redacted;
    studioBtn.textContent = i18n.t(isGuestFreeCard ? "guest.viewFullPrompt" : "catalog.sendToStudio");
    card.dataset.entryId = item.id;
    const isPicked = state.exportSelect.catalogIds.has(item.id);
    card.classList.toggle("is-export-selected", isPicked);
    const cb = card.querySelector(".entry-select-cb");
    if (cb) cb.checked = isPicked;
  };

  reconcileKeyedChildren(els.catalogGrid, state.catalog.items, {
    getKey: (item) => item.id,
    createNode: (item) => {
      const card = document.createElement("article");
      card.className = "entry-card";
      card.dataset.entryId = item.id;

      const openLatest = () => {
        if (state.exportSelect.catalogActive) {
          toggleExportSelectionItem("catalog", card.dataset.entryId || item.id);
          return;
        }
        const latest = state.catalog.items.find((x) => x.id === item.id) || item;
        openEntryDetailModal(latest);
      };

      const selectCheck = document.createElement("label");
      selectCheck.className = "entry-select-check";
      selectCheck.addEventListener("click", (e) => e.stopPropagation());
      const selectCb = document.createElement("input");
      selectCb.type = "checkbox";
      selectCb.className = "entry-select-cb";
      selectCb.addEventListener("change", () => {
        setExportSelectionItem("catalog", card.dataset.entryId || item.id, selectCb.checked);
      });
      selectCheck.appendChild(selectCb);
      card.appendChild(selectCheck);

      const thumbWrap = document.createElement("div");
      thumbWrap.className = "entry-thumb-wrap entry-clickable";
      thumbWrap.addEventListener("click", openLatest);

      const body = document.createElement("div");
      body.className = "entry-body";

      const clickArea = document.createElement("div");
      clickArea.className = "entry-clickable entry-info-click";
      clickArea.addEventListener("click", openLatest);

      const top = document.createElement("div");
      top.className = "entry-top";
      const catBadge = document.createElement("span");
      catBadge.className = "badge entry-cat";
      const topRight = document.createElement("div");
      topRight.className = "entry-top-right";
      const gpBadge = document.createElement("span");
      gpBadge.className = "badge entry-guest-public-badge";
      gpBadge.hidden = true;
      const partsBadge = document.createElement("span");
      partsBadge.className = "badge entry-parts-badge";
      partsBadge.hidden = true;
      const statusBadge = document.createElement("span");
      statusBadge.className = "badge entry-status";
      statusBadge.hidden = true;
      topRight.append(gpBadge, partsBadge, statusBadge);
      top.append(catBadge, topRight);

      const title = document.createElement("h3");
      title.className = "entry-title";

      const chipsEl = document.createElement("div");
      chipsEl.className = "entry-meta-chips";

      const snippet = document.createElement("p");
      snippet.className = "entry-snippet";

      clickArea.append(top, title, chipsEl, snippet);

      const footer = document.createElement("div");
      footer.className = "entry-footer";

      const leftActs = document.createElement("div");
      leftActs.className = "row-actions";
      const likeBtn = document.createElement("button");
      likeBtn.type = "button";
      likeBtn.className = "btn btn-sm btn-ghost btn-like";
      likeBtn.addEventListener("click", () => {
        const latest = state.catalog.items.find((x) => x.id === item.id);
        if (latest) toggleReaction(latest, "like");
      });
      const favBtn = document.createElement("button");
      favBtn.type = "button";
      favBtn.className = "btn btn-sm btn-ghost btn-fav";
      favBtn.addEventListener("click", () => {
        const latest = state.catalog.items.find((x) => x.id === item.id);
        if (latest) toggleReaction(latest, "favorite");
      });
      leftActs.append(likeBtn, favBtn);

      const studioBtn = document.createElement("button");
      studioBtn.type = "button";
      studioBtn.className = "btn btn-sm btn-primary btn-to-studio";
      studioBtn.addEventListener("click", () => {
        const latest = state.catalog.items.find((x) => x.id === item.id) || item;
        if (latest.redacted) {
          openAuthModal();
          return;
        }
        if (!isLocalMode() && !state.user) {
          openEntryDetailModal(latest);
          return;
        }
        const meta = latest.meta || {};
        sendPromptToStudio(latest.body, {
          subjectType: STUDIO_SUBJECT_TYPES.includes(latest.category) ? latest.category : "character",
          title: latest.title || "",
          themeTag: meta.theme || "",
          genderTag: meta.gender || "",
          ageBandTag: meta.ageBand || "",
          bodyTypeTag: meta.bodyType || "",
          sizeTierTag: meta.sizeTier || "",
          styleTag: meta.style || "",
          sourceTag: "词库导入",
        });
      });

      footer.append(leftActs, studioBtn);
      body.append(clickArea, footer);
      card.append(thumbWrap, body);
      updateCard(card, item);
      return card;
    },
    updateNode: updateCard,
  });
}

// Complete three-column rows, including after cards were removed or added during a refresh.
function cardPageSize(loaded) {
  return 36 - (loaded % 3);
}

async function loadCatalog({ append = false } = {}) {
  const token = catalogEpoch.next();
  const aToken = authEpoch.current();
  const nextOffset = append ? state.catalog.items.length : 0;
  if (append) {
    state.catalog.loadingMore = true;
    syncCatalogGrid();
  }
  const q = new URLSearchParams();
  if (state.catalog.category) q.set("category", state.catalog.category);
  if (state.catalog.theme) q.set("theme", state.catalog.theme);
  if (state.catalog.gender) q.set("gender", state.catalog.gender);
  if (state.catalog.bodyType) q.set("bodyType", state.catalog.bodyType);
  if (state.catalog.sizeTier) q.set("sizeTier", state.catalog.sizeTier);
  if (state.catalog.style) q.set("style", state.catalog.style);
  if (state.catalog.ageCustom) {
    q.set("ageMin", String(state.catalog.ageMin));
    q.set("ageMax", String(state.catalog.ageMax));
  } else if (state.catalog.ageBand) {
    q.set("ageBand", state.catalog.ageBand);
  }
  if (state.catalog.model) q.set("model", state.catalog.model);
  if (state.catalog.modelVersion) q.set("modelVersion", state.catalog.modelVersion);
  if (state.catalog.q.trim()) q.set("q", state.catalog.q.trim());
  q.set("sort", state.catalog.sort);
  q.set("limit", String(cardPageSize(nextOffset)));
  q.set("offset", String(nextOffset));
  if (state.catalog.favorites && state.user) q.set("favorites", "true");
  if (state.catalog.partsFilter && isAdmin()) q.set("partsFilter", state.catalog.partsFilter);
  q.set("moderationStatus", "approved");
  try {
    const data = await api(`/api/v1/prompts/entries?${q.toString()}`);
    if (!catalogEpoch.isCurrent(token) || !authEpoch.isCurrent(aToken)) return;
    const incoming = data.items || [];
    if (append) {
      const seen = new Set(state.catalog.items.map((x) => x.id));
      state.catalog.items = [...state.catalog.items, ...incoming.filter((x) => !seen.has(x.id))];
    } else {
      state.catalog.items = incoming;
    }
    state.catalog.offset = state.catalog.items.length;
    state.catalog.total = data.total ?? state.catalog.items.length;
    if (typeof data.guestPublicCount === "number" && state.catalog.facets) {
      state.catalog.facets.guestPublicCount = data.guestPublicCount;
      state.catalog.facets.totalApprovedCount = data.totalApprovedCount ?? state.catalog.facets.totalApprovedCount;
      syncOnlineGuestBanner();
    }
    state.catalog.loadingMore = false;
    syncCatalogGrid();
  } catch (err) {
    if (!catalogEpoch.isCurrent(token) || !authEpoch.isCurrent(aToken)) return;
    state.catalog.loadingMore = false;
    syncCatalogGrid();
    showToast(err.message, true);
  }
}

async function loadFacets() {
  try {
    state.catalog.facets = await api("/api/v1/prompts/facets");
    syncCategoryPills();
    syncCatalogThemeOptions();
    syncCatalogRoleFilters();
    syncOnlineGuestBanner();
  } catch {
    // ignore
  }
}

async function toggleReaction(entry, kind) {
  const canGuestLike = kind === "like" && !isLocalMode() && !state.user && !entry?.redacted;
  if (!state.user && !canGuestLike) {
    openAuthModal("login");
    return;
  }
  const authCtx = captureAuthContext();
  const active = kind === "like" ? !entry.likedByMe : !entry.favoritedByMe;
  try {
    const res = await api(`/api/v1/prompts/entries/${entry.id}/reactions/${kind}`, {
      method: "PUT",
      body: { active },
    });
    if (!authCtx.isStillCurrent()) return;
    entry.likesCount = res.likesCount;
    if (kind === "like") entry.likedByMe = active;
    if (kind === "favorite") {
      entry.favoritedByMe = active;
      if (state.catalog.facets) {
        if (typeof res.favoritesCount === "number") {
          state.catalog.facets.favoritesCount = res.favoritesCount;
        } else {
          const prev = Number(state.catalog.facets.favoritesCount || 0);
          state.catalog.facets.favoritesCount = Math.max(0, prev + (active ? 1 : -1));
        }
      }
      if (state.catalog.favorites && !active) {
        state.catalog.items = state.catalog.items.filter((x) => x.id !== entry.id);
        state.catalog.total = Math.max(0, Number(state.catalog.total || 0) - 1);
      }
      syncLocalSidebarActive();
    }
    syncCatalogGrid();
    if (state.activeDetailEntry && state.activeDetailEntry.id === entry.id) {
      syncDetailReactions(entry);
    }
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

function sendPromptToStudio(
  promptBody,
  {
    subjectType = "",
    layoutId = "",
    emotionId = "",
    title = "",
    themeTag = "",
    genderTag = "",
    ageBandTag = "",
    bodyTypeTag = "",
    sizeTierTag = "",
    styleTag = "",
    sourceTag = "",
  } = {}
) {
  if (!isLocalMode() && !state.user) {
    openAuthModal();
    return;
  }
  const resolvedSubject = subjectType || detectPromptSubjectType(promptBody, state.studio.subjectType);
  if (resolvedSubject !== state.studio.subjectType) {
    switchStudioSubject(resolvedSubject);
  }
  const validLayoutIds = new Set(getLayoutsForSubject(resolvedSubject).map((l) => l.id));
  const explicitLayout = layoutId && validLayoutIds.has(layoutId) ? layoutId : "";
  const detectedLayout = detectAnyLayout(promptBody, resolvedSubject);
  const resolvedLayoutId =
    explicitLayout || (detectedLayout && validLayoutIds.has(detectedLayout.id) ? detectedLayout.id : "");
  if (resolvedLayoutId && state.studio.layoutId !== resolvedLayoutId) {
    state.studio.layoutId = resolvedLayoutId;
    syncLayouts();
    syncStep1TemplateStrip();
  }
  if (resolvedSubject === "character" && emotionId && findEmotion(emotionId)) {
    state.studio.emotionId = findEmotion(emotionId).id;
    syncAestheticWorkbench();
  }
  const canSelect = state.studio.candidates.filter((c) => c.selected).length < 10;
  const card = createCandidateFromPrompt({
    prompt: promptBody,
    subjectType: resolvedSubject,
    layoutId: resolvedLayoutId,
    title,
    themeTag,
    genderTag,
    ageBandTag,
    bodyTypeTag,
    sizeTierTag,
    styleTag,
    sourceTag,
    selected: canSelect,
  });
  if (resolvedSubject === "character" && emotionId && findEmotion(emotionId)) {
    const matchedEm = findEmotion(emotionId);
    card.emotionId = matchedEm.id;
    card.emotionLabel = matchedEm.labelZh;
  }
  state.studio.candidates = [card, ...state.studio.candidates].slice(0, MAX_CANDIDATES);
  state.studio.activeCandidateId = card.id;
  state.studio.finalPrompt = card.prompt;
  els.finalPrompt.value = card.prompt;
  syncCandidates();
  syncStudioAspectSelect();
  switchTab("studio", { syncHash: true });
  openCandidateModal(card.id);
}

// ---------- FOUR-SUBJECT CUSTOMIZATION STUDIO (CHARACTER / MONSTER / SCENE / PROP) ----------

function getCurrentStudioIdentity() {
  const subj = normalizeStudioSubject(state.studio.subjectType);
  if (subj === "monster") {
    return {
      theme: state.studio.themeFilter,
      bodyType: state.studio.bodyTypeFilter,
      sizeTier: state.studio.sizeTierFilter,
    };
  }
  if (subj === "scene") {
    return {
      theme: state.studio.themeFilter,
      sceneType: state.studio.sceneTypeFilter,
      sceneTime: state.studio.sceneTimeFilter,
    };
  }
  if (subj === "prop") {
    return {
      theme: state.studio.themeFilter,
      propType: state.studio.propTypeFilter,
      propMaterial: state.studio.propMaterialFilter,
    };
  }
  return {
    theme: state.studio.themeFilter,
    gender: state.studio.genderFilter,
    ageBand: state.studio.ageBandFilter,
  };
}

function getLayoutEnInfo(layoutId) {
  return (
    LAYOUT_EN_LABELS[layoutId] ||
    MONSTER_LAYOUT_EN_LABELS[layoutId] ||
    SCENE_LAYOUT_EN_LABELS[layoutId] ||
    PROP_LAYOUT_EN_LABELS[layoutId] ||
    null
  );
}

function getSlotLabelForSubject(spec, subjectType, loc) {
  if (loc === "zh") return spec.label;
  const subj = normalizeStudioSubject(subjectType);
  if (subj === "monster") return MONSTER_SLOT_EN_LABELS[spec.key] || spec.label;
  if (subj === "scene") return SCENE_SLOT_EN_LABELS[spec.key] || spec.label;
  if (subj === "prop") return PROP_SLOT_EN_LABELS[spec.key] || spec.label;
  return SLOT_EN_LABELS[spec.key] || spec.label;
}

function getCurrentStudioAesthetic() {
  const subj = normalizeStudioSubject(state.studio.subjectType);
  if (subj !== "character") {
    return {
      backdropId: state.studio.backdropId,
      flavorIds: [],
      customFlavors: [...state.studio.customFlavors],
      motifId: "",
      paletteId: "",
      customPalettePrompt: state.studio.customPalettePrompt || "",
      customBackdropPrompt: state.studio.customBackdropPrompt || "",
    };
  }
  return {
    backdropId: state.studio.backdropId,
    flavorIds: [...state.studio.flavorIds],
    customFlavors: [...state.studio.customFlavors],
    motifId: state.studio.motifId,
    paletteId: state.studio.paletteId,
    emotionId: state.studio.emotionId,
    customPalettePrompt: state.studio.customPalettePrompt || "",
    customBackdropPrompt: state.studio.customBackdropPrompt || "",
  };
}

function snapshotCurrentStudioDraft() {
  const s = state.studio;
  const subj = normalizeStudioSubject(s.subjectType);
  if (subj === "monster") {
    s.drafts.monster = {
      layoutId: s.layoutId,
      themeFilter: s.themeFilter,
      bodyTypeFilter: s.bodyTypeFilter,
      sizeTierFilter: s.sizeTierFilter,
      styleFilter: s.styleFilter,
      backdropId: s.backdropId,
      customFlavors: [...s.customFlavors],
      customPalettePrompt: s.customPalettePrompt || "",
      customBackdropPrompt: s.customBackdropPrompt || "",
      activeRecipeId: s.activeRecipeId,
      activeRecipeIds: [...(s.activeRecipeIds || [])],
      recipeMultiMode: Boolean(s.recipeMultiMode),
      recipeComboTruncated: Boolean(s.recipeComboTruncated),
      recipesExpanded: Boolean(s.recipesExpanded),
      slots: s.slots,
      goal: s.goal,
    };
  } else if (subj === "scene") {
    s.drafts.scene = {
      layoutId: s.layoutId,
      themeFilter: s.themeFilter,
      sceneTypeFilter: s.sceneTypeFilter,
      sceneTimeFilter: s.sceneTimeFilter,
      styleFilter: s.styleFilter,
      backdropId: s.backdropId,
      customFlavors: [...s.customFlavors],
      customPalettePrompt: s.customPalettePrompt || "",
      customBackdropPrompt: s.customBackdropPrompt || "",
      activeRecipeId: s.activeRecipeId,
      activeRecipeIds: [...(s.activeRecipeIds || [])],
      recipeMultiMode: Boolean(s.recipeMultiMode),
      recipeComboTruncated: Boolean(s.recipeComboTruncated),
      recipesExpanded: Boolean(s.recipesExpanded),
      slots: s.slots,
      goal: s.goal,
    };
  } else if (subj === "prop") {
    s.drafts.prop = {
      layoutId: s.layoutId,
      themeFilter: s.themeFilter,
      propTypeFilter: s.propTypeFilter,
      propMaterialFilter: s.propMaterialFilter,
      styleFilter: s.styleFilter,
      backdropId: s.backdropId,
      customFlavors: [...s.customFlavors],
      customPalettePrompt: s.customPalettePrompt || "",
      customBackdropPrompt: s.customBackdropPrompt || "",
      activeRecipeId: s.activeRecipeId,
      activeRecipeIds: [...(s.activeRecipeIds || [])],
      recipeMultiMode: Boolean(s.recipeMultiMode),
      recipeComboTruncated: Boolean(s.recipeComboTruncated),
      recipesExpanded: Boolean(s.recipesExpanded),
      slots: s.slots,
      goal: s.goal,
    };
  } else {
    s.drafts.character = {
      layoutId: s.layoutId,
      themeFilter: s.themeFilter,
      genderFilter: s.genderFilter,
      ageBandFilter: s.ageBandFilter,
      styleFilter: s.styleFilter,
      backdropId: s.backdropId,
      flavorIds: [...s.flavorIds],
      customFlavors: [...s.customFlavors],
      motifId: s.motifId,
      paletteId: s.paletteId,
      emotionId: s.emotionId || "",
      emotionsExpanded: Boolean(s.emotionsExpanded),
      customPalettePrompt: s.customPalettePrompt || "",
      customBackdropPrompt: s.customBackdropPrompt || "",
      activeRecipeId: s.activeRecipeId,
      activeRecipeIds: [...(s.activeRecipeIds || [])],
      recipeMultiMode: Boolean(s.recipeMultiMode),
      recipeComboTruncated: Boolean(s.recipeComboTruncated),
      recipesExpanded: Boolean(s.recipesExpanded),
      slots: s.slots,
      goal: s.goal,
    };
  }
}

function switchStudioSubject(nextSubject) {
  const target = normalizeStudioSubject(nextSubject);
  if (state.studio.subjectType === target) {
    syncStudioSubjectUi();
    return;
  }
  snapshotCurrentStudioDraft();
  state.studio.subjectType = target;
  if (target === "monster") {
    const d = state.studio.drafts.monster || {
      layoutId: DEFAULT_MONSTER_LAYOUT_ID,
      themeFilter: "",
      bodyTypeFilter: "",
      sizeTierFilter: "",
      styleFilter: "",
      backdropId: "",
      customFlavors: [],
      customPalettePrompt: "",
      customBackdropPrompt: "",
      activeRecipeId: "",
      activeRecipeIds: [],
      recipeMultiMode: false,
      recipeComboTruncated: false,
      recipesExpanded: false,
      slots: createInitialMonsterSlotState(),
      goal: "",
    };
    state.studio.layoutId = d.layoutId || DEFAULT_MONSTER_LAYOUT_ID;
    state.studio.zoomingLayoutId = state.studio.layoutId;
    state.studio.themeFilter = d.themeFilter || "";
    state.studio.bodyTypeFilter = d.bodyTypeFilter || "";
    state.studio.sizeTierFilter = d.sizeTierFilter || "";
    state.studio.styleFilter = d.styleFilter || "";
    state.studio.backdropId = d.backdropId || "";
    state.studio.flavorIds = [];
    state.studio.customFlavors = Array.isArray(d.customFlavors) ? [...d.customFlavors] : [];
    state.studio.motifId = "";
    state.studio.paletteId = "";
    state.studio.emotionId = "";
    state.studio.customPalettePrompt = d.customPalettePrompt || "";
    state.studio.customBackdropPrompt = d.customBackdropPrompt || "";
    state.studio.activeRecipeIds = Array.isArray(d.activeRecipeIds) ? [...d.activeRecipeIds] : d.activeRecipeId ? [d.activeRecipeId] : [];
    state.studio.activeRecipeId = state.studio.activeRecipeIds[0] || "";
    state.studio.recipeMultiMode = Boolean(d.recipeMultiMode);
    state.studio.recipeComboTruncated = Boolean(d.recipeComboTruncated);
    state.studio.recipesExpanded = Boolean(d.recipesExpanded);
    state.studio.recipeShowAllThemes = false;
    state.studio.slots = d.slots || createInitialMonsterSlotState();
    state.studio.goal = d.goal || "";
  } else if (target === "scene") {
    const d = state.studio.drafts.scene || {
      layoutId: DEFAULT_SCENE_LAYOUT_ID,
      themeFilter: "",
      sceneTypeFilter: "",
      sceneTimeFilter: "",
      styleFilter: "",
      backdropId: "",
      customFlavors: [],
      customPalettePrompt: "",
      customBackdropPrompt: "",
      activeRecipeId: "",
      activeRecipeIds: [],
      recipeMultiMode: false,
      recipeComboTruncated: false,
      recipesExpanded: false,
      slots: createInitialSceneSlotState(),
      goal: "",
    };
    state.studio.layoutId = d.layoutId || DEFAULT_SCENE_LAYOUT_ID;
    state.studio.zoomingLayoutId = state.studio.layoutId;
    state.studio.themeFilter = d.themeFilter || "";
    state.studio.sceneTypeFilter = d.sceneTypeFilter || "";
    state.studio.sceneTimeFilter = d.sceneTimeFilter || "";
    state.studio.styleFilter = d.styleFilter || "";
    state.studio.backdropId = d.backdropId || "";
    state.studio.flavorIds = [];
    state.studio.customFlavors = Array.isArray(d.customFlavors) ? [...d.customFlavors] : [];
    state.studio.motifId = "";
    state.studio.paletteId = "";
    state.studio.emotionId = "";
    state.studio.customPalettePrompt = d.customPalettePrompt || "";
    state.studio.customBackdropPrompt = d.customBackdropPrompt || "";
    state.studio.activeRecipeIds = Array.isArray(d.activeRecipeIds) ? [...d.activeRecipeIds] : d.activeRecipeId ? [d.activeRecipeId] : [];
    state.studio.activeRecipeId = state.studio.activeRecipeIds[0] || "";
    state.studio.recipeMultiMode = Boolean(d.recipeMultiMode);
    state.studio.recipeComboTruncated = Boolean(d.recipeComboTruncated);
    state.studio.recipesExpanded = Boolean(d.recipesExpanded);
    state.studio.recipeShowAllThemes = false;
    state.studio.slots = d.slots || createInitialSceneSlotState();
    state.studio.goal = d.goal || "";
  } else if (target === "prop") {
    const d = state.studio.drafts.prop || {
      layoutId: DEFAULT_PROP_LAYOUT_ID,
      themeFilter: "",
      propTypeFilter: "",
      propMaterialFilter: "",
      styleFilter: "",
      backdropId: "",
      customFlavors: [],
      customPalettePrompt: "",
      customBackdropPrompt: "",
      activeRecipeId: "",
      activeRecipeIds: [],
      recipeMultiMode: false,
      recipeComboTruncated: false,
      recipesExpanded: false,
      slots: createInitialPropSlotState(),
      goal: "",
    };
    state.studio.layoutId = d.layoutId || DEFAULT_PROP_LAYOUT_ID;
    state.studio.zoomingLayoutId = state.studio.layoutId;
    state.studio.themeFilter = d.themeFilter || "";
    state.studio.propTypeFilter = d.propTypeFilter || "";
    state.studio.propMaterialFilter = d.propMaterialFilter || "";
    state.studio.styleFilter = d.styleFilter || "";
    state.studio.backdropId = d.backdropId || "";
    state.studio.flavorIds = [];
    state.studio.customFlavors = Array.isArray(d.customFlavors) ? [...d.customFlavors] : [];
    state.studio.motifId = "";
    state.studio.paletteId = "";
    state.studio.emotionId = "";
    state.studio.customPalettePrompt = d.customPalettePrompt || "";
    state.studio.customBackdropPrompt = d.customBackdropPrompt || "";
    state.studio.activeRecipeIds = Array.isArray(d.activeRecipeIds) ? [...d.activeRecipeIds] : d.activeRecipeId ? [d.activeRecipeId] : [];
    state.studio.activeRecipeId = state.studio.activeRecipeIds[0] || "";
    state.studio.recipeMultiMode = Boolean(d.recipeMultiMode);
    state.studio.recipeComboTruncated = Boolean(d.recipeComboTruncated);
    state.studio.recipesExpanded = Boolean(d.recipesExpanded);
    state.studio.recipeShowAllThemes = false;
    state.studio.slots = d.slots || createInitialPropSlotState();
    state.studio.goal = d.goal || "";
  } else {
    const d = state.studio.drafts.character || {
      layoutId: DEFAULT_CHARACTER_LAYOUT_ID,
      themeFilter: "",
      genderFilter: "",
      ageBandFilter: "",
      styleFilter: "",
      backdropId: "",
      flavorIds: [],
      customFlavors: [],
      motifId: "",
      paletteId: "",
      emotionId: "",
      emotionsExpanded: false,
      activeRecipeId: "",
      activeRecipeIds: [],
      recipeMultiMode: false,
      recipeComboTruncated: false,
      recipesExpanded: false,
      slots: createInitialSlotState(),
      goal: "",
    };
    state.studio.layoutId = d.layoutId || DEFAULT_CHARACTER_LAYOUT_ID;
    state.studio.zoomingLayoutId = state.studio.layoutId;
    state.studio.themeFilter = d.themeFilter || "";
    state.studio.genderFilter = d.genderFilter || "";
    state.studio.ageBandFilter = d.ageBandFilter || "";
    state.studio.styleFilter = d.styleFilter || "";
    state.studio.backdropId = d.backdropId || "";
    state.studio.flavorIds = Array.isArray(d.flavorIds) ? [...d.flavorIds] : [];
    state.studio.customFlavors = Array.isArray(d.customFlavors) ? [...d.customFlavors] : [];
    state.studio.motifId = d.motifId || "";
    state.studio.paletteId = d.paletteId || "";
    state.studio.emotionId = d.emotionId || "";
    state.studio.emotionsExpanded = Boolean(d.emotionsExpanded);
    state.studio.customPalettePrompt = d.customPalettePrompt || "";
    state.studio.customBackdropPrompt = d.customBackdropPrompt || "";
    state.studio.activeRecipeIds = Array.isArray(d.activeRecipeIds) ? [...d.activeRecipeIds] : d.activeRecipeId ? [d.activeRecipeId] : [];
    state.studio.activeRecipeId = state.studio.activeRecipeIds[0] || "";
    state.studio.recipeMultiMode = Boolean(d.recipeMultiMode);
    state.studio.recipeComboTruncated = Boolean(d.recipeComboTruncated);
    state.studio.recipesExpanded = Boolean(d.recipesExpanded);
    state.studio.recipeShowAllThemes = false;
    state.studio.slots = d.slots || createInitialSlotState();
    state.studio.goal = d.goal || "";
  }
  if (els.studioGoal && document.activeElement !== els.studioGoal) {
    els.studioGoal.value = state.studio.goal;
  }
  state.studio.finalPrompt = assembleSubjectPrompt(
    state.studio.subjectType,
    state.studio.layoutId,
    state.studio.slots,
    state.studio.goal,
    state.studio.styleFilter,
    getCurrentStudioIdentity(),
    getCurrentStudioAesthetic()
  );
  syncStudioSubjectUi();
}

function syncStudioSubjectUi() {
  const subj = normalizeStudioSubject(state.studio.subjectType);
  const isChar = subj === "character";
  const isMonster = subj === "monster";
  const isScene = subj === "scene";
  const isProp = subj === "prop";
  if (els.studioSubjectTabs) {
    for (const btn of els.studioSubjectTabs.querySelectorAll("[data-studio-subject]")) {
      const active = btn.dataset.studioSubject === subj;
      btn.className = active ? "pill-btn active" : "pill-btn";
      btn.setAttribute("aria-selected", String(active));
    }
  }
  const keyPrefix = isMonster ? "monster" : isScene ? "scene" : isProp ? "prop" : "";
  if (els.studioSubtitle) {
    els.studioSubtitle.textContent = i18n.t(keyPrefix ? `studio.${keyPrefix}Step2Desc` : "studio.step2Desc");
  }
  if (els.step1Title) {
    els.step1Title.textContent = i18n.t(keyPrefix ? `studio.${keyPrefix}Step1Title` : "studio.step1Title");
  }
  if (els.step1Desc) {
    els.step1Desc.textContent = i18n.t(keyPrefix ? `studio.${keyPrefix}Step1Desc` : "studio.step1Desc");
  }
  if (els.step2Title) {
    els.step2Title.textContent = i18n.t(keyPrefix ? `studio.${keyPrefix}Step2Title` : "studio.step2Title");
  }
  if (els.step2Desc) {
    els.step2Desc.textContent = i18n.t(keyPrefix ? `studio.${keyPrefix}Step2Desc` : "studio.step2Desc");
  }
  if (els.step3OutfitTitle) {
    els.step3OutfitTitle.textContent = i18n.t(keyPrefix ? `studio.${keyPrefix}Step3OutfitTitle` : "studio.step3OutfitTitle");
  }
  if (els.step3OutfitDesc) {
    els.step3OutfitDesc.textContent = i18n.t(keyPrefix ? `studio.${keyPrefix}Step3OutfitDesc` : "studio.step3OutfitDesc");
  }
  if (els.step4EmotionCard) {
    els.step4EmotionCard.hidden = !isChar;
  }
  if (els.studioEmotionRow) {
    els.studioEmotionRow.hidden = !isChar || Boolean(state.studio.step4Collapsed);
  }
  if (els.stepGenBadge) {
    els.stepGenBadge.textContent = isChar ? "05" : "04";
  }
  if (els.stepOutputBadge) {
    els.stepOutputBadge.textContent = isChar ? "06" : "05";
  }
  if (els.mixSlotsCaption) {
    els.mixSlotsCaption.textContent = i18n.t(
      isScene ? "studio.sceneSlotsCaption" : isProp ? "studio.propSlotsCaption" : "studio.slotsCaption"
    );
  }
  if (els.studioGoal) {
    els.studioGoal.placeholder = i18n.t(keyPrefix ? `studio.${keyPrefix}GoalPlaceholder` : "studio.goalPlaceholder");
  }
  if (els.mixerCharacterChoices) els.mixerCharacterChoices.hidden = !isChar;
  if (els.mixerMonsterChoices) els.mixerMonsterChoices.hidden = !isMonster;
  if (els.mixerSceneChoices) els.mixerSceneChoices.hidden = !isScene;
  if (els.mixerPropChoices) els.mixerPropChoices.hidden = !isProp;
  if (els.aestheticWorkbench) {
    els.aestheticWorkbench.hidden = false;
    for (const row of els.aestheticWorkbench.querySelectorAll('[data-char-only="true"]')) {
      row.hidden = !isChar;
    }
  }
  if (els.aestheticWbTitle) {
    els.aestheticWbTitle.textContent = i18n.t(
      keyPrefix ? `studio.${keyPrefix}AestheticTitle` : "studio.aestheticTitle"
    );
  }
  if (els.layoutGrid) els.layoutGrid.classList.toggle("is-monster-grid", !isChar);
  syncLayouts();
  syncAestheticWorkbench();
  syncSlots();
  syncGoalPresets();
  syncCandidatePromptLengthIndicators(els.finalPrompt.value);
  syncStudioQuoteAndAgentButtons();
}

function syncGoalPresets() {
  const container = els.studioGoalPresets;
  if (!container) return;
  const loc = i18n.getLocale();
  const presets = getGoalPresetsForSubject(state.studio.subjectType);
  const currentGoal = String(state.studio.goal || "");
  const busy = Boolean(state.studio.aiDrafting);
  reconcileKeyedChildren(container, presets, {
    getKey: (preset) => preset.id,
    createNode: (preset) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "goal-preset-chip";
      btn.dataset.goalPresetId = preset.id;
      btn.addEventListener("click", () => {
        if (state.studio.aiDrafting) return;
        const nextGoal = toggleGoalPresetInText(state.studio.goal, preset, i18n.getLocale());
        state.studio.goal = nextGoal;
        if (els.studioGoal) els.studioGoal.value = nextGoal;
        syncGoalPresets();
        syncStudioQuoteAndAgentButtons();
      });
      return btn;
    },
    updateNode: (btn, preset) => {
      const active = isGoalPresetActive(currentGoal, preset);
      const label = getGoalPresetLabel(preset, loc);
      const fullText = getGoalPresetText(preset, loc);
      if (btn.textContent !== label) btn.textContent = label;
      if (btn.title !== fullText) btn.title = fullText;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
      btn.disabled = busy;
    },
  });
  if (els.btnClearGoal) {
    els.btnClearGoal.hidden = !currentGoal.trim();
    els.btnClearGoal.disabled = busy;
  }
}

function applyMixerFilterChange() {
  const subj = normalizeStudioSubject(state.studio.subjectType);
  const specs = getSlotSpecsForSubject(subj);
  for (const spec of specs) {
    const slot = state.studio.slots[spec.key];
    if (!slot || slot.locked) continue;
    const pool =
      subj === "monster"
        ? getMonsterPoolForSlot(spec.key, {
            theme: state.studio.themeFilter,
            bodyType: state.studio.bodyTypeFilter,
            sizeTier: state.studio.sizeTierFilter,
            style: state.studio.styleFilter,
          })
        : subj === "scene"
          ? getScenePoolForSlot(spec.key, {
              theme: state.studio.themeFilter,
              sceneType: state.studio.sceneTypeFilter,
              sceneTime: state.studio.sceneTimeFilter,
              style: state.studio.styleFilter,
            })
          : subj === "prop"
            ? getPropPoolForSlot(spec.key, {
                theme: state.studio.themeFilter,
                propType: state.studio.propTypeFilter,
                propMaterial: state.studio.propMaterialFilter,
                style: state.studio.styleFilter,
              })
            : getPoolForSlot(spec.key, {
                theme: state.studio.themeFilter,
                gender: state.studio.genderFilter,
                ageBand: state.studio.ageBandFilter,
                style: state.studio.styleFilter,
                preferExplicitAge: true,
              });
    if (!pool.length) continue;
    const current = String(slot.value || "").trim();
    const stillMatches = pool.some((p) => String(p.description || "").trim() === current);
    const isKnown =
      subj === "monster"
        ? isKnownMonsterSlotPreset(spec.key, current)
        : subj === "scene"
          ? isKnownSceneSlotPreset(spec.key, current)
          : subj === "prop"
            ? isKnownPropSlotPreset(spec.key, current)
            : isKnownSlotPreset(spec.key, current);
    if (!stillMatches && isKnown) {
      slot.value = pool[0].description;
    }
  }
  state.studio.finalPrompt = assembleSubjectPrompt(
    subj,
    state.studio.layoutId,
    state.studio.slots,
    state.studio.goal,
    state.studio.styleFilter,
    getCurrentStudioIdentity(),
    getCurrentStudioAesthetic()
  );
  syncSlots();
}

function resetStudioAestheticModifiers() {
  state.studio.backdropId = "";
  state.studio.flavorIds = [];
  state.studio.customFlavors = [];
  state.studio.motifId = "";
  state.studio.paletteId = "";
  state.studio.customPalettePrompt = "";
  state.studio.customBackdropPrompt = "";
}

function handleStudioThemeSelect(nextTheme) {
  const cleanTheme = String(nextTheme || "").trim();
  if (state.studio.themeFilter === cleanTheme) return;
  state.studio.themeFilter = cleanTheme;
  state.studio.recipeShowAllThemes = false;
  applyMixerFilterChange();
  syncMixerFilters();
  syncStudioQuoteAndAgentButtons();
}

function canShowCrossStyleToggle() {
  return Boolean(canGenerate() && state.studioConfig?.llmConfigured);
}

function isStudioAiDraftEffective() {
  return Boolean(canGenerate() && (state.studio.aiDraftEnabled || (state.studio.recipeCrossStyleAi && canShowCrossStyleToggle())));
}

function isCrossStyleRecipesUnlocked() {
  return Boolean(canShowCrossStyleToggle() && state.studio.recipeCrossStyleAi);
}

function getShortStyleBadgeLabel(style, loc = "zh") {
  const norm = normalizeCanonicalStyle(style);
  if (loc === "zh") {
    if (norm === "真人写实") return "写实";
    if (norm === "半写实国漫") return "国漫";
    if (norm === "3D 卡通") return "卡通";
    return norm || "";
  }
  if (norm === "真人写实") return "Realism";
  if (norm === "半写实国漫") return "Guoman";
  if (norm === "3D 卡通") return "3D Toon";
  return CATALOG_VALUE_EN_MAP[norm] || norm || "";
}

function hasActiveCrossStyleRecipes(subjectType = state.studio.subjectType) {
  const targetStyle = normalizeCanonicalStyle(state.studio.styleFilter);
  if (!targetStyle) return false;
  const selected = resolveSelectedStudioRecipes(subjectType);
  return selected.some((r) => {
    const rs = normalizeCanonicalStyle(r?.style);
    return Boolean(rs && rs !== targetStyle);
  });
}

function handleStudioStyleSelect(nextStyle) {
  const cleanStyle = normalizeCanonicalStyle(nextStyle);
  if (state.studio.styleFilter === cleanStyle) return;
  const subj = normalizeStudioSubject(state.studio.subjectType);
  const activeRecipes = resolveSelectedStudioRecipes(subj);
  const hadActiveRecipe = activeRecipes.length > 0 || Boolean(state.studio.activeRecipeId || state.studio.activeRecipeIds?.length);
  const hasIncompatibleRecipe =
    hadActiveRecipe &&
    (!cleanStyle ||
      activeRecipes.some((r) => normalizeCanonicalStyle(r.style) !== cleanStyle));
  const keepForAiCrossStyle = Boolean(cleanStyle && isCrossStyleRecipesUnlocked() && hadActiveRecipe && hasIncompatibleRecipe);

  state.studio.styleFilter = cleanStyle;
  state.studio.recipeShowAllThemes = false;

  let clearedRecipe = false;
  let strippedCount = 0;
  if (hasIncompatibleRecipe && !keepForAiCrossStyle) {
    clearStudioActiveRecipes();
    resetStudioAestheticModifiers();
    clearedRecipe = true;
  } else if (cleanStyle) {
    const prevFlavors = state.studio.flavorIds.length;
    const prevCustom = state.studio.customFlavors.length;
    state.studio.flavorIds = filterFlavorIdsForStyle(state.studio.flavorIds, cleanStyle);
    state.studio.customFlavors = sanitizeCustomFlavorsForStyle(state.studio.customFlavors, cleanStyle);
    strippedCount = prevFlavors - state.studio.flavorIds.length + (prevCustom - state.studio.customFlavors.length);
  }

  applyMixerFilterChange();
  syncMixerFilters();
  syncStudioQuoteAndAgentButtons();

  if (keepForAiCrossStyle) {
    showToast(i18n.t("studio.styleSwitchedAiKeepRecipeToast", { style: cleanStyle }));
  } else if (clearedRecipe && cleanStyle) {
    showToast(i18n.t("studio.styleSwitchedClearedRecipeToast", { style: cleanStyle }));
  } else if (strippedCount > 0 && cleanStyle) {
    showToast(i18n.t("studio.styleSwitchedStrippedFlavorsToast", { style: cleanStyle, count: strippedCount }));
  }
}

function renderChoicePills(container, items, { getActive, onSelect }) {
  const syncBtn = (btn, item) => {
    const active = getActive(item);
    btn.className = active ? "choice-pill active" : "choice-pill";
    btn.setAttribute("aria-checked", String(active));
    btn.textContent = item.label;
  };
  reconcileKeyedChildren(container, items, {
    getKey: (item) => item.key,
    createNode: (item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("role", "radio");
      btn.addEventListener("click", () => {
        onSelect(item);
      });
      syncBtn(btn, item);
      return btn;
    },
    updateNode: syncBtn,
  });
}

function syncMixerFilters() {
  const loc = i18n.getLocale();
  const subj = normalizeStudioSubject(state.studio.subjectType);
  const trVal = (v) => (loc === "zh" ? v : CATALOG_VALUE_EN_MAP[v] || v);
  const styleAutoLabel = i18n.t("studio.styleAuto");

  if (subj === "scene") {
    const sThemes = [
      { key: "__all__", val: "", label: loc === "zh" ? "全部题材" : "All Themes" },
      ...sceneThemeOptions.filter((t) => t !== "其他").map((t) => ({ key: t, val: t, label: trVal(t) })),
    ];
    if (els.mixerSceneThemePills) {
      renderChoicePills(els.mixerSceneThemePills, sThemes, {
        getActive: (item) => state.studio.themeFilter === item.val,
        onSelect: (item) => handleStudioThemeSelect(item.val),
      });
    }
    const sTypes = [
      { key: "__all__", val: "", label: loc === "zh" ? "全部类型" : "Any Type" },
      ...sceneTypeOptions.map((t) => ({ key: t, val: t, label: trVal(t) })),
    ];
    if (els.mixerSceneTypePills) {
      renderChoicePills(els.mixerSceneTypePills, sTypes, {
        getActive: (item) => state.studio.sceneTypeFilter === item.val,
        onSelect: (item) => {
          if (state.studio.sceneTypeFilter === item.val) return;
          state.studio.sceneTypeFilter = item.val;
          applyMixerFilterChange();
        },
      });
    }
    const sTimes = [
      { key: "__all__", val: "", label: loc === "zh" ? "全部天时" : "Any Time" },
      ...sceneTimeOptions.map((t) => ({ key: t, val: t, label: trVal(t) })),
    ];
    if (els.mixerSceneTimePills) {
      renderChoicePills(els.mixerSceneTimePills, sTimes, {
        getActive: (item) => state.studio.sceneTimeFilter === item.val,
        onSelect: (item) => {
          if (state.studio.sceneTimeFilter === item.val) return;
          state.studio.sceneTimeFilter = item.val;
          applyMixerFilterChange();
        },
      });
    }
    const sStyles = [
      { key: "__auto__", val: "", label: styleAutoLabel },
      ...sceneStyleOptions.map((st) => ({ key: st, val: st, label: trVal(st) })),
    ];
    if (els.mixerSceneStylePills) {
      renderChoicePills(els.mixerSceneStylePills, sStyles, {
        getActive: (item) => state.studio.styleFilter === item.val,
        onSelect: (item) => handleStudioStyleSelect(item.val),
      });
    }
    syncAestheticWorkbench();
    return;
  }

  if (subj === "prop") {
    const pThemes = [
      { key: "__all__", val: "", label: loc === "zh" ? "全部题材" : "All Themes" },
      ...propThemeOptions.filter((t) => t !== "其他").map((t) => ({ key: t, val: t, label: trVal(t) })),
    ];
    if (els.mixerPropThemePills) {
      renderChoicePills(els.mixerPropThemePills, pThemes, {
        getActive: (item) => state.studio.themeFilter === item.val,
        onSelect: (item) => handleStudioThemeSelect(item.val),
      });
    }
    const pTypes = [
      { key: "__all__", val: "", label: loc === "zh" ? "全部品类" : "Any Category" },
      ...propTypeOptions.map((t) => ({ key: t, val: t, label: trVal(t) })),
    ];
    if (els.mixerPropTypePills) {
      renderChoicePills(els.mixerPropTypePills, pTypes, {
        getActive: (item) => state.studio.propTypeFilter === item.val,
        onSelect: (item) => {
          if (state.studio.propTypeFilter === item.val) return;
          state.studio.propTypeFilter = item.val;
          applyMixerFilterChange();
        },
      });
    }
    const pMats = [
      { key: "__all__", val: "", label: loc === "zh" ? "全部材质" : "Any Material" },
      ...propMaterialOptions.map((t) => ({ key: t, val: t, label: trVal(t) })),
    ];
    if (els.mixerPropMaterialPills) {
      renderChoicePills(els.mixerPropMaterialPills, pMats, {
        getActive: (item) => state.studio.propMaterialFilter === item.val,
        onSelect: (item) => {
          if (state.studio.propMaterialFilter === item.val) return;
          state.studio.propMaterialFilter = item.val;
          applyMixerFilterChange();
        },
      });
    }
    const pStyles = [
      { key: "__auto__", val: "", label: styleAutoLabel },
      ...propStyleOptions.map((st) => ({ key: st, val: st, label: trVal(st) })),
    ];
    if (els.mixerPropStylePills) {
      renderChoicePills(els.mixerPropStylePills, pStyles, {
        getActive: (item) => state.studio.styleFilter === item.val,
        onSelect: (item) => handleStudioStyleSelect(item.val),
      });
    }
    syncAestheticWorkbench();
    return;
  }

  if (subj === "monster") {
    const mThemes = [
      { key: "__all__", val: "", label: loc === "zh" ? "全部题材" : "All Themes" },
      ...monsterThemeOptions
        .filter((t) => t !== "其他")
        .map((t) => ({ key: t, val: t, label: trVal(t) })),
    ];
    if (els.mixerMonsterThemePills) {
      renderChoicePills(els.mixerMonsterThemePills, mThemes, {
        getActive: (item) => state.studio.themeFilter === item.val,
        onSelect: (item) => handleStudioThemeSelect(item.val),
      });
    }
    const bodies = [
      { key: "__all__", val: "", label: loc === "zh" ? "全部体态" : "Any Body" },
      ...monsterBodyTypes.map((b) => ({ key: b, val: b, label: trVal(b) })),
    ];
    if (els.mixerBodyTypePills) {
      renderChoicePills(els.mixerBodyTypePills, bodies, {
        getActive: (item) => state.studio.bodyTypeFilter === item.val,
        onSelect: (item) => {
          if (state.studio.bodyTypeFilter === item.val) return;
          state.studio.bodyTypeFilter = item.val;
          applyMixerFilterChange();
        },
      });
    }
    const sizes = [
      { key: "__all__", val: "", label: loc === "zh" ? "全部体型" : "Any Size" },
      ...monsterSizeTiers.map((s) => ({ key: s, val: s, label: trVal(s) })),
    ];
    if (els.mixerSizeTierPills) {
      renderChoicePills(els.mixerSizeTierPills, sizes, {
        getActive: (item) => state.studio.sizeTierFilter === item.val,
        onSelect: (item) => {
          if (state.studio.sizeTierFilter === item.val) return;
          state.studio.sizeTierFilter = item.val;
          applyMixerFilterChange();
        },
      });
    }
    const mStyles = [
      { key: "__auto__", val: "", label: styleAutoLabel },
      ...monsterStyleOptions.map((st) => ({ key: st, val: st, label: trVal(st) })),
    ];
    if (els.mixerMonsterStylePills) {
      renderChoicePills(els.mixerMonsterStylePills, mStyles, {
        getActive: (item) => state.studio.styleFilter === item.val,
        onSelect: (item) => handleStudioStyleSelect(item.val),
      });
    }
    syncAestheticWorkbench();
    return;
  }

  const themeEnMap = {
    "现代都市": "Modern Urban",
    "古风仙侠": "Xianxia / Historical",
    "西方奇幻": "Western Fantasy",
    "赛博科幻": "Cyberpunk / Sci-Fi",
    "民国复古": "Vintage Republic",
  };
  const themes = [
    { key: "__all__", val: "", label: loc === "zh" ? "全部题材" : "All Themes" },
    ...listPartThemes().map((t) => ({
      key: t,
      val: t,
      label: loc === "zh" ? t : themeEnMap[t] || t,
    })),
  ];
  renderChoicePills(els.mixerThemePills, themes, {
    getActive: (item) => state.studio.themeFilter === item.val,
    onSelect: (item) => handleStudioThemeSelect(item.val),
  });

  const genders = [
    { key: "__all__", val: "", label: loc === "zh" ? "随机男女" : "Random" },
    { key: "女", val: "女", label: loc === "zh" ? "女" : "Female" },
    { key: "男", val: "男", label: loc === "zh" ? "男" : "Male" },
    { key: "mix", val: "mix", label: loc === "zh" ? "自由混搭" : "Cross-Mix" },
  ];
  renderChoicePills(els.mixerGenderPills, genders, {
    getActive: (item) => state.studio.genderFilter === item.val,
    onSelect: (item) => {
      if (state.studio.genderFilter === item.val) return;
      state.studio.genderFilter = item.val;
      applyMixerFilterChange();
    },
  });
  if (els.mixGenderMixHint) {
    els.mixGenderMixHint.hidden = state.studio.genderFilter !== "mix";
  }

  const ageLabels = {
    "": { en: "Auto", zh: "自动" },
    "儿童": { en: "Child", zh: "儿童" },
    "少年": { en: "Teen", zh: "少年" },
    "青年": { en: "Young Adult", zh: "青年" },
    "中年": { en: "Middle-Aged", zh: "中年" },
    "老年": { en: "Senior", zh: "老年" },
  };
  const ages = AGE_BANDS.map((band) => ({
    key: band || "__auto__",
    val: band,
    label: loc === "zh" ? ageLabels[band]?.zh || band : ageLabels[band]?.en || band,
  }));
  renderChoicePills(els.mixerAgePills, ages, {
    getActive: (item) => state.studio.ageBandFilter === item.val,
    onSelect: (item) => {
      if (state.studio.ageBandFilter === item.val) return;
      state.studio.ageBandFilter = item.val;
      applyMixerFilterChange();
    },
  });

  if (els.mixerStylePills) {
    const cStyles = [
      { key: "__auto__", val: "", label: styleAutoLabel },
      ...characterStyleOptions.map((st) => ({ key: st, val: st, label: trVal(st) })),
    ];
    renderChoicePills(els.mixerStylePills, cStyles, {
      getActive: (item) => state.studio.styleFilter === item.val,
      onSelect: (item) => handleStudioStyleSelect(item.val),
    });
  }

  syncAestheticWorkbench();
}

function clearStudioActiveRecipes() {
  state.studio.activeRecipeId = "";
  state.studio.activeRecipeIds = [];
  state.studio.recipeComboTruncated = false;
}

function resolveSelectedStudioRecipes(subjectType = state.studio.subjectType) {
  const subj = normalizeStudioSubject(subjectType);
  const allMerged = mergeMasterRecipes(state.dynamicRecipes, state.dynamicRecipeManagedSlugs, {
    subjectType: subj,
  });
  const ids = Array.isArray(state.studio.activeRecipeIds) && state.studio.activeRecipeIds.length
    ? state.studio.activeRecipeIds
    : state.studio.activeRecipeId
      ? [state.studio.activeRecipeId]
      : [];
  const out = [];
  for (const id of ids) {
    const found = allMerged.find((r) => r.id === id || r.slug === id);
    if (found && !out.includes(found)) out.push(found);
  }
  return out;
}

function applyBlendedMasterRecipes(recipesList, targetSubject, { isTrial = false, silent = false } = {}) {
  const subj = normalizeStudioSubject(targetSubject);
  if (state.studio.subjectType !== subj) {
    switchStudioSubject(subj);
  }
  const loc = i18n.getLocale();
  const blended = blendMasterRecipes(recipesList, subj);
  if (!blended.primary) {
    clearStudioActiveRecipes();
    resetStudioAestheticModifiers();
    applyMixerFilterChange();
    syncMixerFilters();
    syncStudioQuoteAndAgentButtons();
    return;
  }
  const prevLockedStyle = normalizeCanonicalStyle(state.studio.styleFilter);
  const crossUnlocked = isCrossStyleRecipesUnlocked();
  const isCrossStyleApply = Boolean(
    !isTrial &&
      prevLockedStyle &&
      crossUnlocked &&
      Array.isArray(recipesList) &&
      recipesList.some((r) => {
        const rs = normalizeCanonicalStyle(r?.style);
        return Boolean(rs && rs !== prevLockedStyle);
      })
  );
  state.studio.activeRecipeIds = blended.recipeIds.slice(0, MAX_COMBO_RECIPES);
  state.studio.activeRecipeId = state.studio.activeRecipeIds[0] || "";
  state.studio.recipeComboTruncated = blended.truncatedFlavorIds + blended.truncatedCustomFlavors > 0;
  const blendedStyle = normalizeCanonicalStyle(blended.style);
  if (isCrossStyleApply) {
    // Keep user's locked Art Style (e.g. 真人写实); recipeCrossStyleAi already routes generation to AI Draft
    state.studio.styleFilter = prevLockedStyle;
  } else if (blendedStyle) {
    state.studio.styleFilter = blendedStyle;
  }
  if (state.studio.themeFilter && blended.theme && state.studio.themeFilter !== blended.theme && !crossUnlocked) {
    // Keep cross-theme selection visible when user explicitly expanded all themes
    state.studio.recipeShowAllThemes = true;
  }
  const allMerged = mergeMasterRecipes(state.dynamicRecipes, state.dynamicRecipeManagedSlugs, {
    subjectType: subj,
  });
  const filteredAfterApply = filterMasterRecipes(allMerged, {
    theme: state.studio.themeFilter,
    style: state.studio.styleFilter,
    showAllThemes: crossUnlocked || Boolean(state.studio.recipeShowAllThemes),
    allowCrossStyle: Boolean(state.studio.styleFilter && crossUnlocked),
  }).items;
  for (const rid of state.studio.activeRecipeIds) {
    const pickedIdx = filteredAfterApply.findIndex((r) => r.id === rid || r.slug === rid);
    if (pickedIdx >= 6) {
      state.studio.recipesExpanded = true;
      break;
    }
  }
  if (subj === "monster") {
    if (blended.bodyType) state.studio.bodyTypeFilter = blended.bodyType;
    if (blended.sizeTier) state.studio.sizeTierFilter = blended.sizeTier;
  }
  state.studio.backdropId = blended.backdropId || "";
  state.studio.flavorIds =
    subj === "character" ? filterFlavorIdsForStyle(blended.flavorIds, state.studio.styleFilter) : [];
  state.studio.customFlavors = sanitizeCustomFlavorsForStyle(blended.customFlavors, state.studio.styleFilter);
  state.studio.motifId = subj === "character" ? blended.motifId || "" : "";
  state.studio.paletteId = subj === "character" ? blended.paletteId || "" : "";
  state.studio.customPalettePrompt = blended.palettePrompt || "";
  state.studio.customBackdropPrompt = blended.backdropPrompt || "";
  if (blended.layoutId) {
    const lay = findAnyLayout(blended.layoutId);
    if (lay) {
      state.studio.layoutId = lay.id;
    }
  }
  applyMixerFilterChange();
  syncMixerFilters();
  syncLayouts();
  syncStudioQuoteAndAgentButtons();
  if (!silent) {
    const primaryName = loc === "zh" ? blended.primary.labelZh : blended.primary.labelEn || blended.primary.labelZh;
    if (isCrossStyleApply) {
      const targetStyleLabel = loc === "zh" ? prevLockedStyle : CATALOG_VALUE_EN_MAP[prevLockedStyle] || prevLockedStyle;
      showToast(i18n.t("studio.recipeCrossStyleAppliedToast", { name: primaryName, style: targetStyleLabel }));
    } else if (blended.recipeIds.length >= 2) {
      showToast(i18n.t("studio.recipeComboAppliedToast", { count: blended.recipeIds.length, primary: primaryName }));
    } else {
      showToast(i18n.t(isTrial ? "studio.recipeTrialToast" : "studio.recipeAppliedToast", { name: primaryName }));
    }
  }
}

function applyMasterRecipe(recipe, { isTrial = false } = {}) {
  if (!recipe) return;
  const targetSubject = normalizeStudioSubject(recipe.subjectType);
  if (state.studio.subjectType !== targetSubject) {
    switchStudioSubject(targetSubject);
  }
  const rid = recipe.id || recipe.slug || "";
  const curSelected = resolveSelectedStudioRecipes(targetSubject);
  const existsIdx = curSelected.findIndex((r) => (r.id || r.slug) === rid || r.slug === rid || r.id === rid);
  if (!isTrial && state.studio.recipeMultiMode) {
    if (existsIdx >= 0) {
      const next = curSelected.filter((_, idx) => idx !== existsIdx);
      applyBlendedMasterRecipes(next, targetSubject, { silent: next.length === 0 });
      return;
    }
    if (curSelected.length >= 1 && !isCrossStyleRecipesUnlocked()) {
      const primaryStyle = normalizeCanonicalStyle(curSelected[0]?.style);
      const nextStyle = normalizeCanonicalStyle(recipe.style);
      if (primaryStyle && nextStyle && primaryStyle !== nextStyle) {
        showToast(i18n.t("studio.recipeMultiStyleMismatchToast", { style: primaryStyle }), true);
        return;
      }
    }
    if (curSelected.length >= MAX_COMBO_RECIPES) {
      showToast(i18n.t("studio.recipeMultiLimitToast"), true);
      return;
    }
    applyBlendedMasterRecipes([...curSelected, recipe], targetSubject);
    return;
  }
  if (!isTrial && existsIdx >= 0 && curSelected.length === 1) {
    const loc = i18n.getLocale();
    const recName = loc === "zh" ? recipe.labelZh : recipe.labelEn || recipe.labelZh;
    applyBlendedMasterRecipes([], targetSubject, { silent: true });
    showToast(i18n.t("studio.recipeDeselectedToast", { name: recName }));
    return;
  }
  applyBlendedMasterRecipes([recipe], targetSubject, { isTrial });
}

function syncAestheticWorkbench() {
  if (!els.aestheticWorkbench) return;
  const loc = i18n.getLocale();
  const subj = normalizeStudioSubject(state.studio.subjectType);
  const isChar = subj === "character";
  const keyPrefix = subj === "monster" ? "monster" : subj === "scene" ? "scene" : subj === "prop" ? "prop" : "";

  if (els.aestheticWbTitle) {
    els.aestheticWbTitle.textContent = i18n.t(keyPrefix ? `studio.${keyPrefix}AestheticTitle` : "studio.aestheticTitle");
  }
  for (const row of els.aestheticWorkbench.querySelectorAll('[data-char-only="true"]')) {
    row.hidden = !isChar;
  }
  if (els.step4EmotionCard) {
    els.step4EmotionCard.hidden = !isChar;
  }
  if (els.studioEmotionRow) {
    els.studioEmotionRow.hidden = !isChar || Boolean(state.studio.step4Collapsed);
  }

  const totalActive =
    (isChar ? state.studio.flavorIds.length : 0) +
    state.studio.customFlavors.length +
    (state.studio.backdropId || state.studio.customBackdropPrompt ? 1 : 0) +
    (isChar && state.studio.motifId ? 1 : 0) +
    ((isChar && state.studio.paletteId) || state.studio.customPalettePrompt ? 1 : 0) +
    (isChar && state.studio.emotionId ? 1 : 0);

  if (els.aestheticActiveBadge) {
    els.aestheticActiveBadge.hidden = totalActive === 0;
    if (totalActive > 0) {
      els.aestheticActiveBadge.textContent = i18n.t("studio.aestheticCount", { count: totalActive });
    }
  }
  const showCrossToggle = canShowCrossStyleToggle();
  if (!showCrossToggle && state.studio.recipeCrossStyleAi) {
    state.studio.recipeCrossStyleAi = false;
  }
  if (els.studioRecipeCrossStyleLabel) {
    els.studioRecipeCrossStyleLabel.hidden = !showCrossToggle;
  }
  if (els.studioRecipeCrossStyleToggle) {
    els.studioRecipeCrossStyleToggle.checked = Boolean(state.studio.recipeCrossStyleAi);
    els.studioRecipeCrossStyleToggle.disabled = !showCrossToggle || Boolean(state.studio.aiDrafting);
  }
  if (els.studioRecipeMultiToggle) {
    els.studioRecipeMultiToggle.checked = Boolean(state.studio.recipeMultiMode);
  }
  if (els.btnSaveStudioRecipe) {
    els.btnSaveStudioRecipe.hidden = !isAdmin();
    els.btnSaveStudioRecipe.disabled = totalActive === 0;
  }
  const activeIds = Array.isArray(state.studio.activeRecipeIds) && state.studio.activeRecipeIds.length
    ? state.studio.activeRecipeIds
    : state.studio.activeRecipeId
      ? [state.studio.activeRecipeId]
      : [];
  if (els.btnClearAesthetics) {
    els.btnClearAesthetics.disabled = totalActive === 0 && activeIds.length === 0;
  }

  // 1. Master Style Recipes (strictly filtered by Art Style and Theme, with one-click all-themes toggle)
  if (els.masterRecipePills) {
    const allRecipes = mergeMasterRecipes(
      state.dynamicRecipes,
      state.dynamicRecipeManagedSlugs,
      { subjectType: subj }
    );
    const activeStyle = normalizeCanonicalStyle(state.studio.styleFilter);
    const activeTheme = String(state.studio.themeFilter || "").trim();
    const showAllAi = isCrossStyleRecipesUnlocked();
    const allowCrossStyle = Boolean(showAllAi && activeStyle);
    const filteredResult = filterMasterRecipes(allRecipes, {
      theme: activeTheme,
      style: activeStyle,
      showAllThemes: showAllAi || Boolean(state.studio.recipeShowAllThemes),
      allowCrossStyle,
    });
    const matchedRecipes = filteredResult.items;
    const collapseThreshold = 6;
    const shouldExpand = state.studio.recipesExpanded;
    const visibleRecipes =
      shouldExpand || matchedRecipes.length <= collapseThreshold
        ? matchedRecipes
        : matchedRecipes.slice(0, collapseThreshold);

    const trVal = (v) => (loc === "zh" ? v : CATALOG_VALUE_EN_MAP[v] || v);
    const filterParts = [activeTheme ? trVal(activeTheme) : "", activeStyle ? trVal(activeStyle) : ""].filter(Boolean);
    const filterLabel = filterParts.join(" · ");
    const hasFilter = Boolean(activeTheme || activeStyle);
    const hasCrossThemeOptions = Boolean(
      !showAllAi && activeTheme && filteredResult.allThemesCount > filteredResult.exactMatchedCount
    );
    const selectedRecipeObjs = resolveSelectedStudioRecipes(subj);
    const activeHasCrossStyle = Boolean(
      activeStyle &&
        selectedRecipeObjs.some((r) => {
          const rs = normalizeCanonicalStyle(r?.style);
          return Boolean(rs && rs !== activeStyle);
        })
    );

    if (els.masterRecipeFilterBar) {
      const showFilterBar = Boolean(allRecipes.length > 0 && (hasFilter || activeIds.length > 0 || showAllAi));
      els.masterRecipeFilterBar.hidden = !showFilterBar;
      if (showFilterBar && els.masterRecipeFilterNote) {
        let noteText = "";
        if (activeHasCrossStyle && activeStyle) {
          noteText = i18n.t("studio.recipeCrossStyleLockedNote", { style: trVal(activeStyle) });
        } else if (showAllAi) {
          noteText = activeStyle
            ? i18n.t("studio.recipeCrossStyleShowAllStatus", {
                total: matchedRecipes.length,
                style: trVal(activeStyle),
                native: filteredResult.styleMatchedCount,
              })
            : i18n.t("studio.recipeCrossStyleShowAllAutoStatus", {
                total: matchedRecipes.length,
              });
        } else if (activeTheme && state.studio.recipeShowAllThemes) {
          noteText = i18n.t("studio.recipeFilterAllThemesStatus", {
            style: activeStyle ? trVal(activeStyle) : i18n.t("studio.styleAuto"),
            theme: trVal(activeTheme),
            count: matchedRecipes.length,
          });
        } else if (hasFilter) {
          noteText = i18n.t("studio.recipeFilterStatus", {
            filter: filterLabel,
            count: matchedRecipes.length,
          });
        }
        if (activeIds.length > 0 && activeStyle && !activeHasCrossStyle) {
          const lockNote = i18n.t("studio.recipeFilterLockedNote");
          noteText = noteText ? `${noteText} · ${lockNote}` : lockNote;
        }
        els.masterRecipeFilterNote.textContent = noteText;
      }
      if (els.btnRecipeToggleAllThemes) {
        els.btnRecipeToggleAllThemes.hidden = !hasCrossThemeOptions;
        if (hasCrossThemeOptions) {
          els.btnRecipeToggleAllThemes.textContent = state.studio.recipeShowAllThemes
            ? i18n.t("studio.recipeOnlyCurrentThemeBtn", {
                theme: trVal(activeTheme),
                count: filteredResult.exactMatchedCount,
              })
            : i18n.t("studio.recipeShowAllThemesBtn", {
                count: filteredResult.allThemesCount,
              });
        }
      }
    }

    if (els.masterRecipeEmptyHint) {
      els.masterRecipeEmptyHint.hidden = visibleRecipes.length > 0;
      if (visibleRecipes.length === 0) {
        if (allRecipes.length > 0 && hasFilter) {
          els.masterRecipeEmptyHint.textContent = i18n.t("studio.recipeFilteredEmptyHint", {
            filter: filterLabel,
          });
        } else {
          els.masterRecipeEmptyHint.textContent = i18n.t(
            subj === "scene"
              ? "studio.sceneRecipesEmptyHint"
              : subj === "prop"
                ? "studio.propRecipesEmptyHint"
                : "studio.monsterRecipesEmptyHint"
          );
        }
      }
    }
    els.masterRecipePills.hidden = visibleRecipes.length === 0;

    if (els.btnToggleAllRecipes) {
      els.btnToggleAllRecipes.hidden = matchedRecipes.length <= collapseThreshold;
      els.btnToggleAllRecipes.setAttribute("aria-expanded", String(Boolean(shouldExpand)));
      els.btnToggleAllRecipes.textContent = shouldExpand
        ? i18n.t("studio.recipesCollapseBtn")
        : i18n.t("studio.recipesExpandBtn", { count: matchedRecipes.length });
    }

    const findSelectedOrder = (recipe) =>
      activeIds.findIndex((id) => id === recipe.id || id === recipe.slug);
    const isAtMultiCap = Boolean(state.studio.recipeMultiMode) && activeIds.length >= MAX_COMBO_RECIPES;

    const syncRecipeCard = (card, recipe) => {
      const selIdx = findSelectedOrder(recipe);
      const active = selIdx >= 0;
      const maxedOut = !active && isAtMultiCap;
      const recStyleNorm = normalizeCanonicalStyle(recipe.style);
      const isCrossStyle = Boolean(allowCrossStyle && activeStyle && recStyleNorm && recStyleNorm !== activeStyle);
      const cls = ["recipe-visual-card"];
      if (active) cls.push("active");
      else if (maxedOut) cls.push("is-maxed");
      if (isCrossStyle) cls.push("is-cross-style");
      card.className = cls.join(" ");
      card.setAttribute("aria-pressed", String(active));
      card.title = recipe.contrastFormula || "";

      const stage = card.querySelector(".recipe-visual-stage");
      const coverMeta = Array.isArray(recipe.previewImages) ? recipe.previewImages[0] : null;
      const isLandscape =
        coverMeta?.width && coverMeta?.height
          ? coverMeta.width >= coverMeta.height
          : recipe.subjectType === "scene" ||
            recipe.subjectType === "prop" ||
            recipe.layoutId === "character-breakdown" ||
            recipe.layoutId === "monster-hero-keyart" ||
            recipe.layoutId === "monster-breakdown" ||
            recipe.layoutId === "monster-head-three" ||
            recipe.layoutId === "monster-three";
      stage.dataset.sheetOrient = isLandscape ? "landscape" : "portrait";

      const thumbImg = card.querySelector(".recipe-visual-thumb");
      const fallbackBg = card.querySelector(".recipe-visual-fallback");
      const hasThumb = Boolean(recipe.previewThumbUrl);
      thumbImg.hidden = !hasThumb;
      fallbackBg.hidden = hasThumb;
      if (hasThumb) {
        const srcKey = recipe.previewImageId || recipe.previewThumbUrl;
        if (thumbImg.dataset.srcKey !== srcKey) {
          thumbImg.src = recipe.previewThumbUrl;
          thumbImg.alt = recipe.labelZh || "";
          thumbImg.dataset.srcKey = srcKey;
        }
      } else {
        const sw = Array.isArray(recipe.paletteSwatches) ? recipe.paletteSwatches : [];
        if (sw.length >= 2) {
          fallbackBg.style.background = `linear-gradient(135deg, ${sw[0]} 0%, ${sw[1]} 55%, ${sw[2] || sw[1]} 100%)`;
        } else {
          fallbackBg.style.background = "";
        }
      }

      const badge = card.querySelector(".recipe-visual-badge");
      const badgeText = isCrossStyle
        ? i18n.t("studio.recipeCrossStyleBadge", { style: getShortStyleBadgeLabel(activeStyle, loc) })
        : loc === "zh"
          ? recipe.badgeZh
          : recipe.badgeEn || recipe.badgeZh;
      badge.textContent = badgeText || "";
      badge.hidden = !badgeText;

      const selTag = card.querySelector(".recipe-visual-selected");
      selTag.hidden = !active;
      if (active) {
        const isMultiBadge = state.studio.recipeMultiMode || activeIds.length >= 2;
        selTag.className = isMultiBadge && selIdx > 0 ? "recipe-visual-selected is-secondary" : "recipe-visual-selected";
        selTag.textContent = isMultiBadge
          ? selIdx === 0
            ? i18n.t("studio.recipePrimaryTag")
            : i18n.t("studio.recipeSecondaryTag", { n: selIdx + 1 })
          : i18n.t("studio.recipeSelectedTag");
      }

      const zoomBtn = card.querySelector(".recipe-visual-zoom");
      zoomBtn.hidden = !hasThumb;
      zoomBtn.textContent = i18n.t("studio.recipeZoomBtn");
      zoomBtn.title = i18n.t("studio.recipeZoomHint");

      card.querySelector(".recipe-visual-title").textContent =
        loc === "zh" ? recipe.labelZh : recipe.labelEn || recipe.labelZh;
      card.querySelector(".recipe-visual-sub").textContent = (
        recipe.subjectType === "monster"
          ? [recipe.theme, recipe.bodyType || recipe.style]
          : [recipe.theme, recipe.style]
      )
        .filter(Boolean)
        .join(" · ");

      const swWrap = card.querySelector(".recipe-visual-swatches");
      const swatches = Array.isArray(recipe.paletteSwatches) ? recipe.paletteSwatches.slice(0, 5) : [];
      swWrap.hidden = swatches.length === 0;
      if (swatches.length) {
        reconcileKeyedChildren(swWrap, swatches, {
          getKey: (hex, idx) => `${idx}-${hex}`,
          createNode: (hex) => {
            const dot = document.createElement("span");
            dot.className = "recipe-swatch-dot";
            dot.style.backgroundColor = hex;
            return dot;
          },
          updateNode: (dot, hex) => {
            dot.style.backgroundColor = hex;
          },
        });
      }
    };
    reconcileKeyedChildren(els.masterRecipePills, visibleRecipes, {
      getKey: (r) => r.slug || r.id,
      createNode: (recipe) => {
        const card = document.createElement("div");
        card.className = "recipe-visual-card";
        card.setAttribute("role", "button");
        card.tabIndex = 0;

        const stage = document.createElement("div");
        stage.className = "recipe-visual-stage";
        const thumbImg = document.createElement("img");
        thumbImg.className = "recipe-visual-thumb";
        thumbImg.hidden = true;
        thumbImg.loading = "lazy";
        const fallbackBg = document.createElement("div");
        fallbackBg.className = "recipe-visual-fallback";
        const badge = document.createElement("span");
        badge.className = "recipe-visual-badge";
        const selTag = document.createElement("span");
        selTag.className = "recipe-visual-selected";
        selTag.hidden = true;
        const zoomBtn = document.createElement("button");
        zoomBtn.type = "button";
        zoomBtn.className = "recipe-visual-zoom";
        zoomBtn.hidden = true;
        zoomBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const latest =
            mergeMasterRecipes(state.dynamicRecipes, state.dynamicRecipeManagedSlugs, { subjectType: "all" }).find(
              (x) => x.slug === recipe.slug || x.id === recipe.id
            ) || recipe;
          openRecipePreviewModal(latest, { adminMode: false });
        });
        stage.append(thumbImg, fallbackBg, badge, selTag, zoomBtn);

        const meta = document.createElement("div");
        meta.className = "recipe-visual-meta";
        const title = document.createElement("div");
        title.className = "recipe-visual-title";
        const foot = document.createElement("div");
        foot.className = "recipe-visual-foot";
        const sub = document.createElement("span");
        sub.className = "recipe-visual-sub";
        const swWrap = document.createElement("span");
        swWrap.className = "recipe-visual-swatches";
        foot.append(sub, swWrap);
        meta.append(title, foot);

        card.append(stage, meta);
        const activate = () => {
          const latest =
            mergeMasterRecipes(state.dynamicRecipes, state.dynamicRecipeManagedSlugs, { subjectType: "all" }).find(
              (x) => x.slug === recipe.slug || x.id === recipe.id
            ) || recipe;
          applyMasterRecipe(latest);
        };
        card.addEventListener("click", activate);
        card.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            activate();
          }
        });
        syncRecipeCard(card, recipe);
        return card;
      },
      updateNode: syncRecipeCard,
    });

    if (els.studioRecipeComboBar) {
      const selectedObjs = resolveSelectedStudioRecipes(subj);
      const showCombo = selectedObjs.length >= 2 || (state.studio.recipeMultiMode && selectedObjs.length >= 1);
      els.studioRecipeComboBar.hidden = !showCombo;
      if (showCombo) {
        const comboEntries = selectedObjs.map((r, idx) => ({
          k: r.id || r.slug,
          idx,
          recipe: r,
        }));
        if (state.studio.recipeComboTruncated) {
          comboEntries.push({ k: "__trunc__", isNote: true });
        }
        const updateComboNode = (node, item) => {
          if (item.isNote) {
            node.className = "recipe-combo-note";
            node.textContent = i18n.t("studio.recipeComboTruncatedHint");
            return;
          }
          const isPrimary = item.idx === 0;
          node.className = isPrimary ? "recipe-combo-chip is-primary" : "recipe-combo-chip";
          const prefix = isPrimary
            ? i18n.t("studio.recipePrimaryTag")
            : i18n.t("studio.recipeSecondaryTag", { n: item.idx + 1 });
          const name = loc === "zh" ? item.recipe.labelZh : item.recipe.labelEn || item.recipe.labelZh;
          node.querySelector(".recipe-combo-chip-label").textContent = `${prefix} · ${name}`;
        };
        reconcileKeyedChildren(els.studioRecipeComboBar, comboEntries, {
          getKey: (item) => item.k,
          createNode: (item) => {
            if (item.isNote) {
              const span = document.createElement("span");
              span.className = "recipe-combo-note";
              updateComboNode(span, item);
              return span;
            }
            const chip = document.createElement("span");
            chip.className = "recipe-combo-chip";
            const lbl = document.createElement("span");
            lbl.className = "recipe-combo-chip-label";
            const rm = document.createElement("button");
            rm.type = "button";
            rm.className = "recipe-combo-chip-rm";
            rm.setAttribute("aria-label", "Remove recipe");
            rm.textContent = "×";
            rm.addEventListener("click", () => {
              const cur = resolveSelectedStudioRecipes(state.studio.subjectType);
              const next = cur.filter((r) => (r.id || r.slug) !== item.k && r.slug !== item.k && r.id !== item.k);
              applyBlendedMasterRecipes(next, state.studio.subjectType, { silent: next.length === 0 });
            });
            chip.append(lbl, rm);
            updateComboNode(chip, item);
            return chip;
          },
          updateNode: updateComboNode,
        });
      }
    }
  }

  // 2. Presentation Backdrop / Mood (single-select)
  if (els.mixerBackdropPills) {
    const backdropItems = PRESENTATION_BACKDROPS.map((b) => ({
      key: b.id || "__default__",
      val: b.id,
      label: loc === "zh" ? b.labelZh : b.labelEn,
      hint: loc === "zh" ? b.hintZh : b.hintEn,
    }));
    renderChoicePills(els.mixerBackdropPills, backdropItems, {
      getActive: (item) => state.studio.backdropId === item.val,
      onSelect: (item) => {
        if (state.studio.backdropId === item.val && !state.studio.customBackdropPrompt) return;
        state.studio.backdropId = item.val;
        state.studio.customBackdropPrompt = "";
        clearStudioActiveRecipes();
        syncAestheticWorkbench();
        syncStudioQuoteAndAgentButtons();
      },
    });
  }

  // 3. Multi-select Aesthetic & Craft Adjective Groups
  const groupContainers = {
    genre: els.flavorGroupGenre,
    render: els.flavorGroupRender,
    craft: els.flavorGroupCraft,
  };
  const activeFlavorSet = new Set(state.studio.flavorIds);
  for (const group of AESTHETIC_FLAVOR_GROUPS) {
    const container = groupContainers[group.id];
    if (!container) continue;
    const visibleItems = group.items.filter((item) => isFlavorCompatibleWithStyle(item, state.studio.styleFilter));
    const syncFlavorBtn = (btn, item) => {
      const active = activeFlavorSet.has(item.id);
      btn.className = active ? "flavor-chip active" : "flavor-chip";
      btn.setAttribute("aria-checked", String(active));
      btn.textContent = loc === "zh" ? item.labelZh : item.labelEn;
      btn.title = item.promptText;
    };
    reconcileKeyedChildren(container, visibleItems, {
      getKey: (item) => item.id,
      createNode: (item) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("role", "checkbox");
        btn.addEventListener("click", () => {
          const idx = state.studio.flavorIds.indexOf(item.id);
          if (idx >= 0) {
            state.studio.flavorIds.splice(idx, 1);
          } else {
            state.studio.flavorIds.push(item.id);
          }
          clearStudioActiveRecipes();
          syncAestheticWorkbench();
          syncStudioQuoteAndAgentButtons();
        });
        syncFlavorBtn(btn, item);
        return btn;
      },
      updateNode: syncFlavorBtn,
    });
  }

  // 4. Custom Removable Flavor Tags
  if (els.customFlavorTags) {
    const customs = state.studio.customFlavors;
    els.customFlavorTags.hidden = customs.length === 0;
    const syncCustomTag = (tagEl, text) => {
      tagEl.querySelector(".custom-flavor-text").textContent = text;
    };
    reconcileKeyedChildren(els.customFlavorTags, customs, {
      getKey: (text) => text,
      createNode: (text) => {
        const tag = document.createElement("span");
        tag.className = "custom-flavor-tag";
        const span = document.createElement("span");
        span.className = "custom-flavor-text";
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "custom-flavor-remove";
        rm.setAttribute("aria-label", "Remove");
        rm.textContent = "×";
        rm.addEventListener("click", () => {
          state.studio.customFlavors = state.studio.customFlavors.filter((x) => x !== text);
          syncAestheticWorkbench();
          syncStudioQuoteAndAgentButtons();
        });
        tag.append(span, rm);
        syncCustomTag(tag, text);
        return tag;
      },
      updateNode: syncCustomTag,
    });
  }

  // 5. Core Motif (single-select + Rotate per Card)
  if (els.mixerMotifPills) {
    const motifItems = CORE_MOTIFS.map((m) => ({
      key: m.id || "__auto__",
      val: m.id,
      label: loc === "zh" ? m.labelZh : m.labelEn,
    }));
    renderChoicePills(els.mixerMotifPills, motifItems, {
      getActive: (item) => state.studio.motifId === item.val,
      onSelect: (item) => {
        if (state.studio.motifId === item.val) return;
        state.studio.motifId = item.val;
        clearStudioActiveRecipes();
        syncAestheticWorkbench();
        syncStudioQuoteAndAgentButtons();
      },
    });
  }

  // 6. Color Palette (single-select + visual swatch dots + Rotate per Card)
  if (els.mixerPalettePills) {
    const syncPaletteBtn = (btn, pal) => {
      const active = state.studio.paletteId === pal.id;
      btn.className = active ? "choice-pill palette-pill active" : "choice-pill palette-pill";
      btn.setAttribute("aria-checked", String(active));
      btn.querySelector(".palette-pill-label").textContent = loc === "zh" ? pal.labelZh : pal.labelEn;
    };
    reconcileKeyedChildren(els.mixerPalettePills, COLOR_PALETTES, {
      getKey: (pal) => pal.id || "__auto__",
      createNode: (pal) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("role", "radio");
        const lbl = document.createElement("span");
        lbl.className = "palette-pill-label";
        btn.append(lbl);
        if (Array.isArray(pal.swatches) && pal.swatches.length) {
          const dots = document.createElement("span");
          dots.className = "palette-dots";
          dots.setAttribute("aria-hidden", "true");
          for (const hex of pal.swatches.slice(0, 5)) {
            const dot = document.createElement("span");
            dot.className = "palette-dot";
            dot.style.backgroundColor = hex;
            dots.append(dot);
          }
          btn.append(dots);
        }
        btn.addEventListener("click", () => {
          if (state.studio.paletteId === pal.id && !state.studio.customPalettePrompt) return;
          state.studio.paletteId = pal.id;
          state.studio.customPalettePrompt = "";
          clearStudioActiveRecipes();
          syncAestheticWorkbench();
          syncStudioQuoteAndAgentButtons();
        });
        syncPaletteBtn(btn, pal);
        return btn;
      },
      updateNode: syncPaletteBtn,
    });
  }

  // 7. Character Expression / Emotion (inline visual cards like Master Style Recipes + expand/collapse 36 faces)
  if (els.mixerEmotionModes) {
    const modeItems = [
      { key: "__auto__", id: "", label: i18n.t("studio.emotionAuto") },
      { key: "__no_expr__", id: NO_EXPRESSION_PRESET.id, label: i18n.t("studio.emotionNoExpr") },
      { key: "__rotate__", id: "rotate", label: i18n.t("studio.emotionRotate") },
    ];
    const syncModePill = (btn, item) => {
      const active = state.studio.emotionId === item.id;
      btn.className = active ? "choice-pill active" : "choice-pill";
      btn.setAttribute("aria-checked", String(active));
      if (btn.textContent !== item.label) btn.textContent = item.label;
    };
    reconcileKeyedChildren(els.mixerEmotionModes, modeItems, {
      getKey: (item) => item.key,
      createNode: (item) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("role", "radio");
        btn.addEventListener("click", () => {
          if (state.studio.emotionId === item.id) return;
          state.studio.emotionId = item.id;
          syncAestheticWorkbench();
          syncStudioQuoteAndAgentButtons();
          if (item.id === "rotate") showToast(i18n.t("studio.emotionRotateToast"));
          else if (item.id === NO_EXPRESSION_PRESET.id) showToast(i18n.t("studio.emotionNoExprToast"));
          else showToast(i18n.t("studio.emotionClearedToast"));
        });
        syncModePill(btn, item);
        return btn;
      },
      updateNode: syncModePill,
    });
  }

  const emotionsExpanded = Boolean(state.studio.emotionsExpanded);
  const activeGroup = emotionsExpanded ? state.studio.emotionGroup || "all" : "all";

  if (els.emotionGroupTabs) {
    els.emotionGroupTabs.hidden = !emotionsExpanded;
    if (emotionsExpanded) {
      const tabItems = [
        { id: "all", label: i18n.t("studio.emotionPickerAll") },
        ...EMOTION_GROUPS.map((g) => ({
          id: g.id,
          label: `${loc === "zh" ? g.labelZh : g.labelEn} (${g.items.length})`,
        })),
      ];
      const syncGroupTab = (btn, item) => {
        const isAct = activeGroup === item.id;
        btn.className = isAct ? "emotion-group-tab active" : "emotion-group-tab";
        btn.setAttribute("aria-selected", String(isAct));
        if (btn.textContent !== item.label) btn.textContent = item.label;
      };
      reconcileKeyedChildren(els.emotionGroupTabs, tabItems, {
        getKey: (item) => item.id,
        createNode: (item) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.setAttribute("role", "tab");
          btn.addEventListener("click", () => {
            if (state.studio.emotionGroup === item.id) return;
            state.studio.emotionGroup = item.id;
            syncAestheticWorkbench();
          });
          syncGroupTab(btn, item);
          return btn;
        },
        updateNode: syncGroupTab,
      });
    }
  }

  if (els.mixerEmotionCards) {
    let visibleEmotions = [];
    if (emotionsExpanded) {
      visibleEmotions =
        activeGroup === "all"
          ? EMOTION_PRESETS
          : EMOTION_GROUPS.find((g) => g.id === activeGroup)?.items || EMOTION_PRESETS;
    } else {
      const featured = QUICK_EMOTION_IDS.map((id) => findEmotion(id)).filter(Boolean);
      const activeExtra =
        state.studio.emotionId &&
        state.studio.emotionId !== "rotate" &&
        state.studio.emotionId !== NO_EXPRESSION_PRESET.id &&
        !QUICK_EMOTION_IDS.includes(state.studio.emotionId)
          ? findEmotion(state.studio.emotionId)
          : null;
      visibleEmotions = activeExtra
        ? [activeExtra, ...featured.slice(0, Math.max(1, QUICK_EMOTION_IDS.length - 1))]
        : featured;
    }

    const syncEmotionCard = (card, preset) => {
      const isSelected = state.studio.emotionId === preset.id;
      card.className = isSelected ? "emotion-visual-card active" : "emotion-visual-card";
      card.setAttribute("aria-selected", String(isSelected));
      const groupName = loc === "zh" ? preset.groupLabelZh : preset.groupLabelEn;
      card.title = `${preset.order} · ${loc === "zh" ? preset.labelZh : preset.labelEn}（${groupName}）— ${preset.description}`;
      const codeEl = card.querySelector(".emotion-visual-code");
      if (codeEl && codeEl.textContent !== preset.order) codeEl.textContent = preset.order;
      const selEl = card.querySelector(".emotion-visual-selected");
      if (selEl) {
        selEl.hidden = !isSelected;
      }
      const titleEl = card.querySelector(".emotion-visual-title");
      const titleText = loc === "zh" ? preset.labelZh : preset.labelEn;
      if (titleEl && titleEl.textContent !== titleText) titleEl.textContent = titleText;
    };

    reconcileKeyedChildren(els.mixerEmotionCards, visibleEmotions, {
      getKey: (preset) => preset.id,
      createNode: (preset) => {
        const card = document.createElement("button");
        card.type = "button";
        card.setAttribute("role", "option");
        card.dataset.emotionId = preset.id;

        const stage = document.createElement("div");
        stage.className = "emotion-visual-stage";
        const sprite = document.createElement("span");
        sprite.className = "emotion-visual-sprite";
        sprite.setAttribute("aria-hidden", "true");
        sprite.style.backgroundImage = `url("${EMOTION_ATLAS_SRC}")`;
        sprite.style.backgroundSize = `${EMOTION_ATLAS_COLS * 100}% ${EMOTION_ATLAS_ROWS * 100}%`;
        sprite.style.backgroundPosition = emotionAtlasBgPosition(preset);
        const codeBadge = document.createElement("span");
        codeBadge.className = "emotion-visual-code";
        codeBadge.textContent = preset.order;
        codeBadge.setAttribute("aria-hidden", "true");
        const selBadge = document.createElement("span");
        selBadge.className = "emotion-visual-selected";
        selBadge.textContent = "✓";
        selBadge.setAttribute("aria-hidden", "true");
        stage.append(sprite, codeBadge, selBadge);

        const meta = document.createElement("div");
        meta.className = "emotion-visual-meta";
        const titleEl = document.createElement("span");
        titleEl.className = "emotion-visual-title";
        meta.append(titleEl);

        card.append(stage, meta);
        card.addEventListener("click", () => {
          const turningOff = state.studio.emotionId === preset.id;
          state.studio.emotionId = turningOff ? "" : preset.id;
          syncAestheticWorkbench();
          syncStudioQuoteAndAgentButtons();
          if (turningOff) {
            showToast(i18n.t("studio.emotionClearedToast"));
          } else {
            showToast(
              i18n.t("studio.emotionAppliedToast", {
                name: i18n.getLocale() === "zh" ? preset.labelZh : preset.labelEn,
              })
            );
          }
        });
        syncEmotionCard(card, preset);
        return card;
      },
      updateNode: syncEmotionCard,
    });
  }

  if (els.btnToggleAllEmotions) {
    els.btnToggleAllEmotions.hidden = EMOTION_PRESETS.length <= QUICK_EMOTION_IDS.length;
    els.btnToggleAllEmotions.setAttribute("aria-expanded", String(Boolean(emotionsExpanded)));
    els.btnToggleAllEmotions.textContent = emotionsExpanded
      ? i18n.t("studio.emotionsCollapseBtn")
      : i18n.t("studio.emotionsExpandBtn", { count: EMOTION_PRESETS.length });
  }
  syncStudioAestheticFinetuneUi();
}

function syncStudioAestheticFinetuneUi() {
  const expanded = Boolean(state.studio.aestheticFinetuneExpanded);
  if (els.studioFinetuneBody) {
    els.studioFinetuneBody.hidden = !expanded;
  }
  if (els.studioAestheticFinetune) {
    els.studioAestheticFinetune.classList.toggle("is-expanded", expanded);
  }
  if (els.btnToggleAestheticFinetune) {
    els.btnToggleAestheticFinetune.setAttribute("aria-expanded", String(expanded));
    els.btnToggleAestheticFinetune.textContent = i18n.t(
      expanded ? "studio.finetuneCollapse" : "studio.finetuneExpand"
    );
  }
  if (els.studioFinetuneSummary) {
    const loc = i18n.getLocale();
    const isChar = normalizeStudioSubject(state.studio.subjectType) === "character";
    const summaryParts = [];
    if (state.studio.backdropId) {
      const bd = PRESENTATION_BACKDROPS.find((b) => b.id === state.studio.backdropId);
      if (bd) summaryParts.push(loc === "zh" ? bd.labelZh : bd.labelEn);
    } else if (state.studio.customBackdropPrompt) {
      summaryParts.push(loc === "zh" ? "自定义底色" : "Custom backdrop");
    }
    const flavorCount = (isChar ? state.studio.flavorIds.length : 0) + state.studio.customFlavors.length;
    if (flavorCount > 0) {
      summaryParts.push(loc === "zh" ? `+${flavorCount} 质感词` : `+${flavorCount} craft`);
    }
    if (isChar && state.studio.motifId) {
      const mt = CORE_MOTIFS.find((m) => m.id === state.studio.motifId);
      if (mt) summaryParts.push(loc === "zh" ? mt.labelZh : mt.labelEn);
    }
    if (isChar && state.studio.paletteId) {
      const pal = COLOR_PALETTES.find((p) => p.id === state.studio.paletteId);
      if (pal) summaryParts.push(loc === "zh" ? pal.labelZh : pal.labelEn);
    } else if (state.studio.customPalettePrompt) {
      summaryParts.push(loc === "zh" ? "自定义色盘" : "Custom palette");
    }
    els.studioFinetuneSummary.textContent = summaryParts.length
      ? summaryParts.join(" · ")
      : i18n.t("studio.finetuneDefaultSummary");
    els.studioFinetuneSummary.classList.toggle("has-active", summaryParts.length > 0);
  }
  syncStudioCardFoldStates();
}

function syncStudioCardFoldStates() {
  const loc = i18n.getLocale();
  const isZh = loc === "zh";
  const subj = normalizeStudioSubject(state.studio.subjectType);
  const isChar = subj === "character";
  const trVal = (v) => (isZh ? v : CATALOG_VALUE_EN_MAP[v] || v);

  // 01: Layout & Identity
  const s1Collapsed = Boolean(state.studio.step1Collapsed);
  if (els.step1Card) els.step1Card.classList.toggle("is-card-collapsed", s1Collapsed);
  if (els.step1Body) els.step1Body.hidden = s1Collapsed;
  if (els.btnCollapseStep1) {
    els.btnCollapseStep1.setAttribute("aria-expanded", String(!s1Collapsed));
    els.btnCollapseStep1.textContent = i18n.t(s1Collapsed ? "studio.cardExpandBtn" : "studio.cardCollapseBtn");
  }
  if (els.step1CollapsedSummary) {
    els.step1CollapsedSummary.hidden = !s1Collapsed;
    if (s1Collapsed) {
      const layoutsList = getLayoutsForSubject(subj);
      const activeLayout = layoutsList.find((item) => item.id === state.studio.layoutId) || layoutsList[0];
      const layoutText = activeLayout
        ? `${activeLayout.order} ${isZh ? activeLayout.label : getLayoutEnInfo(activeLayout.id)?.label || activeLayout.label}`
        : "";
      const filterTags = [
        state.studio.themeFilter ? trVal(state.studio.themeFilter) : "",
        isChar && state.studio.genderFilter ? trVal(state.studio.genderFilter) : "",
        isChar && state.studio.ageBandFilter ? trVal(state.studio.ageBandFilter) : "",
        subj === "monster" && state.studio.bodyTypeFilter ? trVal(state.studio.bodyTypeFilter) : "",
        subj === "monster" && state.studio.sizeTierFilter ? trVal(state.studio.sizeTierFilter) : "",
        subj === "scene" && state.studio.sceneTypeFilter ? trVal(state.studio.sceneTypeFilter) : "",
        subj === "scene" && state.studio.sceneTimeFilter ? trVal(state.studio.sceneTimeFilter) : "",
        subj === "prop" && state.studio.propTypeFilter ? trVal(state.studio.propTypeFilter) : "",
        subj === "prop" && state.studio.propMaterialFilter ? trVal(state.studio.propMaterialFilter) : "",
        state.studio.styleFilter ? trVal(state.studio.styleFilter) : "",
      ].filter(Boolean);
      els.step1CollapsedSummary.textContent = [layoutText, ...filterTags].filter(Boolean).join(" · ");
    }
  }

  // 02: Style Selection
  const s2Collapsed = Boolean(state.studio.step2Collapsed);
  if (els.step2Card) els.step2Card.classList.toggle("is-card-collapsed", s2Collapsed);
  if (els.step2Body) els.step2Body.hidden = s2Collapsed;
  if (els.btnCollapseStep2) {
    els.btnCollapseStep2.setAttribute("aria-expanded", String(!s2Collapsed));
    els.btnCollapseStep2.textContent = i18n.t(s2Collapsed ? "studio.cardExpandBtn" : "studio.cardCollapseBtn");
  }
  if (els.step2CollapsedSummary) {
    els.step2CollapsedSummary.hidden = !s2Collapsed;
    if (s2Collapsed) {
      const selectedRecipes = resolveSelectedStudioRecipes(subj);
      const recNames = selectedRecipes.map((r) => (isZh ? r.labelZh : r.labelEn || r.labelZh)).filter(Boolean);
      const finetuneText = els.studioFinetuneSummary?.classList.contains("has-active")
        ? els.studioFinetuneSummary.textContent
        : "";
      const parts = [...recNames, finetuneText].filter(Boolean);
      els.step2CollapsedSummary.textContent = parts.length
        ? parts.join(" · ")
        : isZh
          ? "未选配方 · 按默认画风生成"
          : "No recipe selected · default style";
    }
  }

  // 04: Character Emotion
  const s4Collapsed = Boolean(state.studio.step4Collapsed);
  if (els.step4EmotionCard) els.step4EmotionCard.classList.toggle("is-card-collapsed", s4Collapsed);
  if (els.studioEmotionRow) els.studioEmotionRow.hidden = !isChar || s4Collapsed;
  if (els.btnCollapseStep4) {
    els.btnCollapseStep4.setAttribute("aria-expanded", String(!s4Collapsed));
    els.btnCollapseStep4.textContent = i18n.t(s4Collapsed ? "studio.cardExpandBtn" : "studio.cardCollapseBtn");
  }
  if (els.step4CollapsedSummary) {
    els.step4CollapsedSummary.hidden = !s4Collapsed;
    if (s4Collapsed) {
      const emoId = state.studio.emotionId;
      let emoText = i18n.t("studio.emotionAuto");
      if (emoId === "rotate") emoText = i18n.t("studio.emotionRotate");
      else if (emoId === NO_EXPRESSION_PRESET.id) emoText = i18n.t("studio.emotionNoExpr");
      else if (emoId) {
        const em = findEmotion(emoId);
        if (em) emoText = `${em.code} · ${isZh ? em.labelZh : em.labelEn}`;
      }
      els.step4CollapsedSummary.textContent = emoText;
    }
  }
}

function syncLayoutZoomModal() {
  if (!els.modalLayoutZoom) return;
  const loc = i18n.getLocale();
  const layoutsList = getLayoutsForSubject(state.studio.subjectType);
  const preset = layoutsList.find((item) => item.id === state.studio.zoomingLayoutId) || layoutsList[0];
  if (!preset) return;
  state.studio.zoomingLayoutId = preset.id;
  const idx = layoutsList.findIndex((item) => item.id === preset.id);
  const en = getLayoutEnInfo(preset.id);
  const label = loc === "zh" ? preset.label : en?.label || preset.label;
  els.layoutZoomTitle.textContent = `${preset.order} · ${label}`;
  els.layoutZoomIndex.textContent = `${idx + 1} / ${layoutsList.length}`;
  els.btnLayoutZoomPrev.disabled = idx <= 0;
  els.btnLayoutZoomNext.disabled = idx < 0 || idx >= layoutsList.length - 1;
  const imgSrc = `./assets/${preset.image}`;
  if (els.layoutZoomImg.getAttribute("src") !== imgSrc) {
    els.layoutZoomImg.src = imgSrc;
  }
  els.layoutZoomImg.alt = label;
  els.layoutZoomDetail.textContent = preset.detail;
  els.layoutZoomPrompt.textContent = preset.instruction;
  reconcileKeyedChildren(
    els.layoutZoomViews,
    (preset.views || []).map((v, i) => ({ k: `${i}`, text: v })),
    {
      getKey: (v) => v.k,
      createNode: (v) => {
        const span = document.createElement("span");
        span.className = "entry-meta-chip";
        span.textContent = v.text;
        return span;
      },
      updateNode: (span, v) => {
        span.textContent = v.text;
      },
    }
  );
}

function openLayoutZoomModal(layoutId) {
  const layoutsList = getLayoutsForSubject(state.studio.subjectType);
  const preset =
    layoutsList.find((item) => item.id === layoutId) ||
    layoutsList.find((item) => item.id === state.studio.layoutId) ||
    layoutsList[0];
  if (!preset || !els.modalLayoutZoom) return;
  state.studio.zoomingLayoutId = preset.id;
  syncLayoutZoomModal();
  if (!els.modalLayoutZoom.open) {
    els.modalLayoutZoom.showModal();
    const bodyScroll = els.modalLayoutZoom.querySelector(".modal-body");
    if (bodyScroll) bodyScroll.scrollTop = 0;
  }
}

function syncStep1TemplateStrip() {
  const loc = i18n.getLocale();
  const layoutsList = getLayoutsForSubject(state.studio.subjectType);
  const activeLayout = layoutsList.find((item) => item.id === state.studio.layoutId) || layoutsList[0];
  if (!activeLayout) return;
  const en = getLayoutEnInfo(activeLayout.id);
  const lbl = loc === "zh" ? activeLayout.label : en?.label || activeLayout.label;
  if (els.layoutTplTitle) {
    els.layoutTplTitle.textContent = i18n.t("studio.tplStripTitle", { order: activeLayout.order, label: lbl });
  }
  if (els.layoutTplFull) {
    els.layoutTplFull.textContent = activeLayout.instruction;
    els.layoutTplFull.hidden = false;
  }
  if (els.btnStep1ApplyAll) {
    const count = state.studio.candidates.filter((c) => (c.subjectType || "character") === state.studio.subjectType).length;
    els.btnStep1ApplyAll.hidden = count === 0;
    if (count > 0) {
      els.btnStep1ApplyAll.textContent = i18n.t("studio.applyLayoutStep3", { count });
    }
  }
}

function syncLayouts() {
  const loc = i18n.getLocale();
  const layoutsList = getLayoutsForSubject(state.studio.subjectType);
  const activeLayout = layoutsList.find((item) => item.id === state.studio.layoutId) || layoutsList[0];
  if (activeLayout && state.studio.layoutId !== activeLayout.id) {
    state.studio.layoutId = activeLayout.id;
  }
  if (els.mixLayoutIndicator && activeLayout) {
    const en = getLayoutEnInfo(activeLayout.id);
    const lbl = loc === "zh" ? activeLayout.label : en?.label || activeLayout.label;
    els.mixLayoutIndicator.textContent =
      loc === "zh" ? `当前版面：${activeLayout.order} · ${lbl}` : `Layout: ${activeLayout.order} · ${lbl}`;
  }
  const canCollapseLayouts = layoutsList.length > 6;
  const layoutsExpanded = Boolean(state.studio.layoutsExpanded);
  const visibleLayoutIds = new Set();
  if (canCollapseLayouts && !layoutsExpanded) {
    if (activeLayout?.id) visibleLayoutIds.add(activeLayout.id);
    const preferredOrders = ["R01", "R02", "R06", "R10", "R11", "R12"];
    for (const ord of preferredOrders) {
      if (visibleLayoutIds.size >= 6) break;
      const found = layoutsList.find((l) => l.order === ord);
      if (found) visibleLayoutIds.add(found.id);
    }
    for (const item of layoutsList) {
      if (visibleLayoutIds.size >= 6) break;
      visibleLayoutIds.add(item.id);
    }
  }
  if (els.btnToggleAllLayouts) {
    els.btnToggleAllLayouts.hidden = !canCollapseLayouts;
    els.btnToggleAllLayouts.setAttribute("aria-expanded", String(layoutsExpanded));
    els.btnToggleAllLayouts.textContent = layoutsExpanded
      ? i18n.t("studio.layoutsCollapseRow")
      : i18n.t("studio.layoutsExpandAll", { count: layoutsList.length });
  }
  const updateLayout = (card, spec) => {
    const isSelected = state.studio.layoutId === spec.id;
    const isFoldedExtra = canCollapseLayouts && !layoutsExpanded && !visibleLayoutIds.has(spec.id);
    card.className = isSelected
      ? "layout-card selected"
      : isFoldedExtra
        ? "layout-card is-folded-extra"
        : "layout-card";
    const en = getLayoutEnInfo(spec.id);
    const label = loc === "zh" ? spec.label : en?.label || spec.label;
    const summary = loc === "zh" ? spec.summary : en?.summary || spec.summary;
    const pickBtn = card.querySelector(".layout-pick-btn");
    pickBtn.setAttribute("aria-pressed", String(isSelected));
    const thumb = card.querySelector(".layout-thumb");
    thumb.className =
      spec.previewAspect === "1:1"
        ? "layout-thumb is-square-contain"
        : spec.previewAspect === "2:3" || spec.previewAspect === "3:4"
          ? "layout-thumb is-portrait-contain"
          : "layout-thumb";
    thumb.dataset.aspect = spec.previewAspect || "16:9";
    card.querySelector(".layout-num").textContent = spec.order;
    const pickedPill = card.querySelector(".layout-picked-pill");
    pickedPill.hidden = !isSelected;
    pickedPill.textContent = i18n.t("studio.layoutPicked");
    const zoomBtn = card.querySelector(".layout-zoom-btn");
    zoomBtn.textContent = i18n.t("studio.layoutZoom");
    zoomBtn.title = i18n.t("studio.layoutZoomTip");
    zoomBtn.setAttribute("aria-label", `${i18n.t("studio.layoutZoom")} ${spec.order} ${label}`);
    const labelEl = card.querySelector(".layout-label");
    labelEl.textContent = label;
    labelEl.title = label;
    const summaryEl = card.querySelector(".layout-summary");
    summaryEl.textContent = summary;
    summaryEl.title = summary;
  };
  reconcileKeyedChildren(els.layoutGrid, layoutsList, {
    getKey: (spec) => spec.id,
    createNode: (spec) => {
      const card = document.createElement("div");
      card.className = "layout-card";
      card.dataset.layoutId = spec.id;

      const thumbShell = document.createElement("div");
      thumbShell.className = "layout-thumb-shell";

      const pickBtn = document.createElement("button");
      pickBtn.type = "button";
      pickBtn.className = "layout-pick-btn";

      const thumb = document.createElement("div");
      thumb.className =
        spec.previewAspect === "1:1"
          ? "layout-thumb is-square-contain"
          : spec.previewAspect === "2:3" || spec.previewAspect === "3:4"
            ? "layout-thumb is-portrait-contain"
            : "layout-thumb";
      thumb.dataset.aspect = spec.previewAspect || "16:9";
      const img = document.createElement("img");
      img.src = `./assets/${spec.image}`;
      img.alt = spec.label;
      img.loading = "lazy";
      const numBadge = document.createElement("span");
      numBadge.className = "layout-num";
      const pickedPill = document.createElement("span");
      pickedPill.className = "layout-picked-pill";
      pickedPill.hidden = true;
      thumb.append(img, numBadge, pickedPill);

      const meta = document.createElement("div");
      meta.className = "layout-meta";
      const strong = document.createElement("strong");
      strong.className = "layout-label";
      const span = document.createElement("span");
      span.className = "layout-summary";
      meta.append(strong, span);

      const pickLayout = () => {
        state.studio.layoutId = spec.id;
        const isAutoAspect = !state.studio.aspectRatio || state.studio.aspectRatio === "auto";
        const shouldHintAuto =
          isAutoAspect && Boolean(spec.recommendedResolution || (spec.recommendedAspect && spec.recommendedAspect !== "16:9"));
        if (spec.recommendedBackdrop && !state.studio.backdropId && state.studio.subjectType === "character") {
          state.studio.backdropId = spec.recommendedBackdrop;
          syncAestheticWorkbench();
        }
        syncLayouts();
        syncStudioQuoteAndAgentButtons();
        if (shouldHintAuto && spec.recommendedAspect) {
          const curLoc = i18n.getLocale();
          const enInfo = getLayoutEnInfo(spec.id);
          showToast(
            i18n.t("studio.layoutAutoPresetToast", {
              label: curLoc === "zh" ? spec.label : enInfo?.label || spec.label,
              aspect: spec.recommendedAspect,
            })
          );
        }
      };

      pickBtn.append(thumb);
      pickBtn.addEventListener("click", pickLayout);

      const zoomBtn = document.createElement("button");
      zoomBtn.type = "button";
      zoomBtn.className = "layout-zoom-btn";
      zoomBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openLayoutZoomModal(spec.id);
      });

      thumbShell.append(pickBtn, zoomBtn);

      meta.addEventListener("click", pickLayout);

      card.append(thumbShell, meta);
      updateLayout(card, spec);
      return card;
    },
    updateNode: updateLayout,
  });
  syncStep1TemplateStrip();
  if (els.modalLayoutZoom?.open) {
    syncLayoutZoomModal();
  }
}

function getActiveCandidate() {
  return state.studio.candidates.find((c) => c.id === state.studio.activeCandidateId) || null;
}

function getSelectedCandidates() {
  return state.studio.candidates.filter((c) => c.selected && c.prompt.trim());
}

function getCandidateBaselineSlots(cand) {
  const subj = cand?.subjectType || "character";
  const first = state.studio.candidates.find((c) => (c.subjectType || "character") === subj);
  if (!first || first.id === cand?.id) return null;
  return first.slots || null;
}

function localizeCandidateGender(rawGender, loc) {
  if (!rawGender) return "";
  if (loc === "zh") return rawGender;
  if (rawGender === "女") return "Female";
  if (rawGender === "男") return "Male";
  if (rawGender === "自由混搭") return "Cross-Mix";
  return rawGender;
}

function localizeCandidateAge(rawAge, loc) {
  if (!rawAge) return "";
  if (loc === "zh") return rawAge;
  const map = { "儿童": "Child", "少年": "Teen", "青年": "Young Adult", "中年": "Middle-Aged", "老年": "Senior" };
  return map[rawAge] || rawAge;
}

function getCandidatePillItems(cand, loc, { includeNumber = true } = {}) {
  const pills = [];
  const trVal = (v) => (loc === "zh" ? v : CATALOG_VALUE_EN_MAP[v] || v);
  if (includeNumber) {
    pills.push({
      k: "num",
      cls: "cand-pill is-num",
      text: i18n.t("studio.cardPlanLabel", { seq: cand.seq }),
    });
  }
  if (cand.subjectType === "monster") {
    pills.push({
      k: "subject",
      cls: "cand-pill is-monster",
      text: i18n.t("cat.monster"),
    });
    const bVal = cand.bodyTypeDisplay || cand.bodyTypeTag || "";
    if (bVal) pills.push({ k: "bodyType", cls: "cand-pill is-body-type", text: trVal(bVal) });
    const sVal = cand.sizeTierDisplay || cand.sizeTierTag || "";
    if (sVal) pills.push({ k: "sizeTier", cls: "cand-pill is-size-tier", text: trVal(sVal) });
    if (cand.scaleShort) pills.push({ k: "scale", cls: "cand-pill is-build", text: cand.scaleShort });
  } else if (cand.subjectType === "scene") {
    pills.push({ k: "subject", cls: "cand-pill is-scene", text: i18n.t("cat.scene") });
    const stVal = cand.sceneTypeDisplay || cand.sceneTypeTag || "";
    if (stVal) pills.push({ k: "sceneType", cls: "cand-pill is-body-type", text: trVal(stVal) });
    const tmVal = cand.sceneTimeDisplay || cand.sceneTimeTag || "";
    if (tmVal) pills.push({ k: "sceneTime", cls: "cand-pill is-size-tier", text: trVal(tmVal) });
  } else if (cand.subjectType === "prop") {
    pills.push({ k: "subject", cls: "cand-pill is-prop", text: i18n.t("cat.prop") });
    const ptVal = cand.propTypeDisplay || cand.propTypeTag || "";
    if (ptVal) pills.push({ k: "propType", cls: "cand-pill is-body-type", text: trVal(ptVal) });
    const pmVal = cand.propMaterialDisplay || cand.propMaterialTag || "";
    if (pmVal) pills.push({ k: "propMaterial", cls: "cand-pill is-size-tier", text: trVal(pmVal) });
  } else {
    const gVal = cand.genderDisplay || cand.genderTag || "";
    if (gVal) {
      const gCls =
        gVal === "女"
          ? "cand-pill is-female"
          : gVal === "男"
            ? "cand-pill is-male"
            : gVal === "自由混搭"
              ? "cand-pill is-mix"
              : "cand-pill";
      pills.push({ k: "gender", cls: gCls, text: localizeCandidateGender(gVal, loc) });
    }
    const ageVal = cand.ageDisplay || cand.ageBandTag || "";
    if (ageVal) {
      pills.push({ k: "age", cls: "cand-pill is-age", text: localizeCandidateAge(ageVal, loc) });
    }
    if (cand.buildShort) {
      pills.push({ k: "build", cls: "cand-pill is-build", text: cand.buildShort });
    }
  }
  const styleVal = cand.styleDisplay || cand.styleTag || "";
  if (styleVal) {
    pills.push({ k: "style", cls: "cand-pill is-style", text: trVal(styleVal) });
  }
  if (cand.motifLabel) {
    pills.push({ k: "motif", cls: "cand-pill is-motif", text: cand.motifLabel });
  }
  if (cand.emotionId) {
    const emPreset = findEmotion(cand.emotionId);
    const emText = emPreset ? (loc === "zh" ? emPreset.labelZh : emPreset.labelEn) : cand.emotionLabel || "";
    if (emText) {
      pills.push({ k: "emotion", cls: "cand-pill is-emotion", text: emText });
    }
  }
  if (cand.flavorCount > 0) {
    pills.push({
      k: "craft",
      cls: "cand-pill is-craft",
      text: loc === "zh" ? `✨ ${cand.flavorCount} 项美学词` : `✨ ${cand.flavorCount} flavors`,
    });
  }
  if (cand.edited) {
    pills.push({ k: "edited", cls: "cand-pill is-edited", text: i18n.t("studio.cardEdited") });
  }
  if (cand.matchedRecipeLabel) {
    pills.push({
      k: "matchedRecipe",
      cls: "cand-pill cand-badge-recipe",
      text: i18n.t("studio.matchedRecipeBadge", { name: cand.matchedRecipeLabel }),
    });
  }
  if (cand.aiPolished) {
    pills.push({ k: "ai", cls: "cand-pill is-ai", text: i18n.t("studio.cardAiPolished") });
  } else if (cand.aiDrafted) {
    pills.push({
      k: "ai",
      cls: "cand-pill is-ai",
      text: loc === "zh" ? "✨ AI 起草" : "✨ AI Draft",
    });
  }
  return pills;
}

function formatCandidateLayoutPill(cand, loc) {
  const detected = detectAnyLayout(cand.prompt, cand.subjectType) || findAnyLayout(cand.layoutId);
  if (!detected) return "";
  const en = getLayoutEnInfo(detected.id);
  const lbl = loc === "zh" ? detected.label : en?.label || detected.label;
  return `${detected.order} · ${lbl}`;
}

function formatCandidateSubtitle(cand, loc) {
  const parts = [];
  const themeVal = cand.themeDisplay || cand.themeTag || "";
  if (themeVal) {
    parts.push(loc === "zh" ? themeVal : CATALOG_VALUE_EN_MAP[themeVal] || themeVal);
  }
  if (cand.surfaceShort) {
    parts.push(cand.surfaceShort);
  }
  return parts.join(" · ");
}

function formatCandidateDiffChips(cand, loc) {
  const list = Array.isArray(cand.diffTags) ? cand.diffTags : [];
  if (!list.length) {
    return [{ k: "base", locked: false, text: i18n.t("studio.diffBase") }];
  }
  const subjectType = normalizeStudioSubject(cand.subjectType);
  const specs = getSlotSpecsForSubject(subjectType);
  return list.map((tag, idx) => {
    if (tag.kind === "base") {
      return { k: tag.key || `d-${idx}`, locked: false, text: i18n.t("studio.diffBase") };
    }
    if (tag.kind === "source") {
      return {
        k: tag.key || `d-${idx}`,
        locked: false,
        text: tag.text === "词库导入" ? i18n.t("studio.diffFromCatalog") : tag.text,
      };
    }
    if (tag.kind === "locked" && tag.slotKey) {
      const spec = specs.find((s) => s.key === tag.slotKey);
      const lbl = spec ? getSlotLabelForSubject(spec, subjectType, loc) : tag.slotKey;
      return { k: tag.key || `d-${idx}`, locked: true, text: i18n.t("studio.diffLocked", { label: lbl }) };
    }
    if (tag.kind === "diff" && tag.slotKey) {
      const spec = specs.find((s) => s.key === tag.slotKey);
      const lbl = spec ? getSlotLabelForSubject(spec, subjectType, loc) : tag.slotKey;
      return { k: tag.key || `d-${idx}`, locked: false, text: i18n.t("studio.diffChanged", { label: lbl }) };
    }
    return { k: tag.key || `d-${idx}`, locked: Boolean(tag.locked), text: tag.text };
  });
}

function syncCandidateModal() {
  const active = getActiveCandidate();
  if (!active) {
    if (els.modalCandidate?.open) els.modalCandidate.close();
    return;
  }
  const loc = i18n.getLocale();
  const subjectType = normalizeStudioSubject(active.subjectType);
  const specs = getSlotSpecsForSubject(subjectType);
  els.candModalTitle.textContent = active.headline
    ? i18n.t("studio.modalTitleWithName", { seq: active.seq, headline: active.headline })
    : i18n.t("studio.modalTitle", { seq: active.seq });
  if (els.btnCandRename) {
    els.btnCandRename.hidden = Boolean(candTitleRenamer?.isOpen());
    els.btnCandRename.title = i18n.t("detail.renameBtn");
  }
  const modalPillItems = getCandidatePillItems(active, loc, { includeNumber: false });
  els.candModalBadges.hidden = modalPillItems.length === 0;
  reconcileKeyedChildren(els.candModalBadges, modalPillItems, {
    getKey: (b) => b.k,
    createNode: (b) => {
      const s = document.createElement("span");
      s.className = b.cls;
      s.textContent = b.text;
      return s;
    },
    updateNode: (s, b) => {
      s.className = b.cls;
      s.textContent = b.text;
    },
  });

  const slotsMap = active.slots || {};
  const populated = specs
    .map((spec) => ({
      spec,
      value: String(slotsMap[spec.key] || "").trim(),
      locked: Array.isArray(active.lockedSlots) && active.lockedSlots.includes(spec.key),
    }))
    .filter((entry) => Boolean(entry.value));

  els.candModalNoSlots.hidden = populated.length > 0;
  els.candModalSlots.hidden = populated.length === 0;

  const lockedCount = populated.filter((e) => e.locked).length;
  els.btnCandSyncLocked.textContent =
    lockedCount > 0 ? i18n.t("studio.syncLockedToStep2", { count: lockedCount }) : i18n.t("studio.syncLockedEmpty");
  els.btnCandSyncLocked.disabled = lockedCount === 0;
  els.btnCandSyncAll.disabled = populated.length === 0;

  const updateRow = (row, entry) => {
    const cls = ["cand-slot-row"];
    if (entry.spec.wide) cls.push("is-wide");
    if (entry.locked) cls.push("is-locked");
    row.className = cls.join(" ");
    row.querySelector(".cand-slot-label").textContent = getSlotLabelForSubject(entry.spec, subjectType, loc);
    row.querySelector(".cand-slot-text").textContent = entry.value;
    const lockBtn = row.querySelector(".cand-slot-lock-btn");
    lockBtn.textContent = entry.locked ? i18n.t("studio.locked") : i18n.t("studio.lock");
    lockBtn.className = entry.locked
      ? "btn btn-sm btn-secondary cand-slot-lock-btn"
      : "btn btn-sm btn-ghost cand-slot-lock-btn";
  };

  reconcileKeyedChildren(els.candModalSlots, populated, {
    getKey: (entry) => `${subjectType}:${entry.spec.key}`,
    createNode: (entry) => {
      const row = document.createElement("div");
      row.className = entry.spec.wide ? "cand-slot-row is-wide" : "cand-slot-row";
      const rowHead = document.createElement("div");
      rowHead.className = "cand-slot-row-head";
      const lbl = document.createElement("span");
      lbl.className = "cand-slot-label";
      const lockBtn = document.createElement("button");
      lockBtn.type = "button";
      lockBtn.className = "btn btn-sm btn-ghost cand-slot-lock-btn";
      lockBtn.addEventListener("click", () => {
        const cur = getActiveCandidate();
        if (!cur) return;
        const set = new Set(cur.lockedSlots || []);
        if (set.has(entry.spec.key)) set.delete(entry.spec.key);
        else set.add(entry.spec.key);
        cur.lockedSlots = Array.from(set);
        refreshCandidateMetadata(cur, {
          baselineSlots: getCandidateBaselineSlots(cur),
          preserveCustomTitle: Boolean(cur.customTitle),
        });
        syncCandidateModal();
        syncCandidates();
      });
      rowHead.append(lbl, lockBtn);
      const txt = document.createElement("div");
      txt.className = "cand-slot-text";
      row.append(rowHead, txt);
      updateRow(row, entry);
      return row;
    },
    updateNode: updateRow,
  });

  if (els.candModalStylePills) {
    const trVal = (v) => (loc === "zh" ? v : CATALOG_VALUE_EN_MAP[v] || v);
    const curStyle = detectPromptStyle(active.prompt, active.styleDisplay || active.styleTag || "");
    const styleItems = getStyleOptionsForSubject(subjectType).map((st) => ({
      key: st,
      val: st,
      label: trVal(st),
    }));
    renderChoicePills(els.candModalStylePills, styleItems, {
      getActive: (item) => curStyle === item.val,
      onSelect: (item) => {
        const cur = getActiveCandidate();
        if (!cur) return;
        const nextPrompt = applyStyleToPrompt(cur.prompt, item.val, cur.subjectType || "character");
        cur.prompt = nextPrompt;
        cur.styleTag = item.val;
        refreshCandidateMetadata(cur, {
          baselineSlots: getCandidateBaselineSlots(cur),
          preserveCustomTitle: Boolean(cur.customTitle),
        });
        state.studio.finalPrompt = nextPrompt;
        els.finalPrompt.value = nextPrompt;
        syncCandidates();
        syncCandidateModal();
        showToast(i18n.t("studio.styleSwitchedToast", { style: item.label }));
      },
    });
  }

  if (els.candModalLayoutSelect) {
    const validLayoutIds = new Set(getLayoutsForSubject(subjectType).map((l) => l.id));
    const detectedCandLayout = detectAnyLayout(active.prompt, subjectType);
    const resolvedCandLayoutId =
      detectedCandLayout && validLayoutIds.has(detectedCandLayout.id) ? detectedCandLayout.id : "";
    if (active.layoutId !== resolvedCandLayoutId) {
      active.layoutId = resolvedCandLayoutId;
    }
    syncDetailLayoutSelect(els.candModalLayoutSelect, {
      supportsMultiview: STUDIO_SUBJECT_TYPES.includes(subjectType),
      subjectType,
      originalLayoutId: "",
      hasOriginalOption: !resolvedCandLayoutId,
      selectedLayoutId: resolvedCandLayoutId,
    });
  }

  if (els.candModalEmotionSelect) {
    const isCharCand = subjectType === "character";
    const resolvedCandEm = isCharCand
      ? active.emotionId || detectCharacterEmotion(active.prompt)?.id || ""
      : "";
    if (isCharCand && resolvedCandEm && !active.emotionId) {
      const matched = findEmotion(resolvedCandEm);
      if (matched) {
        active.emotionId = matched.id;
        active.emotionLabel = matched.labelZh;
      }
    }
    syncDetailEmotionSelect(els.candModalEmotionSelect, {
      supportsEmotion: isCharCand,
      originalEmotionId: "",
      selectedEmotionId: resolvedCandEm,
    });
  }

  state.studio.finalPrompt = active.prompt;
  if (document.activeElement !== els.finalPrompt && els.finalPrompt.value !== active.prompt) {
    els.finalPrompt.value = active.prompt;
  }
  syncCandidatePromptLengthIndicators(active.prompt);
  if (els.candPolishGoal && document.activeElement !== els.candPolishGoal) {
    els.candPolishGoal.value = active.polishGoal || "";
  }
  if (els.candModalSelectCb) {
    els.candModalSelectCb.checked = Boolean(active.selected);
  }
  if (els.btnCandUndoPolish) {
    els.btnCandUndoPolish.hidden = !active.prevPromptBeforePolish;
  }
  syncCandidatePromptLengthIndicators(els.finalPrompt.value);
  syncStudioQuoteAndAgentButtons();
}

function openCandidateModal(cardId) {
  state.studio.activeCandidateId = cardId;
  const active = getActiveCandidate();
  if (!active) return;
  candTitleRenamer?.close();
  syncCandidates();
  syncCandidateModal();
  if (!els.modalCandidate.open) {
    els.modalCandidate.showModal();
  }
}

function syncCandidates() {
  const loc = i18n.getLocale();
  const list = state.studio.candidates;
  if (state.studio.activeCandidateId && !list.some((c) => c.id === state.studio.activeCandidateId)) {
    state.studio.activeCandidateId = list[0]?.id || null;
  }
  const active = getActiveCandidate();
  const selectedCount = list.filter((c) => c.selected).length;

  if (els.candidatesSummaryPill) {
    els.candidatesSummaryPill.textContent = i18n.t("studio.cardsSummary", {
      total: list.length,
      selected: selectedCount,
    });
  }
  if (els.candidatesGrid) {
    els.candidatesGrid.hidden = list.length === 0;
  }
  if (els.candidatesEmpty) {
    els.candidatesEmpty.hidden = list.length > 0;
  }
  if (active) {
    state.studio.finalPrompt = active.prompt;
    if (els.modalCandidate?.open) {
      syncCandidateModal();
    }
  } else if (els.modalCandidate?.open) {
    els.modalCandidate.close();
  }

  const updateCard = (el, cand) => {
    const isEditing = cand.id === state.studio.activeCandidateId && Boolean(els.modalCandidate?.open);
    const cls = ["cand-card"];
    if (cand.selected) cls.push("is-selected");
    if (isEditing) cls.push("is-editing");
    el.className = cls.join(" ");

    const numPill = el.querySelector(".cand-num-pill");
    if (numPill) {
      numPill.textContent = i18n.t("studio.cardPlanLabel", { seq: cand.seq });
    }

    const layoutPill = el.querySelector(".cand-layout-pill");
    const layoutText = formatCandidateLayoutPill(cand, loc);
    layoutPill.textContent = layoutText;
    layoutPill.title = layoutText;
    layoutPill.hidden = !layoutText;

    const cb = el.querySelector(".cand-checkbox");
    cb.checked = Boolean(cand.selected);
    el.querySelector(".cand-select-text").textContent = i18n.t("studio.cardPickForGen");

    const badges = el.querySelector(".cand-badges");
    const cardPillItems = getCandidatePillItems(cand, loc, { includeNumber: false });
    badges.hidden = cardPillItems.length === 0;
    reconcileKeyedChildren(badges, cardPillItems, {
      getKey: (b) => b.k,
      createNode: (b) => {
        const s = document.createElement("span");
        s.className = b.cls;
        s.textContent = b.text;
        return s;
      },
      updateNode: (s, b) => {
        s.className = b.cls;
        s.textContent = b.text;
      },
    });

    const headlineEl = el.querySelector(".cand-headline");
    const headlineText = cand.headline || i18n.t("studio.cardPlanLabel", { seq: cand.seq });
    headlineEl.textContent = headlineText;
    headlineEl.title = headlineText;

    const subEl = el.querySelector(".cand-sub");
    const subText = formatCandidateSubtitle(cand, loc);
    subEl.textContent = subText;
    subEl.title = subText;
    subEl.hidden = !subText;

    const diffRow = el.querySelector(".cand-diff-row");
    const diffChips = formatCandidateDiffChips(cand, loc);
    reconcileKeyedChildren(diffRow, diffChips, {
      getKey: (d) => d.k,
      createNode: (d) => {
        const s = document.createElement("span");
        s.className = d.locked ? "cand-diff-chip is-locked" : "cand-diff-chip";
        s.textContent = d.text;
        return s;
      },
      updateNode: (s, d) => {
        s.className = d.locked ? "cand-diff-chip is-locked" : "cand-diff-chip";
        s.textContent = d.text;
      },
    });
    diffRow.hidden = diffChips.length === 0;

    el.querySelector(".btn-cand-refine-link").textContent = i18n.t("studio.cardRefine");
    el.querySelector(".btn-cand-copy").textContent = i18n.t("common.copy");
  };

  reconcileKeyedChildren(els.candidatesGrid, list, {
    getKey: (cand) => cand.id,
    createNode: (cand) => {
      const card = document.createElement("article");
      card.className = "cand-card";
      card.dataset.cardId = cand.id;

      const topBar = document.createElement("div");
      topBar.className = "cand-top-bar";

      const numPill = document.createElement("span");
      numPill.className = "cand-pill is-num cand-num-pill";

      const layoutPill = document.createElement("span");
      layoutPill.className = "cand-layout-pill";

      topBar.append(numPill, layoutPill);

      const headline = document.createElement("div");
      headline.className = "cand-headline";

      const badges = document.createElement("div");
      badges.className = "cand-badges";

      const sub = document.createElement("div");
      sub.className = "cand-sub";

      const diffRow = document.createElement("div");
      diffRow.className = "cand-diff-row";

      const foot = document.createElement("div");
      foot.className = "cand-foot";

      const selectLabel = document.createElement("label");
      selectLabel.className = "cand-select-check";
      selectLabel.addEventListener("click", (e) => e.stopPropagation());
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "cand-checkbox";
      cb.addEventListener("change", () => {
        const target = state.studio.candidates.find((c) => c.id === cand.id);
        if (!target) return;
        const checkedNow = state.studio.candidates.filter((c) => c.selected).length;
        if (cb.checked && checkedNow >= 10) {
          cb.checked = false;
          showToast(i18n.getLocale() === "zh" ? "单批最多勾选 10 张方案" : "Maximum 10 cards per batch", true);
          return;
        }
        target.selected = cb.checked;
        syncCandidates();
      });
      const selectTxt = document.createElement("span");
      selectTxt.className = "cand-select-text";
      selectLabel.append(cb, selectTxt);

      const rightBtns = document.createElement("div");
      rightBtns.className = "cand-foot-right";

      const refineBtn = document.createElement("button");
      refineBtn.type = "button";
      refineBtn.className = "btn btn-ghost btn-cand-refine-link";
      refineBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openCandidateModal(cand.id);
      });

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "btn btn-ghost btn-cand-copy";
      copyBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const target = state.studio.candidates.find((c) => c.id === cand.id);
        if (target) {
          copyText(target.prompt);
          trackAnalyticsEvent("prompt_copy");
        }
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-icon btn-cand-remove";
      delBtn.setAttribute("aria-label", "Remove");
      delBtn.textContent = "×";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const wasActive = state.studio.activeCandidateId === cand.id;
        state.studio.candidates = state.studio.candidates.filter((c) => c.id !== cand.id);
        if (wasActive && els.modalCandidate?.open) els.modalCandidate.close();
        syncCandidates();
      });

      rightBtns.append(refineBtn, copyBtn, delBtn);
      foot.append(selectLabel, rightBtns);
      card.append(topBar, headline, badges, sub, diffRow, foot);
      card.addEventListener("click", () => openCandidateModal(cand.id));
      updateCard(card, cand);
      return card;
    },
    updateNode: updateCard,
  });

  syncStep1TemplateStrip();
  syncCandidatePromptLengthIndicators(els.finalPrompt.value);
  syncStudioQuoteAndAgentButtons();
}

const SLOT_ICON_SVG_MAP = {
  "character:hair":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 13C3 11 2.8 7.5 4.2 5.2C5.2 3.5 6.8 2.8 8 2.8C9.2 2.8 10.8 3.5 11.8 5.2C13.2 7.5 13 11 11.5 13"/><path d="M5.5 6.5C6.8 5.5 9.2 5.5 10.5 6.5"/><path d="M6.2 3.2L8 1.6L9.8 3.2"/></svg>',
  "character:clothing":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 2.5L3 4.2L2 7L4.2 7.8V13.5H11.8V7.8L14 7L13 4.2L10.5 2.5C9.8 3.6 6.2 3.6 5.5 2.5Z"/></svg>',
  "character:accessories":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2L12.6 6.6L8 13.8L3.4 6.6L8 2.2Z"/><path d="M3.4 6.6H12.6"/></svg>',
  "character:makeup":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2L9.4 6.6L13.8 8L9.4 9.4L8 13.8L6.6 9.4L2.2 8L6.6 6.6L8 2.2Z"/><path d="M12.5 2.5V4.5M11.5 3.5H13.5"/></svg>',
  "character:demeanor":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 8C3.2 5.2 5.4 3.8 8 3.8C10.6 3.8 12.8 5.2 14.2 8C12.8 10.8 10.6 12.2 8 12.2C5.4 12.2 3.2 10.8 1.8 8Z"/><circle cx="8" cy="8" r="2"/></svg>',
  "character:surface":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.4L13.6 5.5L8 8.6L2.4 5.5L8 2.4Z"/><path d="M2.4 8.5L8 11.6L13.6 8.5"/><path d="M2.4 11.2L8 14L13.6 11.2"/></svg>',
  "character:build":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="3.2" r="1.6"/><path d="M3.8 6.8H12.2"/><path d="M6.2 6.8L5.6 14M9.8 6.8L10.4 14"/><path d="M6 10.2H10"/></svg>',
  "character:prop":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12.8 2.4L13.6 3.2L6.2 10.6L5.4 9.8L12.8 2.4Z"/><path d="M4.2 8.6L7.4 11.8"/><path d="M4.8 11.2L2.6 13.4"/></svg>',
  "monster:species":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.6 11.2C3.5 7.5 6.4 5.2 10 5.2C11.6 5.2 12.8 6 13.5 7.2L11.8 8.6L12.4 11.8H10.2L9.6 9.5H6.2L5.4 11.8H3.2L2.6 11.2Z"/><path d="M9.6 5.2L11 3.2"/></svg>',
  "monster:head":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 3.2C3.2 5.4 4.4 6.6 5.4 7.2L6.2 12.5H9.8L10.6 7.2C11.6 6.6 12.8 5.4 12.8 3.2"/><path d="M5.4 7.2C6.4 6.5 9.6 6.5 10.6 7.2"/><circle cx="6.8" cy="9.2" r="0.6" fill="currentColor"/><circle cx="9.2" cy="9.2" r="0.6" fill="currentColor"/></svg>',
  "monster:limbs":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12.5C4 7.8 7.6 4 13.5 3C12.2 6.4 10.2 8.5 7.4 9.5"/><path d="M5.2 12.5C6.8 11 9 10.4 11.8 10.4"/><path d="M7.8 13.2L10.8 12.6"/></svg>',
  "monster:surface":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2L13 4.4V8.2C13 11.1 10.9 13.1 8 14C5.1 13.1 3 11.1 3 8.2V4.4L8 2.2Z"/><path d="M5.5 7.5C6.5 8.5 9.5 8.5 10.5 7.5"/></svg>',
  "monster:marks":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2V14"/><path d="M4.5 5.2L8 2.6L11.5 5.2L8 8L4.5 10.8L8 13.4L11.5 10.8"/></svg>',
  "monster:palette":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8.4 2.2C8.4 4.8 12 6.2 12 9.6C12 11.9 10.2 13.6 8 13.6C5.8 13.6 4 11.9 4 9.6C4 7.7 5.2 6.3 6.2 5.4C6.2 6.8 7.2 7.4 7.8 7.4C7.2 5.8 7.4 3.8 8.4 2.2Z"/></svg>',
  "monster:scale":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.8 2.4H13.6V5.2"/><path d="M5.2 13.6H2.4V10.8"/><path d="M13.6 2.4L9.2 6.8"/><path d="M2.4 13.6L6.8 9.2"/></svg>',
  "scene:architecture":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6.5L8 2.6L14 6.5"/><path d="M3.5 6.5H12.5"/><path d="M4.5 6.5V13.2M8 6.5V13.2M11.5 6.5V13.2"/><path d="M2.5 13.2H13.5"/></svg>',
  "scene:terrain":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 12.6L6 5.6L9.4 10.6L11.4 7.8L14.2 12.6H1.8Z"/><circle cx="11.8" cy="4.2" r="1.2"/></svg>',
  "scene:lighting":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="2.6"/><path d="M8 2V3.6M8 12.4V14M2 8H3.6M12.4 8H14M3.8 3.8L4.9 4.9M11.1 11.1L12.2 12.2M12.2 3.8L11.1 4.9M4.9 11.1L3.8 12.2"/></svg>',
  "scene:composition":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.2 5.4V3.2H4.4M11.6 3.2H13.8V5.4M13.8 10.6V12.8H11.6M4.4 12.8H2.2V10.6"/><rect x="5.4" y="5.6" width="5.2" height="4.8" rx="0.8"/></svg>',
  "scene:materials":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2.4" y="3" width="11.2" height="10" rx="1.2"/><path d="M2.4 6.4H13.6M2.4 9.8H13.6M6.8 3V6.4M10.2 6.4V9.8M6.2 9.8V13"/></svg>',
  "scene:palette":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2C4.7 2.2 2.2 4.7 2.2 7.8C2.2 10.9 4.6 13.4 7.6 13.4H8.6C9.5 13.4 10.1 12.7 10.1 11.9C10.1 11.5 9.9 11.1 9.7 10.8C9.5 10.5 9.7 10 10.2 10H11.4C12.8 10 13.8 8.9 13.8 7.5C13.8 4.5 11.2 2.2 8 2.2Z"/><circle cx="5.4" cy="7.2" r="0.7" fill="currentColor"/><circle cx="7.8" cy="5.2" r="0.7" fill="currentColor"/><circle cx="10.4" cy="6.6" r="0.7" fill="currentColor"/></svg>',
  "prop:form":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2L13.2 5V11L8 14L2.8 11V5L8 2Z"/><path d="M8 2V14"/><path d="M2.8 5L8 8L13.2 5"/></svg>',
  "prop:structure":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="6.2" cy="6.2" r="2.4"/><circle cx="10.6" cy="10.6" r="2.2"/><path d="M6.2 2.4V3.8M6.2 8.6V10M2.4 6.2H3.8M8.6 6.2H10"/></svg>',
  "prop:material":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.4L13.6 5.5L8 8.6L2.4 5.5L8 2.4Z"/><path d="M2.4 8.5L8 11.6L13.6 8.5"/><path d="M2.4 11.2L8 14L13.6 11.2"/></svg>',
  "prop:craft":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2L9.5 6.5L14 8L9.5 9.5L8 14L6.5 9.5L2 8L6.5 6.5L8 2Z"/><circle cx="8" cy="8" r="1.2"/></svg>',
  "prop:wear":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12.6C4.8 9.2 7.6 6.4 11.4 4.2"/><path d="M9.6 2.6L12.6 3.2L12 6.2"/><path d="M4.2 5.4L5.6 6.8M9.4 10.6L10.8 12"/></svg>',
  "prop:palette":
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.4C6 5.4 4.2 7.4 4.2 9.8C4.2 12 5.9 13.6 8 13.6C10.1 13.6 11.8 12 11.8 9.8C11.8 7.4 10 5.4 8 2.4Z"/><path d="M6.4 10.2C6.8 11 7.6 11.4 8.5 11.2"/></svg>',
};

function addSlotPresetToText(curText, presetDesc) {
  const cur = String(curText || "").trim();
  const val = String(presetDesc || "").trim();
  if (!val) return cur;
  if (!cur) return val;
  if (cur.includes(val)) return cur;
  return /[。！？!?；;]$/.test(cur) ? `${cur}${val}` : `${cur}。${val}`;
}

function removeSlotPresetFromText(curText, presetDesc) {
  const cur = String(curText || "").trim();
  const val = String(presetDesc || "").trim();
  if (!val || !cur.includes(val)) return cur;
  const idx = cur.indexOf(val);
  const before = cur.slice(0, idx).replace(/[。；;，,、\s]+$/u, "");
  const after = cur.slice(idx + val.length).replace(/^[。；;，,、\s]+/u, "");
  if (!before) return after;
  if (!after) return before;
  return /[。！？!?；;]$/.test(before) ? `${before}${after}` : `${before}。${after}`;
}

function getMatchedSlotPresets(opts, text) {
  const safe = String(text || "");
  if (!safe) return [];
  return (opts || [])
    .filter((o) => o && o.val && safe.includes(o.val))
    .sort((a, b) => safe.indexOf(a.val) - safe.indexOf(b.val));
}

function formatSlotMultiLabel(matchedOpts, loc) {
  if (!matchedOpts.length) return "";
  const names = matchedOpts
    .map((o) => String(o.label || "").replace(/^★\s*/u, "").trim())
    .filter(Boolean);
  if (!names.length) return "";
  const isZh = String(loc || "zh").startsWith("zh");
  if (names.length === 1) return `${names[0]} (1)`;
  if (names.length === 2) return isZh ? `${names[0]}、${names[1]} (2)` : `${names[0]}, ${names[1]} (2)`;
  return isZh ? `${names[0]}、${names[1]} 等 ${names.length} 项` : `${names[0]}, ${names[1]} (+${names.length - 2})`;
}

function syncSlots() {
  const loc = i18n.getLocale();
  const subjectType = state.studio.subjectType;
  const isMonster = subjectType === "monster";
  const activeSpecs = getSlotSpecsForSubject(subjectType);
  syncMixerFilters();

  const refreshAssembledFinalPrompt = () => {
    state.studio.finalPrompt = assembleSubjectPrompt(
      state.studio.subjectType,
      state.studio.layoutId,
      state.studio.slots,
      state.studio.goal,
      state.studio.styleFilter,
      getCurrentStudioIdentity(),
      getCurrentStudioAesthetic()
    );
    if (document.activeElement !== els.finalPrompt) els.finalPrompt.value = state.studio.finalPrompt;
  };

  const syncSlotSourceBtn = (card, val) => {
    const srcBtn = card.querySelector(".btn-slot-source");
    if (!srcBtn) return;
    const poolOpts = card._slotOpts || [];
    const safeVal = String(val || "");
    const matched =
      poolOpts.find((o) => o.val && o.val === safeVal && o.sourceEntryId) ||
      poolOpts.find((o) => o.val && safeVal.includes(o.val) && o.sourceEntryId);
    if (matched) {
      srcBtn.hidden = false;
      srcBtn.dataset.entryId = matched.sourceEntryId;
      srcBtn.textContent = i18n.t("studio.slotSourceBtn");
      srcBtn.title = i18n.t("studio.slotSourceTip", { title: matched.sourceEntryTitle || matched.sourceEntryId });
    } else {
      srcBtn.hidden = true;
      srcBtn.dataset.entryId = "";
      srcBtn.removeAttribute("title");
    }
  };

  const syncSlotSelectionVisuals = (card, spec, val) => {
    const slot = state.studio.slots[spec.key] || { value: "", locked: false, appendMode: false };
    const isMulti = Boolean(slot.appendMode);
    const select = card.querySelector("select");
    const chipsRow = card.querySelector(".slot-selected-chips");
    const ta = card.querySelector("textarea");
    const matched = getMatchedSlotPresets(card._slotOpts, val);
    const matchedValSet = new Set(matched.map((o) => o.val));

    if (select) {
      for (const opt of select.options) {
        const isChecked = isMulti && Boolean(opt.value) && matchedValSet.has(opt.value);
        if (opt.dataset.checked !== (isChecked ? "1" : "")) {
          opt.dataset.checked = isChecked ? "1" : "";
        }
      }
      select.dataset.multiPlaceholder = i18n.t("studio.multiOptionPlaceholder");
      select.dataset.multiCount = String(matched.length);
      select.dataset.multiLabel = isMulti ? formatSlotMultiLabel(matched, i18n.getLocale()) : "";
      select.dataset.multiMode = isMulti ? "1" : "";
      if (!isMulti) {
        const exactOpt = (card._slotOpts || []).find((o) => o.val && o.val === String(val || "").trim());
        select.value = exactOpt ? exactOpt.val : "";
      } else {
        select.value = "";
      }
    }

    if (chipsRow) {
      const showChips = (isMulti && matched.length > 0) || matched.length >= 2;
      chipsRow.hidden = !showChips;
      reconcileKeyedChildren(chipsRow, showChips ? matched : [], {
        getKey: (o) => o.key,
        createNode: (o) => {
          const chip = document.createElement("span");
          chip.className = "slot-chip";
          const thumb = document.createElement("img");
          thumb.className = "slot-chip-thumb";
          thumb.alt = "";
          thumb.hidden = true;
          const lbl = document.createElement("span");
          lbl.className = "slot-chip-label";
          const rmBtn = document.createElement("button");
          rmBtn.type = "button";
          rmBtn.className = "slot-chip-remove";
          rmBtn.textContent = "×";
          rmBtn.addEventListener("click", () => {
            const curVal = rmBtn.dataset.val || "";
            const slotObj = state.studio.slots[spec.key] || (state.studio.slots[spec.key] = { value: "", locked: false, appendMode: false });
            const nextVal = removeSlotPresetFromText(ta ? ta.value : slotObj.value, curVal);
            slotObj.value = nextVal;
            if (ta) ta.value = nextVal;
            syncSlotSelectionVisuals(card, spec, nextVal);
            refreshAssembledFinalPrompt();
          });
          chip.append(thumb, lbl, rmBtn);
          return chip;
        },
        updateNode: (chip, o) => {
          const cleanName = String(o.label || "").replace(/^★\s*/u, "").trim();
          const thumb = chip.querySelector(".slot-chip-thumb");
          if (o.sourceThumbUrl) {
            thumb.hidden = false;
            if (thumb.dataset.src !== o.sourceThumbUrl) {
              thumb.dataset.src = o.sourceThumbUrl;
              thumb.src = o.sourceThumbUrl;
            }
          } else {
            thumb.hidden = true;
          }
          chip.querySelector(".slot-chip-label").textContent = cleanName;
          const rmBtn = chip.querySelector(".slot-chip-remove");
          rmBtn.dataset.val = o.val;
          const rmLabel = i18n.t("studio.slotChipRemove", { name: cleanName });
          rmBtn.title = rmLabel;
          rmBtn.setAttribute("aria-label", rmLabel);
        },
      });
    }

    syncSlotSourceBtn(card, val);
  };

  const applySlotOptionAttrs = (el, o) => {
    el.value = o.val;
    el.textContent = o.label;
    if (o.sourceThumbUrl) {
      el.dataset.thumb = o.sourceThumbUrl;
      el.dataset.thumbAspect = "16:9";
    } else {
      delete el.dataset.thumb;
      delete el.dataset.thumbAspect;
    }
    if (o.sourceEntryTitle) {
      el.dataset.summary = `${i18n.t("admin.partsSourceCard")} · ${o.sourceEntryTitle}`;
    } else {
      delete el.dataset.summary;
    }
  };

  const updateSlot = (card, spec) => {
    const slot = state.studio.slots[spec.key] || { value: "", locked: false, appendMode: false };
    state.studio.slots[spec.key] = slot;
    const classes = ["slot-card"];
    if (spec.wide) classes.push("is-wide");
    if (slot.locked) classes.push("locked");
    card.className = classes.join(" ");
    const iconKey = `${subjectType}:${spec.key}`;
    const iconEl = card.querySelector(".slot-icon");
    if (iconEl && iconEl.dataset.iconKey !== iconKey) {
      iconEl.dataset.iconKey = iconKey;
      iconEl.innerHTML = SLOT_ICON_SVG_MAP[iconKey] || "";
    }
    const titleTextEl = card.querySelector(".slot-title-text");
    if (titleTextEl) {
      titleTextEl.textContent = getSlotLabelForSubject(spec, subjectType, loc);
    }
    const appendBtn = card.querySelector(".btn-slot-append");
    if (appendBtn) {
      const isAppend = Boolean(slot.appendMode);
      appendBtn.textContent = isAppend ? i18n.t("studio.slotAppendActiveBtn") : i18n.t("studio.slotAppendBtn");
      appendBtn.title = i18n.t("studio.slotAppendTip");
      appendBtn.setAttribute("aria-pressed", isAppend ? "true" : "false");
      appendBtn.className = isAppend ? "btn btn-sm btn-secondary btn-slot-append is-active" : "btn btn-sm btn-ghost btn-slot-append";
    }
    const lockBtn = card.querySelector(".btn-lock");
    lockBtn.textContent = slot.locked ? i18n.t("studio.locked") : i18n.t("studio.lock");
    lockBtn.className = slot.locked ? "btn btn-sm btn-secondary btn-lock" : "btn btn-sm btn-ghost btn-lock";

    const select = card.querySelector("select");
    const pool =
      subjectType === "monster"
        ? getMonsterPoolForSlot(spec.key, {
            theme: state.studio.themeFilter,
            bodyType: state.studio.bodyTypeFilter,
            sizeTier: state.studio.sizeTierFilter,
            style: state.studio.styleFilter,
          })
        : subjectType === "scene"
          ? getScenePoolForSlot(spec.key, {
              theme: state.studio.themeFilter,
              sceneType: state.studio.sceneTypeFilter,
              sceneTime: state.studio.sceneTimeFilter,
              style: state.studio.styleFilter,
            })
          : subjectType === "prop"
            ? getPropPoolForSlot(spec.key, {
                theme: state.studio.themeFilter,
                propType: state.studio.propTypeFilter,
                propMaterial: state.studio.propMaterialFilter,
                style: state.studio.styleFilter,
              })
            : getPoolForSlot(spec.key, {
                theme: state.studio.themeFilter,
                gender: state.studio.genderFilter,
                ageBand: state.studio.ageBandFilter,
                style: state.studio.styleFilter,
              });
    const opts = [
      {
        key: "__custom__",
        label: i18n.t("studio.customOption"),
        val: "",
        sourceEntryId: "",
        sourceEntryTitle: "",
        sourceThumbUrl: "",
      },
      ...pool.map((p, idx) => ({
        key: `${subjectType}-${spec.key}-${p.id || idx}`,
        label: `${p.learned ? "★ " : ""}${p.title || p.short || p.shortLabel || `${spec.key} #${idx + 1}`}`,
        val: p.description,
        sourceEntryId: p.sourceEntryId || "",
        sourceEntryTitle: p.sourceEntryTitle || "",
        sourceThumbUrl: p.sourceThumbUrl || "",
      })),
    ];
    card._slotOpts = opts;
    reconcileKeyedChildren(select, opts, {
      getKey: (o) => o.key,
      createNode: (o) => {
        const el = document.createElement("option");
        applySlotOptionAttrs(el, o);
        return el;
      },
      updateNode: (el, o) => {
        applySlotOptionAttrs(el, o);
      },
    });
    syncSlotSelectionVisuals(card, spec, slot.value);

    const ta = card.querySelector("textarea");
    // Preserve focus/IME/cursor: only sync textarea value if user isn't actively editing it.
    if (document.activeElement !== ta && ta.value !== slot.value) {
      ta.value = slot.value;
    }
  };

  reconcileKeyedChildren(els.slotsGrid, activeSpecs, {
    getKey: (spec) => `${subjectType}:${spec.key}`,
    createNode: (spec) => {
      const card = document.createElement("div");
      card.className = spec.wide ? "slot-card is-wide" : "slot-card";

      const head = document.createElement("div");
      head.className = "slot-head";
      const title = document.createElement("strong");
      title.className = "slot-title";
      const iconEl = document.createElement("span");
      iconEl.className = "slot-icon";
      iconEl.setAttribute("aria-hidden", "true");
      const titleText = document.createElement("span");
      titleText.className = "slot-title-text";
      title.append(iconEl, titleText);

      const select = document.createElement("select");
      select.className = "select select-sm slot-preset";
      select.setAttribute("aria-label", spec.label);

      const sourceBtn = document.createElement("button");
      sourceBtn.type = "button";
      sourceBtn.className = "btn btn-sm btn-ghost btn-slot-source";
      sourceBtn.hidden = true;
      sourceBtn.addEventListener("click", () => {
        if (sourceBtn.dataset.entryId) openCatalogEntryById(sourceBtn.dataset.entryId);
      });

      const appendBtn = document.createElement("button");
      appendBtn.type = "button";
      appendBtn.className = "btn btn-sm btn-ghost btn-slot-append";
      appendBtn.addEventListener("click", () => {
        const slotObj = state.studio.slots[spec.key] || (state.studio.slots[spec.key] = { value: "", locked: false, appendMode: false });
        slotObj.appendMode = !slotObj.appendMode;
        syncSlots();
      });

      const lockBtn = document.createElement("button");
      lockBtn.type = "button";
      lockBtn.className = "btn btn-sm btn-ghost btn-lock";
      lockBtn.addEventListener("click", () => {
        state.studio.slots[spec.key].locked = !state.studio.slots[spec.key].locked;
        syncSlots();
      });
      head.append(title, select, sourceBtn, appendBtn, lockBtn);

      const chipsRow = document.createElement("div");
      chipsRow.className = "slot-selected-chips";
      chipsRow.hidden = true;

      const ta = document.createElement("textarea");
      ta.className = "textarea slot-textarea";
      ta.rows = 3;

      select.addEventListener("multi-toggle", (e) => {
        const val = String(e?.detail?.value || "").trim();
        const checked = Boolean(e?.detail?.checked);
        if (!val) return;
        const slotObj = state.studio.slots[spec.key] || (state.studio.slots[spec.key] = { value: "", locked: false, appendMode: true });
        const cur = String(ta.value || slotObj.value || "").trim();
        const nextVal = checked ? addSlotPresetToText(cur, val) : removeSlotPresetFromText(cur, val);
        slotObj.value = nextVal;
        ta.value = nextVal;
        syncSlotSelectionVisuals(card, spec, nextVal);
        refreshAssembledFinalPrompt();
      });

      select.addEventListener("change", () => {
        const picked = String(select.value || "").trim();
        if (picked) {
          const slotObj = state.studio.slots[spec.key] || (state.studio.slots[spec.key] = { value: "", locked: false, appendMode: false });
          const nextVal = slotObj.appendMode ? addSlotPresetToText(ta.value || slotObj.value, picked) : picked;
          slotObj.value = nextVal;
          ta.value = nextVal;
          syncSlotSelectionVisuals(card, spec, nextVal);
          refreshAssembledFinalPrompt();
        } else {
          syncSlotSelectionVisuals(card, spec, ta.value);
        }
      });

      const slotIme = new ImeGuard();
      ta.addEventListener("compositionstart", () => slotIme.onCompositionStart());
      ta.addEventListener("compositionend", () => {
        slotIme.onCompositionEnd();
        state.studio.slots[spec.key].value = ta.value;
        syncSlotSelectionVisuals(card, spec, ta.value);
      });
      ta.addEventListener("input", () => {
        slotIme.runOrDefer(() => {
          state.studio.slots[spec.key].value = ta.value;
          syncSlotSelectionVisuals(card, spec, ta.value);
        });
      });

      card.append(head, chipsRow, ta);
      updateSlot(card, spec);
      return card;
    },
    updateNode: updateSlot,
  });
  syncStudioSlotsDrawerUi();
}

function syncStudioSlotsDrawerUi() {
  const loc = i18n.getLocale();
  const subjectType = normalizeStudioSubject(state.studio.subjectType);
  const activeSpecs = getSlotSpecsForSubject(subjectType);
  const count = activeSpecs.length;
  const expanded = Boolean(state.studio.slotsExpanded);

  if (els.step3OutfitCard) {
    els.step3OutfitCard.classList.toggle("is-expanded", expanded);
    els.step3OutfitCard.classList.toggle("is-card-collapsed", !expanded);
  }
  if (els.studioSlotsDrawer) {
    els.studioSlotsDrawer.classList.toggle("is-expanded", expanded);
  }
  if (els.studioSlotsBody) {
    els.studioSlotsBody.hidden = !expanded;
  }
  if (els.studioSlotsDrawerTitle) {
    els.studioSlotsDrawerTitle.textContent = i18n.t("studio.slotsDrawerTitle", { count });
  }
  if (els.btnToggleStudioSlots) {
    els.btnToggleStudioSlots.setAttribute("aria-expanded", String(expanded));
    els.btnToggleStudioSlots.textContent = i18n.t(
      expanded ? "studio.cardCollapseBtn" : "studio.cardExpandBtn"
    );
  }
  if (els.studioSlotsLockedSummary) {
    const lockedItems = activeSpecs
      .filter((spec) => Boolean(state.studio.slots?.[spec.key]?.locked))
      .map((spec) => {
        const slotLabel = getSlotLabelForSubject(spec, subjectType, loc);
        const rawVal = String(state.studio.slots?.[spec.key]?.value || "").trim();
        const snippet = rawVal.replace(/^★\s*/u, "").slice(0, 14) + (rawVal.length > 14 ? "…" : "");
        return {
          key: `lock:${spec.key}`,
          slotKey: spec.key,
          slotLabel,
          snippet,
          isLockedChip: true,
        };
      });

    const summaryNodes = lockedItems.length
      ? [
          ...lockedItems,
          { key: "__global_note__", isNote: true, text: i18n.t("studio.slotsDrawerLockedHint") },
        ]
      : [{ key: "__empty_hint__", isEmpty: true, text: i18n.t("studio.slotsDrawerEmptyHint") }];

    reconcileKeyedChildren(els.studioSlotsLockedSummary, summaryNodes, {
      getKey: (item) => item.key,
      createNode: (item) => {
        if (item.isLockedChip) {
          const chip = document.createElement("span");
          chip.className = "studio-locked-chip";
          const txt = document.createElement("span");
          txt.className = "studio-locked-chip-text";
          const rm = document.createElement("button");
          rm.type = "button";
          rm.className = "studio-locked-chip-unlock";
          rm.textContent = "×";
          rm.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (state.studio.slots?.[item.slotKey]) {
              state.studio.slots[item.slotKey].locked = false;
              syncSlots();
            }
          });
          chip.append(txt, rm);
          return chip;
        }
        const span = document.createElement("span");
        span.className = item.isNote ? "studio-locked-global-note" : "studio-locked-empty-hint";
        return span;
      },
      updateNode: (node, item) => {
        if (item.isLockedChip) {
          const txt = node.querySelector(".studio-locked-chip-text");
          const label = item.snippet ? `🔒 ${item.slotLabel}：${item.snippet}` : `🔒 ${item.slotLabel}`;
          if (txt && txt.textContent !== label) txt.textContent = label;
          const rm = node.querySelector(".studio-locked-chip-unlock");
          if (rm) {
            const tip = loc === "zh" ? `解锁「${item.slotLabel}」` : `Unlock ${item.slotLabel}`;
            rm.title = tip;
            rm.setAttribute("aria-label", tip);
          }
        } else if (node.textContent !== item.text) {
          node.textContent = item.text;
        }
      },
    });
  }
}

function syncStudioAspectSelect() {
  if (!els.genAspect) return;
  const autoOpt = els.genAspect.querySelector('option[value="auto"]');
  if (autoOpt) {
    const selected = getSelectedCandidates().slice(0, 10);
    const aspects = selected.length
      ? [
          ...new Set(
            selected.map((cand) =>
              resolveRecommendedAspect(
                cand.layoutId || state.studio.layoutId,
                cand.subjectType || state.studio.subjectType
              )
            )
          ),
        ]
      : [resolveRecommendedAspect(state.studio.layoutId, state.studio.subjectType)];
    const nextLabel =
      aspects.length === 1
        ? i18n.t("studio.aspectAutoSingle", { aspect: aspects[0] })
        : i18n.t("studio.aspectAutoMixed");
    if (autoOpt.textContent !== nextLabel) {
      autoOpt.textContent = nextLabel;
    }
  }
  const targetVal = state.studio.aspectRatio || "auto";
  if (els.genAspect.value !== targetVal) {
    els.genAspect.value = targetVal;
  }
}

function syncStudioResolutionSelect() {
  if (!els.genResolution) return;
  const trialLocked = isTrialUser();
  if (trialLocked && state.studio.resolution !== "1K") {
    state.studio.resolution = "1K";
  }
  const tiers = trialLocked
    ? [{ val: "1K", key: "trial.resLocked1K" }]
    : [
        { val: "1K", key: "studio.resTier1K" },
        { val: "2K", key: "studio.resTier2K" },
        { val: "4K", key: "studio.resTier4K" },
      ];
  const applyTierOption = (opt, t) => {
    opt.value = t.val;
    opt.textContent = i18n.t(t.key);
    delete opt.dataset.meta;
  };
  reconcileKeyedChildren(els.genResolution, tiers, {
    getKey: (t) => t.val,
    createNode: (t) => {
      const opt = document.createElement("option");
      applyTierOption(opt, t);
      return opt;
    },
    updateNode: (opt, t) => {
      applyTierOption(opt, t);
    },
  });
  els.genResolution.value = trialLocked ? "1K" : state.studio.resolution || "1K";
}

const USD_TO_CNY_REF = 7.25;

function resolvePresetUnitUsd(preset, resolution = "1K") {
  if (!preset || typeof preset !== "object") return 0;
  const tier = String(resolution || "1K").toUpperCase();
  const map = preset.priceByResolution && typeof preset.priceByResolution === "object" ? preset.priceByResolution : null;
  if (map) {
    const v = Number(map[tier] ?? map["1K"] ?? 0);
    if (Number.isFinite(v) && v >= 0) return v;
  }
  return 0;
}

function formatUsdPrice(amount) {
  const n = Number(amount || 0);
  if (!Number.isFinite(n) || n <= 0) return "$0";
  if (n < 0.01) return `$${Number(n.toFixed(4))}`;
  if (n < 0.1) return `$${Number(n.toFixed(3))}`;
  return `$${n.toFixed(2)}`;
}

function syncYirBalanceUi() {
  if (!els.localYirBalanceBar || !els.localYirBalanceVal) return;
  const configured = Boolean(state.studioConfig?.yirConfigured || state.yirBalance?.configured);
  if (!configured || !isAdmin()) {
    els.localYirBalanceBar.hidden = true;
    return;
  }
  const isZh = i18n.getLocale().startsWith("zh");
  els.localYirBalanceBar.hidden = false;
  if (els.localYirBalanceLabel) {
    els.localYirBalanceLabel.textContent = isZh ? "账户余额" : "Account Balance";
  }
  if (els.btnLocalYirRefresh) {
    els.btnLocalYirRefresh.disabled = Boolean(state.yirBalanceLoading);
    els.btnLocalYirRefresh.title = isZh ? "刷新账户余额" : "Refresh balance";
  }
  if (state.yirBalanceLoading && !state.yirBalance?.ok) {
    els.localYirBalanceVal.className = "local-balance-val";
    els.localYirBalanceVal.textContent = isZh ? "查询中…" : "Loading...";
    return;
  }
  if (state.yirBalance?.ok) {
    els.localYirBalanceVal.className = "local-balance-val";
    els.localYirBalanceVal.textContent = state.yirBalance.formatted || "--";
    els.localYirBalanceBar.title = isZh ? "实时账户余额（点击右侧刷新）" : "Live balance (click refresh)";
  } else if (state.yirBalance && state.yirBalance.configured && !state.yirBalance.ok) {
    els.localYirBalanceVal.className = "local-balance-val is-error";
    els.localYirBalanceVal.textContent = isZh ? "查询失败" : "Error";
    els.localYirBalanceBar.title = state.yirBalance.message || (isZh ? "查询余额失败，点击右侧重试" : "Failed to fetch balance");
  } else {
    els.localYirBalanceVal.className = "local-balance-val";
    els.localYirBalanceVal.textContent = "--";
  }
}

async function loadYirBalance({ forceRefresh = false } = {}) {
  if (!isAdmin()) return;
  if (!state.studioConfig?.yirConfigured && !forceRefresh) {
    state.yirBalance = null;
    syncYirBalanceUi();
    return;
  }
  const authCtx = captureAuthContext();
  state.yirBalanceLoading = true;
  syncYirBalanceUi();
  try {
    const res = await api(`/api/v1/prompts/yir/balance${forceRefresh ? "?refresh=1" : ""}`);
    if (!authCtx.isStillCurrent()) return;
    state.yirBalance = res;
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    state.yirBalance = { configured: Boolean(state.studioConfig?.yirConfigured), ok: false, message: err.message };
  } finally {
    state.yirBalanceLoading = false;
    syncYirBalanceUi();
    syncStudioQuoteAndAgentButtons();
  }
}

function syncStudioModelSelect() {
  const presets = (state.studioConfig?.imagePresets || []).filter((p) => p.enabled !== false);
  if (!presets.length) return;
  if (!presets.some((p) => p.key === state.studio.modelKey)) {
    const def = presets.find((p) => p.available !== false && p.isDefault) || presets.find((p) => p.available !== false) || presets[0];
    state.studio.modelKey = def.key;
  }
  const isZh = i18n.getLocale().startsWith("zh");
  const activeRes = String(state.studio.resolution || "1K").toUpperCase();
  const applyModelOption = (opt, p) => {
    opt.value = p.key;
    opt.textContent = p.label;
    const desc = String((isZh ? p.descZh : p.descEn) || p.descZh || p.descEn || "").trim();
    if (desc) opt.dataset.summary = desc;
    else delete opt.dataset.summary;
    const unitUsd = resolvePresetUnitUsd(p, activeRes);
    const meta =
      p.available === false
        ? i18n.t("studio.modelUnavailableTag")
        : unitUsd > 0
          ? `${formatUsdPrice(unitUsd)}${isZh ? "/张" : "/img"}`
          : "";
    if (meta) opt.dataset.meta = meta;
    else delete opt.dataset.meta;
  };
  reconcileKeyedChildren(els.genModel, presets, {
    getKey: (p) => p.key,
    createNode: (p) => {
      const opt = document.createElement("option");
      applyModelOption(opt, p);
      return opt;
    },
    updateNode: (opt, p) => {
      applyModelOption(opt, p);
    },
  });
  els.genModel.value = state.studio.modelKey;
  syncStudioResolutionSelect();
  syncCandidatePromptLengthIndicators(els.finalPrompt.value);
  syncStudioQuoteAndAgentButtons();
}

function getCurrentQuote() {
  const selected = getSelectedCandidates().slice(0, 10);
  const candidateIds = selected.map((cand) => cand.id);
  const items = selected.map((cand) => ({
    prompt: cand.prompt.trim(),
    aspectRatio: resolveEffectiveAspectRatio(
      state.studio.aspectRatio,
      cand.layoutId || state.studio.layoutId,
      cand.subjectType || state.studio.subjectType
    ),
    resolution: state.studio.resolution || "1K",
    layoutKey: cand.layoutId || state.studio.layoutId,
    title: String(cand.headline || "").trim().slice(0, 160),
  }));
  return {
    candidateIds,
    items,
    count: items.length,
    available: true,
  };
}

function setButtonLabel(btn, labelText, tooltipText = "") {
  if (!btn) return;
  btn.textContent = labelText;
  btn.title = tooltipText || "";
}

function syncCandidatePromptLengthIndicators(promptText = "") {
  const len = String(promptText || "").length;
  if (els.candModalCharcount) {
    els.candModalCharcount.textContent = len > 0 ? formatPromptCharCount(promptText) : "";
  }
  if (els.candModalLengthWarn) {
    const over = len > PROMPT_LENGTH_WARN_CHARS;
    els.candModalLengthWarn.hidden = !over;
    if (over) {
      els.candModalLengthWarn.textContent = i18n.t("studio.promptLengthWarn", { count: len });
    }
  }
  if (els.candModalStyleWarn) {
    const active = getActiveCandidate();
    const targetStyle = normalizeCanonicalStyle(
      active?.styleTag || active?.styleDisplay || state.studio.styleFilter || ""
    );
    const audit = targetStyle === "真人写实" && promptText ? auditPromptStyleCompliance(promptText, targetStyle) : null;
    const hasStyleWarn = Boolean(audit && audit.violations.length > 0);
    els.candModalStyleWarn.hidden = !hasStyleWarn;
    if (hasStyleWarn) {
      const loc = i18n.getLocale();
      els.candModalStyleWarn.textContent = i18n.t("studio.candStyleWarn", {
        style: loc === "zh" ? targetStyle : CATALOG_VALUE_EN_MAP[targetStyle] || targetStyle,
        items: audit.violations.slice(0, 4).join(" / "),
      });
    }
  }
}

function syncStudioQuoteAndAgentButtons() {
  syncStudioAspectSelect();
  const allowGen = canGenerate();
  if (els.studioCheckoutControls) els.studioCheckoutControls.hidden = !allowGen;
  if (els.studioStep4Card) els.studioStep4Card.hidden = !allowGen;
  if (els.studioAiDraftLabel) els.studioAiDraftLabel.hidden = !allowGen;
  if (els.btnAgentPolish) els.btnAgentPolish.hidden = !allowGen;

  if (!allowGen) {
    if (state.studio.aiDraftEnabled) state.studio.aiDraftEnabled = false;
    if (state.studio.recipeCrossStyleAi) state.studio.recipeCrossStyleAi = false;
  }

  const q = getCurrentQuote();
  const trial = isTrialUser();
  const trialQuota = trial ? getTrialQuota() : null;
  const trialImgLimit = Number(trialQuota?.imageLimit ?? 10);
  const trialImgRem = Number(trialQuota?.imagesRemaining ?? Math.max(0, trialImgLimit - Number(trialQuota?.imagesUsed ?? 0)));
  const trialAiLimit = Number(trialQuota?.aiLimit ?? 20);
  const trialAiRem = Number(trialQuota?.aiRemaining ?? Math.max(0, trialAiLimit - Number(trialQuota?.aiUsed ?? 0)));
  const trialImgBlocked = trial && (trialImgRem <= 0 || q.count > trialImgRem);
  const trialAiBlocked = trial && trialAiRem <= 0;

  const activePreset = (state.studioConfig?.imagePresets || []).find((p) => p.key === state.studio.modelKey) || null;
  const activeRes = String(state.studio.resolution || "1K").toUpperCase();
  const unitUsd = resolvePresetUnitUsd(activePreset, activeRes);
  const totalUsd = unitUsd * q.count;
  const isZh = i18n.getLocale().startsWith("zh");
  if (els.genQuoteText) {
    if (allowGen && trial) {
      els.genQuoteText.hidden = false;
      if (trialImgRem <= 0) {
        els.genQuoteText.className = "quote-estimate is-low";
        els.genQuoteText.textContent = i18n.t("trial.quoteExhausted", { limit: trialImgLimit });
      } else if (q.count > trialImgRem) {
        els.genQuoteText.className = "quote-estimate is-low";
        els.genQuoteText.textContent = i18n.t("trial.quoteInsufficient", {
          count: q.count,
          remaining: trialImgRem,
          limit: trialImgLimit,
        });
      } else {
        els.genQuoteText.className = "quote-estimate";
        els.genQuoteText.textContent = i18n.t("trial.quoteText", {
          count: q.count,
          remaining: trialImgRem,
          limit: trialImgLimit,
        });
      }
      els.genQuoteText.title = "";
    } else if (allowGen && q.count > 0 && unitUsd > 0) {
      const cnyVal = (totalUsd * USD_TO_CNY_REF).toFixed(2);
      const isLow =
        state.yirBalance?.ok &&
        state.yirBalance.currency === "USD" &&
        typeof state.yirBalance.balance === "number" &&
        state.yirBalance.balance < totalUsd;
      els.genQuoteText.hidden = false;
      els.genQuoteText.className = isLow ? "quote-estimate is-low" : "quote-estimate";
      els.genQuoteText.textContent = isZh
        ? isLow
          ? `预估 ~${formatUsdPrice(totalUsd)}（约 ¥${cnyVal} · 余额可能不足）`
          : `预估 ~${formatUsdPrice(totalUsd)}（约 ¥${cnyVal}）`
        : isLow
          ? `Est. ~${formatUsdPrice(totalUsd)} (Low balance)`
          : `Est. ~${formatUsdPrice(totalUsd)}`;
      els.genQuoteText.title = isZh
        ? `${q.count} 张 × ${formatUsdPrice(unitUsd)}（${activeRes}），可在「站点 AI 设置」自定义各模型参考单价`
        : `${q.count} × ${formatUsdPrice(unitUsd)} (${activeRes}). Editable in Site AI Settings.`;
    } else {
      els.genQuoteText.hidden = true;
      els.genQuoteText.textContent = "";
    }
  }
  if (els.checkoutHintText) {
    els.checkoutHintText.textContent = allowGen
      ? i18n.t("studio.checkoutHint")
      : i18n.t("studio.memberCopyOnlyHint");
  }
  if (els.studioLengthWarn) {
    const selectedCands = getSelectedCandidates();
    const overLenCount = selectedCands.filter((c) => String(c.prompt || "").length > PROMPT_LENGTH_WARN_CHARS).length;
    els.studioLengthWarn.hidden = overLenCount === 0;
    if (overLenCount > 0) {
      els.studioLengthWarn.textContent = i18n.t("studio.checkoutLengthWarn", { count: overLenCount });
    }
  }

  if (els.btnGenerate) {
    if (!allowGen) {
      els.btnGenerate.disabled = true;
    } else if (q.count === 0) {
      setButtonLabel(els.btnGenerate, i18n.t("studio.generateNeedSelect"));
      els.btnGenerate.disabled = true;
    } else if (trialImgBlocked) {
      setButtonLabel(els.btnGenerate, i18n.t("studio.generateBtn", { count: q.count }));
      els.btnGenerate.disabled = true;
    } else {
      setButtonLabel(els.btnGenerate, i18n.t("studio.generateBtn", { count: q.count }));
      els.btnGenerate.disabled = Boolean(state.studio.imageSubmitting);
    }
  }

  const genCount = Math.max(1, Number(els.mixGenCount?.value || state.studio.genCount || 4));
  const slotCount = getSlotSpecsForSubject(state.studio.subjectType).length;

  const aiEffective = isStudioAiDraftEffective();
  if (els.studioRecipeCrossStyleToggle) {
    els.studioRecipeCrossStyleToggle.checked = Boolean(state.studio.recipeCrossStyleAi);
    els.studioRecipeCrossStyleToggle.disabled = !canShowCrossStyleToggle() || Boolean(state.studio.aiDrafting) || trialAiBlocked;
  }
  if (els.studioAiDraftToggle) {
    els.studioAiDraftToggle.checked = Boolean(state.studio.aiDraftEnabled) && !trialAiBlocked;
    els.studioAiDraftToggle.disabled = !allowGen || Boolean(state.studio.aiDrafting) || trialAiBlocked;
  }
  if (els.studioAiDraftLabel) {
    els.studioAiDraftLabel.classList.toggle("is-checked", Boolean(state.studio.aiDraftEnabled) && !trialAiBlocked);
    els.studioAiDraftLabel.classList.toggle("is-disabled", !allowGen || Boolean(state.studio.aiDrafting) || trialAiBlocked);
  }
  if (els.studioAiDraftText) {
    els.studioAiDraftText.textContent = i18n.t("studio.aiDraftToggleLabel");
  }
  const aiModeActive = Boolean(allowGen && aiEffective && !trialAiBlocked);
  if (els.btnGenModeFree) {
    const freeActive = !aiModeActive;
    els.btnGenModeFree.classList.toggle("is-active", freeActive);
    els.btnGenModeFree.setAttribute("aria-checked", String(freeActive));
    els.btnGenModeFree.disabled = Boolean(state.studio.aiDrafting);
  }
  if (els.btnGenModeAi) {
    els.btnGenModeAi.classList.toggle("is-active", aiModeActive);
    els.btnGenModeAi.setAttribute("aria-checked", String(aiModeActive));
    els.btnGenModeAi.disabled = !allowGen || Boolean(state.studio.aiDrafting) || trialAiBlocked;
  }
  if (els.studioAiAutoRecipeRow) {
    const subj = normalizeStudioSubject(state.studio.subjectType);
    const hasSelectedRecipe = (state.studio.activeRecipeIds || []).length > 0 || Boolean(state.studio.activeRecipeId);
    const hasManualAesthetic =
      (subj === "character" && state.studio.flavorIds.length > 0) ||
      state.studio.customFlavors.length > 0 ||
      Boolean(state.studio.backdropId || state.studio.customBackdropPrompt || state.studio.customPalettePrompt) ||
      (subj === "character" && Boolean(state.studio.motifId || state.studio.paletteId));
    els.studioAiAutoRecipeRow.hidden = !(allowGen && aiEffective && !hasSelectedRecipe && !hasManualAesthetic);
  }
  if (els.studioAiAutoRecipeToggle) {
    els.studioAiAutoRecipeToggle.checked = Boolean(state.studio.aiAutoRecipe);
    els.studioAiAutoRecipeToggle.disabled = !allowGen || Boolean(state.studio.aiDrafting);
  }
  if (els.studioAiDraftHint) {
    if (!allowGen) {
      els.studioAiDraftHint.textContent = i18n.t("studio.memberCopyOnlyHint");
    } else if (state.studio.aiDraftEnabled) {
      els.studioAiDraftHint.textContent = i18n.t("studio.aiDraftHintOnAdmin", { count: genCount, slots: slotCount });
    } else if (state.studio.recipeCrossStyleAi && canShowCrossStyleToggle()) {
      els.studioAiDraftHint.textContent = i18n.t("studio.aiDraftHintOnCrossRecipe");
    } else {
      els.studioAiDraftHint.textContent = i18n.t("studio.aiDraftHintOff", { slots: slotCount });
    }
  }
  if (els.mixGenCount) {
    els.mixGenCount.disabled = Boolean(state.studio.aiDrafting);
  }
  syncGoalPresets();
  if (els.studioDraftProgress) {
    els.studioDraftProgress.hidden = !state.studio.aiDrafting;
    if (state.studio.aiDrafting) {
      els.studioDraftProgress.textContent = i18n.t("studio.aiDraftingProgress", { count: genCount, slots: slotCount });
    }
  }

  if (els.btnOpenCollectionPlanner) {
    els.btnOpenCollectionPlanner.hidden = !allowGen;
    els.btnOpenCollectionPlanner.disabled =
      !allowGen ||
      Boolean(state.studio.aiDrafting) ||
      Boolean(state.studio.agentSubmitting) ||
      Boolean(state.studio.planner?.expanding) ||
      trialAiBlocked;
  }

  if (state.studio.aiDrafting) {
    setButtonLabel(els.btnGenerateCandidates, i18n.t("studio.aiDraftingBtn", { count: genCount }));
    els.btnGenerateCandidates.disabled = true;
  } else if (allowGen && aiEffective) {
    setButtonLabel(els.btnGenerateCandidates, i18n.t("studio.genCandidatesAiBtn", { count: genCount }));
    els.btnGenerateCandidates.disabled = false;
  } else {
    setButtonLabel(els.btnGenerateCandidates, i18n.t("studio.genCandidatesFreeBtn", { count: genCount }));
    els.btnGenerateCandidates.disabled = false;
  }

  if (els.btnAgentPolish) {
    if (state.studio.aiPolishing) {
      setButtonLabel(els.btnAgentPolish, i18n.t("studio.aiPolishingBtn"));
      els.btnAgentPolish.disabled = true;
    } else {
      setButtonLabel(els.btnAgentPolish, i18n.t("studio.aiPolishLabel"));
      els.btnAgentPolish.disabled = !allowGen || Boolean(state.studio.agentSubmitting) || trialAiBlocked;
    }
  }
}

async function loadStudioConfig() {
  try {
    state.studioConfig = await api("/api/v1/prompts/studio-config");
    syncTrialStatusBanner();
    syncStudioModelSelect();
    syncAestheticWorkbench();
    syncStudioQuoteAndAgentButtons();
    syncYirBalanceUi();
    if (isAdmin()) {
      syncAdminPartsView();
      syncAdminRecipesView();
    }
    if (state.studioConfig?.yirConfigured && canGenerate()) {
      loadYirBalance();
    }
  } catch (err) {
    showToast(err.message, true);
  }
}

async function submitImageGeneration() {
  if (!state.user) {
    openAuthModal();
    return;
  }
  if (!canGenerate()) {
    showToast(i18n.t("studio.memberCopyOnlyHint"), true);
    return;
  }
  if (state.studio.imageSubmitting) return;
  const q = getCurrentQuote();
  if (!q.items.length) {
    showToast(i18n.t("studio.checkoutNeedSelect"), true);
    return;
  }
  const items = q.items;
  const submittedIds = new Set(q.candidateIds || []);

  const fingerprint = JSON.stringify({
    modelKey: state.studio.modelKey,
    aspectRatio: state.studio.aspectRatio,
    resolution: state.studio.resolution || "1K",
    count: q.count,
    items,
  });
  if (!state.studio.pendingImageDraft || state.studio.pendingImageDraft.fingerprint !== fingerprint) {
    state.studio.pendingImageDraft = { fingerprint, key: newIdemKey("img") };
  }
  const idemKey = state.studio.pendingImageDraft.key;

  const authCtx = captureAuthContext();
  state.studio.imageSubmitting = true;
  els.btnGenerate.disabled = true;
  try {
    const res = await api("/api/v1/prompts/tasks/image", {
      method: "POST",
      body: {
        idempotencyKey: idemKey,
        modelKey: state.studio.modelKey,
        items,
        autoRun: true,
      },
    });
    if (!authCtx.isStillCurrent()) return;
    if (res?.trialQuota) applyTrialQuotaPatch(res.trialQuota);
    state.studio.pendingImageDraft = null;
    if (submittedIds.size > 0) {
      const activeRemoved = submittedIds.has(state.studio.activeCandidateId);
      state.studio.candidates = state.studio.candidates.filter((c) => !submittedIds.has(c.id));
      if (activeRemoved) {
        state.studio.activeCandidateId = state.studio.candidates[0]?.id || null;
        if (els.modalCandidate?.open) els.modalCandidate.close();
      }
      if (state.studio.candidates.length === 0) {
        state.studio.activeCandidateId = null;
        state.studio.finalPrompt = "";
        if (els.finalPrompt) els.finalPrompt.value = "";
      }
      syncCandidates();
    }
    showToast(
      res.replayed
        ? i18n.t("tasks.replayedToast", { count: res.jobs.length })
        : i18n.t("tasks.queuedToast", { count: res.jobs.length })
    );
    await Promise.all([
      loadSession(),
      loadTasks(),
      state.taskFilter !== "image" ? loadStudioImageTasks() : Promise.resolve(),
    ]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    if (err.code === "CONTENT_POLICY_VIOLATION" || err.code === "BAD_REQUEST") {
      state.studio.pendingImageDraft = null;
    }
    showToast(err.message, true);
  } finally {
    state.studio.imageSubmitting = false;
    syncStudioQuoteAndAgentButtons();
  }
}

const TERMINAL_TASK_STATUSES = new Set(["succeeded", "failed", "cancelled", "blocked", "blocked_by_safety", "timeout"]);
const RETRYABLE_IMAGE_STATUSES = new Set(["failed", "timeout", "cancelled"]);
const RETRYABLE_AGENT_MODES = new Set(["agent_goal_generate", "agent_polish", "agent_batch", "agent_normalize"]);

function formatTaskErrorMessage(job) {
  if (!job) return "";
  if (job.errorCode === "WORKER_INTERRUPTED") {
    return i18n.t("tasks.error.workerInterrupted");
  }
  const raw = String(job.errorMessage || "").trim();
  const timeoutSecMatch = raw.match(/Upstream agent LLM timed out after (\d+)s/i);
  if (timeoutSecMatch) {
    return i18n.t("tasks.error.agentTimeoutSeconds", { sec: timeoutSecMatch[1] });
  }
  if (/Upstream agent LLM timed out/i.test(raw)) {
    return i18n.t("tasks.error.agentTimeout");
  }
  return raw;
}

function canRetryTask(job) {
  if (!job || !RETRYABLE_IMAGE_STATUSES.has(job.status)) return false;
  if (job.mode === "image") {
    return Boolean(String(job.params?.prompt || "").trim());
  }
  if (RETRYABLE_AGENT_MODES.has(job.mode)) {
    return Boolean(String(job.params?.prompt || job.params?.goal || "").trim());
  }
  return false;
}

async function waitForAgentJobCompletion(jobId, authCtx, { timeoutMs = 260000, intervalMs = 650 } = {}) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (!authCtx.isStillCurrent()) return null;
    try {
      const job = await api(`/api/v1/prompts/tasks/${encodeURIComponent(jobId)}`);
      if (!authCtx.isStillCurrent()) return null;
      if (job && TERMINAL_TASK_STATUSES.has(job.status)) {
        return job;
      }
    } catch {
      // Transient fetch hiccup; retry until timeout.
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  return null;
}

async function submitAiDraftCandidates() {
  if (!state.user) {
    openAuthModal();
    return;
  }
  if (!canGenerate()) {
    showToast(i18n.t("studio.memberCopyOnlyHint"), true);
    return;
  }
  if (state.studio.aiDrafting || state.studio.agentSubmitting) return;
  if (state.studio.candidates.length >= MAX_CANDIDATES) {
    showToast(i18n.t("studio.limitToast"), true);
    return;
  }
  const count = Math.max(1, Math.min(8, Number(els.mixGenCount?.value || state.studio.genCount || 4)));
  const subjectType = normalizeStudioSubject(state.studio.subjectType);
  const isChar = subjectType === "character";
  const isMonster = subjectType === "monster";
  const isScene = subjectType === "scene";
  const isProp = subjectType === "prop";
  const layoutId = state.studio.layoutId;
  const themeTag = state.studio.themeFilter;
  const genderTag = isChar ? (state.studio.genderFilter === "mix" ? "自由混搭" : state.studio.genderFilter) : "";
  const ageBandTag = isChar ? state.studio.ageBandFilter : "";
  const bodyTypeTag = isMonster ? state.studio.bodyTypeFilter : "";
  const sizeTierTag = isMonster ? state.studio.sizeTierFilter : "";
  const sceneTypeTag = isScene ? state.studio.sceneTypeFilter : "";
  const sceneTimeTag = isScene ? state.studio.sceneTimeFilter : "";
  const propTypeTag = isProp ? state.studio.propTypeFilter : "";
  const propMaterialTag = isProp ? state.studio.propMaterialFilter : "";
  const styleTag = state.studio.styleFilter;
  const activeSpecs = getSlotSpecsForSubject(subjectType);
  const step2LockedKeys = activeSpecs.filter((s) => Boolean(state.studio.slots?.[s.key]?.locked)).map((s) => s.key);
  const goalVal = els.studioGoal ? els.studioGoal.value.trim() : state.studio.goal.trim();
  const selectedRecipes = resolveSelectedStudioRecipes(subjectType);
  const hasManualAesthetics =
    (isChar && state.studio.flavorIds.length > 0) ||
    state.studio.customFlavors.length > 0 ||
    Boolean(state.studio.backdropId || state.studio.customBackdropPrompt || state.studio.customPalettePrompt) ||
    (isChar && Boolean(state.studio.motifId || state.studio.paletteId));
  const autoCandidateRecipes =
    selectedRecipes.length === 0 && !hasManualAesthetics && state.studio.aiAutoRecipe
      ? shortlistRecipesForAiDraft({
          recipes: mergeMasterRecipes(state.dynamicRecipes, state.dynamicRecipeManagedSlugs, { subjectType }),
          subjectType,
          theme: themeTag,
          style: styleTag,
          bodyType: bodyTypeTag,
          goal: goalVal,
          limit: 8,
          allowCrossStyle: isCrossStyleRecipesUnlocked(),
        })
      : [];
  const draftEmotionId = isChar ? state.studio.emotionId : "";
  const blueprint = buildAiDraftBlueprint({
    subjectType,
    layoutId,
    slotState: state.studio.slots,
    theme: themeTag,
    gender: isChar ? state.studio.genderFilter : "",
    ageBand: ageBandTag,
    bodyType: bodyTypeTag,
    sizeTier: sizeTierTag,
    sceneType: sceneTypeTag,
    sceneTime: sceneTimeTag,
    propType: propTypeTag,
    propMaterial: propMaterialTag,
    style: styleTag,
    backdropId: state.studio.backdropId,
    flavorIds: isChar ? state.studio.flavorIds : [],
    customFlavors: state.studio.customFlavors,
    motifId: isChar ? state.studio.motifId : "",
    paletteId: isChar ? state.studio.paletteId : "",
    emotionId: draftEmotionId,
    customPalettePrompt: state.studio.customPalettePrompt,
    customBackdropPrompt: state.studio.customBackdropPrompt,
    selectedRecipes,
    autoCandidateRecipes,
    goal: goalVal,
    count,
    avoidItems: buildCollectionAvoidList(state.studio.candidates),
  });

  const mode = "agent_goal_generate";
  const fingerprint = JSON.stringify({ mode, count, blueprint, goalVal });
  if (!state.studio.pendingAgentDrafts[mode] || state.studio.pendingAgentDrafts[mode].fingerprint !== fingerprint) {
    state.studio.pendingAgentDrafts[mode] = { fingerprint, key: newIdemKey("agent") };
  }
  const idemKey = state.studio.pendingAgentDrafts[mode].key;

  const authCtx = captureAuthContext();
  state.studio.agentSubmitting = true;
  state.studio.aiDrafting = true;
  syncStudioQuoteAndAgentButtons();
  try {
    const res = await api("/api/v1/prompts/tasks/agent", {
      method: "POST",
      body: {
        idempotencyKey: idemKey,
        mode,
        prompt: blueprint,
        goal: goalVal,
        count,
        autoRun: true,
      },
    });
    if (!authCtx.isStillCurrent()) return;
    if (res?.trialQuota) applyTrialQuotaPatch(res.trialQuota);
    delete state.studio.pendingAgentDrafts[mode];

    const submittedJob = Array.isArray(res.jobs) ? res.jobs[0] : null;
    if (!submittedJob?.id) {
      throw new Error(i18n.t("studio.aiDraftFailedToast"));
    }

    const finalJob = TERMINAL_TASK_STATUSES.has(submittedJob.status)
      ? submittedJob
      : await waitForAgentJobCompletion(submittedJob.id, authCtx);
    if (!authCtx.isStillCurrent()) return;

    await Promise.all([loadSession(), loadTasks()]);
    if (!authCtx.isStillCurrent()) return;

    if (!finalJob) {
      showToast(i18n.t("studio.aiDraftTimeoutToast"), true);
      return;
    }
    if (finalJob.status !== "succeeded") {
      const reason = formatTaskErrorMessage(finalJob) || taskStatusLabel(finalJob.status);
      showToast(i18n.t("studio.aiDraftFailedDetailToast", { reason }), true);
      return;
    }

    const variantItems = extractAgentDraftVariantItems(finalJob.output, count);
    if (!variantItems.length) {
      showToast(i18n.t("studio.aiDraftFailedToast"), true);
      return;
    }

    const fresh = variantItems.map((item, idx) => {
      let promptWithLayout = applySubjectLayout(item.prompt, layoutId, subjectType);
      if (isChar && draftEmotionId) {
        const resolvedEm = resolveEmotionForCard({ emotionId: draftEmotionId, index: idx });
        if (resolvedEm) {
          promptWithLayout = applyCharacterEmotion(promptWithLayout, resolvedEm.id, { layoutId });
        }
      }
      return createCandidateFromPrompt({
        prompt: promptWithLayout,
        title: item.title || "",
        subjectType,
        layoutId,
        genderTag,
        themeTag,
        ageBandTag,
        bodyTypeTag,
        sizeTierTag,
        sceneTypeTag,
        sceneTimeTag,
        propTypeTag,
        propMaterialTag,
        styleTag,
        lockedSlots: step2LockedKeys,
        aiDrafted: true,
        matchedRecipeLabel: item.matchedRecipeLabel || "",
      });
    });

    const appended = appendCandidates(state.studio.candidates, fresh, MAX_CANDIDATES);
    if (appended.addedCount === 0) {
      showToast(i18n.t("studio.limitToast"), true);
      return;
    }
    let selectedCountNow = state.studio.candidates.filter((c) => c.selected).length;
    for (const card of fresh) {
      if (selectedCountNow < 10) {
        card.selected = true;
        selectedCountNow += 1;
      }
    }
    state.studio.candidates = appended.list;
    state.studio.activeCandidateId = fresh[0]?.id || state.studio.activeCandidateId;
    syncCandidates();
    const styleAudit = finalJob.output?.styleAudit;
    if (styleAudit && Number(styleAudit.autoFixedCount) > 0) {
      showToast(
        i18n.t("studio.aiDraftAuditFixedToast", {
          added: appended.addedCount,
          fixed: Number(styleAudit.autoFixedCount),
          total: appended.list.length,
        })
      );
    } else {
      showToast(i18n.t("studio.aiDraftDoneToast", { added: appended.addedCount, total: appended.list.length }));
    }
    els.step3Card?.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    if (err.code === "CONTENT_POLICY_VIOLATION" || err.code === "BAD_REQUEST") {
      delete state.studio.pendingAgentDrafts[mode];
    }
    showToast(err.message, true);
  } finally {
    state.studio.agentSubmitting = false;
    state.studio.aiDrafting = false;
    syncStudioQuoteAndAgentButtons();
  }
}

// ---------- COLLECTION PLANNER (BUILT-IN LLM SERIES PLANNER) ----------

function getPlannerContextSnapshot() {
  const subjectType = normalizeStudioSubject(state.studio.subjectType);
  const selectedRecipes = resolveSelectedStudioRecipes(subjectType);
  const layout = findAnyLayout(state.studio.layoutId || getDefaultLayoutId(subjectType));
  const layoutLabel = layout ? (i18n.getLocale().startsWith("zh") ? layout.label : LAYOUT_EN_LABELS[layout.id]?.label || layout.label) : "";
  const recipeLabels = selectedRecipes.map((r) => String(r.labelZh || r.labelEn || "").trim()).filter(Boolean);
  const recipeSummaryParts = [];
  for (const r of selectedRecipes) {
    if (r.contrastFormula) recipeSummaryParts.push(r.contrastFormula);
    if (Array.isArray(r.customFlavors) && r.customFlavors.length) {
      recipeSummaryParts.push(r.customFlavors.slice(0, 4).join("、"));
    }
    if (r.backdropPrompt) recipeSummaryParts.push(r.backdropPrompt);
  }
  return {
    subjectType,
    isChar: subjectType === "character",
    selectedRecipes,
    recipeLabels,
    recipeSummary: recipeSummaryParts.join("；").slice(0, 360),
    layoutLabel,
    theme: state.studio.themeFilter || "",
    style: state.studio.styleFilter || "",
  };
}

function patchPlannerRowNode(rowEl, row, idx, isChar) {
  rowEl.dataset.planRowId = row.id;
  const replacing = state.studio.planner.replacingIds.has(row.id);
  const lockedBusy = Boolean(state.studio.planner.generating || state.studio.planner.expanding || replacing);
  rowEl.classList.toggle("is-busy", replacing);

  const idxEl = rowEl.querySelector(".planner-row-idx");
  if (idxEl) idxEl.textContent = String(idx + 1).padStart(2, "0");

  const topEl = rowEl.querySelector(".planner-row-top");
  if (topEl) topEl.classList.toggle("is-no-gender", !isChar);

  const titleInput = rowEl.querySelector(".planner-input-title");
  if (titleInput) {
    titleInput.placeholder = i18n.t("studio.plannerTitlePh");
    if (document.activeElement !== titleInput && !titleInput.dataset.composing) {
      if (titleInput.value !== row.title) titleInput.value = row.title || "";
    }
    titleInput.disabled = lockedBusy;
  }

  const genderSel = rowEl.querySelector(".planner-select-gender");
  if (genderSel) {
    genderSel.hidden = !isChar;
    if (isChar && document.activeElement !== genderSel) {
      const targetVal = row.gender === "男" || row.gender === "女" ? row.gender : "";
      if (genderSel.value !== targetVal) genderSel.value = targetVal;
    }
    genderSel.disabled = lockedBusy;
  }

  const trackInput = rowEl.querySelector(".planner-input-track");
  if (trackInput) {
    trackInput.placeholder = i18n.t("studio.plannerTrackPh");
    if (document.activeElement !== trackInput && !trackInput.dataset.composing) {
      if (trackInput.value !== (row.track || "")) trackInput.value = row.track || "";
    }
    trackInput.disabled = lockedBusy;
  }

  const swatchesEl = rowEl.querySelector(".planner-swatches");
  if (swatchesEl) {
    const swatches = Array.isArray(row.paletteSwatches) && row.paletteSwatches.length
      ? row.paletteSwatches.slice(0, 3)
      : ["#D9DCE6", "#8F9BB3", "#3A4154"];
    reconcileKeyedChildren(swatchesEl, swatches, {
      getKey: (_hex, i) => `sw_${i}`,
      createNode: () => {
        const dot = document.createElement("span");
        dot.className = "planner-swatch-dot";
        return dot;
      },
      updateNode: (dot, hex) => {
        dot.style.backgroundColor = hex;
        dot.title = hex;
      },
    });
  }

  const paletteInput = rowEl.querySelector(".planner-input-palette");
  if (paletteInput) {
    paletteInput.placeholder = i18n.t("studio.plannerPalettePh");
    if (document.activeElement !== paletteInput && !paletteInput.dataset.composing) {
      if (paletteInput.value !== (row.paletteName || "")) paletteInput.value = row.paletteName || "";
    }
    paletteInput.disabled = lockedBusy;
  }

  const anchorInput = rowEl.querySelector(".planner-input-anchor");
  if (anchorInput) {
    anchorInput.placeholder = i18n.t("studio.plannerAnchorPh");
    if (document.activeElement !== anchorInput && !anchorInput.dataset.composing) {
      if (anchorInput.value !== (row.anchor || "")) anchorInput.value = row.anchor || "";
    }
    anchorInput.disabled = lockedBusy;
  }

  const swapBtn = rowEl.querySelector(".btn-planner-swap");
  if (swapBtn) {
    swapBtn.textContent = replacing ? i18n.t("studio.plannerReplacingBtn") : i18n.t("studio.plannerReplaceBtn");
    swapBtn.disabled = lockedBusy;
  }

  const delBtn = rowEl.querySelector(".btn-planner-del");
  if (delBtn) {
    delBtn.title = i18n.t("studio.plannerRemoveRow");
    delBtn.setAttribute("aria-label", i18n.t("studio.plannerRemoveRow"));
    delBtn.disabled = lockedBusy;
  }
}

function createPlannerRowNode(row, idx, isChar) {
  const rowEl = document.createElement("div");
  rowEl.className = "planner-row";
  rowEl.setAttribute("role", "listitem");
  rowEl.dataset.planRowId = row.id;

  const idxEl = document.createElement("span");
  idxEl.className = "planner-row-idx";

  const fields = document.createElement("div");
  fields.className = "planner-row-fields";

  const top = document.createElement("div");
  top.className = "planner-row-top";

  const titleInput = document.createElement("input");
  titleInput.type = "text";
  titleInput.className = "input planner-input-title";
  titleInput.maxLength = 28;
  titleInput.autocomplete = "off";

  const genderSel = document.createElement("select");
  genderSel.className = "select planner-select-gender";
  for (const [val, txt] of [
    ["女", "女"],
    ["男", "男"],
    ["", "自动"],
  ]) {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = txt;
    genderSel.appendChild(opt);
  }

  const trackInput = document.createElement("input");
  trackInput.type = "text";
  trackInput.className = "input planner-input-track";
  trackInput.maxLength = 24;
  trackInput.autocomplete = "off";

  const swatchesEl = document.createElement("div");
  swatchesEl.className = "planner-swatches";

  const paletteInput = document.createElement("input");
  paletteInput.type = "text";
  paletteInput.className = "input planner-input-palette";
  paletteInput.maxLength = 48;
  paletteInput.autocomplete = "off";

  top.append(titleInput, genderSel, trackInput, swatchesEl, paletteInput);

  const anchorInput = document.createElement("input");
  anchorInput.type = "text";
  anchorInput.className = "input planner-input-anchor";
  anchorInput.maxLength = 120;
  anchorInput.autocomplete = "off";

  fields.append(top, anchorInput);

  const actions = document.createElement("div");
  actions.className = "planner-row-actions";

  const swapBtn = document.createElement("button");
  swapBtn.type = "button";
  swapBtn.className = "btn btn-ghost btn-xs btn-planner-swap";

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "btn btn-ghost btn-xs btn-planner-del";
  delBtn.textContent = "×";

  actions.append(swapBtn, delBtn);
  rowEl.append(idxEl, fields, actions);

  const findCurrentRow = () => state.studio.planner.rows.find((r) => r.id === rowEl.dataset.planRowId);
  const wireTextInput = (inputEl, fieldKey) => {
    inputEl.addEventListener("compositionstart", () => {
      inputEl.dataset.composing = "1";
    });
    inputEl.addEventListener("compositionend", () => {
      delete inputEl.dataset.composing;
      const cur = findCurrentRow();
      if (cur) cur[fieldKey] = inputEl.value;
    });
    inputEl.addEventListener("input", () => {
      const cur = findCurrentRow();
      if (cur) cur[fieldKey] = inputEl.value;
      if (fieldKey === "track") syncCollectionPlannerSummaryOnly();
    });
  };
  wireTextInput(titleInput, "title");
  wireTextInput(trackInput, "track");
  wireTextInput(paletteInput, "paletteName");
  wireTextInput(anchorInput, "anchor");
  genderSel.addEventListener("change", () => {
    const cur = findCurrentRow();
    if (cur) cur.gender = genderSel.value;
  });
  swapBtn.addEventListener("click", () => replaceCollectionPlanRow(rowEl.dataset.planRowId));
  delBtn.addEventListener("click", () => removeCollectionPlanRow(rowEl.dataset.planRowId));

  patchPlannerRowNode(rowEl, row, idx, isChar);
  return rowEl;
}

function syncCollectionPlannerSummaryOnly() {
  const planner = state.studio.planner;
  const rows = planner.rows || [];
  if (els.plannerSummaryBar) els.plannerSummaryBar.hidden = rows.length === 0;
  if (els.plannerEmpty) els.plannerEmpty.hidden = rows.length > 0;
  if (els.plannerCollectionTitle) {
    els.plannerCollectionTitle.textContent = planner.collectionTitle || "";
  }
  if (els.plannerRowsMeta) {
    const trackCount = new Set(rows.map((r) => String(r.track || "").trim()).filter(Boolean)).size || 1;
    els.plannerRowsMeta.textContent = i18n.t("studio.plannerRowsMeta", { count: rows.length, tracks: trackCount });
  }
  if (els.btnPlannerExpand) {
    if (planner.expanding) {
      els.btnPlannerExpand.textContent = i18n.t("studio.plannerExpandingBtn", {
        done: planner.expandDone,
        total: planner.expandTotal,
      });
      els.btnPlannerExpand.disabled = true;
    } else {
      els.btnPlannerExpand.textContent = i18n.t("studio.plannerExpandBtn", { count: rows.length });
      els.btnPlannerExpand.disabled = rows.length === 0 || planner.generating || planner.replacingIds.size > 0;
    }
  }
}

function syncCollectionPlannerUi() {
  const planner = state.studio.planner;
  const ctx = getPlannerContextSnapshot();
  if (els.plannerTopic) {
    els.plannerTopic.placeholder = i18n.t("studio.plannerTopicPlaceholder");
    els.plannerTopic.disabled = planner.generating || planner.expanding;
  }
  if (els.plannerCount) els.plannerCount.disabled = planner.generating || planner.expanding;
  if (els.plannerRatioWrap) els.plannerRatioWrap.hidden = !ctx.isChar;
  if (els.plannerRatio) els.plannerRatio.disabled = planner.generating || planner.expanding;
  if (els.plannerAvoidExisting) els.plannerAvoidExisting.disabled = planner.generating || planner.expanding;
  if (els.plannerAvoidExistingLabel) {
    els.plannerAvoidExistingLabel.textContent = i18n.t("studio.plannerAvoidExisting", {
      count: state.studio.candidates.length,
    });
  }
  if (els.plannerContextBadge) {
    if (ctx.recipeLabels.length) {
      els.plannerContextBadge.textContent = i18n.t("studio.plannerContextRecipe", {
        recipe: ctx.recipeLabels[0],
        layout: ctx.layoutLabel,
      });
    } else {
      els.plannerContextBadge.textContent = i18n.t("studio.plannerContextNoRecipe", {
        style: ctx.style || i18n.t("studio.styleAuto"),
        layout: ctx.layoutLabel,
      });
    }
  }
  if (els.btnPlannerGenerate) {
    els.btnPlannerGenerate.textContent = planner.generating
      ? i18n.t("studio.plannerGeneratingBtn")
      : i18n.t("studio.plannerGenerateBtn");
    els.btnPlannerGenerate.disabled = planner.generating || planner.expanding;
  }
  if (els.btnPlannerAddRow) {
    els.btnPlannerAddRow.disabled = planner.generating || planner.expanding || planner.rows.length >= 24;
  }
  if (els.plannerRows) {
    reconcileKeyedChildren(els.plannerRows, planner.rows, {
      getKey: (r) => r.id,
      createNode: (r, idx) => createPlannerRowNode(r, idx, ctx.isChar),
      updateNode: (el, r, idx) => patchPlannerRowNode(el, r, idx, ctx.isChar),
    });
  }
  syncCollectionPlannerSummaryOnly();
  if (els.plannerExpandProgress) {
    if (planner.expanding) {
      els.plannerExpandProgress.textContent = i18n.t("studio.plannerExpandWaveProgress", {
        wave: planner.expandWave,
        waves: planner.expandWaves,
        done: planner.expandDone,
        total: planner.expandTotal,
      });
    } else if (planner.rows.length > 0) {
      els.plannerExpandProgress.textContent = i18n.t("studio.plannerReadyHint");
    } else {
      els.plannerExpandProgress.textContent = "";
    }
  }
}

function openCollectionPlannerModal() {
  if (!state.user) {
    openAuthModal();
    return;
  }
  if (!canGenerate()) {
    showToast(i18n.t("studio.memberCopyOnlyHint"), true);
    return;
  }
  const subj = normalizeStudioSubject(state.studio.subjectType);
  if (state.studio.planner.subjectType !== subj) {
    state.studio.planner.epoch += 1;
    state.studio.planner.subjectType = subj;
    state.studio.planner.collectionTitle = "";
    state.studio.planner.rows = [];
    state.studio.planner.replacingIds.clear();
  }
  if (els.plannerTopic && !els.plannerTopic.value.trim()) {
    const step2Goal = els.studioGoal ? els.studioGoal.value.trim() : state.studio.goal.trim();
    if (step2Goal) els.plannerTopic.value = step2Goal;
  }
  syncCollectionPlannerUi();
  if (els.modalCollectionPlanner && !els.modalCollectionPlanner.open) {
    els.modalCollectionPlanner.showModal();
  }
}

async function generateCollectionPlan() {
  const planner = state.studio.planner;
  if (planner.generating || planner.expanding) return;
  const authCtx = captureAuthContext();
  const ctx = getPlannerContextSnapshot();
  const myEpoch = ++planner.epoch;
  planner.generating = true;
  planner.replacingIds.clear();
  syncCollectionPlannerUi();
  try {
    const count = Math.max(4, Math.min(20, Number(els.plannerCount?.value || 12)));
    const ratio = ctx.isChar ? String(els.plannerRatio?.value || "female_3_1") : "auto";
    const topic = els.plannerTopic ? els.plannerTopic.value.trim() : "";
    const existingTitles = els.plannerAvoidExisting?.checked
      ? buildCollectionAvoidList(state.studio.candidates)
      : [];
    const data = await api("/api/v1/prompts/ai/plan-collection", {
      method: "POST",
      body: {
        subjectType: ctx.subjectType,
        topic,
        count,
        ratio,
        theme: ctx.theme,
        style: ctx.style,
        recipeLabels: ctx.recipeLabels,
        recipeSummary: ctx.recipeSummary,
        existingTitles,
      },
    });
    if (!authCtx.isStillCurrent() || planner.epoch !== myEpoch) return;
    if (data?.trialQuota) applyTrialQuotaPatch(data.trialQuota);
    const items = (Array.isArray(data?.items) ? data.items : []).map((it, idx) =>
      normalizeCollectionPlanItem(it, idx, ctx.subjectType)
    );
    planner.collectionTitle = String(data?.collectionTitle || "").trim();
    planner.rows = items;
    showToast(i18n.t("studio.plannerGeneratedToast", { count: items.length }));
  } catch (err) {
    if (!authCtx.isStillCurrent() || planner.epoch !== myEpoch) return;
    showToast(err.message || i18n.t("studio.aiDraftFailedToast"), true);
  } finally {
    if (planner.epoch === myEpoch) {
      planner.generating = false;
      syncCollectionPlannerUi();
      syncStudioQuoteAndAgentButtons();
    }
  }
}

async function replaceCollectionPlanRow(rowId) {
  const planner = state.studio.planner;
  if (planner.generating || planner.expanding || planner.replacingIds.has(rowId)) return;
  const idx = planner.rows.findIndex((r) => r.id === rowId);
  if (idx < 0) return;
  const authCtx = captureAuthContext();
  const ctx = getPlannerContextSnapshot();
  const myEpoch = planner.epoch;
  planner.replacingIds.add(rowId);
  const existingRowEl = els.plannerRows?.querySelector(`[data-plan-row-id="${CSS.escape(rowId)}"]`);
  if (existingRowEl) patchPlannerRowNode(existingRowEl, planner.rows[idx], idx, ctx.isChar);
  syncCollectionPlannerSummaryOnly();
  try {
    const topic = els.plannerTopic ? els.plannerTopic.value.trim() : "";
    const existingTitles = els.plannerAvoidExisting?.checked
      ? buildCollectionAvoidList(state.studio.candidates)
      : [];
    const data = await api("/api/v1/prompts/ai/plan-collection", {
      method: "POST",
      body: {
        subjectType: ctx.subjectType,
        topic,
        theme: ctx.theme,
        style: ctx.style,
        recipeLabels: ctx.recipeLabels,
        recipeSummary: ctx.recipeSummary,
        existingTitles,
        replaceIndex: idx,
        existingRows: planner.rows.map((r) => ({
          title: r.title,
          gender: r.gender,
          track: r.track,
          paletteName: r.paletteName,
          anchor: r.anchor,
        })),
      },
    });
    if (!authCtx.isStillCurrent() || planner.epoch !== myEpoch) return;
    if (data?.trialQuota) applyTrialQuotaPatch(data.trialQuota);
    const curIdx = planner.rows.findIndex((r) => r.id === rowId);
    if (curIdx >= 0 && data?.item) {
      const normalized = normalizeCollectionPlanItem({ ...data.item, id: rowId }, curIdx, ctx.subjectType);
      planner.rows[curIdx] = normalized;
      const curRowEl = els.plannerRows?.querySelector(`[data-plan-row-id="${CSS.escape(rowId)}"]`);
      if (curRowEl) patchPlannerRowNode(curRowEl, normalized, curIdx, ctx.isChar);
      showToast(i18n.t("studio.plannerReplacedToast", { index: curIdx + 1 }));
    }
  } catch (err) {
    if (!authCtx.isStillCurrent() || planner.epoch !== myEpoch) return;
    showToast(err.message || i18n.t("studio.aiDraftFailedToast"), true);
  } finally {
    planner.replacingIds.delete(rowId);
    if (planner.epoch === myEpoch) {
      const curIdx = planner.rows.findIndex((r) => r.id === rowId);
      const curRowEl = els.plannerRows?.querySelector(`[data-plan-row-id="${CSS.escape(rowId)}"]`);
      if (curIdx >= 0 && curRowEl) patchPlannerRowNode(curRowEl, planner.rows[curIdx], curIdx, ctx.isChar);
      syncCollectionPlannerSummaryOnly();
    }
  }
}

function removeCollectionPlanRow(rowId) {
  const planner = state.studio.planner;
  if (planner.generating || planner.expanding) return;
  const next = planner.rows.filter((r) => r.id !== rowId);
  if (next.length === planner.rows.length) return;
  planner.rows = next;
  planner.replacingIds.delete(rowId);
  syncCollectionPlannerUi();
}

function addCollectionPlanRow() {
  const planner = state.studio.planner;
  if (planner.generating || planner.expanding || planner.rows.length >= 24) return;
  const ctx = getPlannerContextSnapshot();
  const nextRow = normalizeCollectionPlanItem(
    {
      title: "",
      gender: ctx.isChar ? "女" : "",
      track: planner.rows[planner.rows.length - 1]?.track || "精选主线",
      paletteName: "",
      anchor: "",
    },
    planner.rows.length,
    ctx.subjectType
  );
  nextRow.title = "";
  planner.rows.push(nextRow);
  syncCollectionPlannerUi();
  const newEl = els.plannerRows?.querySelector(`[data-plan-row-id="${CSS.escape(nextRow.id)}"]`);
  const titleInput = newEl?.querySelector(".planner-input-title");
  if (titleInput) titleInput.focus();
}

async function expandCollectionPlanToStudio() {
  const planner = state.studio.planner;
  if (planner.generating || planner.expanding || state.studio.aiDrafting || state.studio.agentSubmitting) return;
  const validRows = planner.rows.filter((r) => String(r.title || "").trim() || String(r.anchor || "").trim());
  if (!validRows.length) {
    showToast(i18n.t("studio.plannerNoRowsToast"), true);
    return;
  }
  const headroom = MAX_CANDIDATES - state.studio.candidates.length;
  if (headroom <= 0) {
    showToast(i18n.t("studio.limitToast"), true);
    return;
  }
  const rowsToExpand = validRows.slice(0, headroom);
  const authCtx = captureAuthContext();
  const ctx = getPlannerContextSnapshot();
  const subjectType = ctx.subjectType;
  const isChar = ctx.isChar;
  const isMonster = subjectType === "monster";
  const isScene = subjectType === "scene";
  const isProp = subjectType === "prop";
  const layoutId = state.studio.layoutId;
  const themeTag = state.studio.themeFilter;
  const ageBandTag = isChar ? state.studio.ageBandFilter : "";
  const bodyTypeTag = isMonster ? state.studio.bodyTypeFilter : "";
  const sizeTierTag = isMonster ? state.studio.sizeTierFilter : "";
  const sceneTypeTag = isScene ? state.studio.sceneTypeFilter : "";
  const sceneTimeTag = isScene ? state.studio.sceneTimeFilter : "";
  const propTypeTag = isProp ? state.studio.propTypeFilter : "";
  const propMaterialTag = isProp ? state.studio.propMaterialFilter : "";
  const styleTag = state.studio.styleFilter;
  const activeSpecs = getSlotSpecsForSubject(subjectType);
  const step2LockedKeys = activeSpecs.filter((s) => Boolean(state.studio.slots?.[s.key]?.locked)).map((s) => s.key);
  const goalVal = els.plannerTopic?.value.trim() || (els.studioGoal ? els.studioGoal.value.trim() : state.studio.goal.trim());
  const draftEmotionId = isChar ? state.studio.emotionId : "";

  const WAVE_SIZE = 4;
  const waves = [];
  for (let i = 0; i < rowsToExpand.length; i += WAVE_SIZE) {
    waves.push(rowsToExpand.slice(i, i + WAVE_SIZE));
  }

  const myEpoch = ++planner.epoch;
  planner.expanding = true;
  planner.expandDone = 0;
  planner.expandTotal = rowsToExpand.length;
  planner.expandWave = 0;
  planner.expandWaves = waves.length;
  state.studio.agentSubmitting = true;
  state.studio.aiDrafting = true;
  syncStudioQuoteAndAgentButtons();
  syncCollectionPlannerUi();

  let totalAdded = 0;
  let failedWave = 0;
  let failReason = "";

  try {
    for (let w = 0; w < waves.length; w += 1) {
      if (!authCtx.isStillCurrent() || planner.epoch !== myEpoch) return;
      const wave = waves[w];
      planner.expandWave = w + 1;
      syncCollectionPlannerUi();

      const avoidItems = buildCollectionAvoidList(state.studio.candidates);
      const blueprint = buildAiDraftBlueprint({
        subjectType,
        layoutId,
        slotState: state.studio.slots,
        theme: themeTag,
        gender: isChar ? state.studio.genderFilter : "",
        ageBand: ageBandTag,
        bodyType: bodyTypeTag,
        sizeTier: sizeTierTag,
        sceneType: sceneTypeTag,
        sceneTime: sceneTimeTag,
        propType: propTypeTag,
        propMaterial: propMaterialTag,
        style: styleTag,
        backdropId: state.studio.backdropId,
        flavorIds: isChar ? state.studio.flavorIds : [],
        customFlavors: state.studio.customFlavors,
        motifId: isChar ? state.studio.motifId : "",
        paletteId: isChar ? state.studio.paletteId : "",
        emotionId: draftEmotionId,
        customPalettePrompt: state.studio.customPalettePrompt,
        customBackdropPrompt: state.studio.customBackdropPrompt,
        selectedRecipes: ctx.selectedRecipes,
        autoCandidateRecipes: [],
        goal: goalVal,
        count: wave.length,
        avoidItems,
        plannedSlots: wave,
      });

      const res = await api("/api/v1/prompts/tasks/agent", {
        method: "POST",
        body: {
          idempotencyKey: newIdemKey("plan"),
          mode: "agent_goal_generate",
          prompt: blueprint,
          goal: goalVal,
          count: wave.length,
          autoRun: true,
        },
      });
      if (!authCtx.isStillCurrent() || planner.epoch !== myEpoch) return;
      if (res?.trialQuota) applyTrialQuotaPatch(res.trialQuota);

      const submittedJob = Array.isArray(res.jobs) ? res.jobs[0] : null;
      if (!submittedJob?.id) {
        failedWave = w + 1;
        failReason = i18n.t("studio.aiDraftFailedToast");
        break;
      }

      const finalJob = TERMINAL_TASK_STATUSES.has(submittedJob.status)
        ? submittedJob
        : await waitForAgentJobCompletion(submittedJob.id, authCtx);
      if (!authCtx.isStillCurrent() || planner.epoch !== myEpoch) return;

      if (!finalJob || finalJob.status !== "succeeded") {
        failedWave = w + 1;
        failReason = finalJob ? formatTaskErrorMessage(finalJob) || taskStatusLabel(finalJob.status) : i18n.t("studio.aiDraftTimeoutToast");
        break;
      }

      const variantItems = extractAgentDraftVariantItems(finalJob.output, wave.length);
      if (!variantItems.length) {
        failedWave = w + 1;
        failReason = i18n.t("studio.aiDraftFailedToast");
        break;
      }

      const fresh = variantItems.map((item, idx) => {
        const slotRow = wave[idx] || {};
        let promptWithLayout = applySubjectLayout(item.prompt, layoutId, subjectType);
        if (isChar && draftEmotionId) {
          const resolvedEm = resolveEmotionForCard({ emotionId: draftEmotionId, index: totalAdded + idx });
          if (resolvedEm) {
            promptWithLayout = applyCharacterEmotion(promptWithLayout, resolvedEm.id, { layoutId });
          }
        }
        const rowGenderTag = isChar ? slotRow.gender || (state.studio.genderFilter === "mix" ? "自由混搭" : state.studio.genderFilter) : "";
        return createCandidateFromPrompt({
          prompt: promptWithLayout,
          title: item.title || slotRow.title || "",
          subjectType,
          layoutId,
          genderTag: rowGenderTag,
          themeTag,
          ageBandTag,
          bodyTypeTag,
          sizeTierTag,
          sceneTypeTag,
          sceneTimeTag,
          propTypeTag,
          propMaterialTag,
          styleTag,
          lockedSlots: step2LockedKeys,
          aiDrafted: true,
          matchedRecipeLabel: item.matchedRecipeLabel || ctx.recipeLabels[0] || "",
        });
      });

      const appended = appendCandidates(state.studio.candidates, fresh, MAX_CANDIDATES);
      let selectedCountNow = state.studio.candidates.filter((c) => c.selected).length;
      for (const card of fresh) {
        if (selectedCountNow < 10) {
          card.selected = true;
          selectedCountNow += 1;
        }
      }
      state.studio.candidates = appended.list;
      if (fresh[0]?.id && totalAdded === 0) {
        state.studio.activeCandidateId = fresh[0].id;
      }
      totalAdded += appended.addedCount;
      planner.expandDone = Math.min(planner.expandTotal, totalAdded);
      syncCandidates();
      syncCollectionPlannerUi();
    }

    await Promise.all([loadSession(), loadTasks()]);
    if (!authCtx.isStillCurrent() || planner.epoch !== myEpoch) return;

    if (failedWave > 0) {
      showToast(
        i18n.t("studio.plannerPartialFailToast", {
          added: totalAdded,
          wave: failedWave,
          reason: failReason,
        }),
        true
      );
    } else if (totalAdded > 0) {
      if (els.modalCollectionPlanner?.open) els.modalCollectionPlanner.close();
      showToast(
        i18n.t("studio.plannerExpandedToast", {
          added: totalAdded,
          total: state.studio.candidates.length,
        })
      );
    }
  } catch (err) {
    if (!authCtx.isStillCurrent() || planner.epoch !== myEpoch) return;
    showToast(err.message || i18n.t("studio.aiDraftFailedToast"), true);
  } finally {
    if (planner.epoch === myEpoch) {
      planner.expanding = false;
      state.studio.agentSubmitting = false;
      state.studio.aiDrafting = false;
      syncCollectionPlannerUi();
      syncStudioQuoteAndAgentButtons();
    }
  }
}

async function submitAgentPolish() {
  if (!state.user) {
    openAuthModal();
    return;
  }
  if (!canGenerate()) {
    showToast(i18n.t("studio.memberCopyOnlyHint"), true);
    return;
  }
  if (state.studio.agentSubmitting || state.studio.aiPolishing) return;
  const active = getActiveCandidate();
  const mode = "agent_polish";
  const promptVal = els.finalPrompt.value.trim();
  const goalVal = els.candPolishGoal?.value.trim() || els.studioGoal.value.trim();
  if (!promptVal && !goalVal) {
    showToast(i18n.t("studio.polishNeedInput"), true);
    return;
  }
  const fingerprint = JSON.stringify({ mode, promptVal, goalVal });
  if (!state.studio.pendingAgentDrafts[mode] || state.studio.pendingAgentDrafts[mode].fingerprint !== fingerprint) {
    state.studio.pendingAgentDrafts[mode] = { fingerprint, key: newIdemKey("agent") };
  }
  const idemKey = state.studio.pendingAgentDrafts[mode].key;
  const targetCandId = active?.id || null;

  const authCtx = captureAuthContext();
  state.studio.agentSubmitting = true;
  state.studio.aiPolishing = true;
  syncStudioQuoteAndAgentButtons();
  try {
    const res = await api("/api/v1/prompts/tasks/agent", {
      method: "POST",
      body: {
        idempotencyKey: idemKey,
        mode,
        prompt: promptVal,
        goal: goalVal,
        count: 1,
        autoRun: true,
      },
    });
    if (!authCtx.isStillCurrent()) return;
    if (res?.trialQuota) applyTrialQuotaPatch(res.trialQuota);
    delete state.studio.pendingAgentDrafts[mode];

    const submittedJob = Array.isArray(res.jobs) ? res.jobs[0] : null;
    if (!submittedJob?.id) {
      throw new Error(i18n.t("studio.aiPolishFailedToast"));
    }

    const finalJob = TERMINAL_TASK_STATUSES.has(submittedJob.status)
      ? submittedJob
      : await waitForAgentJobCompletion(submittedJob.id, authCtx);
    if (!authCtx.isStillCurrent()) return;

    await Promise.all([loadSession(), loadTasks()]);
    if (!authCtx.isStillCurrent()) return;

    if (!finalJob) {
      showToast(i18n.t("studio.aiPolishTimeoutToast"), true);
      return;
    }
    if (finalJob.status !== "succeeded") {
      const reason = formatTaskErrorMessage(finalJob) || taskStatusLabel(finalJob.status);
      showToast(i18n.t("studio.aiDraftFailedDetailToast", { reason }), true);
      return;
    }

    const polished = String(finalJob.output?.polishedPrompt || finalJob.output?.text || "").trim();
    if (!polished) {
      showToast(i18n.t("studio.aiPolishFailedToast"), true);
      return;
    }

    const target = targetCandId ? state.studio.candidates.find((c) => c.id === targetCandId) : getActiveCandidate();
    if (target) {
      target.prevPromptBeforePolish = target.prompt;
      target.prompt = polished;
      target.aiPolished = true;
      refreshCandidateMetadata(target, { baselineSlots: getCandidateBaselineSlots(target) });
      if (state.studio.activeCandidateId === target.id) {
        state.studio.finalPrompt = polished;
        els.finalPrompt.value = polished;
      }
      syncCandidates();
      if (els.modalCandidate?.open && state.studio.activeCandidateId === target.id) {
        syncCandidateModal();
      }
    } else {
      state.studio.finalPrompt = polished;
      els.finalPrompt.value = polished;
    }
    showToast(i18n.t("studio.aiPolishAppliedToast"));
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    if (err.code === "CONTENT_POLICY_VIOLATION" || err.code === "BAD_REQUEST") {
      delete state.studio.pendingAgentDrafts[mode];
    }
    showToast(err.message, true);
  } finally {
    state.studio.agentSubmitting = false;
    state.studio.aiPolishing = false;
    syncStudioQuoteAndAgentButtons();
  }
}

// ---------- TASKS & POLLING ----------

const ACTIVE_TASK_STATUSES = new Set(["queued", "submitting", "running", "moderating_output", "saving"]);
const TASK_FILTERS = [
  { key: "image", i18nKey: "tasks.filterImage" },
  { key: "agent", i18nKey: "tasks.filterAgent" },
  { key: "active", i18nKey: "tasks.filterActive" },
  { key: "done", i18nKey: "tasks.filterDone" },
  { key: "all", i18nKey: "tasks.filterAll" },
];

function taskStatusLabel(status) {
  const key = `tasks.status.${status}`;
  const translated = i18n.t(key);
  return translated === key ? status : translated;
}

function taskModeLabel(mode) {
  const key = `tasks.mode.${mode}`;
  const translated = i18n.t(key);
  return translated === key ? mode : translated;
}

function formatTaskSummaryTag(job) {
  return taskModeLabel(job?.mode || "image");
}

function formatTaskTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString(i18n.getLocale() === "zh" ? "zh-CN" : "en-US", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

async function downloadTaskImage(job) {
  const imgData = job?.output?.image;
  const url = imgData?.url || imgData?.thumbUrl;
  if (!url) return;
  const ext = (imgData?.mime || "").includes("webp") ? "webp" : (imgData?.mime || "").includes("jpeg") ? "jpg" : "png";
  const fileName = `prompt-studio-${String(job.modelId || "image").replace(/[^a-zA-Z0-9_-]/g, "")}-${String(job.id || "").slice(0, 8)}.${ext}`;
  showToast(i18n.t("tasks.downloadStarted"));
  try {
    const resp = await fetch(url, { credentials: "same-origin" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const blob = await resp.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

function matchesTaskFilter(job, filterKey = state.taskFilter) {
  if (!job) return false;
  if (filterKey === "image") return job.mode === "image";
  if (filterKey === "agent") return job.mode !== "image";
  if (filterKey === "active") return ACTIVE_TASK_STATUSES.has(job.status);
  if (filterKey === "done") return job.status === "succeeded";
  return true;
}

function isTaskOlderThan(item, cutoff) {
  const tItem = String(item?.createdAt || "");
  const tCut = String(cutoff?.createdAt || "");
  if (tItem !== tCut) return tItem < tCut;
  return String(item?.id || "") < String(cutoff?.id || "");
}

function findTaskById(jobId) {
  if (!jobId) return null;
  return state.tasks.find((t) => t.id === jobId) || state.studioImageTasks.find((t) => t.id === jobId) || null;
}

function upsertLocalTask(updated) {
  if (!updated?.id) return;
  const idx = state.tasks.findIndex((t) => t.id === updated.id);
  if (idx !== -1) state.tasks[idx] = updated;
  const sIdx = state.studioImageTasks.findIndex((t) => t.id === updated.id);
  if (sIdx !== -1) state.studioImageTasks[sIdx] = updated;
}

function removeLocalTask(jobId) {
  const prevLen = state.tasks.length;
  state.tasks = state.tasks.filter((t) => t.id !== jobId);
  state.studioImageTasks = state.studioImageTasks.filter((t) => t.id !== jobId);
  if (state.tasks.length < prevLen) {
    state.tasksTotal = Math.max(state.tasks.length, state.tasksTotal - 1);
    state.tasksAllTotal = Math.max(0, state.tasksAllTotal - 1);
    state.tasksOffset = Math.max(0, state.tasksOffset - 1);
  }
}

function getFilteredTasks() {
  const f = state.taskFilter;
  return state.tasks.filter((j) => matchesTaskFilter(j, f));
}

function syncTaskFilterPills() {
  if (!els.taskFilterPills) return;
  const syncPill = (btn, item) => {
    btn.className = state.taskFilter === item.key ? "pill-btn active" : "pill-btn";
    btn.textContent = i18n.t(item.i18nKey);
  };
  reconcileKeyedChildren(els.taskFilterPills, TASK_FILTERS, {
    getKey: (item) => item.key,
    createNode: (item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.addEventListener("click", () => {
        if (state.taskFilter === item.key) return;
        state.taskFilter = item.key;
        syncTaskFilterPills();
        loadTasks({ reset: true });
      });
      syncPill(btn, item);
      return btn;
    },
    updateNode: syncPill,
  });
}

function resolveTaskModelLabel(modelId) {
  const key = String(modelId || "").trim();
  if (!key) return "";
  const preset = (state.studioConfig?.imagePresets || []).find((p) => p.key === key);
  if (preset?.label) return preset.label;
  const fallbacks = {
    "gpt-2": "GPT Image 2",
    "gpt-2.5": "GPT Image 2.5",
    "gpt-2.6": "GPT Image 2.6",
    "banana-2": "Nano Banana 2",
    "banana-pro": "Nano Banana Pro",
  };
  return fallbacks[key] || key;
}

function resolveTaskCategoryLabel(meta, job, loc) {
  if (job.mode !== "image") return taskModeLabel(job.mode);
  if (meta.category === "monster") return loc === "zh" ? "怪物" : "Monster";
  const key = `cat.${meta.category || "character"}`;
  const translated = i18n.t(key);
  return translated === key ? (loc === "zh" ? "角色" : "Character") : translated;
}

function formatTaskLayoutLabel(meta, loc) {
  if (!meta.layoutId) return "";
  const en = getLayoutEnInfo(meta.layoutId);
  const lbl = loc === "zh" ? meta.layoutLabel : en?.label || meta.layoutLabel;
  return meta.layoutOrder ? `${meta.layoutOrder} · ${lbl}` : lbl;
}

function buildTaskChipItems(meta, job, loc, { includeLayout = true, includeModel = true, includeCatalog = true } = {}) {
  const chips = [];
  if (meta.theme) {
    chips.push({ k: "theme", text: loc === "zh" ? meta.theme : CATALOG_VALUE_EN_MAP[meta.theme] || meta.theme });
  }
  if (meta.bodyType) {
    chips.push({ k: "bodyType", text: loc === "zh" ? meta.bodyType : CATALOG_VALUE_EN_MAP[meta.bodyType] || meta.bodyType });
  }
  if (meta.sizeTier) {
    chips.push({ k: "sizeTier", text: loc === "zh" ? meta.sizeTier : CATALOG_VALUE_EN_MAP[meta.sizeTier] || meta.sizeTier });
  }
  if (meta.gender) {
    chips.push({
      k: "gender",
      cls: meta.gender === "女" ? "entry-meta-chip is-female" : meta.gender === "男" ? "entry-meta-chip is-male" : "entry-meta-chip",
      text: localizeCandidateGender(meta.gender, loc),
    });
  }
  const ageVal = meta.ageText || meta.ageBand;
  if (ageVal) {
    chips.push({ k: "age", text: meta.ageText ? (loc === "zh" ? meta.ageText : meta.ageText.replace("岁", "y")) : localizeCandidateAge(ageVal, loc) });
  }
  if (meta.style) {
    chips.push({ k: "style", text: loc === "zh" ? meta.style : CATALOG_VALUE_EN_MAP[meta.style] || meta.style });
  }
  const layoutText = includeLayout ? formatTaskLayoutLabel(meta, loc) : "";
  if (layoutText) {
    chips.push({ k: "layout", text: layoutText });
  }
  if (meta.aspectRatio) {
    chips.push({ k: "ar", text: meta.aspectRatio });
  }
  if (meta.resolution && meta.resolution !== "1K") {
    chips.push({ k: "res", text: meta.resolution });
  }
  if (includeModel) {
    const modelLabel = resolveTaskModelLabel(job.modelId);
    if (modelLabel) {
      chips.push({ k: "model", text: modelLabel });
    }
  }
  if (includeCatalog && job?.catalogEntry?.id) {
    const isPub = isLocalMode() || Boolean(job.catalogEntry.published || job.catalogEntry.moderationStatus === "approved");
    chips.push({
      k: "catalog",
      cls: isPub ? "entry-meta-chip is-published" : "entry-meta-chip is-pending-catalog",
      text: isPub ? i18n.t("tasks.inCatalogBadge") : i18n.t("tasks.pendingCatalogBadge"),
    });
  }
  return chips;
}

function formatPromptCharCount(text) {
  const len = String(text || "").length;
  return i18n.getLocale() === "zh" ? `${len} 字` : `${len} chars`;
}

function syncDetailLayoutSelect(
  selectEl,
  { supportsMultiview, subjectType, originalLayoutId, hasOriginalOption, selectedLayoutId }
) {
  if (!selectEl) return;
  if (!supportsMultiview) {
    selectEl.hidden = true;
    return;
  }
  selectEl.hidden = false;
  selectEl.setAttribute("aria-label", i18n.t("detail.layoutSwitchAria"));
  const loc = i18n.getLocale();
  const layouts = getLayoutsForSubject(subjectType);
  const items = [];
  if (hasOriginalOption) {
    const origCode = i18n.t("detail.layoutOriginalCode");
    const origLabel = i18n.t("detail.layoutOriginalLabel");
    items.push({
      key: "__original__",
      value: "",
      code: origCode,
      label: origLabel,
      summary: i18n.t("detail.layoutOriginalSummary"),
      thumb: "",
      thumbAspect: "16:9",
      meta: i18n.t("detail.layoutOriginalTag"),
      metaAccent: "1",
      text: `${origCode} · ${origLabel}`,
    });
  }
  for (const spec of layouts) {
    const en = getLayoutEnInfo(spec.id);
    const lbl = loc === "zh" ? spec.label : en?.label || spec.label;
    const sum = loc === "zh" ? spec.summary : en?.summary || spec.summary;
    const isOrig = Boolean(originalLayoutId && spec.id === originalLayoutId);
    const aspect = spec.recommendedAspect || spec.previewAspect || "16:9";
    items.push({
      key: spec.id,
      value: spec.id,
      code: spec.order,
      label: lbl,
      summary: sum,
      thumb: `./assets/${spec.image}`,
      thumbAspect: spec.previewAspect || "16:9",
      meta: isOrig ? i18n.t("detail.layoutOriginalTag") : aspect,
      metaAccent: isOrig ? "1" : "",
      text: `${spec.order} · ${lbl}`,
    });
  }
  const applyOpt = (opt, it) => {
    if (opt.value !== it.value) opt.value = it.value;
    if (opt.textContent !== it.text) opt.textContent = it.text;
    if ((opt.dataset.code || "") !== it.code) opt.dataset.code = it.code;
    if ((opt.dataset.label || "") !== it.label) opt.dataset.label = it.label;
    if ((opt.dataset.summary || "") !== it.summary) opt.dataset.summary = it.summary;
    if (it.thumb) {
      if (opt.dataset.thumb !== it.thumb) opt.dataset.thumb = it.thumb;
      if (opt.dataset.thumbAspect !== it.thumbAspect) opt.dataset.thumbAspect = it.thumbAspect;
    } else {
      delete opt.dataset.thumb;
      delete opt.dataset.thumbAspect;
    }
    if (it.meta) opt.dataset.meta = it.meta;
    else delete opt.dataset.meta;
    if (it.metaAccent) opt.dataset.metaAccent = it.metaAccent;
    else delete opt.dataset.metaAccent;
  };
  reconcileKeyedChildren(selectEl, items, {
    getKey: (it) => it.key,
    createNode: (it) => {
      const opt = document.createElement("option");
      applyOpt(opt, it);
      return opt;
    },
    updateNode: applyOpt,
  });
  const validValues = new Set(items.map((it) => it.value));
  const nextVal = validValues.has(selectedLayoutId)
    ? selectedLayoutId
    : validValues.has(originalLayoutId)
      ? originalLayoutId
      : items[0]?.value ?? "";
  if (selectEl.value !== nextVal) {
    selectEl.value = nextVal;
  }
}

function syncDetailEmotionSelect(
  selectEl,
  { supportsEmotion, originalEmotionId = "", selectedEmotionId = "" }
) {
  if (!selectEl) return;
  if (!supportsEmotion) {
    selectEl.hidden = true;
    return;
  }
  selectEl.hidden = false;
  selectEl.setAttribute("aria-label", i18n.t("detail.emotionSwitchAria"));
  const loc = i18n.getLocale();
  const origCode = i18n.t("detail.emotionOriginalCode");
  const hasDetectedOrig = Boolean(originalEmotionId && findEmotion(originalEmotionId));
  const items = [
    hasDetectedOrig
      ? {
          key: "__clear__",
          value: "__clear__",
          code: origCode,
          label: i18n.t("detail.emotionClearLabel"),
          summary: i18n.t("detail.emotionClearSummary"),
          atlasSrc: "",
          atlasRow: "",
          atlasCol: "",
          meta: i18n.t("detail.emotionClearTag"),
          metaAccent: "",
          text: `${origCode} · ${i18n.t("detail.emotionClearLabel")}`,
        }
      : {
          key: "__original__",
          value: "",
          code: origCode,
          label: i18n.t("detail.emotionOriginalLabel"),
          summary: i18n.t("detail.emotionOriginalSummary"),
          atlasSrc: "",
          atlasRow: "",
          atlasCol: "",
          meta: i18n.t("detail.emotionOriginalTag"),
          metaAccent: "1",
          text: `${origCode} · ${i18n.t("detail.emotionOriginalLabel")}`,
        },
    {
      key: NO_EXPRESSION_PRESET.id,
      value: NO_EXPRESSION_PRESET.id,
      code: NO_EXPRESSION_PRESET.order,
      label: loc === "zh" ? NO_EXPRESSION_PRESET.labelZh : NO_EXPRESSION_PRESET.labelEn,
      summary: loc === "zh" ? NO_EXPRESSION_PRESET.summaryZh : NO_EXPRESSION_PRESET.summaryEn,
      atlasSrc: "",
      atlasRow: "",
      atlasCol: "",
      meta:
        hasDetectedOrig && originalEmotionId === NO_EXPRESSION_PRESET.id
          ? i18n.t("detail.emotionOriginalTag")
          : loc === "zh"
            ? NO_EXPRESSION_PRESET.groupLabelZh
            : NO_EXPRESSION_PRESET.groupLabelEn,
      metaAccent: hasDetectedOrig && originalEmotionId === NO_EXPRESSION_PRESET.id ? "1" : "",
      text: `${NO_EXPRESSION_PRESET.order} · ${loc === "zh" ? NO_EXPRESSION_PRESET.labelZh : NO_EXPRESSION_PRESET.labelEn}`,
    },
  ];
  for (const em of EMOTION_PRESETS) {
    const lbl = loc === "zh" ? em.labelZh : em.labelEn;
    const isOrig = hasDetectedOrig && em.id === originalEmotionId;
    items.push({
      key: em.id,
      value: em.id,
      code: em.order,
      label: lbl,
      summary: em.description,
      atlasSrc: EMOTION_ATLAS_SRC,
      atlasRow: String(em.row),
      atlasCol: String(em.column),
      meta: isOrig ? i18n.t("detail.emotionOriginalTag") : loc === "zh" ? em.groupLabelZh : em.groupLabelEn,
      metaAccent: isOrig ? "1" : "",
      text: `${em.order} · ${lbl}`,
    });
  }
  const applyOpt = (opt, it) => {
    if (opt.value !== it.value) opt.value = it.value;
    if (opt.textContent !== it.text) opt.textContent = it.text;
    if ((opt.dataset.code || "") !== it.code) opt.dataset.code = it.code;
    if ((opt.dataset.label || "") !== it.label) opt.dataset.label = it.label;
    if ((opt.dataset.summary || "") !== it.summary) opt.dataset.summary = it.summary;
    if (it.atlasSrc) {
      if (opt.dataset.atlasSrc !== it.atlasSrc) opt.dataset.atlasSrc = it.atlasSrc;
      if (opt.dataset.atlasRow !== it.atlasRow) opt.dataset.atlasRow = it.atlasRow;
      if (opt.dataset.atlasCol !== it.atlasCol) opt.dataset.atlasCol = it.atlasCol;
      opt.dataset.atlasCols = String(EMOTION_ATLAS_COLS);
      opt.dataset.atlasRows = String(EMOTION_ATLAS_ROWS);
    } else {
      delete opt.dataset.atlasSrc;
      delete opt.dataset.atlasRow;
      delete opt.dataset.atlasCol;
      delete opt.dataset.atlasCols;
      delete opt.dataset.atlasRows;
    }
    if (it.meta) opt.dataset.meta = it.meta;
    else delete opt.dataset.meta;
    if (it.metaAccent) opt.dataset.metaAccent = it.metaAccent;
    else delete opt.dataset.metaAccent;
  };
  reconcileKeyedChildren(selectEl, items, {
    getKey: (it) => it.key,
    createNode: (it) => {
      const opt = document.createElement("option");
      applyOpt(opt, it);
      return opt;
    },
    updateNode: applyOpt,
  });
  const validValues = new Set(items.map((it) => it.value));
  const fallbackVal = hasDetectedOrig ? originalEmotionId : "";
  const nextVal = validValues.has(selectedEmotionId) ? selectedEmotionId : fallbackVal;
  if (selectEl.value !== nextVal) {
    selectEl.value = nextVal;
  }
}

function getActiveTaskModalPrompt(job) {
  if (!job) return "";
  if (job.mode === "image") {
    const basePrompt = String(job.params?.prompt || "").trim();
    return buildDetailPromptForLayout({
      basePrompt,
      targetLayoutId: state.taskModalSelectedLayoutId,
      originalLayoutId: state.taskModalOriginalLayoutId,
      subjectType: state.taskModalLayoutSubjectType,
      targetEmotionId: state.taskModalSelectedEmotionId,
      originalEmotionId: state.taskModalOriginalEmotionId,
    });
  }
  return String(job.output?.text || job.params?.prompt || job.params?.goal || "").trim();
}

function syncTaskModalPromptView(job) {
  if (!job) return;
  const submittedPrompt = String(job.params?.prompt || job.params?.goal || "").trim();
  const displayPrompt =
    job.mode === "image"
      ? buildDetailPromptForLayout({
          basePrompt: submittedPrompt,
          targetLayoutId: state.taskModalSelectedLayoutId,
          originalLayoutId: state.taskModalOriginalLayoutId,
          subjectType: state.taskModalLayoutSubjectType,
          targetEmotionId: state.taskModalSelectedEmotionId,
          originalEmotionId: state.taskModalOriginalEmotionId,
        })
      : submittedPrompt;
  els.taskModalPromptWrap.hidden = !displayPrompt;
  if (els.taskModalPromptText.textContent !== displayPrompt) {
    els.taskModalPromptText.textContent = displayPrompt;
  }
  if (els.taskModalPromptCharcount) {
    els.taskModalPromptCharcount.textContent = displayPrompt ? formatPromptCharCount(displayPrompt) : "";
  }
}

async function openPublishTaskToCatalog(job) {
  if (!isAdmin() || !job) return;
  if (job.catalogEntry?.id) {
    const existingLocal = state.catalog.items.find((it) => it.id === job.catalogEntry.id);
    if (existingLocal) {
      if (els.modalTask?.open) els.modalTask.close();
      openEntryDetailModal(existingLocal);
      return;
    }
    try {
      const fetched = await api(`/api/v1/prompts/entries/${job.catalogEntry.id}`);
      if (els.modalTask?.open) els.modalTask.close();
      openEntryDetailModal(fetched);
      return;
    } catch {
      // Entry may have been deleted; fall through to publish a fresh entry.
    }
  }
  const prefill = buildCatalogPrefillFromTask(job, { resolveModelLabel: resolveTaskModelLabel });
  if (!prefill) return;
  if (els.modalTask?.open) els.modalTask.close();
  openEntrySubmitModal({
    ...prefill,
    asAdmin: true,
    fromTask: true,
  });
}

function syncTaskModal() {
  const job = findTaskById(state.activeTaskId);
  if (!job) {
    if (els.modalTask?.open) els.modalTask.close();
    return;
  }
  const loc = i18n.getLocale();
  const imgData = job.output?.image;
  const hasImage = Boolean(imgData?.url || imgData?.thumbUrl);
  const taskMeta = extractTaskCardMeta(job);
  const modelLabel = resolveTaskModelLabel(job.modelId);
  const derivedTitle = taskMeta.title;
  const fallbackTitle = `${modelLabel || job.modelId} · ${taskModeLabel(job.mode)}`;
  els.taskModalTitle.textContent = derivedTitle || fallbackTitle;
  if (els.btnTaskRename) {
    els.btnTaskRename.hidden = !canGenerate() || Boolean(taskTitleRenamer?.isOpen());
    els.btnTaskRename.title = i18n.t("detail.renameBtn");
  }
  els.taskModalStatus.className = `badge status-${job.status}`;
  els.taskModalStatus.textContent = taskStatusLabel(job.status);
  if (els.taskModalCatalogStatus) {
    if (job?.catalogEntry?.id) {
      const isPub = isLocalMode() || Boolean(job.catalogEntry.published || job.catalogEntry.moderationStatus === "approved");
      els.taskModalCatalogStatus.hidden = false;
      els.taskModalCatalogStatus.className = isPub ? "badge status-approved" : "badge status-pending";
      els.taskModalCatalogStatus.textContent = isPub ? i18n.t("tasks.inCatalogBadge") : i18n.t("tasks.pendingCatalogBadge");
    } else {
      els.taskModalCatalogStatus.hidden = true;
      els.taskModalCatalogStatus.textContent = "";
    }
  }

  els.taskModalStageCol.hidden = !hasImage;
  els.taskModalLayout.className = hasImage ? "detail-layout" : "detail-layout is-single-col";
  const taskStageEl = els.taskModalImg?.closest(".detail-stage");
  if (hasImage) {
    const fullUrl = imgData.url || imgData.thumbUrl;
    if (els.taskModalImg.dataset.imgId !== imgData.id || els.taskModalImg.getAttribute("src") !== fullUrl) {
      els.taskModalImg.dataset.imgId = imgData.id || "";
      els.taskModalImg.src = fullUrl;
    }
    els.taskModalImg.alt = derivedTitle || modelLabel || job.modelId;
    els.taskModalImg.hidden = false;
    els.taskModalStagePlaceholder.hidden = true;
    taskStageEl?.classList.add("has-image");
  } else {
    els.taskModalImg.hidden = true;
    taskStageEl?.classList.remove("has-image");
  }

  const badgeItems = [
    {
      k: "cat",
      text: resolveTaskCategoryLabel(taskMeta, job, loc),
      cls: taskMeta.category === "monster" ? "badge entry-cat is-monster" : "badge",
    },
  ];
  for (const ch of buildTaskChipItems(taskMeta, job, loc, { includeLayout: true, includeModel: false, includeCatalog: false })) {
    badgeItems.push({ k: ch.k, text: ch.text, cls: ch.cls || "entry-meta-chip" });
  }
  if (modelLabel) badgeItems.push({ k: "model", text: modelLabel, cls: "entry-meta-chip" });
  const createdStr = formatTaskTime(job.createdAt);
  if (createdStr) badgeItems.push({ k: "time", text: createdStr, cls: "entry-meta-chip" });
  reconcileKeyedChildren(els.taskModalBadges, badgeItems, {
    getKey: (b) => b.k,
    createNode: (b) => {
      const s = document.createElement("span");
      s.className = b.cls;
      s.textContent = b.text;
      return s;
    },
    updateNode: (s, b) => {
      s.className = b.cls;
      s.textContent = b.text;
    },
  });

  const modalErrText = formatTaskErrorMessage(job);
  if (modalErrText) {
    els.taskModalError.hidden = false;
    els.taskModalError.textContent = modalErrText;
  } else {
    els.taskModalError.hidden = true;
    els.taskModalError.textContent = "";
  }

  const outText = String(job.output?.text || "").trim();
  els.taskModalOutputWrap.hidden = !outText;
  els.taskModalOutputText.textContent = outText;
  if (els.taskModalOutputCharcount) {
    els.taskModalOutputCharcount.textContent = outText ? formatPromptCharCount(outText) : "";
  }

  const submittedPrompt = String(job.params?.prompt || job.params?.goal || "").trim();
  if (els.taskModalPromptLabel) {
    els.taskModalPromptLabel.textContent = i18n.t(
      job.mode === "image" ? "detail.promptTitle" : "tasks.promptUsedTitle"
    );
  }
  const layoutState =
    job.mode === "image"
      ? resolveDetailLayoutState({
          prompt: submittedPrompt,
          category: taskMeta.category || "character",
          explicitLayoutId: job.params?.layoutKey || taskMeta.layoutId || "",
        })
      : { supportsMultiview: false, subjectType: "character", originalLayoutId: "", hasOriginalOption: false };

  if (state.taskModalLayoutJobId !== job.id) {
    state.taskModalLayoutJobId = job.id;
    state.taskModalOriginalLayoutId = layoutState.originalLayoutId;
    state.taskModalSelectedLayoutId = layoutState.originalLayoutId;
    state.taskModalOriginalEmotionId = layoutState.originalEmotionId || "";
    state.taskModalSelectedEmotionId = layoutState.originalEmotionId || "";
    state.taskModalLayoutSubjectType = layoutState.subjectType;
  } else {
    state.taskModalOriginalLayoutId = layoutState.originalLayoutId;
    state.taskModalOriginalEmotionId = layoutState.originalEmotionId || "";
    state.taskModalLayoutSubjectType = layoutState.subjectType;
  }

  syncDetailLayoutSelect(els.taskModalLayoutSelect, {
    ...layoutState,
    selectedLayoutId: state.taskModalSelectedLayoutId,
  });
  syncDetailEmotionSelect(els.taskModalEmotionSelect, {
    supportsEmotion: job.mode === "image" && layoutState.supportsMultiview && layoutState.subjectType === "character",
    originalEmotionId: state.taskModalOriginalEmotionId,
    selectedEmotionId: state.taskModalSelectedEmotionId,
  });
  syncTaskModalPromptView(job);

  const canRetry = canRetryTask(job);
  const canDelete = !ACTIVE_TASK_STATUSES.has(job.status);
  const isRetrying = state.retryingTaskIds.has(job.id);
  const isDeleting = state.deletingTaskIds.has(job.id);

  els.btnTaskModalCancel.hidden = job.status !== "queued";
  if (els.btnTaskModalDelete) {
    els.btnTaskModalDelete.hidden = !canDelete;
    els.btnTaskModalDelete.disabled = isDeleting;
    els.btnTaskModalDelete.textContent = isDeleting ? i18n.t("tasks.deleting") : i18n.t("tasks.delete");
  }
  if (els.btnTaskModalRetry) {
    els.btnTaskModalRetry.hidden = !canRetry;
    els.btnTaskModalRetry.disabled = isRetrying;
    els.btnTaskModalRetry.textContent = isRetrying ? i18n.t("tasks.retrying") : i18n.t("tasks.retry");
    els.btnTaskModalRetry.title = canRetry ? i18n.t("tasks.retryTipAdmin") : "";
  }
  if (els.taskModalFootMeta) els.taskModalFootMeta.textContent = "";
  els.btnTaskDownload.hidden = !hasImage;
  if (els.btnTaskLearn) els.btnTaskLearn.hidden = !(isAdmin() && (outText || submittedPrompt));
  if (els.btnTaskDistillRecipe) els.btnTaskDistillRecipe.hidden = !(isAdmin() && (outText || submittedPrompt));
  if (els.btnTaskPublishCatalog) {
    const canPublish = isAdmin() && job.mode === "image" && job.status === "succeeded" && (hasImage || Boolean(submittedPrompt));
    els.btnTaskPublishCatalog.hidden = !canPublish;
    if (canPublish) {
      els.btnTaskPublishCatalog.textContent = job.catalogEntry?.id
        ? i18n.t("tasks.viewInCatalog")
        : i18n.t("tasks.publishToCatalog");
    }
  }
  els.btnTaskSendStudio.hidden = !(outText || submittedPrompt);
}

function openTaskModal(jobId) {
  if (!els.modalTask?.open) {
    state.taskModalLayoutJobId = null;
  }
  taskTitleRenamer?.close();
  state.activeTaskId = jobId;
  syncTaskModal();
  if (findTaskById(jobId) && !els.modalTask.open) {
    els.modalTask.showModal();
    const bodyScroll = els.modalTask.querySelector(".modal-body");
    if (bodyScroll) bodyScroll.scrollTop = 0;
  }
}

function renderTaskListInto(container, emptyNode, items, emptyText) {
  emptyNode.textContent = emptyText;
  emptyNode.hidden = items.length > 0;
  container.hidden = items.length === 0;

  const updateTask = (card, job) => {
    const loc = i18n.getLocale();
    const isImageJob = job.mode === "image";
    const taskMeta = extractTaskCardMeta(job);
    const modelLabel = resolveTaskModelLabel(job.modelId);
    const imgData = job.output?.image;
    const hasImg = Boolean(imgData?.thumbUrl || imgData?.url);

    card.classList.toggle("is-image-card", isImageJob);
    card.classList.toggle("is-agent-card", !isImageJob);
    card.classList.toggle("has-media-img", hasImg);

    const mediaSlot = card.querySelector(".task-media");
    const layoutPillText = isImageJob ? formatTaskLayoutLabel(taskMeta, loc) : "";
    if (hasImg) {
      mediaSlot.hidden = false;
      let img = mediaSlot.querySelector("img.task-thumb");
      if (!img) {
        mediaSlot.replaceChildren();
        img = document.createElement("img");
        img.className = "entry-thumb task-thumb";
        img.loading = "lazy";
        mediaSlot.appendChild(img);
      }
      if (img.dataset.imgId !== imgData.id || img.dataset.needsRefresh === "1") {
        img.dataset.needsRefresh = "0";
        img.src = imgData.thumbUrl || imgData.url;
        img.alt = taskMeta.title || modelLabel || job.modelId;
        img.dataset.imgId = imgData.id;
        img.onerror = () => {
          if (img.dataset.refreshedOnce === "1") return;
          img.dataset.refreshedOnce = "1";
          img.dataset.needsRefresh = "1";
          loadTasks();
        };
      }
      applyThumbOrientation(img, imgData.width, imgData.height, job.params?.aspectRatio || "");
      let layoutPill = mediaSlot.querySelector(".task-layout-pill");
      if (layoutPillText) {
        if (!layoutPill) {
          layoutPill = document.createElement("span");
          layoutPill.className = "task-layout-pill";
          mediaSlot.appendChild(layoutPill);
        }
        layoutPill.textContent = layoutPillText;
        layoutPill.hidden = false;
      } else if (layoutPill) {
        layoutPill.hidden = true;
      }
    } else if (ACTIVE_TASK_STATUSES.has(job.status)) {
      mediaSlot.hidden = false;
      let ph = mediaSlot.querySelector(".task-media-loading");
      if (!ph) {
        mediaSlot.replaceChildren();
        ph = document.createElement("div");
        ph.className = "task-media-loading";
        mediaSlot.appendChild(ph);
      }
      ph.textContent = `${taskStatusLabel(job.status)}…`;
    } else if (
      job.status === "failed" ||
      job.status === "timeout" ||
      job.status === "blocked_by_safety" ||
      job.status === "cancelled"
    ) {
      mediaSlot.hidden = false;
      let fb = mediaSlot.querySelector(".task-media-failed");
      if (!fb) {
        mediaSlot.replaceChildren();
        fb = document.createElement("div");
        fb.className = "task-media-failed";
        mediaSlot.appendChild(fb);
      }
      fb.textContent = formatTaskErrorMessage(job) || taskStatusLabel(job.status);
    } else {
      mediaSlot.hidden = true;
      mediaSlot.replaceChildren();
    }

    const catBadge = card.querySelector(".task-cat");
    catBadge.textContent = resolveTaskCategoryLabel(taskMeta, job, loc);
    catBadge.className =
      taskMeta.category === "monster"
        ? "badge entry-cat task-cat is-monster"
        : "badge entry-cat task-cat";

    const badge = card.querySelector(".task-status");
    badge.className = `badge task-status status-${job.status}`;
    badge.textContent = taskStatusLabel(job.status);

    const titleEl = card.querySelector(".task-model");
    const fallbackTitle = `${modelLabel || job.modelId} · ${taskModeLabel(job.mode)}`;
    const finalTitle = taskMeta.title || fallbackTitle;
    titleEl.textContent = finalTitle;
    titleEl.title = finalTitle;

    const chipsEl = card.querySelector(".task-chips");
    const chipItems = buildTaskChipItems(taskMeta, job, loc, { includeLayout: !hasImg });
    reconcileKeyedChildren(chipsEl, chipItems, {
      getKey: (c) => c.k,
      createNode: (c) => {
        const s = document.createElement("span");
        s.className = c.cls || "entry-meta-chip";
        s.textContent = c.text;
        return s;
      },
      updateNode: (s, c) => {
        s.className = c.cls || "entry-meta-chip";
        s.textContent = c.text;
      },
    });
    chipsEl.hidden = chipItems.length === 0;

    const snippetEl = card.querySelector(".task-snippet");
    const snippetText = !isImageJob && job.output?.text ? String(job.output.text).trim() : taskMeta.snippet;
    snippetEl.textContent = snippetText;
    snippetEl.hidden = !snippetText;

    const timeStr = formatTaskTime(job.createdAt);
    const parts = [];
    if (!isImageJob) parts.push(formatTaskSummaryTag(job));
    if (timeStr) parts.push(timeStr);
    const cardErrText = formatTaskErrorMessage(job);
    if (cardErrText && !mediaSlot.querySelector(".task-media-failed")) parts.push(cardErrText);
    const metaEl = card.querySelector(".task-meta");
    metaEl.textContent = parts.join(" · ");
    metaEl.hidden = parts.length === 0;

    const detailBtn = card.querySelector(".btn-task-detail");
    detailBtn.textContent = i18n.t("tasks.viewDetail");

    const dlBtn = card.querySelector(".btn-task-dl");
    dlBtn.hidden = !hasImg;
    dlBtn.textContent = i18n.t("tasks.downloadShort");

    const cancelBtn = card.querySelector(".btn-cancel-task");
    cancelBtn.hidden = job.status !== "queued";
    cancelBtn.textContent = i18n.t("tasks.cancel");

    const retryBtn = card.querySelector(".btn-retry-task");
    const canRetry = canRetryTask(job);
    const isRetrying = state.retryingTaskIds.has(job.id);
    retryBtn.hidden = !canRetry;
    retryBtn.disabled = isRetrying;
    retryBtn.textContent = isRetrying ? i18n.t("tasks.retrying") : i18n.t("tasks.retry");
    retryBtn.title = canRetry ? i18n.t("tasks.retryTipAdmin") : "";

    const deleteBtn = card.querySelector(".btn-delete-task");
    const canDelete = !ACTIVE_TASK_STATUSES.has(job.status);
    const isDeleting = state.deletingTaskIds.has(job.id);
    deleteBtn.hidden = !canDelete;
    deleteBtn.disabled = isDeleting;
    deleteBtn.textContent = isDeleting ? i18n.t("tasks.deleting") : i18n.t("tasks.delete");

    const publishBtn = card.querySelector(".btn-publish-task");
    const canPublishCard =
      isAdmin() && isImageJob && job.status === "succeeded" && (hasImg || Boolean(job.params?.prompt));
    publishBtn.hidden = !canPublishCard;
    if (canPublishCard) {
      publishBtn.textContent = job.catalogEntry?.id
        ? i18n.t("tasks.viewInCatalog")
        : i18n.t("tasks.publishToCatalogShort");
    }

    const applyBtn = card.querySelector(".btn-apply-agent");
    applyBtn.hidden = !(job.status === "succeeded" && job.output?.text);
    applyBtn.textContent = i18n.t("tasks.usePrompt");

    if (container === els.tasksGrid) {
      card.dataset.taskId = job.id;
      const isPicked = state.exportSelect.taskIds.has(job.id);
      card.classList.toggle("is-export-selected", isPicked);
      const cb = card.querySelector(".entry-select-cb");
      if (cb) cb.checked = isPicked;
    }
  };

  reconcileKeyedChildren(container, items, {
    getKey: (job) => job.id,
    createNode: (job) => {
      const card = document.createElement("article");
      card.className = "entry-card task-card";
      if (container === els.tasksGrid) card.dataset.taskId = job.id;

      const openSelf = () => {
        if (container === els.tasksGrid && state.exportSelect.tasksActive) {
          toggleExportSelectionItem("tasks", card.dataset.taskId || job.id);
          return;
        }
        openTaskModal(job.id);
      };

      if (container === els.tasksGrid) {
        const selectCheck = document.createElement("label");
        selectCheck.className = "entry-select-check";
        selectCheck.addEventListener("click", (e) => e.stopPropagation());
        const selectCb = document.createElement("input");
        selectCb.type = "checkbox";
        selectCb.className = "entry-select-cb";
        selectCb.addEventListener("change", () => {
          setExportSelectionItem("tasks", card.dataset.taskId || job.id, selectCb.checked);
        });
        selectCheck.appendChild(selectCb);
        card.appendChild(selectCheck);
      }

      const media = document.createElement("div");
      media.className = "entry-thumb-wrap task-media entry-clickable";
      media.addEventListener("click", openSelf);

      const body = document.createElement("div");
      body.className = "entry-body task-body";

      const clickArea = document.createElement("div");
      clickArea.className = "entry-clickable task-info-click";
      clickArea.addEventListener("click", openSelf);

      const top = document.createElement("div");
      top.className = "entry-top";
      const catBadge = document.createElement("span");
      catBadge.className = "badge entry-cat task-cat";
      const badge = document.createElement("span");
      badge.className = "badge task-status";
      top.append(catBadge, badge);

      const titleRow = document.createElement("div");
      titleRow.className = "task-title-row";

      const title = document.createElement("h3");
      title.className = "entry-title task-model";

      const meta = document.createElement("p");
      meta.className = "muted task-meta";

      titleRow.append(title, meta);

      const chipsEl = document.createElement("div");
      chipsEl.className = "entry-meta-chips task-chips";

      const snippet = document.createElement("p");
      snippet.className = "entry-snippet task-snippet";

      clickArea.append(top, titleRow, chipsEl, snippet);

      const acts = document.createElement("div");
      acts.className = "entry-footer row-actions task-footer";

      const detailBtn = document.createElement("button");
      detailBtn.type = "button";
      detailBtn.className = "btn btn-sm btn-ghost btn-task-detail";
      detailBtn.addEventListener("click", openSelf);

      const dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "btn btn-sm btn-secondary btn-task-dl";
      dlBtn.addEventListener("click", () => {
        const latest = findTaskById(job.id);
        if (latest) downloadTaskImage(latest);
      });

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn btn-sm btn-danger btn-cancel-task";
      cancelBtn.addEventListener("click", () => cancelTask(job.id));

      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "btn btn-sm btn-primary btn-retry-task";
      retryBtn.addEventListener("click", () => {
        const latest = findTaskById(job.id);
        if (latest) retryFailedTask(latest);
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn-sm btn-ghost btn-delete-task";
      deleteBtn.addEventListener("click", () => deleteTask(job.id));

      const publishBtn = document.createElement("button");
      publishBtn.type = "button";
      publishBtn.className = "btn btn-sm btn-secondary btn-publish-task";
      publishBtn.addEventListener("click", () => {
        const latest = findTaskById(job.id);
        if (latest) openPublishTaskToCatalog(latest);
      });

      const applyBtn = document.createElement("button");
      applyBtn.type = "button";
      applyBtn.className = "btn btn-sm btn-secondary btn-apply-agent";
      applyBtn.addEventListener("click", () => {
        const latest = findTaskById(job.id);
        if (latest?.output?.text) sendPromptToStudio(latest.output.text);
      });

      const actsLeft = document.createElement("div");
      actsLeft.className = "task-footer-left";
      actsLeft.append(cancelBtn, deleteBtn);

      const actsRight = document.createElement("div");
      actsRight.className = "task-footer-right";
      actsRight.append(detailBtn, publishBtn, dlBtn, applyBtn, retryBtn);

      acts.append(actsLeft, actsRight);
      body.append(clickArea, acts);
      card.append(media, body);
      updateTask(card, job);
      return card;
    },
    updateNode: updateTask,
  });
}

const STUDIO_RECENT_IMAGE_TASKS_LIMIT = 9;

function syncTasksViews() {
  const imageTasks = state.taskFilter === "image" ? state.tasks : state.studioImageTasks;
  renderTaskListInto(
    els.studioTasksStrip,
    els.studioTasksEmpty,
    imageTasks.slice(0, STUDIO_RECENT_IMAGE_TASKS_LIMIT),
    i18n.t("studio.tasksEmpty")
  );
  const filtered = getFilteredTasks();
  const emptyMsg = state.tasksAllTotal > 0 ? i18n.t("tasks.emptyFiltered") : i18n.t("tasks.empty");
  renderTaskListInto(els.tasksGrid, els.tasksEmpty, filtered, emptyMsg);
  if (els.tasksMoreWrap && els.btnTasksLoadMore) {
    const hasMore =
      !state.tasksExhausted &&
      state.tasksTotal > 0 &&
      filtered.length < state.tasksTotal;
    els.tasksMoreWrap.hidden = !hasMore;
    if (hasMore) {
      els.btnTasksLoadMore.textContent = i18n.t("tasks.loadMore", {
        loaded: filtered.length,
        total: state.tasksTotal,
      });
      els.btnTasksLoadMore.disabled = Boolean(state.tasksLoadingMore);
    }
  }
  if (els.modalTask?.open) syncTaskModal();
}

function scheduleTasksPoll(aToken) {
  if (state.pollTimer) return;
  const scheduledAuthEpoch = aToken;
  state.pollTimer = setTimeout(async () => {
    state.pollTimer = null;
    if (!authEpoch.isCurrent(scheduledAuthEpoch) || !state.user) return;
    if (state.tasksLoadingMore) {
      scheduleTasksPoll(scheduledAuthEpoch);
      return;
    }
    const jobs = [loadTasks({ poll: true }), loadSession()];
    if (state.activeTab === "studio" && state.taskFilter !== "image") {
      jobs.push(loadStudioImageTasks());
    }
    await Promise.all(jobs);
  }, 2000);
}

async function loadStudioImageTasks() {
  if (!state.user || !canGenerate()) {
    state.studioImageTasks = [];
    syncTasksViews();
    return;
  }
  const token = studioTasksEpoch.next();
  const aToken = authEpoch.current();
  try {
    const data = await api(`/api/v1/prompts/tasks?filter=image&limit=${STUDIO_RECENT_IMAGE_TASKS_LIMIT}&offset=0`);
    if (!studioTasksEpoch.isCurrent(token) || !authEpoch.isCurrent(aToken) || !state.user) return;
    const prevActiveIds = new Set(
      state.studioImageTasks.filter((j) => j.mode === "image" && ACTIVE_TASK_STATUSES.has(j.status)).map((j) => j.id)
    );
    const items = Array.isArray(data.items)
      ? data.items.filter((j) => j.mode === "image").slice(0, STUDIO_RECENT_IMAGE_TASKS_LIMIT)
      : [];
    state.studioImageTasks = items;
    const newlyFinishedImage = items.some((j) => j.status === "succeeded" && prevActiveIds.has(j.id));
    syncTasksViews();
    if (newlyFinishedImage && state.studioConfig?.yirConfigured) {
      loadYirBalance({ forceRefresh: true });
    }
  } catch {
    // ignore secondary studio strip refresh error
  }
}

async function loadTasks({ append = false, reset = false, poll = false } = {}) {
  if (!state.user || !canGenerate()) {
    state.tasks = [];
    state.tasksTotal = 0;
    state.tasksAllTotal = 0;
    state.tasksOffset = 0;
    state.tasksLoadingMore = false;
    state.tasksHasActive = false;
    state.tasksExhausted = false;
    state.studioImageTasks = [];
    syncTasksViews();
    return;
  }
  if (append && state.tasksLoadingMore) return;
  if (poll && state.tasksLoadingMore) {
    scheduleTasksPoll(authEpoch.current());
    return;
  }
  const token = tasksEpoch.next();
  const aToken = authEpoch.current();
  const filterKey = state.taskFilter || "image";
  const pageLimit = cardPageSize(append ? state.tasks.length : 0);
  const nextOffset = append ? Math.max(state.tasks.length, state.tasksOffset) : 0;
  if (append) {
    state.tasksLoadingMore = true;
    syncTasksViews();
  } else if (reset) {
    state.tasksLoadingMore = false;
  }
  const q = new URLSearchParams();
  q.set("filter", filterKey);
  q.set("limit", String(pageLimit));
  q.set("offset", String(nextOffset));
  try {
    const data = await api(`/api/v1/prompts/tasks?${q.toString()}`);
    if (!tasksEpoch.isCurrent(token) || !authEpoch.isCurrent(aToken) || !state.user) return;
    const prevActiveIds = new Set(
      [...state.tasks, ...state.studioImageTasks]
        .filter((j) => j.mode === "image" && ACTIVE_TASK_STATUSES.has(j.status))
        .map((j) => j.id)
    );
    const incoming = Array.isArray(data.items) ? data.items : [];
    const serverPaged = typeof data.total === "number";
    if (!serverPaged) {
      state.tasks = incoming;
      const filteredNow = incoming.filter((j) => matchesTaskFilter(j, filterKey));
      state.tasksTotal = filteredNow.length;
      state.tasksAllTotal = incoming.length;
      state.tasksOffset = incoming.length;
      state.tasksExhausted = true;
      state.tasksLoadingMore = false;
      state.tasksHasActive = incoming.some((j) => ACTIVE_TASK_STATUSES.has(j.status));
      state.studioImageTasks = incoming.filter((j) => j.mode === "image").slice(0, STUDIO_RECENT_IMAGE_TASKS_LIMIT);
    } else if (append) {
      const seen = new Set(state.tasks.map((x) => x.id));
      const added = incoming.filter((x) => !seen.has(x.id));
      state.tasks = [...state.tasks, ...added];
      state.tasksTotal = Number(data.total ?? state.tasks.length);
      state.tasksAllTotal = Number(data.allTotal ?? state.tasksTotal);
      state.tasksOffset = nextOffset + incoming.length;
      state.tasksExhausted = incoming.length < pageLimit || state.tasks.length >= state.tasksTotal;
      state.tasksLoadingMore = false;
      state.tasksHasActive = Boolean(data.hasActive) || state.tasks.some((j) => ACTIVE_TASK_STATUSES.has(j.status));
    } else {
      let merged = incoming;
      if (!reset && state.tasks.length > pageLimit && incoming.length >= pageLimit && incoming.length < Number(data.total ?? incoming.length)) {
        const incomingIds = new Set(incoming.map((x) => x.id));
        const prevIds = new Set(state.tasks.map((x) => x.id));
        const hasOverlap = incoming.some((x) => prevIds.has(x.id));
        if (hasOverlap) {
          const cutoff = incoming[incoming.length - 1];
          let tail = state.tasks.filter(
            (x) => !incomingIds.has(x.id) && isTaskOlderThan(x, cutoff) && matchesTaskFilter(x, filterKey)
          );
          const activeTail = tail.filter((x) => ACTIVE_TASK_STATUSES.has(x.status)).slice(0, 20);
          if (activeTail.length > 0) {
            const refreshedList = await Promise.allSettled(
              activeTail.map((t) => api(`/api/v1/prompts/tasks/${encodeURIComponent(t.id)}`))
            );
            if (!tasksEpoch.isCurrent(token) || !authEpoch.isCurrent(aToken) || !state.user) return;
            const refreshedMap = new Map();
            const missingIds = new Set();
            activeTail.forEach((t, i) => {
              const r = refreshedList[i];
              if (r.status === "fulfilled" && r.value?.id) refreshedMap.set(t.id, r.value);
              else if (r.status === "rejected" && r.reason?.status === 404) missingIds.add(t.id);
            });
            tail = tail
              .filter((x) => !missingIds.has(x.id))
              .map((x) => refreshedMap.get(x.id) || x)
              .filter((x) => matchesTaskFilter(x, filterKey));
          }
          merged = [...incoming, ...tail];
        }
      }
      state.tasks = merged;
      state.tasksTotal = Number(data.total ?? merged.length);
      state.tasksAllTotal = Number(data.allTotal ?? state.tasksTotal);
      state.tasksOffset = merged.length;
      state.tasksExhausted = merged.length >= state.tasksTotal || incoming.length < pageLimit;
      state.tasksLoadingMore = false;
      state.tasksHasActive = Boolean(data.hasActive) || state.tasks.some((j) => ACTIVE_TASK_STATUSES.has(j.status));
      if (filterKey === "image") {
        state.studioImageTasks = merged.slice(0, STUDIO_RECENT_IMAGE_TASKS_LIMIT);
      }
    }
    const newlyFinishedImage = state.tasks.some(
      (j) => j.mode === "image" && j.status === "succeeded" && prevActiveIds.has(j.id)
    );
    syncTasksViews();
    if (newlyFinishedImage && state.studioConfig?.yirConfigured) {
      loadYirBalance({ forceRefresh: true });
    }
    if (state.tasksHasActive) {
      scheduleTasksPoll(aToken);
    }
  } catch (err) {
    if (!tasksEpoch.isCurrent(token) || !authEpoch.isCurrent(aToken)) return;
    state.tasksLoadingMore = false;
    syncTasksViews();
    showToast(err.message, true);
  }
}

async function retryFailedTask(job) {
  if (!job) return;
  if (job.mode === "image") {
    return retryFailedImageTask(job);
  }
  return retryFailedAgentTask(job);
}

async function retryFailedAgentTask(job) {
  if (!state.user) {
    openAuthModal();
    return;
  }
  if (!canGenerate()) {
    showToast(i18n.t("studio.memberCopyOnlyHint"), true);
    return;
  }
  if (!job || state.retryingTaskIds.has(job.id)) return;
  const promptText = String(job.params?.prompt || "").trim();
  const goalText = String(job.params?.goal || "").trim();
  if (!promptText && !goalText) return;
  const mode = String(job.mode || "agent_goal_generate");
  const count = mode === "agent_goal_generate" ? Math.max(1, Math.min(10, Number(job.params?.count || 4))) : 1;

  const authCtx = captureAuthContext();
  state.retryingTaskIds.add(job.id);
  syncTasksViews();
  if (els.modalTask?.open && state.activeTaskId === job.id) syncTaskModal();
  try {
    const res = await api(`/api/v1/prompts/tasks/${encodeURIComponent(job.id)}/retry`, {
      method: "POST",
      body: {},
    });
    if (!authCtx.isStillCurrent()) return;
    if (res?.trialQuota) applyTrialQuotaPatch(res.trialQuota);
    if (res?.job) {
      upsertLocalTask(res.job);
    }
    showToast(i18n.t("tasks.retriedAgentToast"));
    await Promise.all([loadSession(), loadTasks()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.retryingTaskIds.delete(job.id);
    syncTasksViews();
    if (els.modalTask?.open && state.activeTaskId === job.id) syncTaskModal();
  }
}

async function retryFailedImageTask(job) {
  if (!state.user) {
    openAuthModal();
    return;
  }
  if (!canGenerate()) {
    showToast(i18n.t("studio.memberCopyOnlyHint"), true);
    return;
  }
  if (!job || state.retryingTaskIds.has(job.id)) return;
  const promptText = String(job.params?.prompt || "").trim();
  if (!promptText) return;

  const authCtx = captureAuthContext();
  state.retryingTaskIds.add(job.id);
  syncTasksViews();
  if (els.modalTask?.open && state.activeTaskId === job.id) syncTaskModal();
  try {
    const res = await api(`/api/v1/prompts/tasks/${encodeURIComponent(job.id)}/retry`, {
      method: "POST",
      body: {},
    });
    if (!authCtx.isStillCurrent()) return;
    if (res?.trialQuota) applyTrialQuotaPatch(res.trialQuota);
    if (res?.job) {
      upsertLocalTask(res.job);
    }
    showToast(i18n.t("tasks.retriedToast"));
    await Promise.all([
      loadSession(),
      loadTasks(),
      state.taskFilter !== "image" ? loadStudioImageTasks() : Promise.resolve(),
    ]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.retryingTaskIds.delete(job.id);
    syncTasksViews();
    if (els.modalTask?.open && state.activeTaskId === job.id) syncTaskModal();
  }
}

async function deleteTask(jobId) {
  if (!state.user || state.deletingTaskIds.has(jobId)) return;
  const authCtx = captureAuthContext();
  state.deletingTaskIds.add(jobId);
  syncTasksViews();
  try {
    await api(`/api/v1/prompts/tasks/${encodeURIComponent(jobId)}`, { method: "DELETE" });
    if (!authCtx.isStillCurrent()) return;
    removeLocalTask(jobId);
    if (state.activeTaskId === jobId) {
      state.activeTaskId = null;
      if (els.modalTask?.open) els.modalTask.close();
    }
    syncTasksViews();
    showToast(i18n.t("tasks.deletedToast"));
    await Promise.all([
      loadTasks(),
      state.taskFilter !== "image" ? loadStudioImageTasks() : Promise.resolve(),
    ]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.deletingTaskIds.delete(jobId);
    syncTasksViews();
  }
}

async function cancelTask(jobId) {
  const authCtx = captureAuthContext();
  try {
    const updated = await api(`/api/v1/prompts/tasks/${encodeURIComponent(jobId)}/cancel`, { method: "POST" });
    if (!authCtx.isStillCurrent()) return;
    if (updated?.id) upsertLocalTask(updated);
    showToast(i18n.t("tasks.cancelledToast"));
    await Promise.all([
      loadTasks(),
      loadSession(),
      state.taskFilter !== "image" ? loadStudioImageTasks() : Promise.resolve(),
    ]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

// ---------- AUTH & PROFILE ----------

function resetUserSessionState({
  nextUser = null,
  nextCsrf = "",
  nextCapabilities = null,
  closeAuthModal = true,
  reloadData = true,
} = {}) {
  cancelPollingAndInvalidateEpochs();
  state.user = nextUser;
  state.csrf = nextCsrf || "";
  if (nextCapabilities) {
    state.capabilities = { ...state.capabilities, ...nextCapabilities };
  } else if (isDesktopMode()) {
    const authedNow = Boolean(nextUser);
    state.capabilities = {
      canManage: authedNow,
      canGenerate: authedNow,
      canManageInvites: false,
    };
  } else if (!isLocalMode()) {
    const adminNow = Boolean(nextUser && (nextUser.role === "admin" || nextUser.role === "super_admin"));
    state.capabilities = {
      canManage: adminNow,
      canGenerate: adminNow,
      canManageInvites: false,
    };
  }
  state.tasks = [];
  state.tasksTotal = 0;
  state.tasksAllTotal = 0;
  state.tasksOffset = 0;
  state.tasksLoadingMore = false;
  state.tasksHasActive = false;
  state.tasksExhausted = false;
  state.studioImageTasks = [];
  state.pendingEntries = [];
  state.adminGuestPublic.items = [];
  state.adminGuestPublic.total = 0;
  state.adminGuestPublic.selectedIds.clear();
  state.adminLocalEntries.items = [];
  state.adminLocalEntries.total = 0;
  state.adminLocalEntries.loadingMore = false;
  state.adminConfigHealth = null;
  state.adminUsers = [];
  state.activeDetailEntry = null;
  state.detailLayoutEntryId = null;
  state.detailSelectedLayoutId = "";
  state.detailOriginalEmotionId = "";
  state.detailSelectedEmotionId = "";
  state.detailOriginalLayoutId = "";
  state.taskModalLayoutJobId = null;
  state.taskModalSelectedLayoutId = "";
  state.taskModalOriginalEmotionId = "";
  state.taskModalSelectedEmotionId = "";
  state.taskModalOriginalLayoutId = "";
  state.entrySubmitFromTask = false;
  state.entrySubmitAttachedImage = null;
  state.entrySubmitMetaExtra = null;
  state.entrySubmitting = false;
  state.lastVerifyEmail = "";
  state.catalog.favorites = false;
  state.catalog.mine = false;
  state.catalog.items = [];
  state.catalog.total = 0;
  state.studio.pendingImageDraft = null;
  state.studio.pendingAgentDrafts = {};
  state.studio.agentSubmitting = false;
  state.studio.aiDrafting = false;
  state.studio.aiPolishing = false;
  state.retryingTaskIds.clear();
  state.deletingTaskIds.clear();
  if (els.btnFilterFav) els.btnFilterFav.className = "btn btn-ghost btn-sm";
  els.entryModalTitle.textContent = "";
  els.entryDetailImages.replaceChildren();
  els.entryDetailBadges.replaceChildren();
  els.entryDetailBody.textContent = "";
  els.entryTitle.value = "";
  els.entryBody.value = "";
  els.entryTheme.value = "";
  els.entryImageFile.value = "";
  els.profileSummary.textContent = "";
  els.profileNickname.value = "";
  if (els.adminUsersList) els.adminUsersList.replaceChildren();
  if (els.adminHealthSummary) els.adminHealthSummary.replaceChildren();
  if (els.adminHealthList) els.adminHealthList.replaceChildren();
  if (els.modalEntry.open) els.modalEntry.close();
  if (els.modalTask?.open) els.modalTask.close();
  if (els.modalRecipeEdit?.open) els.modalRecipeEdit.close();
  if (els.modalRecipePreview?.open) els.modalRecipePreview.close();
  imageViewer.close();
  if (state.recipePreviewPollTimer) {
    clearTimeout(state.recipePreviewPollTimer);
    state.recipePreviewPollTimer = null;
  }
  state.adminRecipes = [];
  state.adminRecipeDraft = null;
  state.adminRecipeDraftEngine = "";
  state.adminRecipeDraftDup = false;
  state.adminRecipeDraftSimilar = [];
  state.adminRecipeDraftVisionVerified = false;
  state.adminRecipeDraftSuitability = null;
  state.adminRecipeSourceType = "ai_distilled";
  state.adminRecipeSourceRef = "";
  state.adminRecipeSourceImageId = "";
  state.adminRecipeSourceThumbUrl = "";
  state.adminRecipesCounts = { pending: 0, published: 0, rejected: 0, archived: 0, all: 0 };
  state.activeTaskId = null;
  if (closeAuthModal && els.modalAuth.open) els.modalAuth.close();
  if (state.activeTab === "admin" && !isAdmin()) switchTab("catalog");
  if (state.activeTab === "tasks" && !canGenerate()) switchTab("catalog");
  syncHeaderAccount();
  applyShellMode();
  syncCatalogGrid();
  syncTasksViews();
  syncAdminViews();
  syncAestheticWorkbench();
  syncStudioQuoteAndAgentButtons();
  if (reloadData && (!isDesktopMode() || Boolean(state.user))) {
    loadCatalog();
    if (state.user && canGenerate()) loadTasks();
    if (state.activeTab === "admin" && isAdmin()) loadAdminData();
  }
}

async function loadSession({ verify = false } = {}) {
  const rToken = sessionRefreshEpoch.next();
  const aToken = authEpoch.current();
  try {
    const data = await api(verify ? "/api/v1/account/session?verify=1" : "/api/v1/account/session");
    if (!sessionRefreshEpoch.isCurrent(rToken) || !authEpoch.isCurrent(aToken)) return;
    if (data.mode === "online" || data.mode === "local" || data.mode === "desktop") {
      state.appMode = data.mode;
    }
    if (data.desktopAuth !== undefined) {
      state.desktopAuth = data.desktopAuth;
    }
    if (data.capabilities && typeof data.capabilities === "object") {
      state.capabilities = { ...state.capabilities, ...data.capabilities };
    }
    if (
      data.siteName ||
      data.supportEmail !== undefined ||
      data.icpRecord !== undefined ||
      data.officialSiteUrl !== undefined
    ) {
      state.siteMeta = {
        siteName: data.siteName || state.siteMeta.siteName,
        supportEmail: data.supportEmail ?? state.siteMeta.supportEmail,
        icpRecord: data.icpRecord ?? state.siteMeta.icpRecord,
        officialSiteUrl: data.officialSiteUrl ?? state.siteMeta.officialSiteUrl,
      };
    }
    const prevUserId = state.user?.id || null;
    const nextUser = data.user || null;
    const nextUserId = nextUser?.id || null;
    if (prevUserId && prevUserId !== nextUserId) {
      const authShowingProfile = els.modalAuth.open && !els.authProfileView.hidden;
      resetUserSessionState({
        nextUser,
        nextCsrf: data.csrf || "",
        nextCapabilities: data.capabilities || null,
        closeAuthModal: authShowingProfile,
        reloadData: !isDesktopMode() || Boolean(nextUser),
      });
      return;
    }
    state.user = nextUser;
    state.csrf = data.csrf || "";
    syncHeaderAccount();
    applyShellMode();
    syncAestheticWorkbench();
    syncStudioQuoteAndAgentButtons();
  } catch {
    // ignore
  }
}

async function loadRules() {
  if (state.rules) return;
  try {
    state.rules = await api("/api/v1/account/registration-rules");
    syncRulesModal();
  } catch {
    // ignore
  }
}

function syncRulesModal() {
  if (!state.rules || !els.rulesModalSections) return;
  const loc = i18n.getLocale();
  const pickLoc = (obj) => (typeof obj === "string" ? obj : obj?.[loc] || obj?.en || obj?.zh || "");
  els.rulesModalTitle.textContent = pickLoc(state.rules.title) || i18n.t("auth.rulesLink");
  els.rulesModalVersion.textContent = state.rules.version ? `v${state.rules.version}` : "";

  const sections = Array.isArray(state.rules.sections) ? state.rules.sections : [];
  const applyRuleCard = (card, s) => {
    card.className = s.important ? "rules-section-card is-important" : "rules-section-card";
    const h4 = card.querySelector("h4");
    const tag = card.querySelector(".badge");
    h4.textContent = pickLoc(s.title || s.heading);
    tag.hidden = !s.important;
    tag.textContent = i18n.t("auth.rulesImportant");
    card.querySelector(".rules-summary-p").textContent = pickLoc(s.summary || s.body);
    const detText = pickLoc(s.details);
    const detEl = card.querySelector(".rules-details-p");
    detEl.textContent = detText;
    detEl.hidden = !detText;
  };
  reconcileKeyedChildren(els.rulesModalSections, sections, {
    getKey: (s, i) => s.key || `sec-${i}`,
    createNode: (s) => {
      const card = document.createElement("article");
      const head = document.createElement("div");
      head.className = "rules-section-head";
      const h4 = document.createElement("h4");
      const tag = document.createElement("span");
      tag.className = "badge";
      head.append(h4, tag);
      const sum = document.createElement("p");
      sum.className = "rules-summary-p";
      const det = document.createElement("p");
      det.className = "rules-details-p";
      card.append(head, sum, det);
      applyRuleCard(card, s);
      return card;
    },
    updateNode: applyRuleCard,
  });
}

async function openRulesModal({ showAgreeButton = true } = {}) {
  await loadRules();
  syncRulesModal();
  if (els.btnRulesAgree) els.btnRulesAgree.hidden = !showAgreeButton;
  if (!els.modalRules.open) els.modalRules.showModal();
  const bodyScroll = els.modalRules.querySelector(".modal-body");
  if (bodyScroll) bodyScroll.scrollTop = 0;
}

function syncOtpCooldownUi() {
  if (!els.btnResendOtp) return;
  const remain = Math.max(0, Math.ceil((state.otpCooldownUntil - Date.now()) / 1000));
  if (remain > 0) {
    els.btnResendOtp.disabled = true;
    els.btnResendOtp.textContent = i18n.t("auth.resendOtpWait", { sec: remain });
  } else {
    els.btnResendOtp.disabled = false;
    els.btnResendOtp.textContent = i18n.t("auth.resendOtpBtn");
    if (state.otpTimerId) {
      clearInterval(state.otpTimerId);
      state.otpTimerId = null;
    }
  }
}

function startOtpCooldown(seconds = 60) {
  state.otpCooldownUntil = Date.now() + Math.max(1, Number(seconds || 60)) * 1000;
  if (state.otpTimerId) clearInterval(state.otpTimerId);
  syncOtpCooldownUi();
  state.otpTimerId = setInterval(syncOtpCooldownUi, 1000);
}

function getOtpCodeValue() {
  return (els.otpDigitBoxes || []).map((b) => String(b.value || "").replace(/\D+/g, "").slice(0, 1)).join("");
}

function setOtpDigitValues(rawStr) {
  const digits = String(rawStr || "").replace(/\D+/g, "").slice(0, 6);
  const boxes = els.otpDigitBoxes || [];
  boxes.forEach((box, idx) => {
    const ch = digits[idx] || "";
    box.value = ch;
    box.classList.toggle("is-filled", Boolean(ch));
  });
  syncOtpButtons();
}

function isValidEmailFormat(raw) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw || "").trim());
}

function syncOtpButtons() {
  if (els.btnSendOtp) {
    const ready = isValidEmailFormat(els.otpEmail?.value) && !state.otpSending;
    els.btnSendOtp.disabled = !ready;
    els.btnSendOtp.textContent = i18n.t(state.otpSending ? "auth.sendingOtpBtn" : "auth.continueEmailBtn");
  }
  if (els.btnVerifyOtp) {
    const ready = getOtpCodeValue().length === 6 && !state.otpVerifying;
    els.btnVerifyOtp.disabled = !ready;
    els.btnVerifyOtp.textContent = i18n.t(state.otpVerifying ? "auth.verifyingOtpBtn" : "auth.continueVerifyBtn");
  }
}

function setOtpStep(step) {
  const showCode = step === "code";
  state.otpStep = showCode ? "code" : "email";
  if (els.authStepEntry) els.authStepEntry.hidden = showCode;
  if (els.authStepOtp) els.authStepOtp.hidden = !showCode;
  if (els.btnOtpBack) els.btnOtpBack.hidden = !showCode;
  if (els.authTopSpacer) els.authTopSpacer.hidden = showCode;
  if (showCode && els.otpSentHint) {
    els.otpSentHint.textContent = i18n.t("auth.otpSentTo", { email: state.otpEmail || els.otpEmail?.value?.trim() || "" });
  }
  syncOtpButtons();
}

function renderProfileSummary() {
  if (!state.user || !els.profileSummary) return;
  const rows = [
    { k: "user", label: i18n.t("profile.username"), val: state.user.username },
    { k: "email", label: i18n.t("profile.email"), val: state.user.email },
    { k: "role", label: i18n.t("profile.role"), val: String(state.user.role || "user").toUpperCase() },
    {
      k: "verified",
      label: i18n.t("profile.verified"),
      val: state.user.emailVerified ? i18n.t("profile.verifiedYes") : i18n.t("profile.verifiedNo"),
    },
  ];
  if (state.user.role === "trial" && state.user.trialQuota) {
    const tq = state.user.trialQuota;
    const isZh = i18n.getLocale().startsWith("zh");
    const hrs = tq.expiresAt > Date.now() ? Math.max(1, Math.ceil((tq.expiresAt - Date.now()) / 3600000)) : 0;
    rows.push({
      k: "trial_time",
      label: isZh ? "试用剩余" : "Trial Left",
      val: hrs > 0 ? (isZh ? `${hrs} 小时` : `${hrs}h`) : isZh ? "已到期" : "Expired",
    });
    rows.push({
      k: "trial_quota",
      label: isZh ? "免费额度" : "Free Quota",
      val: isZh
        ? `生图 ${tq.imagesRemaining}/${tq.imageLimit} · AI ${tq.aiRemaining}/${tq.aiLimit}`
        : `Img ${tq.imagesRemaining}/${tq.imageLimit} · AI ${tq.aiRemaining}/${tq.aiLimit}`,
    });
  }
  els.profileSummary.className = "profile-summary-grid";
  reconcileKeyedChildren(els.profileSummary, rows, {
    getKey: (r) => r.k,
    createNode: (r) => {
      const box = document.createElement("div");
      box.className = "profile-kv";
      const s = document.createElement("span");
      const v = document.createElement("strong");
      box.append(s, v);
      s.textContent = r.label;
      v.textContent = r.val;
      return box;
    },
    updateNode: (box, r) => {
      box.children[0].textContent = r.label;
      box.children[1].textContent = r.val;
    },
  });
}

function openAuthModal() {
  if (isLocalMode()) return;
  loadRules();
  if (state.user) {
    if (els.authProfileHead) els.authProfileHead.hidden = false;
    els.authModalTitle.textContent = i18n.t("auth.titleProfile");
    els.authGuestViews.hidden = true;
    els.authProfileView.hidden = false;
    els.profileNickname.value = state.user.nickname || "";
    renderProfileSummary();
  } else {
    if (els.authProfileHead) els.authProfileHead.hidden = true;
    els.authModalTitle.textContent = i18n.t("auth.titleGuest");
    els.authGuestViews.hidden = false;
    els.authProfileView.hidden = true;
    setOtpStep(state.otpEmail ? "code" : "email");
  }
  if (!els.modalAuth.open) {
    els.modalAuth.showModal();
    if (!state.user) trackAnalyticsEvent("login_open");
  }
  if (!state.user) {
    if (state.otpStep === "code") {
      const firstEmpty = (els.otpDigitBoxes || []).find((b) => !b.value) || els.otpDigitBoxes?.[0];
      firstEmpty?.focus();
    } else {
      els.otpEmail?.focus();
    }
  }
}

function formatShortDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(i18n.getLocale() === "zh" ? "zh-CN" : "en-US", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    return "";
  }
}

let introDemoMediaBound = false;
let introActiveChapterIdx = 0;

function syncIntroChapterByTime(sec) {
  const btns = els.introChapterBtns || [];
  if (!btns.length) return;
  let idx = 0;
  for (let i = 0; i < btns.length; i += 1) {
    if (sec + 0.25 >= Number(btns[i].dataset.introSeek || 0)) idx = i;
  }
  if (idx === introActiveChapterIdx) return;
  introActiveChapterIdx = idx;
  btns.forEach((btn, i) => {
    if (i === idx) btn.setAttribute("aria-current", "true");
    else btn.removeAttribute("aria-current");
  });
}

function syncIntroPlayOverlay() {
  const video = els.introDemoVideo;
  const overlay = els.introPlayOverlay;
  if (!video || !overlay) return;
  const show = video.paused && (video.currentTime < 0.2 || video.ended);
  overlay.classList.toggle("hidden", !show);
}

function seekIntroDemoTo(sec) {
  const video = els.introDemoVideo;
  if (!video || isLocalMode()) return;
  syncOnlineIntro();
  const target = Math.max(0, Number(sec) || 0);
  const run = () => {
    video.currentTime = target;
    video.play().catch(() => {});
  };
  if (video.readyState >= 1) run();
  else {
    video.addEventListener("loadedmetadata", run, { once: true });
    video.load();
  }
  syncIntroChapterByTime(target);
}

function syncOnlineIntro() {
  const online = !isLocalMode();
  const video = els.introDemoVideo;
  if (video && online && !introDemoMediaBound) {
    video.poster = "/assets/online/jingji-demo-poster.webp";
    video.src = "/assets/online/jingji-demo.mp4";
    introDemoMediaBound = true;
  }
}

function openInfoModal(docKey) {
  if (!els.modalInfo || !els.infoModalTitle || !els.infoModalBody) return;
  const isZh = i18n.getLocale().startsWith("zh");
  const supportEmail = state.siteMeta?.supportEmail || "support@example.cn";
  const icp = state.siteMeta?.icpRecord ? `（备案号：${state.siteMeta.icpRecord}）` : "";
  const docs = {
    guide: {
      titleZh: "使用指南",
      titleEn: "User Guide",
      sectionsZh: [
        ["1. 公开精选与邮箱登录", "已上架角色设定长期免登录免费开放，每期更新内容同步免费上架，支持看高清大图、点赞与一键复制提示词。怪物/场景/道具全库与提示词工作台面向登录成员开放：使用 6 位邮箱验证码登录，首次验证后自动建号（正式会员最多同时保持 2 台设备在线，试用账号限 1 台）。"],
        ["2. 设定库查阅与收藏", "在「提示词库」中按分类、题材、性别、年龄段、画风与体型快速筛选原创角色与怪物设定，支持一键点赞、收藏、切换多视图排版与一键导入工作台。"],
        ["3. 提示词工作台自由拼词", "登录用户可在「提示词工作台」自由搭配大师美学配方、审美风味、7 槽位外观与 12 种角色 / 4 种怪物多视图，一键复制成品提示词到 GPT Image、Nano Banana、即梦、可灵等工具使用。"],
      ],
      sectionsEn: [
        ["1. Free Showcase & Email Sign-In", "All published character presets and every new release are free to browse, like, and copy without signing in. The full 4-subject library and Prompt Studio are open to signed-in members: sign in with a 6-digit email code (up to 2 concurrent devices for permanent members, 1 for trial)."],
        ["2. Browse, Like & Favorite", "Filter original character, monster, scene, prop, short-film style, and voice prompts by theme, style, and layout. Like, favorite, preview multiview templates, and send prompts to the Studio."],
        ["3. Prompt Studio Composition", "Compose prompts using Master Style Recipes, Aesthetic Flavors, 7 slots, and 16 multiview layouts, then copy directly into GPT Image, Nano Banana, Jimeng, or your preferred generator."],
      ],
    },
    safety: {
      titleZh: "安全与合规说明",
      titleEn: "Safety & Compliance",
      sectionsZh: [
        ["公开展示与站内无交易说明", `本站${icp}长期免登录免费开放已上架角色设定并同步每期更新内容，完整四主体词库与提示词工作台向登录成员开放；站内不设任何在线充值、交易结算、会员订阅或虚拟货币。`],
        ["严格原创与内容安全", "本站仅收录原创全年龄合规（SFW）的视觉设定与提示词，严禁色情低俗、暴力血腥、未成年人不当内容、侵权仿冒及违法违规信息。"],
        ["无公开社区发帖风险", "本站不开放公开留言区、评论区或普通用户投稿发帖，所有展示条目均由站点管理员审核上架，确保内容可控合规。"],
      ],
      sectionsEn: [
        ["Public Showcase & No On-Site Checkout", "This site freely shares published character presets plus ongoing updates without login, while the full 4-subject catalog and studio are open to signed-in members. No on-site checkout, top-ups, subscriptions, or virtual currency are offered."],
        ["Original & Strictly SFW", "All curated entries are original and strictly SFW. Explicit, violent, unlawful, or infringing content is prohibited."],
        ["Curated Read-Only Catalog", "No public comments, forums, or user posting are enabled. Every published entry is curated by the site administrator."],
      ],
    },
    faq: {
      titleZh: "常见问题",
      titleEn: "Frequently Asked Questions",
      sectionsZh: [
        ["不登录可以看什么？站内有充值或付费入口吗？", "本站不设任何在线充值、积分扣费或站内交易入口。未登录游客可直接免费查阅已上架角色设定，且每期更新的新内容都会同步免费上架，支持看高清大图、点赞与一键复制提示词；怪物/场景/道具全库与 AI 工作台面向登录成员开放。"],
        ["如何在新设备上登录？", "在新设备上使用相同邮箱，输入邮箱验证码即可登录（最多同时保持 2 台设备在线，超出自动顶掉最早设备）。"],
        ["如何使用工作台生成的提示词？", "在「提示词工作台」选好大师美学配方、多视图版式与外观槽位后，点击生成候选卡片即可一键复制完整中文提示词，直接粘贴到你常用的生图工具中出图。"],
      ],
      sectionsEn: [
        ["What can guests browse? Are there on-site charges?", "This site has no on-site checkout, top-ups, or billing. Guests can freely browse published character presets and every new update without signing in (view HD sheets, like, and copy prompts). The full 4-subject library and AI studio are open to signed-in members."],
        ["How do I sign in on a new device?", "Use the same email address and sign in with a 6-digit email verification code (up to 2 concurrent devices)."],
        ["How do I use prompts composed in the Studio?", "Choose a Master Style Recipe, multiview layout, and slot options in the Studio, generate candidate cards, and copy the full prompt into your preferred image generator."],
      ],
    },
    "free-terms": {
      titleZh: "使用声明与服务条款",
      titleEn: "Usage Declaration & Terms",
      sectionsZh: [
        ["服务范围与站内无交易声明", "镜集提示词设定库长期免登录免费开放已上架角色设定，并同步免费上架每期更新内容；完整四主体词库与提示词工作台面向登录成员开放。本站不提供任何站内在线充值、交易结算、订阅扣费或按次收费功能。"],
        ["账号与设备规范", "请使用本人邮箱登录，禁止转售、公开传播、批量爬取或通过自动化脚本高频抓取站点数据。同一邮箱最多同时保持 2 台登录设备。"],
        ["内容授权范围", "站内提示词与工作台组合方案可供个人学习、灵感参考与正常创作使用，请勿将本库素材打包二次倒卖或用于违法违规用途。"],
      ],
      sectionsEn: [
        ["Service Scope & No On-Site Billing", "JingJi Prompt Studio freely provides published character prompts and every new update without login, while the full 4-subject library and studio are open to signed-in members. No on-site top-ups, checkout, or subscriptions exist on this site."],
        ["Account & Fair Use", "Use your own email address to sign in. Automated scraping, reselling access, or abusive traffic is prohibited (max 2 concurrent devices per email)."],
        ["Permitted Use", "Curated prompts and studio compositions may be used for creative reference and lawful workflows. Repackaging the catalog for resale is prohibited."],
      ],
    },
    privacy: {
      titleZh: "隐私保护政策",
      titleEn: "Privacy Policy",
      sectionsZh: isDesktopMode()
        ? [
            ["最小必要信息收集", "桌面客户端仅收集您主动输入的官网邮箱地址，用于官网登录验证码校验与同时在线设备数控制（最多 2 台设备），不收集手机号、实名身份证件或任何银行卡支付信息。"],
            ["本地私库 100% 存本机", "您在桌面客户端内创建的私有设定词条、参考图、生成记录、自定义大师配方、配件词库与个人 API Key 均 100% 保存在本机 data/ 目录内，绝不上传至服务器。"],
            ["账号注销与联系", `如需注销您的官网邮箱账号并删除邮箱与会话记录，请联系 ${supportEmail}，管理员核实后将彻底清除。`],
          ]
        : [
            ["最小必要信息收集", "本站仅收集您主动输入的邮箱地址、可选昵称，以及点赞/收藏记录与会话登录态（HttpOnly Cookie），不收集手机号、实名身份证件或任何银行卡支付信息。"],
            ["数据安全与不对外共享", "您的邮箱仅用于发送登录验证码与维持登录状态，不会出售、出租或共享给无关第三方。"],
            ["账号注销与联系", `如需删除您的邮箱记录与点赞收藏数据，请联系 ${supportEmail}，管理员核实后将彻底清除。`],
          ],
      sectionsEn: isDesktopMode()
        ? [
            ["Minimal Data Collection", "The desktop client only sends your email to the official server for login OTP verification and concurrent device checks (max 2 devices). No phone numbers, IDs, or payment details are collected."],
            ["100% Local Private Data", "All private prompts, uploaded images, generation history, custom recipes/traits, and personal API keys are stored strictly on your local disk under data/ and are never uploaded to our server."],
            ["Account Deletion", `To delete your official email account and login records, contact ${supportEmail}.`],
          ]
        : [
            ["Minimal Data Collection", "This site stores only your email address, optional nickname, likes/favorites, and HttpOnly session cookies. No payment cards, phone numbers, or government IDs are collected."],
            ["Security & No Third-Party Sharing", "Your email is used strictly for login verification codes and account access, and is never sold or shared with unrelated third parties."],
            ["Data Deletion", `To request removal of your email record and saved favorites, contact ${supportEmail}.`],
          ],
    },
    aup: {
      titleZh: "内容使用规范",
      titleEn: "Acceptable Use & SFW Policy",
      sectionsZh: [
        ["全年龄安全标准", "使用本站提示词工作台组合或导出提示词时，须遵守所在地法律法规与全年龄安全合规要求，不得生成或传播违法、色情、暴力、仇恨或侵害他人肖像/知识产权的内容。"],
        ["违规处理", "如发现账号存在恶意抓取、传播违规信息或滥用接口等行为，管理员有权停用对应账号并作废关联会话。"],
      ],
      sectionsEn: [
        ["SFW & Lawful Use", "Users must follow applicable laws and SFW standards when composing or exporting prompts. Do not create unlawful, explicit, violent, hateful, or infringing material."],
        ["Enforcement", "Accounts engaged in scraping or abuse may be disabled by the administrator."],
      ],
    },
  };
  const doc = docs[docKey] || docs["free-terms"];
  els.infoModalTitle.textContent = isZh ? doc.titleZh : doc.titleEn;
  const secs = isZh ? doc.sectionsZh : doc.sectionsEn;
  els.infoModalBody.replaceChildren();
  for (const [heading, body] of secs) {
    const item = document.createElement("div");
    item.className = "rules-section-item";
    const h = document.createElement("h4");
    h.textContent = heading;
    const p = document.createElement("p");
    p.textContent = body;
    item.append(h, p);
    els.infoModalBody.appendChild(item);
  }
  if (!els.modalInfo.open) els.modalInfo.showModal();
}

// ---------- ENTRY MODAL ----------

function syncDetailReactions(entry) {
  if (!entry) return;
  els.btnDetailLike.textContent = `${entry.likedByMe ? "♥" : "♡"} ${entry.likesCount}`;
  els.btnDetailLike.className = entry.likedByMe ? "btn btn-sm btn-secondary" : "btn btn-sm btn-ghost";
  els.btnDetailFav.textContent = `${entry.favoritedByMe ? "★" : "☆"} ${i18n.t("catalog.favorites")}`;
  els.btnDetailFav.className = entry.favoritedByMe ? "btn btn-sm btn-secondary" : "btn btn-sm btn-ghost";
}

function renderDetailPreviewImage(entry, idx) {
  const images = entry.images || [];
  state.detailImageIndex = Math.max(0, Math.min(idx, Math.max(0, images.length - 1)));
  const active = images[state.detailImageIndex];
  const entryStageEl = els.detailMainImg?.closest(".detail-stage");
  if (active) {
    els.detailMainImg.src = active.url || active.thumbUrl;
    els.detailMainImg.alt = entry.title;
    els.detailMainImg.hidden = false;
    els.detailNoImg.hidden = true;
    entryStageEl?.classList.add("has-image");
    if (images.length > 1) {
      els.detailImgCaption.className = "stage-index-pill";
      els.detailImgCaption.textContent = `${state.detailImageIndex + 1} / ${images.length}`;
      els.detailImgCaption.hidden = false;
      if (els.detailStageBar) els.detailStageBar.hidden = false;
    } else {
      els.detailImgCaption.textContent = "";
      els.detailImgCaption.hidden = true;
      if (els.detailStageBar) els.detailStageBar.hidden = true;
    }
  } else {
    els.detailMainImg.hidden = true;
    els.detailNoImg.hidden = false;
    entryStageEl?.classList.remove("has-image");
    els.detailImgCaption.textContent = "";
    els.detailImgCaption.hidden = true;
    if (els.detailStageBar) els.detailStageBar.hidden = true;
  }
  els.entryDetailImages.hidden = images.length <= 1;
  const syncDetailThumb = (btn, im) => {
    const isAct = active && active.id === im.id;
    btn.className = isAct ? "detail-thumb-btn active" : "detail-thumb-btn";
    const img = btn.querySelector("img");
    if (img && img.src !== (im.thumbUrl || im.url)) img.src = im.thumbUrl || im.url;
  };
  reconcileKeyedChildren(els.entryDetailImages, images, {
    getKey: (im) => im.id,
    createNode: (im, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "detail-thumb-btn";
      const img = document.createElement("img");
      img.src = im.thumbUrl || im.url;
      img.alt = entry.title;
      btn.append(img);
      btn.addEventListener("click", () => {
        const latestIdx = (state.activeDetailEntry?.images || []).findIndex((x) => x.id === im.id);
        renderDetailPreviewImage(state.activeDetailEntry || entry, latestIdx >= 0 ? latestIdx : i);
      });
      syncDetailThumb(btn, im);
      return btn;
    },
    updateNode: syncDetailThumb,
  });
}

function getActiveEntryModalPrompt() {
  const entry = state.activeDetailEntry;
  if (!entry) return "";
  return buildDetailPromptForLayout({
    basePrompt: String(entry.body || "").trim(),
    targetLayoutId: state.detailSelectedLayoutId,
    originalLayoutId: state.detailOriginalLayoutId,
    subjectType: state.detailLayoutSubjectType,
    targetEmotionId: state.detailSelectedEmotionId,
    originalEmotionId: state.detailOriginalEmotionId,
  });
}

function syncEntryDetailPromptView() {
  const displayPrompt = getActiveEntryModalPrompt();
  if (els.entryDetailBody.textContent !== displayPrompt) {
    els.entryDetailBody.textContent = displayPrompt;
  }
  if (els.entryDetailCharcount) {
    els.entryDetailCharcount.textContent = displayPrompt ? formatPromptCharCount(displayPrompt) : "";
  }
}

function syncEntryDetailModal() {
  const entry = state.activeDetailEntry;
  if (!entry) return;
  const loc = i18n.getLocale();
  els.entryModalTitle.textContent = entry.title;
  if (els.btnEntryRename) {
    const canRename = state.entryModalMode === "detail" && isAdmin() && !entry.redacted && Boolean(entry.id);
    els.btnEntryRename.hidden = !canRename || Boolean(entryTitleRenamer?.isOpen());
    els.btnEntryRename.title = i18n.t("detail.renameBtn");
  }

  const meta = entry.meta || {};
  const isMonster = entry.category === "monster";
  const badgeItems = [
    {
      k: "cat",
      text: i18n.t(`cat.${entry.category}`),
      cls: isMonster ? "badge entry-cat is-monster" : "badge",
    },
  ];
  if (meta.theme) {
    badgeItems.push({
      k: "theme",
      text: loc === "zh" ? meta.theme : CATALOG_VALUE_EN_MAP[meta.theme] || meta.theme,
      cls: "entry-meta-chip",
    });
  }
  if (meta.bodyType) {
    badgeItems.push({
      k: "bodyType",
      text: loc === "zh" ? meta.bodyType : CATALOG_VALUE_EN_MAP[meta.bodyType] || meta.bodyType,
      cls: "entry-meta-chip",
    });
  }
  if (meta.sizeTier) {
    badgeItems.push({
      k: "sizeTier",
      text: loc === "zh" ? meta.sizeTier : CATALOG_VALUE_EN_MAP[meta.sizeTier] || meta.sizeTier,
      cls: "entry-meta-chip",
    });
  }
  if (meta.gender) {
    badgeItems.push({
      k: "gender",
      text: localizeCandidateGender(meta.gender, loc),
      cls: meta.gender === "女" ? "entry-meta-chip is-female" : meta.gender === "男" ? "entry-meta-chip is-male" : "entry-meta-chip",
    });
  }
  if (typeof meta.age === "number") {
    const ageLabel =
      loc === "zh"
        ? meta.ageEnd
          ? `${meta.age}–${meta.ageEnd}岁`
          : `${meta.age}岁`
        : meta.ageEnd
          ? `${meta.age}–${meta.ageEnd}y`
          : `${meta.age}y`;
    badgeItems.push({ k: "age", text: ageLabel, cls: "entry-meta-chip" });
  } else if (meta.ageBand) {
    badgeItems.push({ k: "ageBand", text: localizeCandidateAge(meta.ageBand, loc), cls: "entry-meta-chip" });
  }
  if (meta.style) {
    badgeItems.push({
      k: "style",
      text: loc === "zh" ? meta.style : CATALOG_VALUE_EN_MAP[meta.style] || meta.style,
      cls: "entry-meta-chip",
    });
  }

  const bodyText = String(entry.body || "").trim();
  const layoutState = resolveDetailLayoutState({
    prompt: bodyText,
    category: entry.category,
    explicitLayoutId: meta.layoutId || "",
  });
  if (layoutState.originalLayoutId) {
    const origLayout = findAnyLayout(layoutState.originalLayoutId);
    if (origLayout) {
      const en = getLayoutEnInfo(origLayout.id);
      const lbl = loc === "zh" ? origLayout.label : en?.label || origLayout.label;
      badgeItems.push({ k: "layout", text: `${origLayout.order} · ${lbl}`, cls: "entry-meta-chip" });
    }
  }
  if (meta.aspectRatio) {
    badgeItems.push({ k: "ar", text: String(meta.aspectRatio), cls: "entry-meta-chip" });
  }
  if (meta.resolution && String(meta.resolution).toUpperCase() !== "1K") {
    badgeItems.push({ k: "res", text: String(meta.resolution).toUpperCase(), cls: "entry-meta-chip" });
  }
  if (meta.modelVersion || meta.model) {
    badgeItems.push({ k: "model", text: meta.modelVersion || meta.model, cls: "entry-meta-chip" });
  }
  reconcileKeyedChildren(els.entryDetailBadges, badgeItems, {
    getKey: (b) => b.k,
    createNode: (b) => {
      const s = document.createElement("span");
      s.className = b.cls;
      s.textContent = b.text;
      return s;
    },
    updateNode: (s, b) => {
      s.className = b.cls;
      s.textContent = b.text;
    },
  });

  if (state.detailLayoutEntryId !== entry.id) {
    state.detailLayoutEntryId = entry.id;
    state.detailOriginalLayoutId = layoutState.originalLayoutId;
    state.detailSelectedLayoutId = layoutState.originalLayoutId;
    state.detailOriginalEmotionId = layoutState.originalEmotionId || "";
    state.detailSelectedEmotionId = layoutState.originalEmotionId || "";
    state.detailLayoutSubjectType = layoutState.subjectType;
  } else {
    state.detailOriginalLayoutId = layoutState.originalLayoutId;
    state.detailOriginalEmotionId = layoutState.originalEmotionId || "";
    state.detailLayoutSubjectType = layoutState.subjectType;
  }

  syncDetailLayoutSelect(els.entryDetailLayoutSelect, {
    ...layoutState,
    selectedLayoutId: state.detailSelectedLayoutId,
  });
  syncDetailEmotionSelect(els.entryDetailEmotionSelect, {
    supportsEmotion: !entry.redacted && layoutState.supportsMultiview && layoutState.subjectType === "character",
    originalEmotionId: state.detailOriginalEmotionId,
    selectedEmotionId: state.detailSelectedEmotionId,
  });
  syncEntryDetailPromptView();

  syncDetailReactions(entry);
  if (els.btnDetailGuestPublic) {
    const canToggleGp = !isLocalMode() && isAdmin() && !entry.redacted && Boolean(entry.id) && entry.moderationStatus === "approved";
    els.btnDetailGuestPublic.hidden = !canToggleGp;
    if (canToggleGp) {
      const isPub = Boolean(entry.guestPublic);
      els.btnDetailGuestPublic.disabled = false;
      els.btnDetailGuestPublic.className = isPub ? "btn btn-sm btn-guest-public-on" : "btn btn-ghost btn-sm";
      els.btnDetailGuestPublic.textContent = i18n.t(isPub ? "detail.guestPublicOn" : "detail.guestPublicOff");
      els.btnDetailGuestPublic.setAttribute("aria-pressed", String(isPub));
    }
  }
  if (els.btnDetailDelete) {
    const canDel = isAdmin() && !entry.redacted && Boolean(entry.id);
    els.btnDetailDelete.hidden = !canDel;
    els.btnDetailDelete.disabled = false;
    els.btnDetailDelete.dataset.armed = "";
    els.btnDetailDelete.className = "btn btn-ghost btn-sm btn-danger-ghost";
    els.btnDetailDelete.textContent = i18n.t("detail.deleteEntry");
  }
  if (els.btnDetailLearn) {
    els.btnDetailLearn.hidden = !(isAdmin() && Boolean(bodyText));
    const learnedCount = isAdmin() ? Number(entry.learnedPartsCount || 0) : 0;
    els.btnDetailLearn.textContent =
      learnedCount > 0
        ? i18n.t("admin.learnExtractAgainBtn", { count: learnedCount })
        : i18n.t("admin.learnExtractBtn");
  }
  if (els.btnDetailDistillRecipe) {
    els.btnDetailDistillRecipe.hidden = !(isAdmin() && Boolean(bodyText));
  }
}

function openEntryDetailModal(entry) {
  if (entry?.redacted) {
    openAuthModal();
    return;
  }
  entryTitleRenamer?.close();
  state.entryModalMode = "detail";
  state.activeDetailEntry = entry;
  state.detailLayoutEntryId = null;
  if (els.modalEntry) els.modalEntry.dataset.mode = "detail";
  if (els.entrySubmitHeadBadge) els.entrySubmitHeadBadge.hidden = true;
  els.entryDetailView.hidden = false;
  els.formEntrySubmit.hidden = true;
  if (els.entryDetailBadges) els.entryDetailBadges.hidden = false;
  if (els.entryDetailFoot) els.entryDetailFoot.hidden = false;
  if (els.entrySubmitFoot) els.entrySubmitFoot.hidden = true;

  syncEntryDetailModal();
  renderDetailPreviewImage(entry, 0);
  if (!els.modalEntry.open) els.modalEntry.showModal();
  const bodyScroll = els.modalEntry.querySelector(".modal-body");
  if (bodyScroll) bodyScroll.scrollTop = 0;
  if (entry?.id) trackAnalyticsEvent("entry_detail", { entryId: entry.id });
}

async function openCatalogEntryById(entryId) {
  const id = String(entryId || "").trim();
  if (!id) return;
  const cached = state.catalog.items.find((x) => x.id === id);
  if (cached) {
    openEntryDetailModal(cached);
    return;
  }
  const authCtx = captureAuthContext();
  try {
    const entry = await api(`/api/v1/prompts/entries/${encodeURIComponent(id)}`);
    if (!authCtx.isStillCurrent()) return;
    if (entry) openEntryDetailModal(entry);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message || (i18n.getLocale().startsWith("zh") ? "原设定卡已不存在" : "Source card no longer exists"), true);
  }
}

function syncEntryCategoryMetaVisibility() {
  const cat = els.entryCategory?.value || "character";
  if (els.entryCharacterMetaRow) {
    els.entryCharacterMetaRow.hidden = cat !== "character";
  }
  if (els.entryMonsterMetaRow) {
    els.entryMonsterMetaRow.hidden = cat !== "monster";
  }
}

let entryLocalPreviewUrl = "";

function revokeEntryLocalPreviewUrl() {
  if (entryLocalPreviewUrl) {
    try {
      URL.revokeObjectURL(entryLocalPreviewUrl);
    } catch {
      // ignore
    }
    entryLocalPreviewUrl = "";
  }
}

function syncEntryBodyCharCount() {
  if (!els.entryBodyCharcount || !els.entryBody) return;
  const text = els.entryBody.value.trim();
  els.entryBodyCharcount.textContent = text ? formatPromptCharCount(text) : "";
}

function formatFileSizeShort(bytes) {
  const n = Number(bytes || 0);
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return n > 0 ? `${n} B` : "";
}

function syncEntryAttachedImagePreview() {
  if (!els.entryAttachedImageWrap) return;
  const img = state.entrySubmitAttachedImage;
  const localFile = els.entryImageFile?.files?.[0] || null;
  revokeEntryLocalPreviewUrl();
  if (localFile) {
    try {
      entryLocalPreviewUrl = URL.createObjectURL(localFile);
    } catch {
      entryLocalPreviewUrl = "";
    }
  }

  const hasTaskImg = Boolean(img?.id);
  const hasLocalFile = Boolean(localFile);
  const hasAnyPreview = hasTaskImg || hasLocalFile;

  els.entryAttachedImageWrap.hidden = !hasAnyPreview;
  if (els.entryUploadEmpty) {
    els.entryUploadEmpty.hidden = hasAnyPreview;
  }

  if (els.entryMediaStatusPill) {
    els.entryMediaStatusPill.hidden = false;
    if (hasTaskImg) {
      els.entryMediaStatusPill.className = "badge status-approved";
      els.entryMediaStatusPill.textContent = i18n.t("entry.mediaReadyBadge");
    } else if (hasLocalFile) {
      els.entryMediaStatusPill.className = "badge status-approved";
      els.entryMediaStatusPill.textContent = i18n.t("entry.mediaLocalBadge");
    } else {
      els.entryMediaStatusPill.className = "badge";
      els.entryMediaStatusPill.textContent = i18n.t("entry.mediaEmptyBadge");
    }
  }

  if (els.entryFileTriggerLabel) {
    els.entryFileTriggerLabel.textContent = hasTaskImg
      ? i18n.t("entry.uploadExtraBtn")
      : hasLocalFile
        ? i18n.t("entry.uploadChangeBtn")
        : i18n.t("admin.uploadImage");
  }

  if (els.entryLocalFileChip && els.entryLocalFileName) {
    const showExtraChip = hasTaskImg && hasLocalFile;
    els.entryLocalFileChip.hidden = !showExtraChip;
    if (showExtraChip) {
      const sz = formatFileSizeShort(localFile.size);
      els.entryLocalFileName.textContent = sz ? `${localFile.name} (${sz})` : localFile.name;
    }
  }

  if (!hasAnyPreview) return;

  if (hasTaskImg) {
    if (els.entryAttachedImageTitle) {
      els.entryAttachedImageTitle.textContent = i18n.t("entry.attachedImageTitle");
    }
    if (els.entryAttachedImageThumb) {
      if (img.url) {
        els.entryAttachedImageThumb.src = img.url;
        els.entryAttachedImageThumb.hidden = false;
      } else {
        els.entryAttachedImageThumb.hidden = true;
      }
    }
    if (els.entryAttachedImageMeta) {
      const dims = img.width && img.height ? `${img.width} × ${img.height}` : "";
      const parts = [dims, img.id].filter(Boolean);
      els.entryAttachedImageMeta.textContent = parts.join(" · ");
    }
  } else if (hasLocalFile) {
    if (els.entryAttachedImageTitle) {
      els.entryAttachedImageTitle.textContent = i18n.t("entry.localImageTitle");
    }
    if (els.entryAttachedImageThumb) {
      if (entryLocalPreviewUrl) {
        els.entryAttachedImageThumb.src = entryLocalPreviewUrl;
        els.entryAttachedImageThumb.hidden = false;
      } else {
        els.entryAttachedImageThumb.hidden = true;
      }
    }
    if (els.entryAttachedImageMeta) {
      const sz = formatFileSizeShort(localFile.size);
      els.entryAttachedImageMeta.textContent = [localFile.name, sz].filter(Boolean).join(" · ");
    }
  }
}

function openEntrySubmitModal({
  category = "character",
  title = "",
  body = "",
  theme = "",
  gender = "",
  ageBand = "",
  age = null,
  ageEnd = null,
  bodyType = "",
  sizeTier = "",
  style = "",
  model = "",
  modelVersion = "",
  layoutId = "",
  aspectRatio = "",
  resolution = "",
  sourceJobId = "",
  attachedImage = null,
  prefillBody = "",
  prefillTitle = "",
  prefillTheme = "",
  asAdmin = false,
  fromTask = false,
} = {}) {
  if (!state.user) {
    openAuthModal("login");
    return;
  }
  state.entryModalMode = asAdmin ? "admin_create" : "member_create";
  state.entrySubmitFromTask = Boolean(fromTask);
  state.entrySubmitAttachedImage = attachedImage?.id ? { ...attachedImage } : null;
  state.entrySubmitMetaExtra = {
    layoutId: String(layoutId || "").trim(),
    aspectRatio: String(aspectRatio || "").trim(),
    resolution: String(resolution || "").trim(),
    sourceJobId: String(sourceJobId || "").trim(),
    ageEnd: typeof ageEnd === "number" ? ageEnd : null,
  };
  entryTitleRenamer?.close();
  if (els.btnEntryRename) els.btnEntryRename.hidden = true;
  if (els.modalEntry) els.modalEntry.dataset.mode = "submit";
  els.entryModalTitle.textContent = fromTask
    ? i18n.t("entry.publishFromTaskTitle")
    : asAdmin
      ? i18n.t(isLocalMode() ? "entry.createLocalTitle" : "entry.createOfficialTitle")
      : i18n.t("entry.submitTitle");
  if (els.entrySubmitHeadBadge) {
    els.entrySubmitHeadBadge.hidden = false;
    els.entrySubmitHeadBadge.className = asAdmin ? "badge status-approved" : "badge status-pending";
    els.entrySubmitHeadBadge.textContent = fromTask
      ? i18n.t("entry.headBadgeFromTask")
      : asAdmin
        ? i18n.t(isLocalMode() ? "entry.headBadgeLocal" : "entry.headBadgeOfficial")
        : i18n.t("entry.headBadgeMember");
  }
  if (els.entrySubmitFootHint) {
    els.entrySubmitFootHint.textContent = asAdmin
      ? i18n.t(isLocalMode() ? "entry.footHintLocal" : "entry.footHintOfficial")
      : i18n.t("entry.footHintMember");
  }
  els.entryDetailView.hidden = true;
  els.formEntrySubmit.hidden = false;
  if (els.entryDetailBadges) els.entryDetailBadges.hidden = true;
  if (els.entryDetailFoot) els.entryDetailFoot.hidden = true;
  if (els.entrySubmitFoot) els.entrySubmitFoot.hidden = false;
  if (els.btnEntrySubmitConfirm) {
    els.btnEntrySubmitConfirm.disabled = false;
    els.btnEntrySubmitConfirm.textContent = i18n.t(fromTask ? "entry.publishConfirm" : "entry.submitConfirm");
  }
  els.entrySubmitNotice.textContent = fromTask
    ? i18n.t(isLocalMode() ? "entry.publishFromTaskNoticeLocal" : "entry.publishFromTaskNotice")
    : asAdmin
      ? i18n.t(isLocalMode() ? "entry.localAdminNotice" : "entry.adminNotice")
      : i18n.t("entry.memberNotice");
  els.entryAdminControls.hidden = !asAdmin;
  if (els.entryGuestPublicWrap) els.entryGuestPublicWrap.hidden = isLocalMode();
  if (els.entryCategory) els.entryCategory.value = category || "character";
  els.entryTitle.value = String(title || prefillTitle || "").slice(0, 160);
  els.entryBody.value = body || prefillBody || "";
  els.entryTheme.value = String(theme || prefillTheme || "").slice(0, 80);
  if (els.entryGender) els.entryGender.value = gender || "";
  if (els.entryAgeBand) els.entryAgeBand.value = ageBand || "";
  if (els.entryAge) els.entryAge.value = typeof age === "number" && !Number.isNaN(age) ? String(age) : "";
  if (els.entryBodyType) els.entryBodyType.value = bodyType || "";
  if (els.entrySizeTier) els.entrySizeTier.value = sizeTier || "";
  if (els.entryStyle) els.entryStyle.value = style || "";
  if (els.entryModel) els.entryModel.value = model || "";
  if (els.entryModelVersion) els.entryModelVersion.value = modelVersion || "";
  els.entryImageFile.value = "";
  if (els.entryGuestPublic) {
    els.entryGuestPublic.checked = !isLocalMode() && String(category || "character").toLowerCase() === "character";
  }
  syncEntryCategoryMetaVisibility();
  syncEntryBodyCharCount();
  syncEntryAttachedImagePreview();
  if (!els.modalEntry.open) els.modalEntry.showModal();
  const bodyScroll = els.modalEntry.querySelector(".modal-body");
  if (bodyScroll) bodyScroll.scrollTop = 0;
}

// ---------- ADMIN CONSOLE ----------

async function loadStudioParts() {
  try {
    const res = await api("/api/v1/prompts/parts");
    setDynamicStudioParts(res);
    syncSlots();
  } catch {
    // Non-fatal: built-in static parts remain active
  }
}

async function loadStudioRecipes() {
  try {
    const res = await api("/api/v1/prompts/recipes");
    state.dynamicRecipes = Array.isArray(res?.items) ? res.items : [];
    state.dynamicRecipeManagedSlugs = Array.isArray(res?.managedSlugs) ? res.managedSlugs : [];
    syncAestheticWorkbench();
  } catch {
    // Non-fatal: built-in static recipes remain active
  }
}

async function loadAdminRecipes() {
  if (!isAdmin()) return;
  const token = adminRecipesEpoch.next();
  const authCtx = captureAuthContext();
  const q = new URLSearchParams();
  if (state.adminRecipesSubject && state.adminRecipesSubject !== "all") {
    q.set("subjectType", state.adminRecipesSubject);
  }
  if (state.adminRecipesStatus && state.adminRecipesStatus !== "all") {
    q.set("status", state.adminRecipesStatus);
  }
  if (state.adminRecipesSearch.trim()) {
    q.set("q", state.adminRecipesSearch.trim());
  }
  try {
    const res = await api(`/api/v1/prompts/admin/recipes?${q.toString()}`);
    if (!adminRecipesEpoch.isCurrent(token) || !authCtx.isStillCurrent() || !isAdmin()) return;
    state.adminRecipes = Array.isArray(res?.items) ? res.items : [];
    if (res?.counts) state.adminRecipesCounts = res.counts;
    if (res?.subjectCounts) state.adminRecipesSubjectCounts = res.subjectCounts;
    syncAdminRecipesView();
    scheduleRecipePreviewPoll();
  } catch (err) {
    if (!adminRecipesEpoch.isCurrent(token) || !authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

function openRecipeDistillerWithPrompt(
  promptText,
  subjectType = "character",
  { sourceType = "ai_distilled", sourceRef = "", sourceImageId = "", sourceThumbUrl = "", sourceStyle = "", sourceTheme = "" } = {}
) {
  if (!isAdmin()) return;
  const subj = normalizeStudioSubject(subjectType);
  state.adminRecipeSourceType = sourceType || "ai_distilled";
  state.adminRecipeSourceRef = String(sourceRef || "").trim();
  state.adminRecipeSourceImageId = String(sourceImageId || "").trim();
  state.adminRecipeSourceThumbUrl = String(sourceThumbUrl || "").trim();
  state.adminRecipeSourceTheme = String(sourceTheme || "").trim();
  const normSrcStyle = normalizeCanonicalStyle(sourceStyle);
  state.adminRecipeSourceStyleHint = normSrcStyle;
  state.adminRecipeDraft = null;
  state.adminRecipeDraftDup = false;
  state.adminRecipeDraftSimilar = [];
  state.adminRecipeDraftVisionVerified = false;
  state.adminRecipeDraftSuitability = null;
  const activeLlm = getActiveLlmState();
  const willUseVision = Boolean(state.adminRecipeSourceImageId && activeLlm.visionCapable);
  if (els.adminRecipeDistillSubject) els.adminRecipeDistillSubject.value = subj;
  // When vision verification is attached, keep Auto Style so Vision can visually verify & self-correct mislabeled cards;
  // when text-only (no image/vision), pre-fill the card's style so it isn't lost.
  if (els.adminRecipeDistillStyle) els.adminRecipeDistillStyle.value = willUseVision ? "" : normSrcStyle;
  if (els.adminRecipeDistillInput) els.adminRecipeDistillInput.value = String(promptText || "").trim();
  if (els.adminRecipeVisionToggle) {
    els.adminRecipeVisionToggle.checked = Boolean(activeLlm.visionCapable);
  }
  setAdminSubtab("recipes");
  switchTab("admin", { syncHash: true });
  syncAdminRecipesView();
  distillAdminRecipe();
}

async function distillAdminRecipe() {
  if (!isAdmin() || state.adminRecipeDistilling) return;
  const text = (els.adminRecipeDistillInput?.value || "").trim();
  if (text.length < 6) {
    showToast(i18n.t("admin.recipesDistillPlaceholder"), true);
    return;
  }
  const authCtx = captureAuthContext();
  state.adminRecipeDistilling = true;
  syncAdminRecipesView();
  try {
    const enableVision = Boolean(
      state.adminRecipeSourceImageId &&
      (els.adminRecipeVisionToggle ? els.adminRecipeVisionToggle.checked : true)
    );
    const res = await api("/api/v1/prompts/admin/recipes/distill", {
      method: "POST",
      body: {
        promptText: text,
        subjectType: normalizeStudioSubject(els.adminRecipeDistillSubject?.value),
        preferredStyle: normalizeCanonicalStyle(els.adminRecipeDistillStyle?.value || ""),
        sourceStyleHint: String(state.adminRecipeSourceStyleHint || "").trim(),
        preferredTheme: String(state.adminRecipeSourceTheme || "").trim(),
        sourceImageId: enableVision ? state.adminRecipeSourceImageId : "",
        enableVision,
      },
    });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    state.adminRecipeDraft = res?.recipe || null;
    state.adminRecipeDraftEngine = String(res?.engine || "llm");
    state.adminRecipeDraftDup = Boolean(res?.alreadyExists);
    state.adminRecipeDraftSimilar = Array.isArray(res?.similarRecipes) ? res.similarRecipes : [];
    state.adminRecipeDraftVisionVerified = Boolean(res?.visionVerified);
    state.adminRecipeDraftSuitability = res?.suitability || null;
    syncAdminRecipesView();
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.adminRecipeDistilling = false;
    syncAdminRecipesView();
  }
}

async function saveAdminRecipeDraft() {
  if (!isAdmin() || state.adminRecipeSaving || !state.adminRecipeDraft) return;
  const authCtx = captureAuthContext();
  const d = state.adminRecipeDraft;
  state.adminRecipeSaving = true;
  syncAdminRecipesView();
  try {
    // Strictly never reuse the source task's image as publish preview: always save as pending draft for fresh verification render.
    const created = await api("/api/v1/prompts/admin/recipes", {
      method: "POST",
      body: {
        subjectType: normalizeStudioSubject(d.subjectType),
        bodyType: String(d.bodyType || ""),
        sizeTier: String(d.sizeTier || ""),
        labelZh: String(d.labelZh || "").trim(),
        labelEn: String(d.labelEn || "").trim(),
        badgeZh: String(d.badgeZh || "").trim(),
        badgeEn: String(d.badgeEn || "").trim(),
        contrastFormula: String(d.contrastFormula || "").trim(),
        theme: String(d.theme || ""),
        style: String(d.style || ""),
        layoutId: String(d.layoutId || ""),
        backdropId: String(d.backdropId || ""),
        motifId: String(d.motifId || ""),
        paletteId: String(d.paletteId || ""),
        flavorIds: Array.isArray(d.flavorIds) ? d.flavorIds : [],
        customFlavors: Array.isArray(d.customFlavors) ? d.customFlavors : [],
        paletteSwatches: Array.isArray(d.paletteSwatches) ? d.paletteSwatches : [],
        palettePrompt: String(d.palettePrompt || ""),
        backdropPrompt: String(d.backdropPrompt || ""),
        sourceType: state.adminRecipeSourceType || "ai_distilled",
        sourceExcerpt: String(d.sourceExcerpt || ""),
        status: "pending",
        sortOrder: 100,
      },
    });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    state.adminRecipeDraft = null;
    state.adminRecipeDraftDup = false;
    state.adminRecipeDraftSimilar = [];
    state.adminRecipeDraftVisionVerified = false;
    state.adminRecipeDraftSuitability = null;
    state.adminRecipeSourceType = "ai_distilled";
    state.adminRecipeSourceRef = "";
    state.adminRecipeSourceImageId = "";
    state.adminRecipeSourceThumbUrl = "";
    state.adminRecipeSourceTheme = "";
    state.adminRecipeSourceStyleHint = "";
    if (els.adminRecipeDistillStyle) els.adminRecipeDistillStyle.value = "";
    if (els.adminRecipeDistillInput) els.adminRecipeDistillInput.value = "";
    state.adminRecipesStatus = "pending";
    state.adminRecipesStatusUserTouched = true;
    const name = i18n.getLocale() === "zh" ? created.labelZh : created.labelEn || created.labelZh;
    showToast(i18n.t("admin.recipeSavedDraftGoToast", { name }));
    await Promise.all([loadAdminRecipes(), loadStudioRecipes()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.adminRecipeSaving = false;
    syncAdminRecipesView();
  }
}

async function updateAdminRecipeStatus(recipe, nextStatus) {
  if (!isAdmin() || !recipe?.id) return;
  if (nextStatus === "published" && !recipe.previewImageId && !recipe.previewThumbUrl) {
    showToast(i18n.t("admin.recipesApproveNeedPreviewTip"), true);
    return;
  }
  const authCtx = captureAuthContext();
  try {
    const updated = await api(`/api/v1/prompts/admin/recipes/${recipe.id}`, {
      method: "PATCH",
      body: { status: nextStatus },
    });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    const name = i18n.getLocale() === "zh" ? updated.labelZh : updated.labelEn || updated.labelZh;
    showToast(
      nextStatus === "published"
        ? i18n.t("admin.recipePublishedToast", { name })
        : i18n.t("admin.recipeStatusUpdatedToast", { name })
    );
    await Promise.all([loadAdminRecipes(), loadStudioRecipes()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

async function batchApprovePendingRecipes() {
  if (!isAdmin()) return;
  const pendingIds = state.adminRecipes
    .filter((r) => r.status === "pending" && Boolean(r.previewImageId || r.previewThumbUrl))
    .map((r) => r.id);
  if (!pendingIds.length) {
    showToast(i18n.t("admin.recipesApproveNeedPreviewTip"), true);
    return;
  }
  const authCtx = captureAuthContext();
  try {
    const res = await api("/api/v1/prompts/admin/recipes/batch-status", {
      method: "POST",
      body: { recipeIds: pendingIds, status: "published" },
    });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    showToast(i18n.t("admin.recipeBatchApprovedToast", { count: res?.updated ?? pendingIds.length }));
    await Promise.all([loadAdminRecipes(), loadStudioRecipes()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

async function deleteAdminRecipe(recipe) {
  if (!isAdmin() || !recipe?.id) return;
  const authCtx = captureAuthContext();
  try {
    await api(`/api/v1/prompts/admin/recipes/${recipe.id}`, { method: "DELETE" });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    const name = i18n.getLocale() === "zh" ? recipe.labelZh : recipe.labelEn || recipe.labelZh;
    showToast(i18n.t("admin.recipeDeletedToast", { name }));
    await Promise.all([loadAdminRecipes(), loadStudioRecipes()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

function tryRecipeInStudio(recipe) {
  if (!recipe) return;
  switchTab("studio", { syncHash: true });
  applyMasterRecipe(recipe, { isTrial: recipe.status !== "published" });
  els.aestheticWorkbench?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function syncRecipeEditSubjectVisibility() {
  const isMonster = els.recipeEditSubject?.value === "monster";
  if (els.recipeEditMonsterRow) {
    els.recipeEditMonsterRow.hidden = !isMonster;
  }
}

function parseRecipeSwatchHexList(raw) {
  return String(raw || "")
    .split(/[,，、\s]+/)
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^#[0-9A-F]{6}$/.test(s))
    .slice(0, 5);
}

function syncRecipeEditSwatchesPreview() {
  const host = els.recipeEditSwatchesPreview;
  if (!host) return;
  const swatches = parseRecipeSwatchHexList(els.recipeEditSwatches?.value || "");
  if (!swatches.length) {
    reconcileKeyedChildren(host, ["__empty__"], {
      getKey: (k) => k,
      createNode: () => {
        const hint = document.createElement("span");
        hint.className = "recipe-swatches-empty-hint";
        hint.textContent = i18n.t("admin.recipeSwatchesEmptyHint");
        return hint;
      },
      updateNode: (node) => {
        node.textContent = i18n.t("admin.recipeSwatchesEmptyHint");
      },
    });
    return;
  }
  reconcileKeyedChildren(host, swatches, {
    getKey: (hex, idx) => `${idx}-${hex}`,
    createNode: (hex) => {
      const chip = document.createElement("span");
      chip.className = "recipe-swatch-pill";
      const dot = document.createElement("span");
      dot.className = "recipe-swatch-dot";
      dot.style.backgroundColor = hex;
      const code = document.createElement("code");
      code.textContent = hex;
      chip.append(dot, code);
      return chip;
    },
    updateNode: (chip, hex) => {
      chip.querySelector(".recipe-swatch-dot").style.backgroundColor = hex;
      chip.querySelector("code").textContent = hex;
    },
  });
}

function syncRecipeEditGateUi() {
  const isEdit = Boolean(state.adminEditingRecipeId);
  const hasPreview = Boolean(state.adminEditingRecipeHasPreview);
  const previewCount = Number(state.adminEditingRecipePreviewCount || 0);
  const previewThumb = state.adminEditingRecipePreviewThumb || "";
  const curStatus = state.adminEditingRecipeCurrentStatus || "pending";
  const local = isLocalMode();
  const allowPublished = hasPreview || (isEdit && curStatus === "published");
  const isFromOutsideRecipes = !isEdit && !(state.activeTab === "admin" && state.adminSubtab === "recipes");

  if (els.recipeEditStatusPendingOpt) {
    els.recipeEditStatusPendingOpt.textContent = i18n.t(
      local ? "admin.recipeStatusOptDraftLocal" : "admin.recipeStatusTagPending"
    );
  }
  if (els.recipeEditStatusPublishedOpt) {
    els.recipeEditStatusPublishedOpt.disabled = !allowPublished;
    els.recipeEditStatusPublishedOpt.textContent = i18n.t(
      allowPublished ? "admin.recipeStatusOptPublished" : "admin.recipeStatusOptPublishedLocked"
    );
  }
  if (els.recipeEditStatusArchivedOpt) {
    els.recipeEditStatusArchivedOpt.textContent = i18n.t("admin.recipeStatusOptArchived");
  }
  if (els.recipeEditStatusRejectedOpt) {
    els.recipeEditStatusRejectedOpt.textContent = i18n.t("admin.recipeStatusOptRejected");
  }
  if (els.recipeEditStatus) {
    els.recipeEditStatus.disabled = !isEdit;
    if (!isEdit) {
      els.recipeEditStatus.value = "pending";
    } else if (!allowPublished && els.recipeEditStatus.value === "published") {
      els.recipeEditStatus.value = "pending";
    }
  }

  let gateMode = "locked";
  if (hasPreview) gateMode = "ready";
  else if (isEdit && curStatus === "published") gateMode = "legacy";

  if (els.recipeEditStatusBox) {
    els.recipeEditStatusBox.dataset.gate = gateMode;
  }
  if (els.recipeEditPreviewThumb) {
    els.recipeEditPreviewThumb.hidden = !(hasPreview && previewThumb);
    if (hasPreview && previewThumb && els.recipeEditPreviewThumb.src !== previewThumb) {
      els.recipeEditPreviewThumb.src = previewThumb;
    }
  }
  if (els.recipeEditGateBadge) {
    if (gateMode === "ready") {
      els.recipeEditGateBadge.className = "badge status-approved";
      els.recipeEditGateBadge.textContent = i18n.t("admin.recipeGateHasPreviewBadge", {
        count: Math.max(1, previewCount),
      });
    } else if (gateMode === "legacy") {
      els.recipeEditGateBadge.className = "badge status-pending";
      els.recipeEditGateBadge.textContent = i18n.t("admin.recipeGateLegacyPublishedBadge");
    } else {
      els.recipeEditGateBadge.className = "badge status-pending";
      els.recipeEditGateBadge.textContent = i18n.t("admin.recipeGateNoPreviewBadge");
    }
  }
  if (els.recipeEditGateDesc) {
    if (gateMode === "ready") {
      els.recipeEditGateDesc.textContent = i18n.t("admin.recipeGateHasPreviewDesc");
    } else if (gateMode === "legacy") {
      els.recipeEditGateDesc.textContent = i18n.t("admin.recipeGateLegacyPublishedDesc");
    } else {
      els.recipeEditGateDesc.textContent = i18n.t(
        local ? "admin.recipeGateNoPreviewDescLocal" : "admin.recipeGateNoPreviewDescOnline"
      );
    }
  }
  if (els.recipeEditHeadBadge) {
    els.recipeEditHeadBadge.hidden = false;
    if (gateMode === "ready") {
      els.recipeEditHeadBadge.className = "badge status-approved";
      els.recipeEditHeadBadge.textContent = i18n.t("admin.recipeGateHasPreviewBadge", {
        count: Math.max(1, previewCount),
      });
    } else if (gateMode === "legacy") {
      els.recipeEditHeadBadge.className = "badge status-pending";
      els.recipeEditHeadBadge.textContent = i18n.t("admin.recipeGateLegacyPublishedBadge");
    } else {
      els.recipeEditHeadBadge.className = "badge status-pending";
      els.recipeEditHeadBadge.textContent = i18n.t("admin.recipeGateNoPreviewBadge");
    }
  }
  if (els.recipeEditFootHint) {
    els.recipeEditFootHint.textContent =
      gateMode === "locked"
        ? i18n.t(local ? "admin.recipeModalFootGateHintLocal" : "admin.recipeModalFootGateHintOnline")
        : "";
  }
  if (els.btnRecipeEditSaveGo) {
    els.btnRecipeEditSaveGo.hidden = !isFromOutsideRecipes;
    els.btnRecipeEditSaveGo.textContent = i18n.t(
      local ? "admin.recipeSaveAndGoBtnLocal" : "admin.recipeSaveAndGoBtnOnline"
    );
  }
  if (els.btnRecipeEditSubmit) {
    if (!isEdit) {
      els.btnRecipeEditSubmit.className = isFromOutsideRecipes ? "btn btn-secondary btn-sm" : "btn btn-primary btn-sm";
      els.btnRecipeEditSubmit.textContent = isFromOutsideRecipes
        ? i18n.t(local ? "admin.recipeSaveDraftOnlyBtnLocal" : "admin.recipeSaveDraftOnlyBtnOnline")
        : i18n.t(local ? "admin.recipesDraftSaveDraftLocal" : "admin.recipesDraftSavePending");
    } else {
      els.btnRecipeEditSubmit.className = "btn btn-primary btn-sm";
      els.btnRecipeEditSubmit.textContent = i18n.t("common.save");
    }
  }
}

function openRecipeEditModal(recipe = null, { sourceType = "manual" } = {}) {
  if (!isAdmin() || !els.modalRecipeEdit) return;
  const isEdit = Boolean(recipe?.id);
  const gallery = Array.isArray(recipe?.previewImages) ? recipe.previewImages : [];
  const hasPreview = Boolean(recipe?.previewImageId || recipe?.previewThumbUrl || gallery.length > 0);
  state.adminEditingRecipeId = isEdit ? recipe.id : "";
  state.adminEditingRecipeSourceType = isEdit ? recipe.sourceType || "manual" : sourceType;
  state.adminEditingRecipeFlavorIds = Array.isArray(recipe?.flavorIds) ? [...recipe.flavorIds] : [];
  state.adminEditingRecipeHasPreview = hasPreview;
  state.adminEditingRecipePreviewCount = gallery.length || (hasPreview ? 1 : 0);
  state.adminEditingRecipePreviewThumb = recipe?.previewThumbUrl || gallery[0]?.thumbUrl || gallery[0]?.url || "";
  state.adminEditingRecipeCurrentStatus = isEdit ? recipe?.status || "pending" : "pending";
  const subj = normalizeStudioSubject(recipe?.subjectType);
  if (els.recipeEditModalTitle) {
    els.recipeEditModalTitle.textContent = i18n.t(
      isEdit ? "admin.recipeModalEditTitle" : "admin.recipeModalCreateTitle"
    );
  }
  if (els.recipeEditSubject) els.recipeEditSubject.value = subj;
  if (els.recipeEditBodyType) els.recipeEditBodyType.value = recipe?.bodyType || "";
  if (els.recipeEditSizeTier) els.recipeEditSizeTier.value = recipe?.sizeTier || "";
  syncRecipeEditSubjectVisibility();
  if (els.recipeEditLabelZh) els.recipeEditLabelZh.value = recipe?.labelZh || "";
  if (els.recipeEditLabelEn) els.recipeEditLabelEn.value = recipe?.labelEn || "";
  if (els.recipeEditBadgeZh) els.recipeEditBadgeZh.value = recipe?.badgeZh || "";
  if (els.recipeEditTheme) els.recipeEditTheme.value = recipe?.theme || "";
  if (els.recipeEditStyle) els.recipeEditStyle.value = recipe?.style || "";
  if (els.recipeEditLayout) els.recipeEditLayout.value = recipe?.layoutId || "";
  if (els.recipeEditBackdrop) els.recipeEditBackdrop.value = recipe?.backdropId || recipe?.backdrop || "";
  if (els.recipeEditStatus) els.recipeEditStatus.value = isEdit ? recipe?.status || "pending" : "pending";
  if (els.recipeEditContrast) els.recipeEditContrast.value = recipe?.contrastFormula || "";
  if (els.recipeEditCustomFlavors) {
    els.recipeEditCustomFlavors.value = Array.isArray(recipe?.customFlavors) ? recipe.customFlavors.join("，") : "";
  }
  if (els.recipeEditSwatches) {
    els.recipeEditSwatches.value = Array.isArray(recipe?.paletteSwatches) ? recipe.paletteSwatches.join(", ") : "";
  }
  if (els.recipeEditSort) els.recipeEditSort.value = String(recipe?.sortOrder ?? 100);
  if (els.recipeEditPalettePrompt) els.recipeEditPalettePrompt.value = recipe?.palettePrompt || "";
  if (els.recipeEditBackdropPrompt) els.recipeEditBackdropPrompt.value = recipe?.backdropPrompt || "";
  syncRecipeEditGateUi();
  syncRecipeEditSwatchesPreview();
  if (!els.modalRecipeEdit.open) els.modalRecipeEdit.showModal();
}

function openSaveStudioAsRecipeModal() {
  if (!isAdmin()) return;
  const subj = normalizeStudioSubject(state.studio.subjectType);
  const isChar = subj === "character";
  const isMonster = subj === "monster";
  const selectedRecs = resolveSelectedStudioRecipes(subj);
  const builtInPal = isChar && state.studio.paletteId ? COLOR_PALETTES.find((p) => p.id === state.studio.paletteId) : null;
  const swatches = builtInPal?.swatches?.length
    ? [...builtInPal.swatches]
    : Array.isArray(selectedRecs[0]?.paletteSwatches)
      ? [...selectedRecs[0].paletteSwatches]
      : [];
  const palPrompt = state.studio.customPalettePrompt || builtInPal?.promptText || "";
  const badgeMap = { character: "工作台沉淀", monster: "怪物沉淀", scene: "场景沉淀", prop: "道具沉淀" };
  const sortMap = { character: 100, monster: 200, scene: 300, prop: 400 };
  const comboLabel =
    selectedRecs.length >= 2
      ? selectedRecs
          .map((r) => String(r.labelZh || "").split(/[·・\s]+/)[0])
          .filter(Boolean)
          .slice(0, 2)
          .join(" × ")
      : "";
  const comboContrast =
    selectedRecs.length >= 2
      ? selectedRecs
          .map((r) => String(r.contrastFormula || r.labelZh || "").trim())
          .filter(Boolean)
          .join(" ＋ ")
          .slice(0, 180)
      : state.studio.customFlavors.slice(0, 3).join(" × ");
  openRecipeEditModal(
    {
      subjectType: subj,
      bodyType: isMonster ? state.studio.bodyTypeFilter || "" : "",
      sizeTier: isMonster ? state.studio.sizeTierFilter || "" : "",
      labelZh:
        comboLabel ||
        state.studio.customFlavors[0]?.slice(0, 12) ||
        (state.studio.themeFilter ? `${state.studio.themeFilter} · 精选配方` : ""),
      labelEn: "",
      badgeZh: selectedRecs.length >= 2 ? "多配方融合" : badgeMap[subj] || "工作台沉淀",
      theme: state.studio.themeFilter || "",
      style: state.studio.styleFilter || "",
      layoutId: state.studio.layoutId || "",
      backdropId: state.studio.backdropId || "",
      backdropPrompt: state.studio.customBackdropPrompt || "",
      status: "pending",
      contrastFormula: comboContrast,
      flavorIds: isChar ? [...state.studio.flavorIds] : [],
      customFlavors: [...state.studio.customFlavors],
      paletteSwatches: swatches,
      palettePrompt: palPrompt,
      sortOrder: sortMap[subj] || 100,
    },
    { sourceType: "studio_saved" }
  );
}

async function handleRecipeEditSubmit(e, { goToRecipes = false } = {}) {
  e?.preventDefault?.();
  if (!isAdmin() || state.adminRecipeSaving) return;
  if (els.formRecipeEdit && !els.formRecipeEdit.reportValidity()) return;
  const labelZh = (els.recipeEditLabelZh?.value || "").trim();
  if (labelZh.length < 2) return;
  const isEdit = Boolean(state.adminEditingRecipeId);
  const hasPreview = Boolean(state.adminEditingRecipeHasPreview);
  const curStatus = state.adminEditingRecipeCurrentStatus || "pending";
  const nextStatus = isEdit ? els.recipeEditStatus?.value || "pending" : "pending";
  if (nextStatus === "published" && !hasPreview && !(isEdit && curStatus === "published")) {
    showToast(i18n.t("admin.recipesApproveNeedPreviewTip"), true);
    return;
  }
  const swatches = parseRecipeSwatchHexList(els.recipeEditSwatches?.value || "");
  const customFlavors = parseCustomFlavorInput(els.recipeEditCustomFlavors?.value || "");
  const subj = normalizeStudioSubject(els.recipeEditSubject?.value);
  const payload = {
    subjectType: subj,
    bodyType: subj === "monster" ? els.recipeEditBodyType?.value || "" : "",
    sizeTier: subj === "monster" ? els.recipeEditSizeTier?.value || "" : "",
    labelZh,
    labelEn: (els.recipeEditLabelEn?.value || "").trim(),
    badgeZh: (els.recipeEditBadgeZh?.value || "").trim(),
    theme: els.recipeEditTheme?.value || "",
    style: els.recipeEditStyle?.value || "",
    layoutId: els.recipeEditLayout?.value || "",
    backdropId: els.recipeEditBackdrop?.value || "",
    status: nextStatus,
    contrastFormula: (els.recipeEditContrast?.value || "").trim(),
    flavorIds: subj === "character" ? state.adminEditingRecipeFlavorIds || [] : [],
    customFlavors,
    paletteSwatches: swatches,
    palettePrompt: (els.recipeEditPalettePrompt?.value || "").trim(),
    backdropPrompt: (els.recipeEditBackdropPrompt?.value || "").trim(),
    sortOrder: Math.max(0, Math.min(9999, Number(els.recipeEditSort?.value || 100) || 100)),
  };
  const authCtx = captureAuthContext();
  state.adminRecipeSaving = true;
  if (els.btnRecipeEditSubmit) els.btnRecipeEditSubmit.disabled = true;
  if (els.btnRecipeEditSaveGo) els.btnRecipeEditSaveGo.disabled = true;
  try {
    let saved;
    if (isEdit) {
      saved = await api(`/api/v1/prompts/admin/recipes/${state.adminEditingRecipeId}`, {
        method: "PATCH",
        body: payload,
      });
    } else {
      saved = await api("/api/v1/prompts/admin/recipes", {
        method: "POST",
        body: {
          ...payload,
          sourceType: state.adminEditingRecipeSourceType || "manual",
        },
      });
    }
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    if (els.modalRecipeEdit?.open) els.modalRecipeEdit.close();
    const name = i18n.getLocale() === "zh" ? saved.labelZh : saved.labelEn || saved.labelZh;
    if (!isEdit && (goToRecipes || (state.activeTab === "admin" && state.adminSubtab === "recipes"))) {
      state.adminRecipesStatus = "pending";
      state.adminRecipesStatusUserTouched = true;
      if (goToRecipes) {
        state.adminRecipesSubject = "all";
        setAdminSubtab("recipes");
        switchTab("admin", { syncHash: true });
      }
      showToast(i18n.t("admin.recipeSavedDraftGoToast", { name }));
    } else {
      showToast(
        saved.status === "published"
          ? i18n.t("admin.recipePublishedToast", { name })
          : !isEdit
            ? i18n.t("admin.recipeSavedDraftGoToast", { name })
            : i18n.t("admin.recipeSavedToast", { name })
      );
    }
    await Promise.all([loadAdminRecipes(), loadStudioRecipes()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.adminRecipeSaving = false;
    if (els.btnRecipeEditSubmit) els.btnRecipeEditSubmit.disabled = false;
    if (els.btnRecipeEditSaveGo) els.btnRecipeEditSaveGo.disabled = false;
  }
}

function scheduleRecipePreviewPoll() {
  if (state.recipePreviewPollTimer) {
    clearTimeout(state.recipePreviewPollTimer);
    state.recipePreviewPollTimer = null;
  }
  if (!isAdmin() || state.activeTab !== "admin") return;
  const hasActive = state.adminRecipes.some(
    (r) => r.previewStatus === "queued" || r.previewStatus === "running"
  );
  if (!hasActive) return;
  state.recipePreviewPollTimer = setTimeout(() => {
    state.recipePreviewPollTimer = null;
    if (isAdmin() && state.activeTab === "admin") {
      loadAdminRecipes();
    }
  }, 3000);
}

function getAdminRecipePreviewRequestOpts() {
  const opts = state.adminRecipePreviewOpts || {};
  return {
    previewGender: String(opts.gender || "").trim(),
    previewAgeBand: String(opts.ageBand || "").trim(),
    previewSubjectNote: String(opts.subjectNote || "").trim().slice(0, 80),
  };
}

function syncAdminRecipePreviewOptControls() {
  const opts = state.adminRecipePreviewOpts || { gender: "", ageBand: "", subjectNote: "" };
  const isNonCharFilter =
    state.adminRecipesSubject &&
    state.adminRecipesSubject !== "all" &&
    state.adminRecipesSubject !== "character";
  if (els.adminRecipePreviewGender) {
    if (els.adminRecipePreviewGender.value !== opts.gender) els.adminRecipePreviewGender.value = opts.gender;
    els.adminRecipePreviewGender.hidden = Boolean(isNonCharFilter);
  }
  if (els.adminRecipePreviewAge) {
    if (els.adminRecipePreviewAge.value !== opts.ageBand) els.adminRecipePreviewAge.value = opts.ageBand;
    els.adminRecipePreviewAge.hidden = Boolean(isNonCharFilter);
  }
  if (els.adminRecipePreviewSubject && document.activeElement !== els.adminRecipePreviewSubject) {
    if (els.adminRecipePreviewSubject.value !== opts.subjectNote) {
      els.adminRecipePreviewSubject.value = opts.subjectNote;
    }
  }
  if (els.recipePreviewModalGender && els.recipePreviewModalGender.value !== opts.gender) {
    els.recipePreviewModalGender.value = opts.gender;
  }
  if (els.recipePreviewModalAge && els.recipePreviewModalAge.value !== opts.ageBand) {
    els.recipePreviewModalAge.value = opts.ageBand;
  }
  if (els.recipePreviewModalSubject && document.activeElement !== els.recipePreviewModalSubject) {
    if (els.recipePreviewModalSubject.value !== opts.subjectNote) {
      els.recipePreviewModalSubject.value = opts.subjectNote;
    }
  }
}

async function generateAdminRecipePreview(recipe) {
  if (!isAdmin() || !recipe?.id || state.adminRecipePreviewingIds.has(recipe.id)) return;
  const authCtx = captureAuthContext();
  state.adminRecipePreviewingIds.add(recipe.id);
  syncAdminRecipesView();
  try {
    const res = await api(`/api/v1/prompts/admin/recipes/${recipe.id}/preview`, {
      method: "POST",
      body: { modelKey: "gpt-2", resolution: "1K", autoRun: true, ...getAdminRecipePreviewRequestOpts() },
    });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    showToast(i18n.t("admin.recipesPreviewQueuedToast", { count: res?.queued || 1 }));
    await loadAdminRecipes();
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.adminRecipePreviewingIds.delete(recipe.id);
    syncAdminRecipesView();
  }
}

async function batchGenerateMissingRecipePreviews() {
  if (!isAdmin() || state.adminRecipeBatchPreviewing) return;
  const missingIds = state.adminRecipes
    .filter((r) => !r.previewImageId && r.previewStatus !== "queued" && r.previewStatus !== "running")
    .map((r) => r.id);
  if (!missingIds.length) return;
  const authCtx = captureAuthContext();
  state.adminRecipeBatchPreviewing = true;
  syncAdminRecipesView();
  try {
    const res = await api("/api/v1/prompts/admin/recipes/preview-batch", {
      method: "POST",
      body: {
        recipeIds: missingIds,
        onlyMissing: true,
        modelKey: "gpt-2",
        resolution: "1K",
        autoRun: true,
        ...getAdminRecipePreviewRequestOpts(),
      },
    });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    showToast(i18n.t("admin.recipesPreviewQueuedToast", { count: res?.queued || missingIds.length }));
    await loadAdminRecipes();
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.adminRecipeBatchPreviewing = false;
    syncAdminRecipesView();
  }
}

function formatRecipeSubjectTag(subjectType) {
  const subj = normalizeStudioSubject(subjectType);
  if (subj === "monster") return i18n.t("admin.recipeSubjectTagMonster");
  if (subj === "scene") return i18n.t("admin.recipeSubjectTagScene");
  if (subj === "prop") return i18n.t("admin.recipeSubjectTagProp");
  return i18n.t("admin.recipeSubjectTagCharacter");
}

function formatRecipeLayoutTag(rec) {
  const lay = rec?.layoutId || "";
  if (lay === "monster-hero-keyart") return i18n.t("admin.recipesLayoutM01Tag");
  if (lay === "monster-three") return i18n.t("admin.recipesLayoutM02Tag");
  if (lay === "monster-four") return i18n.t("admin.recipesLayoutM03Tag");
  if (lay === "monster-head-three") return i18n.t("admin.recipesLayoutM04Tag");
  if (lay === "monster-breakdown") return i18n.t("admin.recipesLayoutM05Tag");
  if (lay === "scene-hero-wide") return i18n.t("admin.recipesLayoutS01Tag");
  if (lay === "scene-four-angles") return i18n.t("admin.recipesLayoutS02Tag");
  if (lay === "scene-lighting-moods") return i18n.t("admin.recipesLayoutS03Tag");
  if (lay === "scene-breakdown") return i18n.t("admin.recipesLayoutS04Tag");
  if (lay === "prop-hero-closeup") return i18n.t("admin.recipesLayoutP01Tag");
  if (lay === "prop-three") return i18n.t("admin.recipesLayoutP02Tag");
  if (lay === "prop-dual-state") return i18n.t("admin.recipesLayoutP03Tag");
  if (lay === "prop-breakdown") return i18n.t("admin.recipesLayoutP04Tag");
  if (lay === "character-breakdown") return i18n.t("admin.recipesLayout10Tag");
  if (rec?.subjectType === "monster") return i18n.t("admin.recipesLayoutM05Tag");
  if (rec?.subjectType === "scene") return i18n.t("admin.recipesLayoutS01Tag");
  if (rec?.subjectType === "prop") return i18n.t("admin.recipesLayoutP01Tag");
  return i18n.t("admin.recipesLayout11Tag");
}

function syncRecipePreviewModal() {
  if (!els.modalRecipePreview?.open) return;
  const latest =
    (state.activePreviewAdminMode
      ? state.adminRecipes.find((x) => x.id === state.activePreviewRecipeId)
      : mergeMasterRecipes(state.dynamicRecipes, state.dynamicRecipeManagedSlugs, { subjectType: "all" }).find(
          (x) => x.id === state.activePreviewRecipeId || x.slug === state.activePreviewRecipeId
        )) ||
    state.activePreviewRecipeObj;
  if (!latest) return;
  state.activePreviewRecipeObj = latest;
  const loc = i18n.getLocale();
  const gallery =
    Array.isArray(latest.previewImages) && latest.previewImages.length
      ? latest.previewImages
      : latest.previewOriginalUrl || latest.previewThumbUrl
        ? [
            {
              imageId: latest.previewImageId || "cover",
              thumbUrl: latest.previewThumbUrl || latest.previewOriginalUrl,
              originalUrl: latest.previewOriginalUrl || latest.previewThumbUrl,
            },
          ]
        : [];
  if (!gallery.length) {
    els.modalRecipePreview.close();
    return;
  }
  const idx = Math.max(0, Math.min(state.activePreviewImageIndex, gallery.length - 1));
  state.activePreviewImageIndex = idx;
  const activeImg = gallery[idx];

  if (els.recipePreviewModalTitle) {
    const prefix = latest.code ? `${latest.code} · ` : "";
    els.recipePreviewModalTitle.textContent = `${prefix}${loc === "zh" ? latest.labelZh : latest.labelEn || latest.labelZh}`;
  }
  if (els.recipePreviewModalMeta) {
    const subjTag = formatRecipeSubjectTag(latest.subjectType);
    const layTag = formatRecipeLayoutTag(latest);
    els.recipePreviewModalMeta.textContent = [
      subjTag,
      latest.theme,
      latest.bodyType,
      latest.sizeTier,
      latest.style,
      layTag,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (els.recipePreviewModalImg) {
    els.recipePreviewModalImg.src = activeImg.originalUrl || activeImg.thumbUrl;
    els.recipePreviewModalImg.alt = latest.labelZh || "";
  }
  if (els.recipePreviewModalThumbs) {
    els.recipePreviewModalThumbs.hidden = gallery.length <= 1;
    reconcileKeyedChildren(els.recipePreviewModalThumbs, gallery, {
      getKey: (g) => g.imageId,
      createNode: (g, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "detail-thumb-btn";
        const im = document.createElement("img");
        im.src = g.thumbUrl || g.originalUrl;
        im.alt = "";
        b.append(im);
        b.addEventListener("click", () => {
          state.activePreviewImageIndex = i;
          syncRecipePreviewModal();
        });
        return b;
      },
      updateNode: (b, g, i) => {
        b.className = i === idx ? "detail-thumb-btn active" : "detail-thumb-btn";
        const im = b.querySelector("img");
        if (im.src !== (g.thumbUrl || g.originalUrl)) im.src = g.thumbUrl || g.originalUrl;
      },
    });
  }
  if (els.recipePreviewModalFormula) {
    els.recipePreviewModalFormula.textContent = latest.contrastFormula || "";
    els.recipePreviewModalFormula.hidden = !latest.contrastFormula;
  }
  if (els.recipePreviewModalSwatches) {
    const swatches = Array.isArray(latest.paletteSwatches) ? latest.paletteSwatches.slice(0, 5) : [];
    els.recipePreviewModalSwatches.hidden = swatches.length === 0;
    reconcileKeyedChildren(els.recipePreviewModalSwatches, swatches, {
      getKey: (hex, i) => `${i}-${hex}`,
      createNode: (hex) => {
        const chip = document.createElement("span");
        chip.className = "recipe-swatch-pill";
        const dot = document.createElement("span");
        dot.className = "recipe-swatch-dot";
        dot.style.backgroundColor = hex;
        const code = document.createElement("code");
        code.textContent = hex;
        chip.append(dot, code);
        return chip;
      },
      updateNode: (chip, hex) => {
        chip.querySelector(".recipe-swatch-dot").style.backgroundColor = hex;
        chip.querySelector("code").textContent = hex;
      },
    });
  }

  const canManage = state.activePreviewAdminMode && isAdmin() && Boolean(latest.id);
  if (els.btnRecipePreviewTry) {
    els.btnRecipePreviewTry.textContent = state.activePreviewAdminMode
      ? i18n.t("admin.recipesTrialBtn")
      : i18n.t("studio.applyRecipeBtn");
  }
  if (els.btnRecipePreviewSetCover) {
    els.btnRecipePreviewSetCover.hidden = !canManage || gallery.length <= 1 || activeImg.imageId === latest.previewImageId;
  }
  if (els.btnRecipePreviewRemoveImg) {
    els.btnRecipePreviewRemoveImg.hidden = !canManage || !activeImg.imageId;
  }
  if (els.btnRecipePreviewGenMore) {
    els.btnRecipePreviewGenMore.hidden = !canManage;
    els.btnRecipePreviewGenMore.disabled =
      state.adminRecipePreviewingIds.has(latest.id) ||
      latest.previewStatus === "queued" ||
      latest.previewStatus === "running";
  }
  if (els.recipePreviewModalOpts) {
    els.recipePreviewModalOpts.hidden = !canManage;
    const isCharRecipe = normalizeStudioSubject(latest.subjectType) === "character";
    if (els.recipePreviewModalGender) els.recipePreviewModalGender.hidden = !isCharRecipe;
    if (els.recipePreviewModalAge) els.recipePreviewModalAge.hidden = !isCharRecipe;
    syncAdminRecipePreviewOptControls();
  }
  if (els.btnRecipePreviewApprove) {
    els.btnRecipePreviewApprove.hidden = !canManage || latest.status === "published";
  }
}

function openRecipePreviewModal(recipe, { adminMode = false, imageIndex = 0 } = {}) {
  if (!recipe || !els.modalRecipePreview) return;
  state.activePreviewRecipeId = recipe.id || "";
  state.activePreviewRecipeObj = recipe;
  state.activePreviewImageIndex = imageIndex;
  state.activePreviewAdminMode = Boolean(adminMode);
  if (!els.modalRecipePreview.open) els.modalRecipePreview.showModal();
  syncRecipePreviewModal();
}

function syncAdminRecipesView() {
  const loc = i18n.getLocale();
  const counts = state.adminRecipesCounts || { pending: 0, published: 0, rejected: 0, archived: 0, all: 0 };

  if (els.adminTabRecipesBadge) {
    const pCount = Number(counts.pending || 0);
    els.adminTabRecipesBadge.hidden = pCount <= 0;
    els.adminTabRecipesBadge.textContent = String(pCount);
  }
  if (els.btnAdminDistillRecipe) {
    els.btnAdminDistillRecipe.disabled = Boolean(state.adminRecipeDistilling);
    els.btnAdminDistillRecipe.textContent = state.adminRecipeDistilling
      ? i18n.t("admin.recipesDistillingBtn")
      : i18n.t("admin.recipesDistillBtn");
  }
  const activeLlm = getActiveLlmState();
  const llmReady = activeLlm.llmReady;
  const chatModelLabel = activeLlm.chatModelId;
  const visionReady = activeLlm.visionCapable;
  if (els.adminRecipeAiStatus) {
    els.adminRecipeAiStatus.className = llmReady ? "muted ai-mode-status" : "muted ai-mode-status is-missing";
    els.adminRecipeAiStatus.textContent = llmReady
      ? i18n.t(visionReady ? "admin.recipesAiOnlyStatusVision" : "admin.recipesAiOnlyStatus", { model: chatModelLabel })
      : i18n.t("admin.recipesAiKeyMissingStatus");
  }
  if (els.btnAdminRecipeGoAi) {
    els.btnAdminRecipeGoAi.hidden = llmReady;
  }
  if (els.adminRecipeSourceImgBar) {
    const hasSrcImg = Boolean(state.adminRecipeSourceImageId && state.adminRecipeSourceThumbUrl);
    els.adminRecipeSourceImgBar.hidden = !hasSrcImg;
    if (hasSrcImg && els.adminRecipeSourceThumb) {
      if (els.adminRecipeSourceThumb.src !== state.adminRecipeSourceThumbUrl) {
        els.adminRecipeSourceThumb.src = state.adminRecipeSourceThumbUrl;
      }
    }
    if (els.adminRecipeVisionToggle) {
      els.adminRecipeVisionToggle.disabled = !visionReady;
      if (!visionReady) els.adminRecipeVisionToggle.checked = false;
    }
  }
  if (els.adminRecipeDistillHint) {
    if (state.adminRecipeDraft) {
      const baseHint = i18n.t(
        state.adminRecipeDraftVisionVerified ? "admin.recipesDraftEngineLlmVision" : "admin.recipesDraftEngineLlm"
      );
      const dupText = state.adminRecipeDraftDup
        ? state.adminRecipeDraftSimilar.length
          ? i18n.t("admin.recipesDraftDupDetail", {
              names: state.adminRecipeDraftSimilar.map((x) => x.labelZh).join("、"),
            })
          : i18n.t("admin.recipesDraftDupWarn")
        : "";
      els.adminRecipeDistillHint.textContent = dupText ? `${baseHint} ${dupText}` : baseHint;
    } else {
      els.adminRecipeDistillHint.textContent = "";
    }
  }

  // Distilled draft preview card
  if (els.adminRecipeDraftBox) {
    const draft = state.adminRecipeDraft;
    els.adminRecipeDraftBox.hidden = !draft;
    if (draft) {
      els.adminRecipeDraftBox.replaceChildren();
      const head = document.createElement("div");
      head.className = "recipe-card-head";
      const titleWrap = document.createElement("div");
      titleWrap.className = "recipe-card-title-wrap";
      const titleEl = document.createElement("strong");
      titleEl.textContent = draft.labelZh || draft.labelEn || "";
      const metaEl = document.createElement("span");
      metaEl.className = "entry-meta-chip";
      metaEl.textContent = [draft.theme, draft.style, draft.badgeZh].filter(Boolean).join(" · ");
      titleWrap.append(titleEl, metaEl);
      const actWrap = document.createElement("div");
      actWrap.className = "row-actions";
      const btnTry = document.createElement("button");
      btnTry.type = "button";
      btnTry.className = "btn btn-ghost btn-xs";
      btnTry.textContent = i18n.t("admin.recipesTrialBtn");
      btnTry.addEventListener("click", () => tryRecipeInStudio({ ...draft, status: "pending" }));
      const btnEdit = document.createElement("button");
      btnEdit.type = "button";
      btnEdit.className = "btn btn-secondary btn-xs";
      btnEdit.textContent = i18n.t("admin.recipesEditBtn");
      btnEdit.addEventListener("click", () => openRecipeEditModal(draft, { sourceType: state.adminRecipeSourceType || "ai_distilled" }));
      const btnPending = document.createElement("button");
      btnPending.type = "button";
      btnPending.className = "btn btn-primary btn-xs";
      btnPending.disabled = Boolean(state.adminRecipeSaving);
      btnPending.textContent = i18n.t(isLocalMode() ? "admin.recipesDraftSaveDraftLocal" : "admin.recipesDraftSavePending");
      btnPending.addEventListener("click", () => saveAdminRecipeDraft());
      actWrap.append(btnTry, btnEdit, btnPending);
      head.append(titleWrap, actWrap);

      const metaRow = document.createElement("div");
      metaRow.className = "recipe-draft-meta-row";
      if (state.adminRecipeDraftVisionVerified) {
        const vChip = document.createElement("span");
        vChip.className = "badge status-approved";
        vChip.textContent = loc === "zh" ? "👁 已视觉核验" : "👁 Vision Verified";
        metaRow.appendChild(vChip);
      }
      if (state.adminRecipeDraftSuitability?.level) {
        const lv = state.adminRecipeDraftSuitability.level;
        const sChip = document.createElement("span");
        sChip.className = lv === "high" ? "badge status-approved" : lv === "low" ? "badge status-failed" : "badge status-pending";
        const lvKey =
          lv === "high"
            ? "admin.recipesDraftSuitabilityHigh"
            : lv === "low"
              ? "admin.recipesDraftSuitabilityLow"
              : "admin.recipesDraftSuitabilityMedium";
        sChip.textContent = state.adminRecipeDraftSuitability.reason
          ? `${i18n.t(lvKey)} · ${state.adminRecipeDraftSuitability.reason}`
          : i18n.t(lvKey);
        metaRow.appendChild(sChip);
      }
      if (Array.isArray(draft.flavorIds) && draft.flavorIds.length) {
        const fChip = document.createElement("span");
        fChip.className = "entry-meta-chip";
        fChip.textContent =
          loc === "zh" ? `内置质感 ×${draft.flavorIds.length}` : `${draft.flavorIds.length} Preset Flavors`;
        metaRow.appendChild(fChip);
      }

      const formula = document.createElement("p");
      formula.className = "recipe-card-formula";
      formula.textContent = draft.contrastFormula || "";

      const swBar = document.createElement("div");
      swBar.className = "recipe-swatches-bar";
      for (const hex of (draft.paletteSwatches || []).slice(0, 5)) {
        const chip = document.createElement("span");
        chip.className = "recipe-swatch-pill";
        const dot = document.createElement("span");
        dot.className = "recipe-swatch-dot";
        dot.style.backgroundColor = hex;
        const code = document.createElement("code");
        code.textContent = hex;
        chip.append(dot, code);
        swBar.append(chip);
      }

      const tagsWrap = document.createElement("div");
      tagsWrap.className = "recipe-tags-wrap";
      for (const t of draft.customFlavors || []) {
        const tag = document.createElement("span");
        tag.className = "entry-meta-chip";
        tag.textContent = t;
        tagsWrap.append(tag);
      }

      const extraNodes = [];
      if (metaRow.childNodes.length) extraNodes.push(metaRow);
      if (draft.palettePrompt) {
        const palLine = document.createElement("p");
        palLine.className = "recipe-draft-detail-line";
        palLine.textContent = draft.palettePrompt;
        extraNodes.push(palLine);
      }
      if (draft.backdropPrompt) {
        const bdLine = document.createElement("p");
        bdLine.className = "recipe-draft-detail-line";
        bdLine.textContent = draft.backdropPrompt;
        extraNodes.push(bdLine);
      }
      els.adminRecipeDraftBox.append(head, ...extraNodes.slice(0, metaRow.childNodes.length ? 1 : 0), formula, swBar, tagsWrap, ...extraNodes.slice(metaRow.childNodes.length ? 1 : 0));
    }
  }

  if (els.adminRecipesTotalBadge) {
    els.adminRecipesTotalBadge.textContent = `${counts.published || 0} / ${counts.all || 0}`;
  }

  // Subject filter pills (All / Character / Monster / Scene / Prop)
  if (els.adminRecipesSubjectPills) {
    const sCounts = state.adminRecipesSubjectCounts || { all: 0, character: 0, monster: 0, scene: 0, prop: 0 };
    const subjFilters = [
      { id: "all", label: i18n.t("admin.recipesSubjectAll", { count: sCounts.all || 0 }) },
      { id: "character", label: i18n.t("admin.recipesSubjectCharacter", { count: sCounts.character || 0 }) },
      { id: "monster", label: i18n.t("admin.recipesSubjectMonster", { count: sCounts.monster || 0 }) },
      { id: "scene", label: i18n.t("admin.recipesSubjectScene", { count: sCounts.scene || 0 }) },
      { id: "prop", label: i18n.t("admin.recipesSubjectProp", { count: sCounts.prop || 0 }) },
    ];
    reconcileKeyedChildren(els.adminRecipesSubjectPills, subjFilters, {
      getKey: (f) => f.id,
      createNode: (f) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = state.adminRecipesSubject === f.id ? "pill-btn active" : "pill-btn";
        btn.textContent = f.label;
        btn.addEventListener("click", () => {
          if (state.adminRecipesSubject === f.id) return;
          state.adminRecipesSubject = f.id;
          loadAdminRecipes();
        });
        return btn;
      },
      updateNode: (btn, f) => {
        btn.className = state.adminRecipesSubject === f.id ? "pill-btn active" : "pill-btn";
        btn.textContent = f.label;
      },
    });
  }

  // Status filter pills
  if (els.adminRecipesStatusPills) {
    const localMode = isLocalMode();
    const filters = [
      ...(localMode
        ? [
            { id: "published", label: i18n.t("admin.recipesStatusPublished", { count: counts.published || 0 }) },
            { id: "pending", label: i18n.t("admin.recipesStatusDraft", { count: counts.pending || 0 }) },
            { id: "rejected", label: i18n.t("admin.recipesStatusRejected", { count: (counts.rejected || 0) + (counts.archived || 0) }) },
            { id: "all", label: i18n.t("admin.recipesStatusAll", { count: counts.all || 0 }) },
          ]
        : [
            { id: "pending", label: i18n.t("admin.recipesStatusPending", { count: counts.pending || 0 }) },
            { id: "published", label: i18n.t("admin.recipesStatusPublished", { count: counts.published || 0 }) },
            { id: "rejected", label: i18n.t("admin.recipesStatusRejected", { count: (counts.rejected || 0) + (counts.archived || 0) }) },
            { id: "all", label: i18n.t("admin.recipesStatusAll", { count: counts.all || 0 }) },
          ]),
    ];
    reconcileKeyedChildren(els.adminRecipesStatusPills, filters, {
      getKey: (f) => f.id,
      createNode: (f) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = state.adminRecipesStatus === f.id ? "pill-btn active" : "pill-btn";
        btn.textContent = f.label;
        btn.addEventListener("click", () => {
          if (state.adminRecipesStatus === f.id) return;
          state.adminRecipesStatusUserTouched = true;
          state.adminRecipesStatus = f.id;
          loadAdminRecipes();
        });
        return btn;
      },
      updateNode: (btn, f) => {
        btn.className = state.adminRecipesStatus === f.id ? "pill-btn active" : "pill-btn";
        btn.textContent = f.label;
      },
    });
  }

  const approvablePendingInView = state.adminRecipes.filter(
    (r) => r.status === "pending" && Boolean(r.previewImageId || r.previewThumbUrl)
  ).length;
  const missingPreviewInView = state.adminRecipes.filter(
    (r) => !r.previewImageId && r.previewStatus !== "queued" && r.previewStatus !== "running"
  ).length;
  if (els.btnAdminRecipesPreviewBatch) {
    els.btnAdminRecipesPreviewBatch.hidden = missingPreviewInView === 0;
    els.btnAdminRecipesPreviewBatch.disabled = Boolean(state.adminRecipeBatchPreviewing);
    els.btnAdminRecipesPreviewBatch.textContent = i18n.t(
      isLocalMode() ? "admin.recipesPreviewBatchLocalBtn" : "admin.recipesPreviewBatchBtn",
      { count: missingPreviewInView }
    );
  }
  if (els.btnAdminRecipesApproveAll) {
    els.btnAdminRecipesApproveAll.hidden = approvablePendingInView === 0;
    els.btnAdminRecipesApproveAll.textContent = i18n.t(
      isLocalMode() ? "admin.recipesApproveAllLocalBtn" : "admin.recipesApproveAllBtn",
      { count: approvablePendingInView }
    );
  }
  syncAdminRecipePreviewOptControls();

  if (!els.adminRecipesList || !els.adminRecipesEmpty) return;
  els.adminRecipesEmpty.hidden = state.adminRecipes.length > 0;

  const statusTagText = (st) => {
    if (st === "published") return i18n.t("admin.recipeStatusTagPublished");
    if (st === "rejected") return i18n.t("admin.recipeStatusTagRejected");
    if (st === "archived") return i18n.t("admin.recipeStatusTagArchived");
    return i18n.t(isLocalMode() ? "admin.recipeStatusTagDraft" : "admin.recipeStatusTagPending");
  };

  const syncRecipeCard = (card, rec) => {
    card.dataset.status = rec.status;
    const isGenerating =
      state.adminRecipePreviewingIds.has(rec.id) ||
      rec.previewStatus === "queued" ||
      rec.previewStatus === "running";
    const gallery = Array.isArray(rec.previewImages) ? rec.previewImages : [];
    const stageSrc = rec.previewOriginalUrl || rec.previewImageUrl || rec.previewThumbUrl || "";
    const hasImg = Boolean(stageSrc);
    const coverMeta = gallery[0] || null;
    const isLandscapeSheet =
      coverMeta?.width && coverMeta?.height
        ? coverMeta.width >= coverMeta.height
        : rec.subjectType === "scene" ||
          rec.subjectType === "prop" ||
          rec.layoutId === "character-sheet" ||
          rec.layoutId === "character-breakdown" ||
          rec.layoutId === "monster-hero" ||
          rec.layoutId === "monster-hero-keyart" ||
          rec.layoutId === "monster-breakdown" ||
          rec.layoutId === "monster-head-three" ||
          rec.layoutId === "monster-three";

    const stage = card.querySelector(".recipe-card-stage");
    stage.dataset.sheetOrient = isLandscapeSheet ? "landscape" : "portrait";
    const stageImg = card.querySelector(".recipe-stage-img");
    stageImg.hidden = !hasImg;
    if (hasImg && stageImg.dataset.imgKey !== (rec.previewImageId || stageSrc)) {
      stageImg.decoding = "async";
      stageImg.src = stageSrc;
      stageImg.alt = rec.labelZh || "";
      stageImg.dataset.imgKey = rec.previewImageId || stageSrc;
    }

    const layoutPill = card.querySelector(".recipe-stage-layout-pill");
    layoutPill.textContent = formatRecipeLayoutTag(rec);

    const countPill = card.querySelector(".recipe-stage-count-pill");
    countPill.hidden = gallery.length === 0;
    if (gallery.length > 0) {
      countPill.textContent = i18n.t("admin.recipesPreviewCountTag", { count: gallery.length });
    }

    const placeholder = card.querySelector(".recipe-stage-placeholder");
    placeholder.hidden = hasImg || isGenerating;
    const phText = placeholder.querySelector(".recipe-stage-ph-text");
    phText.textContent =
      rec.previewStatus === "failed"
        ? rec.previewError || i18n.t("admin.recipesPreviewFailedBadge")
        : i18n.t("admin.recipesPreviewEmptyHint");
    const phBtn = placeholder.querySelector(".btn-stage-gen");
    phBtn.textContent = i18n.t("admin.recipesGenPreviewBtn");
    phBtn.disabled = isGenerating;

    const busyOverlay = card.querySelector(".recipe-stage-busy");
    busyOverlay.hidden = !isGenerating;
    busyOverlay.querySelector("span").textContent = i18n.t("admin.recipesPreviewingBadge");

    const subjChip = card.querySelector(".recipe-subject-chip");
    const subjVal = normalizeStudioSubject(rec.subjectType);
    subjChip.dataset.subject = subjVal;
    subjChip.textContent = formatRecipeSubjectTag(subjVal);

    const codeEl = card.querySelector(".recipe-card-code");
    codeEl.textContent = rec.code || "";
    codeEl.hidden = !rec.code;
    card.querySelector(".recipe-card-title").textContent = loc === "zh" ? rec.labelZh : rec.labelEn || rec.labelZh;
    const stBadge = card.querySelector(".recipe-card-status");
    stBadge.textContent = statusTagText(rec.status);
    stBadge.className = `badge recipe-card-status status-${rec.status === "published" ? "approved" : rec.status === "pending" ? "pending" : "rejected"}`;

    const metaBits = [rec.theme, rec.bodyType, rec.sizeTier, rec.style, rec.badgeZh].filter(Boolean);
    card.querySelector(".recipe-card-meta").textContent = metaBits.join(" · ");
    const formulaEl = card.querySelector(".recipe-card-formula");
    formulaEl.textContent = rec.contrastFormula || "";
    formulaEl.hidden = !rec.contrastFormula;

    const swBar = card.querySelector(".recipe-swatches-bar");
    const swatches = Array.isArray(rec.paletteSwatches) ? rec.paletteSwatches.slice(0, 5) : [];
    swBar.hidden = swatches.length === 0;
    reconcileKeyedChildren(swBar, swatches, {
      getKey: (hex, idx) => `${idx}-${hex}`,
      createNode: (hex) => {
        const chip = document.createElement("span");
        chip.className = "recipe-swatch-pill";
        const dot = document.createElement("span");
        dot.className = "recipe-swatch-dot";
        dot.style.backgroundColor = hex;
        const code = document.createElement("code");
        code.textContent = hex;
        chip.append(dot, code);
        return chip;
      },
      updateNode: (chip, hex) => {
        chip.querySelector(".recipe-swatch-dot").style.backgroundColor = hex;
        chip.querySelector("code").textContent = hex;
      },
    });

    const tagsWrap = card.querySelector(".recipe-tags-wrap");
    const tags = Array.isArray(rec.customFlavors) ? rec.customFlavors : [];
    tagsWrap.hidden = tags.length === 0;
    reconcileKeyedChildren(tagsWrap, tags, {
      getKey: (t) => t,
      createNode: (t) => {
        const el = document.createElement("span");
        el.className = "entry-meta-chip";
        el.textContent = t;
        return el;
      },
      updateNode: (el, t) => {
        el.textContent = t;
      },
    });

    const genBtn = card.querySelector(".btn-recipe-gen-preview");
    genBtn.disabled = isGenerating;
    genBtn.className = !hasImg && rec.status !== "published"
      ? "btn btn-primary btn-xs btn-recipe-gen-preview"
      : "btn btn-secondary btn-xs btn-recipe-gen-preview";
    genBtn.textContent = hasImg ? i18n.t("admin.recipesGenMoreBtn") : i18n.t("admin.recipesGenPreviewBtn");
    card.querySelector(".btn-recipe-try").textContent = i18n.t("admin.recipesTrialBtn");
    card.querySelector(".btn-recipe-edit").textContent = i18n.t("admin.recipesEditBtn");
    const approveBtn = card.querySelector(".btn-recipe-approve");
    approveBtn.hidden = rec.status === "published";
    approveBtn.disabled = !hasImg;
    approveBtn.className = hasImg
      ? "btn btn-primary btn-xs btn-recipe-approve"
      : "btn btn-secondary btn-xs btn-recipe-approve";
    approveBtn.textContent = hasImg
      ? i18n.t(isLocalMode() ? "admin.recipesApproveLocalBtn" : "admin.recipesApproveBtn")
      : i18n.t("admin.recipesApproveNeedPreviewBtn");
    approveBtn.title = hasImg ? "" : i18n.t("admin.recipesApproveNeedPreviewTip");
    const archiveBtn = card.querySelector(".btn-recipe-archive");
    archiveBtn.hidden = rec.status !== "published";
    archiveBtn.textContent = i18n.t("admin.recipesArchiveBtn");
    const rejectBtn = card.querySelector(".btn-recipe-reject");
    rejectBtn.hidden = rec.status !== "pending";
    rejectBtn.textContent = i18n.t("admin.recipesRejectBtn");
    card.querySelector(".btn-recipe-del").textContent = i18n.t("admin.recipesDeleteBtn");
  };

  reconcileKeyedChildren(els.adminRecipesList, state.adminRecipes, {
    getKey: (r) => r.id,
    createNode: (rec) => {
      const card = document.createElement("article");
      card.className = "recipe-review-card";

      const stage = document.createElement("div");
      stage.className = "recipe-card-stage";
      const stageImg = document.createElement("img");
      stageImg.className = "recipe-stage-img";
      stageImg.loading = "lazy";
      stageImg.hidden = true;
      stageImg.addEventListener("click", () => {
        const latest = state.adminRecipes.find((x) => x.id === rec.id) || rec;
        openRecipePreviewModal(latest, { adminMode: true });
      });
      const layoutPill = document.createElement("span");
      layoutPill.className = "recipe-stage-layout-pill";
      const countPill = document.createElement("span");
      countPill.className = "recipe-stage-count-pill";
      countPill.hidden = true;

      const placeholder = document.createElement("div");
      placeholder.className = "recipe-stage-placeholder";
      const phText = document.createElement("p");
      phText.className = "recipe-stage-ph-text muted";
      const phBtn = document.createElement("button");
      phBtn.type = "button";
      phBtn.className = "btn btn-secondary btn-xs btn-stage-gen";
      phBtn.addEventListener("click", () => {
        const latest = state.adminRecipes.find((x) => x.id === rec.id) || rec;
        generateAdminRecipePreview(latest);
      });
      placeholder.append(phText, phBtn);

      const busyOverlay = document.createElement("div");
      busyOverlay.className = "recipe-stage-busy";
      busyOverlay.hidden = true;
      const busyText = document.createElement("span");
      busyOverlay.append(busyText);

      stage.append(stageImg, layoutPill, countPill, placeholder, busyOverlay);

      const body = document.createElement("div");
      body.className = "recipe-card-body";

      const head = document.createElement("div");
      head.className = "recipe-card-head";
      const titleGroup = document.createElement("div");
      titleGroup.className = "recipe-card-title-wrap";
      const subjChip = document.createElement("span");
      subjChip.className = "recipe-subject-chip";
      const codeEl = document.createElement("span");
      codeEl.className = "recipe-card-code";
      const titleEl = document.createElement("strong");
      titleEl.className = "recipe-card-title";
      const metaEl = document.createElement("span");
      metaEl.className = "muted recipe-card-meta";
      titleGroup.append(subjChip, codeEl, titleEl, metaEl);
      const statusBadge = document.createElement("span");
      statusBadge.className = "badge recipe-card-status";
      head.append(titleGroup, statusBadge);

      const formula = document.createElement("p");
      formula.className = "recipe-card-formula";
      const swBar = document.createElement("div");
      swBar.className = "recipe-swatches-bar";
      const tagsWrap = document.createElement("div");
      tagsWrap.className = "recipe-tags-wrap";

      const foot = document.createElement("div");
      foot.className = "recipe-card-actions";
      const leftBtns = document.createElement("div");
      leftBtns.className = "row-actions";
      const genBtn = document.createElement("button");
      genBtn.type = "button";
      genBtn.className = "btn btn-secondary btn-xs btn-recipe-gen-preview";
      genBtn.addEventListener("click", () => {
        const latest = state.adminRecipes.find((x) => x.id === rec.id) || rec;
        generateAdminRecipePreview(latest);
      });
      const tryBtn = document.createElement("button");
      tryBtn.type = "button";
      tryBtn.className = "btn btn-ghost btn-xs btn-recipe-try";
      tryBtn.addEventListener("click", () => {
        const latest = state.adminRecipes.find((x) => x.id === rec.id) || rec;
        tryRecipeInStudio(latest);
      });
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-ghost btn-xs btn-recipe-edit";
      editBtn.addEventListener("click", () => {
        const latest = state.adminRecipes.find((x) => x.id === rec.id) || rec;
        openRecipeEditModal(latest);
      });
      leftBtns.append(genBtn, tryBtn, editBtn);

      const rightBtns = document.createElement("div");
      rightBtns.className = "row-actions";
      const approveBtn = document.createElement("button");
      approveBtn.type = "button";
      approveBtn.className = "btn btn-primary btn-xs btn-recipe-approve";
      approveBtn.addEventListener("click", () => {
        const latest = state.adminRecipes.find((x) => x.id === rec.id) || rec;
        updateAdminRecipeStatus(latest, "published");
      });
      const archiveBtn = document.createElement("button");
      archiveBtn.type = "button";
      archiveBtn.className = "btn btn-secondary btn-xs btn-recipe-archive";
      archiveBtn.addEventListener("click", () => {
        const latest = state.adminRecipes.find((x) => x.id === rec.id) || rec;
        updateAdminRecipeStatus(latest, "archived");
      });
      const rejectBtn = document.createElement("button");
      rejectBtn.type = "button";
      rejectBtn.className = "btn btn-ghost btn-xs btn-recipe-reject";
      rejectBtn.addEventListener("click", () => {
        const latest = state.adminRecipes.find((x) => x.id === rec.id) || rec;
        updateAdminRecipeStatus(latest, "rejected");
      });
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-ghost btn-xs btn-recipe-del";
      delBtn.addEventListener("click", () => {
        const latest = state.adminRecipes.find((x) => x.id === rec.id) || rec;
        deleteAdminRecipe(latest);
      });
      rightBtns.append(approveBtn, archiveBtn, rejectBtn, delBtn);
      foot.append(leftBtns, rightBtns);

      body.append(head, formula, swBar, tagsWrap, foot);
      card.append(stage, body);
      syncRecipeCard(card, rec);
      return card;
    },
    updateNode: syncRecipeCard,
  });

  if (els.modalRecipePreview?.open) syncRecipePreviewModal();
  scheduleRecipePreviewPoll();
}

async function loadAdminParts() {
  if (!isAdmin()) return;
  const authCtx = captureAuthContext();
  const q = new URLSearchParams();
  if (state.adminPartsFilterSubject) q.set("subjectType", state.adminPartsFilterSubject);
  if (state.adminPartsFilterSlot) q.set("slotKey", state.adminPartsFilterSlot);
  if (state.adminPartsSearch.trim()) q.set("q", state.adminPartsSearch.trim());
  try {
    const res = await api(`/api/v1/prompts/admin/parts?${q.toString()}`);
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    state.adminParts = res.items || [];
    state.adminPartsTotal = Number(res.total ?? state.adminParts.length);
    state.adminPartsUnfilteredTotal = Number(res.unfilteredTotal ?? res.slotCounts?.all ?? state.adminPartsTotal);
    state.adminPartsSlotCounts = res.slotCounts || { all: state.adminPartsUnfilteredTotal };
    syncAdminPartsView();
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

function openPartsLearnerWithPrompt(
  promptText,
  subjectType = "character",
  sourceType = "external_prompt",
  sourceRef = "",
  { sourceStyle = "", sourceTheme = "" } = {}
) {
  if (!isAdmin()) return;
  const subj = normalizeStudioSubject(subjectType);
  state.adminLearnSourceType = sourceType;
  state.adminLearnSourceRef = sourceRef;
  state.adminLearnSourceStyle = normalizeCanonicalStyle(sourceStyle);
  state.adminLearnSourceTheme = String(sourceTheme || "").trim();
  if (els.adminLearnSubject) els.adminLearnSubject.value = subj;
  if (els.adminLearnPrompt) els.adminLearnPrompt.value = String(promptText || "").trim();
  state.adminExtractedParts = [];
  setAdminSubtab("parts");
  switchTab("admin", { syncHash: true });
  syncAdminPartsView();
  extractAdminParts();
}

async function extractAdminParts() {
  if (!isAdmin() || state.adminPartsExtracting) return;
  const promptText = String(els.adminLearnPrompt?.value || "").trim();
  if (promptText.length < 6) {
    showToast(i18n.t("admin.partsExtractEmptyToast"), true);
    return;
  }
  const subjectType = normalizeStudioSubject(els.adminLearnSubject?.value);
  const authCtx = captureAuthContext();
  state.adminPartsExtracting = true;
  syncAdminPartsView();
  try {
    const res = await api("/api/v1/prompts/admin/parts/extract", {
      method: "POST",
      body: {
        subjectType,
        promptText,
        sourceStyle: String(state.adminLearnSourceStyle || "").trim(),
        sourceTheme: String(state.adminLearnSourceTheme || "").trim(),
      },
    });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    const rawItems = Array.isArray(res.items) ? res.items : [];
    state.adminExtractedParts = rawItems.map((it, idx) => ({
      ...it,
      _key: `${it.slotKey}-${idx}-${it.contentHash || idx}`,
      checked: !it.alreadyExists,
    }));
    syncAdminPartsView();
    if (!state.adminExtractedParts.length) {
      showToast(i18n.t("admin.partsExtractEmptyToast"), true);
    } else {
      showToast(i18n.t("admin.partsExtractedToast", { count: state.adminExtractedParts.length, engine: "AI" }));
    }
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.adminPartsExtracting = false;
    syncAdminPartsView();
  }
}

async function saveAdminExtractedParts() {
  if (!isAdmin() || state.adminPartsSaving) return;
  const selected = state.adminExtractedParts.filter((it) => it.checked && String(it.description || "").trim().length >= 4);
  if (!selected.length) return;
  const authCtx = captureAuthContext();
  state.adminPartsSaving = true;
  syncAdminPartsView();
  try {
    const res = await api("/api/v1/prompts/admin/parts/batch", {
      method: "POST",
      body: {
        sourceType: state.adminLearnSourceType || "external_prompt",
        sourceRef: state.adminLearnSourceRef || "",
        items: selected.map((it) => {
          const subj = normalizeStudioSubject(it.subjectType);
          return {
            subjectType: subj,
            slotKey: it.slotKey,
            shortLabel: String(it.shortLabel || "").trim().slice(0, 32),
            description: String(it.description || "").trim().slice(0, 600),
            theme: String(it.theme || "").trim().slice(0, 32),
            gender: subj === "character" ? String(it.gender || "").trim() : "",
            ageBands: subj === "character" && Array.isArray(it.ageBands) ? it.ageBands : [],
            bodyType: subj === "character" ? "" : String(it.bodyType || it.sceneType || it.propType || "").trim(),
            sizeTier: subj === "character" ? "" : String(it.sizeTier || it.sceneTime || it.propMaterial || "").trim(),
            style: String(it.style || "").trim().slice(0, 32),
          };
        }),
      },
    });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    state.adminExtractedParts = [];
    if (els.adminLearnPrompt) els.adminLearnPrompt.value = "";
    state.adminLearnSourceType = "external_prompt";
    state.adminLearnSourceRef = "";
    state.adminLearnSourceStyle = "";
    state.adminLearnSourceTheme = "";
    showToast(i18n.t("admin.partsSavedToast", { inserted: res.insertedCount ?? 0, skipped: res.skippedDuplicates ?? 0 }));
    await Promise.all([loadStudioParts(), loadAdminParts(), loadCatalog()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.adminPartsSaving = false;
    syncAdminPartsView();
  }
}

function startEditAdminPart(part) {
  if (!part) return;
  if (state.adminEditingPartId === part.id) {
    cancelEditAdminPart();
    return;
  }
  state.adminEditingPartId = part.id;
  state.adminEditingPartDraft = {
    slotKey: part.slotKey || "",
    shortLabel: part.shortLabel || part.short || part.title || "",
    description: part.description || "",
    theme: part.theme || "",
    gender: part.gender || "",
    bodyType: part.bodyType || "",
    sizeTier: part.sizeTier || "",
    style: part.style || "",
  };
  syncAdminPartsView();
}

function cancelEditAdminPart() {
  state.adminEditingPartId = "";
  state.adminEditingPartDraft = null;
  syncAdminPartsView();
}

async function saveAdminPartEdit(partId) {
  if (!isAdmin() || !partId || state.adminPartEditSaving) return;
  const draft = state.adminEditingPartDraft;
  if (!draft) return;
  const desc = String(draft.description || "").trim();
  if (desc.length < 4) {
    showToast(i18n.getLocale().startsWith("zh") ? "部件描述至少需要 4 个字符" : "Description must be at least 4 chars", true);
    return;
  }
  const authCtx = captureAuthContext();
  state.adminPartEditSaving = true;
  syncAdminPartsView();
  try {
    const updated = await api(`/api/v1/prompts/admin/parts/${encodeURIComponent(partId)}`, {
      method: "PATCH",
      body: {
        slotKey: draft.slotKey,
        shortLabel: String(draft.shortLabel || "").trim().slice(0, 40),
        description: desc.slice(0, 600),
        theme: String(draft.theme || "").trim().slice(0, 40),
        gender: String(draft.gender || "").trim().slice(0, 16),
        bodyType: String(draft.bodyType || "").trim().slice(0, 40),
        sizeTier: String(draft.sizeTier || "").trim().slice(0, 40),
        style: String(draft.style || "").trim().slice(0, 40),
      },
    });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    if (updated) {
      state.adminParts = state.adminParts.map((x) => (x.id === partId ? updated : x));
    }
    state.adminEditingPartId = "";
    state.adminEditingPartDraft = null;
    showToast(i18n.t("admin.partsUpdatedToast"));
    await Promise.all([loadStudioParts(), loadAdminParts()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.adminPartEditSaving = false;
    syncAdminPartsView();
  }
}

async function deleteAdminPart(partId) {
  if (!isAdmin() || !partId) return;
  const authCtx = captureAuthContext();
  try {
    await api(`/api/v1/prompts/admin/parts/${encodeURIComponent(partId)}`, { method: "DELETE" });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    if (state.adminEditingPartId === partId) {
      state.adminEditingPartId = "";
      state.adminEditingPartDraft = null;
    }
    showToast(i18n.t("admin.partsDeletedToast"));
    await Promise.all([loadStudioParts(), loadAdminParts(), loadCatalog()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

async function deleteAdminPartsGroup(groupKey, partIds) {
  if (!isAdmin() || !Array.isArray(partIds) || !partIds.length || state.adminPartsDeletingGroupKey) return;
  const authCtx = captureAuthContext();
  state.adminPartsClearConfirmKey = "";
  state.adminPartsDeletingGroupKey = groupKey;
  syncAdminPartsView();
  let deleted = 0;
  try {
    for (const partId of partIds) {
      await api(`/api/v1/prompts/admin/parts/${encodeURIComponent(partId)}`, { method: "DELETE" });
      deleted += 1;
      if (!authCtx.isStillCurrent() || !isAdmin()) return;
      if (state.adminEditingPartId === partId) {
        state.adminEditingPartId = "";
        state.adminEditingPartDraft = null;
      }
    }
    showToast(i18n.t("admin.partsGroupClearedToast", { count: deleted }));
    await Promise.all([loadStudioParts(), loadAdminParts(), loadCatalog()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
    if (deleted > 0) {
      await Promise.all([loadStudioParts(), loadAdminParts(), loadCatalog()]);
    }
  } finally {
    state.adminPartsDeletingGroupKey = "";
    syncAdminPartsView();
  }
}

function countMergeableExtractedParts(items) {
  const counts = new Map();
  for (const it of items || []) {
    if (!it || !it.checked) continue;
    const key = `${normalizeStudioSubject(it.subjectType)}:${it.slotKey || ""}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let total = 0;
  for (const c of counts.values()) {
    if (c >= 2) total += c;
  }
  return total;
}

function mergeSameSlotExtractedParts() {
  if (!isAdmin() || state.adminPartsSaving) return;
  const items = state.adminExtractedParts || [];
  if (countMergeableExtractedParts(items) < 2) return;
  const groups = new Map();
  for (const it of items) {
    if (!it.checked) continue;
    const key = `${normalizeStudioSubject(it.subjectType)}:${it.slotKey || ""}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  const emitted = new Set();
  const next = [];
  for (const it of items) {
    if (!it.checked) {
      next.push(it);
      continue;
    }
    const key = `${normalizeStudioSubject(it.subjectType)}:${it.slotKey || ""}`;
    if (emitted.has(key)) continue;
    emitted.add(key);
    const list = groups.get(key) || [it];
    if (list.length === 1) {
      next.push(it);
      continue;
    }
    const uniqueFrags = [];
    for (const part of list) {
      const clean = String(part.description || "")
        .trim()
        .replace(/[。；;\s]+$/g, "");
      if (!clean) continue;
      const idx = uniqueFrags.findIndex((u) => u.includes(clean) || clean.includes(u));
      if (idx >= 0) {
        if (clean.length > uniqueFrags[idx].length) uniqueFrags[idx] = clean;
      } else {
        uniqueFrags.push(clean);
      }
    }
    const mergedDesc = uniqueFrags.join("；").slice(0, 600);
    const stems = [];
    for (const part of list) {
      const stem = String(part.shortLabel || part.description || "")
        .trim()
        .replace(/^(上身|上装|下身|下装|整体服装|整体|服饰|服装)[：:为着配是穿戴]*/u, "")
        .replace(/[，,。；;：:].*$/u, "")
        .trim()
        .slice(0, 8);
      if (stem && !stems.some((s) => s.includes(stem) || stem.includes(s))) stems.push(stem);
      if (stems.length >= 2) break;
    }
    const mergedLabel = (stems.length >= 2 ? stems.join("·") : stems[0] || list[0].shortLabel || mergedDesc.slice(0, 14)).slice(0, 32);
    const first = list[0];
    next.push({
      ...first,
      shortLabel: mergedLabel,
      description: mergedDesc,
      theme: list.map((x) => String(x.theme || "").trim()).find(Boolean) || "",
      gender: first.subjectType === "character" ? list.map((x) => String(x.gender || "").trim()).find(Boolean) || "" : "",
      bodyType: first.subjectType === "character" ? "" : list.map((x) => String(x.bodyType || "").trim()).find(Boolean) || "",
      sizeTier: first.subjectType === "character" ? "" : list.map((x) => String(x.sizeTier || "").trim()).find(Boolean) || "",
      style: list.map((x) => String(x.style || "").trim()).find(Boolean) || "",
      alreadyExists: false,
      checked: true,
    });
  }
  state.adminExtractedParts = next;
  syncAdminPartsView();
  showToast(i18n.t("admin.partsMergedToast"));
}

function syncAdminPartsView() {
  if (!els.adminLearnExtracted || !els.adminLearnedPartsList) return;
  const loc = i18n.getLocale();
  if (els.btnAdminExtractParts) {
    els.btnAdminExtractParts.disabled = Boolean(state.adminPartsExtracting);
    els.btnAdminExtractParts.textContent = state.adminPartsExtracting
      ? i18n.t("admin.partsExtractingBtn")
      : i18n.t("admin.partsExtractBtn");
  }
  const activePartsLlm = getActiveLlmState();
  const partsLlmReady = activePartsLlm.llmReady;
  const partsModelLabel = activePartsLlm.chatModelId;
  if (els.adminLearnAiStatus) {
    els.adminLearnAiStatus.className = partsLlmReady ? "muted ai-mode-status" : "muted ai-mode-status is-missing";
    els.adminLearnAiStatus.textContent = partsLlmReady
      ? i18n.t("admin.partsAiOnlyStatus", { model: partsModelLabel })
      : i18n.t("admin.partsAiKeyMissingStatus");
  }
  if (els.btnAdminLearnGoAi) {
    els.btnAdminLearnGoAi.hidden = partsLlmReady;
  }
  const checkedCount = state.adminExtractedParts.filter((it) => it.checked).length;
  const mergeableCount = countMergeableExtractedParts(state.adminExtractedParts);
  if (els.btnAdminMergeParts) {
    els.btnAdminMergeParts.hidden = mergeableCount < 2;
    els.btnAdminMergeParts.disabled = Boolean(state.adminPartsSaving);
    els.btnAdminMergeParts.textContent = i18n.t("admin.partsMergeBtn", { count: mergeableCount });
  }
  if (els.btnAdminSaveParts) {
    els.btnAdminSaveParts.hidden = state.adminExtractedParts.length === 0;
    els.btnAdminSaveParts.disabled = checkedCount === 0 || Boolean(state.adminPartsSaving);
    els.btnAdminSaveParts.textContent = i18n.t("admin.partsSaveBtn", { count: checkedCount });
  }
  els.adminLearnExtracted.hidden = state.adminExtractedParts.length === 0;
  const syncExtractedCard = (card, it) => {
    const subj = normalizeStudioSubject(it.subjectType);
    const specs = getSlotSpecsForSubject(subj);
    card.querySelector(".learn-item-cb").checked = Boolean(it.checked);
    card.querySelector(".learn-subj-badge").textContent = i18n.t(`cat.${subj}`);
    const slotSel = card.querySelector("select.learn-slot-select");
    slotSel.setAttribute("aria-label", i18n.t("admin.partsFieldSlot"));
    reconcileKeyedChildren(slotSel, specs, {
      getKey: (s) => `${subj}:${s.key}`,
      createNode: (s) => {
        const opt = document.createElement("option");
        opt.value = s.key;
        opt.textContent = getSlotLabelForSubject(s, subj, loc);
        return opt;
      },
      updateNode: (opt, s) => {
        opt.value = s.key;
        opt.textContent = getSlotLabelForSubject(s, subj, loc);
      },
    });
    if (slotSel.value !== it.slotKey) slotSel.value = it.slotKey;
    const dup = card.querySelector(".learn-dup-badge");
    dup.hidden = !it.alreadyExists;
    dup.textContent = i18n.t("admin.partsDupTag");
    const shortInp = card.querySelector(".learn-short-inp");
    if (document.activeElement !== shortInp) shortInp.value = it.shortLabel || "";
    const themeInp = card.querySelector(".learn-theme-inp");
    if (document.activeElement !== themeInp) themeInp.value = it.theme || "";
    const tagInp = card.querySelector(".learn-tag-inp");
    const tagVal = subj === "character" ? it.gender || "" : it.bodyType || "";
    if (document.activeElement !== tagInp) tagInp.value = tagVal;
    const descTa = card.querySelector(".learn-desc-ta");
    if (document.activeElement !== descTa) descTa.value = it.description || "";
  };
  reconcileKeyedChildren(els.adminLearnExtracted, state.adminExtractedParts, {
    getKey: (it) => it._key,
    createNode: (it) => {
      const card = document.createElement("div");
      card.className = "learn-extracted-card";
      const head = document.createElement("div");
      head.className = "learn-extracted-head";
      const headLeft = document.createElement("div");
      headLeft.className = "row-actions learn-extracted-head-left";
      const cbLabel = document.createElement("label");
      cbLabel.className = "checkbox-row";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "learn-item-cb";
      cb.addEventListener("change", () => {
        const cur = state.adminExtractedParts.find((x) => x._key === it._key);
        if (cur) {
          cur.checked = cb.checked;
          syncAdminPartsView();
        }
      });
      const subjBadge = document.createElement("span");
      subjBadge.className = "badge learn-subj-badge";
      cbLabel.append(cb, subjBadge);

      const slotSel = document.createElement("select");
      slotSel.className = "select select-sm learn-slot-select";
      slotSel.setAttribute("aria-label", i18n.t("admin.partsFieldSlot"));
      slotSel.addEventListener("change", () => {
        const cur = state.adminExtractedParts.find((x) => x._key === it._key);
        if (cur && slotSel.value && cur.slotKey !== slotSel.value) {
          cur.slotKey = slotSel.value;
          cur.alreadyExists = false;
          syncAdminPartsView();
        }
      });

      headLeft.append(cbLabel, slotSel);
      const dupBadge = document.createElement("span");
      dupBadge.className = "badge status-pending learn-dup-badge";
      head.append(headLeft, dupBadge);

      const metaRow = document.createElement("div");
      metaRow.className = "learn-extracted-meta";
      const shortInp = document.createElement("input");
      shortInp.type = "text";
      shortInp.className = "input learn-short-inp";
      shortInp.maxLength = 32;
      shortInp.addEventListener("input", () => {
        const cur = state.adminExtractedParts.find((x) => x._key === it._key);
        if (cur) cur.shortLabel = shortInp.value;
      });
      const themeInp = document.createElement("input");
      themeInp.type = "text";
      themeInp.className = "input learn-theme-inp";
      themeInp.maxLength = 32;
      themeInp.placeholder = loc === "zh" ? "题材" : "Theme";
      themeInp.addEventListener("input", () => {
        const cur = state.adminExtractedParts.find((x) => x._key === it._key);
        if (cur) cur.theme = themeInp.value;
      });
      const tagInp = document.createElement("input");
      tagInp.type = "text";
      tagInp.className = "input learn-tag-inp";
      tagInp.maxLength = 32;
      tagInp.placeholder =
        it.subjectType === "monster"
          ? loc === "zh" ? "体态纲目" : "BodyType"
          : it.subjectType === "scene"
            ? loc === "zh" ? "场景类型" : "SceneType"
            : it.subjectType === "prop"
              ? loc === "zh" ? "道具品类" : "PropType"
              : loc === "zh" ? "性别(女/男)" : "Gender";
      tagInp.addEventListener("input", () => {
        const cur = state.adminExtractedParts.find((x) => x._key === it._key);
        if (!cur) return;
        if (cur.subjectType === "character") cur.gender = tagInp.value;
        else cur.bodyType = tagInp.value;
      });
      metaRow.append(shortInp, themeInp, tagInp);

      const descTa = document.createElement("textarea");
      descTa.className = "textarea learn-desc-ta";
      descTa.rows = 2;
      descTa.addEventListener("input", () => {
        const cur = state.adminExtractedParts.find((x) => x._key === it._key);
        if (cur) cur.description = descTa.value;
      });

      card.append(head, metaRow, descTa);
      syncExtractedCard(card, it);
      return card;
    },
    updateNode: syncExtractedCard,
  });

  if (els.adminLearnedPartsCount) {
    els.adminLearnedPartsCount.textContent = `${state.adminPartsTotal}`;
  }
  if (els.adminPartsSlotPills) {
    const counts = state.adminPartsSlotCounts || {};
    const subjFilter = state.adminPartsFilterSubject;
    const allCount = Number(counts.all ?? state.adminPartsUnfilteredTotal ?? state.adminPartsTotal ?? 0);
    const pillItems = [{ key: "", label: i18n.t("admin.partsSlotAll", { count: allCount }), count: allCount, isAll: true }];
    if (STUDIO_SUBJECT_TYPES.includes(subjFilter)) {
      for (const spec of getSlotSpecsForSubject(subjFilter)) {
        const cnt = Number(counts[spec.key] || 0);
        const lbl = getSlotLabelForSubject(spec, subjFilter, loc);
        pillItems.push({ key: spec.key, label: `${lbl} (${cnt})`, count: cnt, isAll: false });
      }
    } else {
      const seen = new Set();
      const combined = [
        ...getSlotSpecsForSubject("character").map((s) => ({ spec: s, subj: "character" })),
        ...getSlotSpecsForSubject("monster").map((s) => ({ spec: s, subj: "monster" })),
        ...getSlotSpecsForSubject("scene").map((s) => ({ spec: s, subj: "scene" })),
        ...getSlotSpecsForSubject("prop").map((s) => ({ spec: s, subj: "prop" })),
      ];
      for (const { spec, subj } of combined) {
        if (seen.has(spec.key)) continue;
        seen.add(spec.key);
        const cnt = Number(counts[spec.key] || 0);
        if (cnt <= 0 && state.adminPartsFilterSlot !== spec.key) continue;
        const lbl = getSlotLabelForSubject(spec, subj, loc);
        pillItems.push({ key: spec.key, label: `${lbl} (${cnt})`, count: cnt, isAll: false });
      }
    }
    const syncSlotPill = (btn, it) => {
      btn.textContent = it.label;
      const isAct = state.adminPartsFilterSlot === it.key;
      const emptyCls = !it.isAll && it.count === 0 ? " is-empty" : "";
      btn.className = isAct ? `pill-btn active${emptyCls}` : `pill-btn${emptyCls}`;
    };
    reconcileKeyedChildren(els.adminPartsSlotPills, pillItems, {
      getKey: (it) => it.key || "__all__",
      createNode: (it) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.addEventListener("click", () => {
          if (state.adminPartsFilterSlot === it.key) return;
          state.adminPartsFilterSlot = it.key;
          loadAdminParts();
        });
        syncSlotPill(btn, it);
        return btn;
      },
      updateNode: syncSlotPill,
    });
  }
  if (els.adminPartsViewToggle) {
    const viewMode = state.adminPartsViewMode === "flat" ? "flat" : "grouped";
    for (const btn of els.adminPartsViewToggle.querySelectorAll("[data-parts-view]")) {
      const active = btn.dataset.partsView === viewMode;
      btn.className = active ? "pill-btn active" : "pill-btn";
      btn.setAttribute("aria-selected", String(active));
    }
  }
  els.adminLearnedPartsEmpty.hidden = state.adminParts.length > 0;
  const viewMode = state.adminPartsViewMode === "flat" ? "flat" : "grouped";
  const hideRowSourceBtn = viewMode === "grouped";
  const syncLearnedPartRow = (row, p) => {
    const subj = normalizeStudioSubject(p.subjectType);
    const specs = getSlotSpecsForSubject(subj);
    const spec = specs.find((s) => s.key === p.slotKey);
    const slotLbl = spec ? getSlotLabelForSubject(spec, subj, loc) : p.slotKey;
    const partTitle = String(p.shortLabel || p.short || p.title || p.description || "").trim().slice(0, 24);
    row.querySelector(".learned-part-title").textContent = `★ ${partTitle || slotLbl}`;
    const tags = [
      i18n.t(`cat.${subj}`),
      slotLbl,
      p.theme,
      p.gender || p.bodyType,
      p.style,
    ].filter(Boolean);
    row.querySelector(".learned-part-badge").textContent = tags.join(" · ");

    const sourceBtn = row.querySelector(".learned-part-source-btn");
    if (!hideRowSourceBtn && p.sourceEntryId) {
      sourceBtn.hidden = false;
      const srcImg = sourceBtn.querySelector(".learned-part-source-thumb");
      if (p.sourceThumbUrl) {
        srcImg.hidden = false;
        if (srcImg.dataset.src !== p.sourceThumbUrl) {
          srcImg.dataset.src = p.sourceThumbUrl;
          srcImg.src = p.sourceThumbUrl;
        }
      } else {
        srcImg.hidden = true;
      }
      const shortSrc = String(p.sourceEntryTitle || "").trim().slice(0, 14);
      sourceBtn.querySelector(".learned-part-source-label").textContent = shortSrc
        ? `${i18n.t("admin.partsSourceCard")} · ${shortSrc}`
        : i18n.t("admin.partsSourceCard");
      sourceBtn.title = i18n.t("studio.slotSourceTip", { title: p.sourceEntryTitle || p.sourceEntryId });
    } else {
      sourceBtn.hidden = true;
    }

    const isEditing = state.adminEditingPartId === p.id && Boolean(state.adminEditingPartDraft);
    row.classList.toggle("is-editing", isEditing);
    const editBtn = row.querySelector(".learned-part-edit");
    editBtn.textContent = isEditing ? i18n.t("common.cancel") : i18n.t("admin.partsEditBtn");
    row.querySelector(".learned-part-del").textContent = i18n.t("tasks.delete");
    const descEl = row.querySelector(".learned-part-desc");
    descEl.textContent = p.description;
    descEl.hidden = isEditing;

    const editor = row.querySelector(".learned-part-editor");
    editor.hidden = !isEditing;
    if (isEditing) {
      const draft = state.adminEditingPartDraft;
      const slotSel = editor.querySelector("select.learned-part-edit-slot");
      reconcileKeyedChildren(slotSel, specs, {
        getKey: (s) => s.key,
        createNode: (s) => {
          const opt = document.createElement("option");
          opt.value = s.key;
          opt.textContent = getSlotLabelForSubject(s, p.subjectType, loc);
          return opt;
        },
        updateNode: (opt, s) => {
          opt.value = s.key;
          opt.textContent = getSlotLabelForSubject(s, p.subjectType, loc);
        },
      });
      if (slotSel.value !== draft.slotKey) slotSel.value = draft.slotKey;

      const labelInp = editor.querySelector(".learned-part-edit-label");
      labelInp.placeholder = i18n.t("admin.partsFieldLabel");
      if (document.activeElement !== labelInp) labelInp.value = draft.shortLabel || "";

      const themeInp = editor.querySelector(".learned-part-edit-theme");
      themeInp.placeholder = i18n.t("admin.partsFieldTheme");
      if (document.activeElement !== themeInp) themeInp.value = draft.theme || "";

      const tagInp = editor.querySelector(".learned-part-edit-tag");
      tagInp.placeholder =
        subj === "monster"
          ? i18n.t("admin.partsFieldBodyType")
          : subj === "scene"
            ? i18n.t("studio.filterSceneType")
            : subj === "prop"
              ? i18n.t("studio.filterPropType")
              : i18n.t("admin.partsFieldGender");
      const tagVal = subj === "character" ? draft.gender || "" : draft.bodyType || "";
      if (document.activeElement !== tagInp) tagInp.value = tagVal;

      const styleInp = editor.querySelector(".learned-part-edit-style");
      styleInp.placeholder = i18n.t("admin.partsFieldStyle");
      if (document.activeElement !== styleInp) styleInp.value = draft.style || "";

      const descTa = editor.querySelector(".learned-part-edit-desc");
      descTa.placeholder = i18n.t("admin.partsFieldDesc");
      if (document.activeElement !== descTa) descTa.value = draft.description || "";

      editor.querySelector(".learned-part-edit-cancel").textContent = i18n.t("common.cancel");
      const saveBtn = editor.querySelector(".learned-part-edit-save");
      saveBtn.textContent = state.adminPartEditSaving ? i18n.t("entry.savingBtn") : i18n.t("admin.partsSaveEditBtn");
      saveBtn.disabled = Boolean(state.adminPartEditSaving);
    }
  };
  const createLearnedPartRow = (p) => {
    const row = document.createElement("div");
    row.className = "learned-part-item";
    const head = document.createElement("div");
    head.className = "learned-part-head";
    const metaWrap = document.createElement("div");
    metaWrap.className = "row-actions learned-part-meta-wrap";
    const titleEl = document.createElement("strong");
    titleEl.className = "learned-part-title";
    const badgeEl = document.createElement("span");
    badgeEl.className = "entry-meta-chip learned-part-badge";
    metaWrap.append(titleEl, badgeEl);

    const actWrap = document.createElement("div");
    actWrap.className = "row-actions learned-part-actions";
    const sourceBtn = document.createElement("button");
    sourceBtn.type = "button";
    sourceBtn.className = "btn btn-ghost btn-xs learned-part-source-btn";
    sourceBtn.hidden = true;
    const sourceImg = document.createElement("img");
    sourceImg.className = "learned-part-source-thumb";
    sourceImg.alt = "";
    sourceImg.loading = "lazy";
    sourceImg.hidden = true;
    const sourceLbl = document.createElement("span");
    sourceLbl.className = "learned-part-source-label";
    sourceBtn.append(sourceImg, sourceLbl);
    sourceBtn.addEventListener("click", () => {
      const latest = state.adminParts.find((x) => x.id === p.id) || p;
      if (latest.sourceEntryId) openCatalogEntryById(latest.sourceEntryId);
    });
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-ghost btn-xs learned-part-edit";
    editBtn.addEventListener("click", () => {
      const latest = state.adminParts.find((x) => x.id === p.id) || p;
      startEditAdminPart(latest);
    });
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-ghost btn-xs learned-part-del";
    delBtn.addEventListener("click", () => deleteAdminPart(p.id));
    actWrap.append(sourceBtn, editBtn, delBtn);
    head.append(metaWrap, actWrap);

    const desc = document.createElement("p");
    desc.className = "learned-part-desc";

    const editor = document.createElement("div");
    editor.className = "learned-part-editor";
    editor.hidden = true;
    const editGrid = document.createElement("div");
    editGrid.className = "learned-part-edit-grid";
    const slotSel = document.createElement("select");
    slotSel.className = "select learned-part-edit-slot";
    slotSel.addEventListener("change", () => {
      if (state.adminEditingPartId === p.id && state.adminEditingPartDraft) {
        state.adminEditingPartDraft.slotKey = slotSel.value;
      }
    });
    const labelInp = document.createElement("input");
    labelInp.type = "text";
    labelInp.className = "input learned-part-edit-label";
    labelInp.maxLength = 40;
    labelInp.addEventListener("input", () => {
      if (state.adminEditingPartId === p.id && state.adminEditingPartDraft) {
        state.adminEditingPartDraft.shortLabel = labelInp.value;
      }
    });
    const themeInp = document.createElement("input");
    themeInp.type = "text";
    themeInp.className = "input learned-part-edit-theme";
    themeInp.maxLength = 40;
    themeInp.addEventListener("input", () => {
      if (state.adminEditingPartId === p.id && state.adminEditingPartDraft) {
        state.adminEditingPartDraft.theme = themeInp.value;
      }
    });
    const tagInp = document.createElement("input");
    tagInp.type = "text";
    tagInp.className = "input learned-part-edit-tag";
    tagInp.maxLength = 40;
    tagInp.addEventListener("input", () => {
      if (state.adminEditingPartId === p.id && state.adminEditingPartDraft) {
        if (normalizeStudioSubject(p.subjectType) === "character") state.adminEditingPartDraft.gender = tagInp.value;
        else state.adminEditingPartDraft.bodyType = tagInp.value;
      }
    });
    const styleInp = document.createElement("input");
    styleInp.type = "text";
    styleInp.className = "input learned-part-edit-style";
    styleInp.maxLength = 40;
    styleInp.addEventListener("input", () => {
      if (state.adminEditingPartId === p.id && state.adminEditingPartDraft) {
        state.adminEditingPartDraft.style = styleInp.value;
      }
    });
    editGrid.append(slotSel, labelInp, themeInp, tagInp, styleInp);

    const descTa = document.createElement("textarea");
    descTa.className = "textarea learned-part-edit-desc";
    descTa.rows = 2;
    descTa.addEventListener("input", () => {
      if (state.adminEditingPartId === p.id && state.adminEditingPartDraft) {
        state.adminEditingPartDraft.description = descTa.value;
      }
    });

    const editFoot = document.createElement("div");
    editFoot.className = "learned-part-edit-actions";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn btn-ghost btn-xs learned-part-edit-cancel";
    cancelBtn.addEventListener("click", () => cancelEditAdminPart());
    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "btn btn-primary btn-xs learned-part-edit-save";
    saveBtn.addEventListener("click", () => saveAdminPartEdit(p.id));
    editFoot.append(cancelBtn, saveBtn);
    editor.append(editGrid, descTa, editFoot);

    row.append(head, desc, editor);
    syncLearnedPartRow(row, p);
    return row;
  };

  if (els.adminLearnedPartsList.dataset.viewMode !== viewMode) {
    els.adminLearnedPartsList.replaceChildren();
    els.adminLearnedPartsList.dataset.viewMode = viewMode;
  }
  els.adminLearnedPartsList.classList.toggle("is-grouped", viewMode === "grouped");

  if (viewMode === "flat") {
    reconcileKeyedChildren(els.adminLearnedPartsList, state.adminParts, {
      getKey: (p) => p.id,
      createNode: createLearnedPartRow,
      updateNode: syncLearnedPartRow,
    });
  } else {
    const groupsMap = new Map();
    for (const p of state.adminParts) {
      const srcId = String(p.sourceEntryId || "").trim();
      const key = srcId ? `entry:${srcId}` : "__orphan__";
      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          key,
          sourceEntryId: srcId,
          isOrphan: !srcId,
          title: srcId ? String(p.sourceEntryTitle || srcId).trim() : i18n.t("admin.partsGroupOrphanTitle"),
          thumbUrl: p.sourceThumbUrl || "",
          items: [],
        });
      }
      const g = groupsMap.get(key);
      if (!g.thumbUrl && p.sourceThumbUrl) g.thumbUrl = p.sourceThumbUrl;
      if (srcId && p.sourceEntryTitle && g.title === srcId) g.title = String(p.sourceEntryTitle).trim();
      g.items.push(p);
    }
    const groups = [...groupsMap.values()];

    const syncPartsGroupNode = (groupEl, g) => {
      groupEl._groupData = g;
      const isCollapsed = state.adminPartsCollapsedGroups.has(g.key);
      const isConfirmingClear = state.adminPartsClearConfirmKey === g.key;
      const isDeleting = state.adminPartsDeletingGroupKey === g.key;
      groupEl.classList.toggle("is-collapsed", isCollapsed);
      groupEl.classList.toggle("is-orphan", g.isOrphan);

      const thumbImg = groupEl.querySelector(".parts-group-thumb");
      const thumbFallback = groupEl.querySelector(".parts-group-thumb-fallback");
      if (g.thumbUrl) {
        thumbImg.hidden = false;
        thumbFallback.hidden = true;
        if (thumbImg.dataset.src !== g.thumbUrl) {
          thumbImg.dataset.src = g.thumbUrl;
          thumbImg.src = g.thumbUrl;
        }
      } else {
        thumbImg.hidden = true;
        thumbFallback.hidden = false;
        thumbFallback.textContent = g.isOrphan ? "TXT" : "CARD";
      }

      groupEl.querySelector(".parts-group-title").textContent = g.title;
      groupEl.querySelector(".parts-group-count").textContent = i18n.t("admin.partsGroupCount", {
        count: g.items.length,
      });

      const metaTags = [];
      const seenMeta = new Set();
      for (const item of g.items) {
        const subjLbl = i18n.t(`cat.${normalizeStudioSubject(item.subjectType)}`);
        for (const t of [subjLbl, item.theme, item.gender || item.bodyType, item.style]) {
          const clean = String(t || "").trim();
          if (clean && !seenMeta.has(clean)) {
            seenMeta.add(clean);
            metaTags.push(clean);
          }
          if (metaTags.length >= 5) break;
        }
        if (metaTags.length >= 5) break;
      }
      groupEl.querySelector(".parts-group-meta").textContent = g.isOrphan
        ? i18n.t("admin.partsGroupOrphanMeta")
        : metaTags.join(" · ");

      const openBtn = groupEl.querySelector(".parts-group-open-btn");
      openBtn.hidden = g.isOrphan;
      openBtn.textContent = i18n.t("admin.partsGroupOpenSource");

      const toggleBtn = groupEl.querySelector(".parts-group-toggle-btn");
      toggleBtn.setAttribute("aria-expanded", String(!isCollapsed));
      toggleBtn.textContent = isCollapsed ? i18n.t("admin.partsGroupExpand") : i18n.t("admin.partsGroupCollapse");

      const clearBtn = groupEl.querySelector(".parts-group-clear-btn");
      clearBtn.disabled = Boolean(state.adminPartsDeletingGroupKey);
      clearBtn.classList.toggle("is-confirming", isConfirmingClear);
      clearBtn.textContent = isDeleting
        ? i18n.t("entry.savingBtn")
        : isConfirmingClear
          ? i18n.t("admin.partsGroupClearConfirmBtn", { count: g.items.length })
          : i18n.t("admin.partsGroupClearBtn");

      const bodyEl = groupEl.querySelector(".parts-group-body");
      bodyEl.hidden = isCollapsed;
      reconcileKeyedChildren(bodyEl, g.items, {
        getKey: (p) => p.id,
        createNode: createLearnedPartRow,
        updateNode: syncLearnedPartRow,
      });
    };

    reconcileKeyedChildren(els.adminLearnedPartsList, groups, {
      getKey: (g) => g.key,
      createNode: (g) => {
        const art = document.createElement("article");
        art.className = "parts-source-group";
        art.dataset.sourceGroupKey = g.key;

        const head = document.createElement("div");
        head.className = "parts-group-head";

        const left = document.createElement("div");
        left.className = "parts-group-identity";
        const thumbWrap = document.createElement("div");
        thumbWrap.className = "parts-group-thumb-wrap";
        const thumbImg = document.createElement("img");
        thumbImg.className = "parts-group-thumb";
        thumbImg.alt = "";
        thumbImg.loading = "lazy";
        thumbImg.hidden = true;
        const thumbFallback = document.createElement("span");
        thumbFallback.className = "parts-group-thumb-fallback";
        thumbWrap.append(thumbImg, thumbFallback);

        const copy = document.createElement("div");
        copy.className = "parts-group-copy";
        const titleLine = document.createElement("div");
        titleLine.className = "parts-group-title-line";
        const titleEl = document.createElement("strong");
        titleEl.className = "parts-group-title";
        const countEl = document.createElement("span");
        countEl.className = "badge parts-group-count";
        titleLine.append(titleEl, countEl);
        const metaEl = document.createElement("p");
        metaEl.className = "muted parts-group-meta";
        copy.append(titleLine, metaEl);
        left.append(thumbWrap, copy);

        const acts = document.createElement("div");
        acts.className = "row-actions parts-group-actions";
        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "btn btn-ghost btn-xs parts-group-open-btn";
        openBtn.addEventListener("click", () => {
          const cur = art._groupData;
          if (cur?.sourceEntryId) openCatalogEntryById(cur.sourceEntryId);
        });
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "btn btn-ghost btn-xs parts-group-toggle-btn";
        toggleBtn.addEventListener("click", () => {
          const cur = art._groupData;
          if (!cur) return;
          if (state.adminPartsCollapsedGroups.has(cur.key)) state.adminPartsCollapsedGroups.delete(cur.key);
          else state.adminPartsCollapsedGroups.add(cur.key);
          syncAdminPartsView();
        });
        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "btn btn-ghost btn-xs parts-group-clear-btn";
        clearBtn.addEventListener("click", () => {
          const cur = art._groupData;
          if (!cur || !cur.items.length) return;
          if (state.adminPartsClearConfirmKey !== cur.key) {
            state.adminPartsClearConfirmKey = cur.key;
            syncAdminPartsView();
            return;
          }
          deleteAdminPartsGroup(
            cur.key,
            cur.items.map((x) => x.id)
          );
        });
        acts.append(openBtn, toggleBtn, clearBtn);
        head.append(left, acts);

        const body = document.createElement("div");
        body.className = "parts-group-body";

        art.append(head, body);
        syncPartsGroupNode(art, g);
        return art;
      },
      updateNode: syncPartsGroupNode,
    });
  }
}

async function loadAdminAnalytics(days = state.adminAnalytics.days) {
  if (!isAdmin() || isLocalMode()) return;
  const targetDays = [1, 7, 30].includes(Number(days)) ? Number(days) : 7;
  state.adminAnalytics.days = targetDays;
  state.adminAnalytics.loading = true;
  const token = adminAnalyticsEpoch.next();
  const authCtx = captureAuthContext();
  syncAdminAnalyticsRangePills();
  try {
    const res = await api(`/api/v1/prompts/admin/analytics?days=${targetDays}`);
    if (!adminAnalyticsEpoch.isCurrent(token) || !authCtx.isStillCurrent() || !isAdmin()) return;
    state.adminAnalytics.data = res || null;
    state.adminAnalytics.loading = false;
    syncAdminAnalyticsView();
  } catch (err) {
    if (!adminAnalyticsEpoch.isCurrent(token) || !authCtx.isStillCurrent()) return;
    state.adminAnalytics.loading = false;
    showToast(err.message, true);
  }
}

function syncAdminAnalyticsRangePills() {
  if (!els.adminAnalyticsRangePills) return;
  const active = String(state.adminAnalytics.days || 7);
  for (const btn of els.adminAnalyticsRangePills.querySelectorAll("[data-analytics-days]")) {
    const isAct = btn.dataset.analyticsDays === active;
    btn.className = isAct ? "pill-btn active" : "pill-btn";
    btn.setAttribute("aria-selected", String(isAct));
  }
}

function syncAdminAnalyticsView() {
  syncAdminAnalyticsRangePills();
  if (!els.adminAnalyticsKpis || !els.adminAnalyticsTrend) return;
  const data = state.adminAnalytics.data;
  if (!data) return;

  const s = data.summary || {};
  const isZh = i18n.getLocale().startsWith("zh");
  if (els.adminAnalyticsRangeLabel) {
    els.adminAnalyticsRangeLabel.textContent =
      data.rangeStart === data.rangeEnd ? data.rangeEnd : `${data.rangeStart} ~ ${data.rangeEnd}`;
  }

  const kpis = [
    {
      id: "pv",
      label: i18n.t("admin.analyticsKpiPv"),
      value: String(s.pv || 0),
      sub: isZh ? `游客 ${s.guestPv || 0} · 成员 ${s.memberPv || 0}` : `Guest ${s.guestPv || 0} · Member ${s.memberPv || 0}`,
    },
    {
      id: "uv",
      label: i18n.t("admin.analyticsKpiUv"),
      value: String(s.uv || 0),
      sub: isZh ? `工作台访问 ${s.studioVisits || 0}` : `Studio visits ${s.studioVisits || 0}`,
    },
    {
      id: "detail",
      label: i18n.t("admin.analyticsKpiDetail"),
      value: `${s.detailViews || 0}`,
      sub: `${i18n.t("admin.analyticsColCtr")} ${s.clickRate || 0}%`,
    },
    {
      id: "copy",
      label: i18n.t("admin.analyticsKpiCopy"),
      value: `${s.promptCopies || 0}`,
      sub: isZh ? `详情复制率 ${s.copyRate || 0}%` : `Copy rate ${s.copyRate || 0}%`,
    },
    {
      id: "likes",
      label: i18n.t("admin.analyticsKpiLikes"),
      value: `${s.totalLikes || 0}`,
      sub: isZh ? `游客 ${s.guestLikes || 0} · 成员 ${s.memberLikes || 0}` : `Guest ${s.guestLikes || 0} · Member ${s.memberLikes || 0}`,
    },
    {
      id: "login",
      label: i18n.t("admin.analyticsKpiLogin"),
      value: `${s.loginSuccesses || 0} / ${s.loginOpens || 0}`,
      sub: isZh ? `转化率 ${s.loginRate || 0}%` : `Conversion ${s.loginRate || 0}%`,
    },
  ];

  const syncKpi = (card, k) => {
    card.querySelector(".analytics-kpi-label").textContent = k.label;
    card.querySelector(".analytics-kpi-value").textContent = k.value;
    card.querySelector(".analytics-kpi-sub").textContent = k.sub;
  };
  reconcileKeyedChildren(els.adminAnalyticsKpis, kpis, {
    getKey: (k) => k.id,
    createNode: (k) => {
      const card = document.createElement("div");
      card.className = "analytics-kpi-card";
      const l = document.createElement("span");
      l.className = "analytics-kpi-label";
      const v = document.createElement("strong");
      v.className = "analytics-kpi-value";
      const sub = document.createElement("span");
      sub.className = "analytics-kpi-sub";
      card.append(l, v, sub);
      syncKpi(card, k);
      return card;
    },
    updateNode: syncKpi,
  });

  // Daily trend bars
  const daily = Array.isArray(data.daily) ? [...data.daily].reverse() : [];
  const maxPv = Math.max(1, ...daily.map((d) => Math.max(Number(d.pv || 0), Number(d.detailViews || 0))));
  const syncTrendRow = (row, d) => {
    row.querySelector(".analytics-trend-day").textContent = d.day;
    const pvPct = Math.min(100, Math.round((Number(d.pv || 0) / maxPv) * 100));
    const clickPct = Math.min(100, Math.round((Number(d.detailViews || 0) / maxPv) * 100));
    row.querySelector(".analytics-bar-fill.is-main").style.width = `${pvPct}%`;
    row.querySelector(".analytics-bar-fill.is-sub").style.width = `${clickPct}%`;
    const m = row.querySelector(".analytics-trend-metrics");
    m.replaceChildren();
    const parts = [
      [i18n.t("admin.analyticsColPv"), String(d.pv || 0)],
      [i18n.t("admin.analyticsColUv"), String(d.uv || 0)],
      [i18n.t("admin.analyticsColDetail"), String(d.detailViews || 0)],
      [i18n.t("admin.analyticsColCopy"), String(d.promptCopies || 0)],
      [i18n.t("admin.analyticsColCtr"), `${d.clickRate || 0}%`],
    ];
    for (const [lbl, val] of parts) {
      const span = document.createElement("span");
      span.append(`${lbl} `);
      const strong = document.createElement("strong");
      strong.textContent = val;
      span.append(strong);
      m.append(span);
    }
  };
  reconcileKeyedChildren(els.adminAnalyticsTrend, daily, {
    getKey: (d) => d.day,
    createNode: (d) => {
      const row = document.createElement("div");
      row.className = "analytics-trend-row";
      const dayEl = document.createElement("span");
      dayEl.className = "analytics-trend-day";
      const track = document.createElement("div");
      track.className = "analytics-bar-track";
      const fillMain = document.createElement("div");
      fillMain.className = "analytics-bar-fill is-main";
      const fillSub = document.createElement("div");
      fillSub.className = "analytics-bar-fill is-sub";
      track.append(fillMain, fillSub);
      const metrics = document.createElement("div");
      metrics.className = "analytics-trend-metrics";
      row.append(dayEl, track, metrics);
      syncTrendRow(row, d);
      return row;
    },
    updateNode: syncTrendRow,
  });

  // Traffic sources list
  const sources = Array.isArray(data.sources) ? data.sources : [];
  if (els.adminAnalyticsSourcesEmpty) els.adminAnalyticsSourcesEmpty.hidden = sources.length > 0;
  const syncSrcRow = (row, src) => {
    row.querySelector(".analytics-src-label").textContent = src.sourceLabel || src.sourceKey;
    const hostEl = row.querySelector(".analytics-rank-host");
    hostEl.textContent = src.refHost || "";
    hostEl.hidden = !src.refHost;
    row.querySelector(".analytics-rank-nums").innerHTML = "";
    const nums = row.querySelector(".analytics-rank-nums");
    const pvStrong = document.createElement("strong");
    pvStrong.textContent = `${src.visits || 0} (${src.sharePct || 0}%)`;
    nums.append(
      pvStrong,
      ` · ${i18n.t("admin.analyticsColUv")} ${src.uv || 0} · ${i18n.t("admin.analyticsColDetail")} ${src.detailViews || 0} · ${i18n.t("admin.analyticsColCopy")} ${src.promptCopies || 0}`
    );
    row.querySelector(".analytics-bar-fill").style.width = `${Math.min(100, Math.round(src.sharePct || 0))}%`;
  };
  reconcileKeyedChildren(els.adminAnalyticsSources, sources, {
    getKey: (src) => `${src.sourceKey}|${src.refHost || ""}`,
    createNode: (src) => {
      const row = document.createElement("div");
      row.className = "analytics-rank-row";
      const top = document.createElement("div");
      top.className = "analytics-rank-top";
      const titleWrap = document.createElement("div");
      titleWrap.className = "analytics-rank-title-wrap";
      const lbl = document.createElement("strong");
      lbl.className = "analytics-src-label";
      const host = document.createElement("span");
      host.className = "analytics-rank-host";
      titleWrap.append(lbl, host);
      const nums = document.createElement("span");
      nums.className = "analytics-rank-nums";
      top.append(titleWrap, nums);
      const track = document.createElement("div");
      track.className = "analytics-bar-track";
      const fill = document.createElement("div");
      fill.className = "analytics-bar-fill";
      track.append(fill);
      row.append(top, track);
      syncSrcRow(row, src);
      return row;
    },
    updateNode: syncSrcRow,
  });

  // Promo tracking links
  if (els.adminAnalyticsPromoLinks) {
    const links = Array.isArray(data.trackingLinks) ? data.trackingLinks : [];
    const syncPromoBtn = (btn, link) => {
      btn.textContent = `${link.label} · ?${link.param}`;
      btn.title = link.url;
      btn.dataset.url = link.url;
    };
    reconcileKeyedChildren(els.adminAnalyticsPromoLinks, links, {
      getKey: (l) => l.key,
      createNode: (l) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-secondary btn-xs analytics-promo-btn";
        btn.addEventListener("click", () => {
          if (btn.dataset.url) copyText(btn.dataset.url);
        });
        syncPromoBtn(btn, l);
        return btn;
      },
      updateNode: syncPromoBtn,
    });
  }

  // Top 20 hot entries
  const topEntries = Array.isArray(data.topEntries) ? data.topEntries : [];
  if (els.adminAnalyticsTopEmpty) els.adminAnalyticsTopEmpty.hidden = topEntries.length > 0;
  const maxEntryViews = Math.max(1, ...topEntries.map((e) => Number(e.detailViews || 0)));
  const syncEntryRow = (row, item) => {
    const btn = row.querySelector(".admin-gp-title-btn");
    btn.textContent = item.title || item.entryId;
    btn.dataset.entryId = item.entryId;
    const catBadge = row.querySelector(".analytics-entry-cat");
    catBadge.textContent = item.category ? i18n.t(`cat.${item.category}`) : "";
    catBadge.hidden = !item.category;
    const gpBadge = row.querySelector(".analytics-entry-gp");
    gpBadge.textContent = i18n.t("admin.analyticsGuestFreeTag");
    gpBadge.hidden = !item.guestPublic;
    const nums = row.querySelector(".analytics-rank-nums");
    nums.replaceChildren();
    const clickStrong = document.createElement("strong");
    clickStrong.textContent = `${i18n.t("admin.analyticsColDetail")} ${item.detailViews || 0}`;
    nums.append(
      clickStrong,
      ` · ${i18n.t("admin.analyticsColCopy")} ${item.promptCopies || 0} (${item.copyRate || 0}%) · ♥ ${item.periodLikes || 0}`
    );
    row.querySelector(".analytics-bar-fill").style.width = `${Math.min(100, Math.round((Number(item.detailViews || 0) / maxEntryViews) * 100))}%`;
  };
  reconcileKeyedChildren(els.adminAnalyticsTopEntries, topEntries, {
    getKey: (item) => item.entryId,
    createNode: (item) => {
      const row = document.createElement("div");
      row.className = "analytics-rank-row";
      const top = document.createElement("div");
      top.className = "analytics-rank-top";
      const titleWrap = document.createElement("div");
      titleWrap.className = "analytics-rank-title-wrap";
      const titleBtn = document.createElement("button");
      titleBtn.type = "button";
      titleBtn.className = "admin-gp-title-btn";
      titleBtn.addEventListener("click", () => {
        if (titleBtn.dataset.entryId) openCatalogEntryById(titleBtn.dataset.entryId);
      });
      const catBadge = document.createElement("span");
      catBadge.className = "badge analytics-entry-cat";
      const gpBadge = document.createElement("span");
      gpBadge.className = "badge status-approved analytics-entry-gp";
      titleWrap.append(titleBtn, catBadge, gpBadge);
      const nums = document.createElement("span");
      nums.className = "analytics-rank-nums";
      top.append(titleWrap, nums);
      const track = document.createElement("div");
      track.className = "analytics-bar-track";
      const fill = document.createElement("div");
      fill.className = "analytics-bar-fill";
      track.append(fill);
      row.append(top, track);
      syncEntryRow(row, item);
      return row;
    },
    updateNode: syncEntryRow,
  });
}

async function loadAdminUsers() {
  if (!isAdmin() || isLocalMode()) return;
  const authCtx = captureAuthContext();
  try {
    const usrRes = await api("/api/v1/admin/users?limit=200");
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    state.adminUsers = usrRes?.items || [];
    syncAdminUsersView();
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

function syncAdminUsersView() {
  if (!els.adminUsersList) return;
  const isZh = i18n.getLocale().startsWith("zh");
  const users = state.adminUsers || [];
  const syncUserRow = (row, u) => {
    row.querySelector(".usr-email").textContent = u.email || u.username;
    const roleEl = row.querySelector(".usr-role");
    const isTrial = u.role === "trial";
    roleEl.textContent = String(u.role || "user").toUpperCase();
    roleEl.className =
      u.role === "admin"
        ? "badge status-approved usr-role"
        : isTrial
          ? "badge status-pending usr-role"
          : "badge usr-role";
    const metaEl = row.querySelector(".usr-meta");
    const devCap = isTrial ? 1 : 2;
    let trialMeta = "";
    if (isTrial) {
      const tq = u.trialQuota || {};
      const expAt = Number(u.expiresAt || tq.expiresAt || 0);
      const hrs = expAt > Date.now() ? Math.max(1, Math.ceil((expAt - Date.now()) / 3600000)) : 0;
      const imgUsed = Number(tq.imagesUsed ?? 0);
      const imgLim = Number(tq.imageLimit ?? 10);
      const aiUsed = Number(tq.aiUsed ?? 0);
      const aiLim = Number(tq.aiLimit ?? 20);
      trialMeta = isZh
        ? hrs > 0
          ? ` · 剩 ${hrs}h · 图 ${imgUsed}/${imgLim} · AI ${aiUsed}/${aiLim}`
          : ` · 试用已到期 · 图 ${imgUsed}/${imgLim}`
        : hrs > 0
          ? ` · ${hrs}h left · Img ${imgUsed}/${imgLim} · AI ${aiUsed}/${aiLim}`
          : ` · Trial expired · Img ${imgUsed}/${imgLim}`;
    }
    metaEl.textContent = isZh
      ? `${u.nickname || ""} · 活跃设备 ${u.activeSessions ?? 0}/${devCap}${trialMeta} · ${u.status === "disabled" ? "已停用" : "正常"}`
      : `${u.nickname || ""} · Devices ${u.activeSessions ?? 0}/${devCap}${trialMeta} · ${u.status}`;
    const extendBtn = row.querySelector(".btn-usr-extend");
    extendBtn.hidden = !isTrial;
    extendBtn.textContent = "+24h";
    const upgradeBtn = row.querySelector(".btn-usr-upgrade");
    upgradeBtn.hidden = !isTrial;
    upgradeBtn.textContent = isZh ? "转为正式" : "Upgrade";
    const toggleBtn = row.querySelector(".btn-usr-toggle");
    toggleBtn.hidden = u.role === "admin";
    toggleBtn.textContent = u.status === "disabled" ? (isZh ? "恢复启用" : "Enable") : (isZh ? "停用账号" : "Disable");
    toggleBtn.className = u.status === "disabled" ? "btn btn-sm btn-secondary btn-usr-toggle" : "btn btn-sm btn-danger btn-usr-toggle";
  };
  reconcileKeyedChildren(els.adminUsersList, users, {
    getKey: (u) => u.id,
    createNode: (u) => {
      const row = document.createElement("div");
      row.className = "list-row";
      const left = document.createElement("div");
      left.style.display = "flex";
      left.style.alignItems = "center";
      left.style.gap = "8px";
      left.style.flexWrap = "wrap";
      const email = document.createElement("strong");
      email.className = "usr-email";
      const role = document.createElement("span");
      role.className = "badge usr-role";
      const meta = document.createElement("span");
      meta.className = "muted usr-meta";
      left.append(email, role, meta);
      const actions = document.createElement("div");
      actions.className = "usr-actions";
      const extendBtn = document.createElement("button");
      extendBtn.type = "button";
      extendBtn.className = "btn btn-sm btn-ghost btn-usr-extend";
      extendBtn.addEventListener("click", async () => {
        const latest = state.adminUsers.find((x) => x.id === u.id) || u;
        try {
          await api(`/api/v1/admin/users/${encodeURIComponent(latest.id)}`, {
            method: "PATCH",
            body: { action: "extend", extraHours: 24 },
          });
          showToast(isZh ? "已延长 24 小时试用" : "Extended trial by 24h");
          await loadAdminUsers();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      const upgradeBtn = document.createElement("button");
      upgradeBtn.type = "button";
      upgradeBtn.className = "btn btn-sm btn-secondary btn-usr-upgrade";
      upgradeBtn.addEventListener("click", async () => {
        const latest = state.adminUsers.find((x) => x.id === u.id) || u;
        try {
          await api(`/api/v1/admin/users/${encodeURIComponent(latest.id)}`, {
            method: "PATCH",
            body: { action: "upgrade" },
          });
          showToast(isZh ? "已转为永久正式会员" : "Upgraded to permanent member");
          await loadAdminUsers();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "btn btn-sm btn-danger btn-usr-toggle";
      toggleBtn.addEventListener("click", async () => {
        const latest = state.adminUsers.find((x) => x.id === u.id) || u;
        const nextStatus = latest.status === "disabled" ? "active" : "disabled";
        try {
          await api(`/api/v1/admin/users/${encodeURIComponent(latest.id)}`, {
            method: "PATCH",
            body: { status: nextStatus },
          });
          showToast(isZh ? "成员状态已更新" : "Member status updated");
          await loadAdminUsers();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      actions.append(extendBtn, upgradeBtn, toggleBtn);
      row.append(left, actions);
      syncUserRow(row, u);
      return row;
    },
    updateNode: syncUserRow,
  });
}

function applyGuestPublicStateLocally(entryId, guestPublic) {
  const flag = Boolean(guestPublic);
  if (state.activeDetailEntry && state.activeDetailEntry.id === entryId) {
    state.activeDetailEntry = { ...state.activeDetailEntry, guestPublic: flag };
    syncEntryDetailModal();
  }
  const catIdx = state.catalog.items.findIndex((x) => x.id === entryId);
  if (catIdx >= 0) {
    state.catalog.items[catIdx] = { ...state.catalog.items[catIdx], guestPublic: flag };
    syncCatalogGrid();
  }
  const gp = state.adminGuestPublic;
  const gpIdx = gp.items.findIndex((x) => x.id === entryId);
  if (gpIdx >= 0) {
    gp.items[gpIdx] = { ...gp.items[gpIdx], guestPublic: flag };
    if ((gp.scope === "public" && !flag) || (gp.scope === "private" && flag)) {
      gp.items.splice(gpIdx, 1);
      gp.total = Math.max(0, Number(gp.total || 0) - 1);
      gp.selectedIds.delete(entryId);
    }
  }
}

async function loadAdminGuestPublic({ append = false } = {}) {
  if (isLocalMode() || !isAdmin() || !els.adminGpList) return;
  const token = adminGuestPublicEpoch.next();
  const authCtx = captureAuthContext();
  const gp = state.adminGuestPublic;
  const offset = append ? gp.items.length : 0;
  if (append) {
    gp.loadingMore = true;
    syncAdminGuestPublicView();
  }
  const q = new URLSearchParams();
  q.set("scope", gp.scope || "public");
  if (gp.category) q.set("category", gp.category);
  if (gp.q.trim()) q.set("q", gp.q.trim());
  q.set("limit", "40");
  q.set("offset", String(offset));
  try {
    const res = await api(`/api/v1/prompts/admin/entries/guest-public?${q.toString()}`);
    if (!adminGuestPublicEpoch.isCurrent(token) || !authCtx.isStillCurrent() || !isAdmin()) return;
    const incoming = Array.isArray(res?.items) ? res.items : [];
    if (append) {
      const seen = new Set(gp.items.map((x) => x.id));
      gp.items = [...gp.items, ...incoming.filter((x) => !seen.has(x.id))];
    } else {
      gp.items = incoming;
      const visibleSet = new Set(gp.items.map((x) => x.id));
      for (const id of [...gp.selectedIds]) {
        if (!visibleSet.has(id)) gp.selectedIds.delete(id);
      }
    }
    gp.total = Number(res?.total ?? gp.items.length);
    gp.guestPublicCount = Number(res?.guestPublicCount ?? 0);
    gp.totalApprovedCount = Number(res?.totalApprovedCount ?? 0);
    gp.loadingMore = false;
    syncAdminGuestPublicView();
  } catch (err) {
    if (!adminGuestPublicEpoch.isCurrent(token) || !authCtx.isStillCurrent()) return;
    gp.loadingMore = false;
    syncAdminGuestPublicView();
    showToast(err.message, true);
  }
}

async function toggleSingleGuestPublic(entryId, nextVal) {
  if (!isAdmin() || !entryId) return;
  const authCtx = captureAuthContext();
  const flag = Boolean(nextVal);
  try {
    const updated = await api(`/api/v1/prompts/admin/entries/${encodeURIComponent(entryId)}`, {
      method: "PATCH",
      body: { guestPublic: flag },
    });
    if (!authCtx.isStillCurrent()) return;
    applyGuestPublicStateLocally(entryId, updated?.guestPublic ?? flag);
    if (typeof state.adminGuestPublic.guestPublicCount === "number") {
      // Refresh exact counts from facets without jarring scroll/modal
      const facets = await api("/api/v1/prompts/facets").catch(() => null);
      if (facets && authCtx.isStillCurrent()) {
        state.catalog.facets = facets;
        state.adminGuestPublic.guestPublicCount = Number(facets.guestPublicCount ?? state.adminGuestPublic.guestPublicCount);
        state.adminGuestPublic.totalApprovedCount = Number(facets.totalApprovedCount ?? state.adminGuestPublic.totalApprovedCount);
        syncOnlineGuestBanner();
      }
    }
    syncAdminGuestPublicView();
    showToast(i18n.t(flag ? "detail.guestPublicEnabledToast" : "detail.guestPublicDisabledToast"));
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

async function batchUpdateGuestPublic(entryIds, nextVal) {
  if (!isAdmin() || !entryIds?.length) return;
  const authCtx = captureAuthContext();
  const gp = state.adminGuestPublic;
  gp.busy = true;
  syncAdminGuestPublicView();
  try {
    const res = await api("/api/v1/prompts/admin/entries/guest-public/batch", {
      method: "POST",
      body: { entryIds, guestPublic: Boolean(nextVal) },
    });
    if (!authCtx.isStillCurrent()) return;
    for (const id of entryIds) {
      applyGuestPublicStateLocally(id, Boolean(nextVal));
    }
    gp.selectedIds.clear();
    gp.guestPublicCount = Number(res?.guestPublicCount ?? gp.guestPublicCount);
    gp.totalApprovedCount = Number(res?.totalApprovedCount ?? gp.totalApprovedCount);
    gp.busy = false;
    showToast(
      i18n.t("admin.gpBatchUpdatedToast", {
        updated: res?.updated ?? entryIds.length,
        publicCount: gp.guestPublicCount,
      })
    );
    await Promise.all([loadAdminGuestPublic(), loadFacets()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    gp.busy = false;
    syncAdminGuestPublicView();
    showToast(err.message, true);
  }
}

async function openRecentGuestPublic(count) {
  if (!isAdmin()) return;
  const authCtx = captureAuthContext();
  const gp = state.adminGuestPublic;
  gp.busy = true;
  syncAdminGuestPublicView();
  try {
    const res = await api("/api/v1/prompts/admin/entries/guest-public/recent", {
      method: "POST",
      body: { count: Number(count) || 20, guestPublic: true },
    });
    if (!authCtx.isStillCurrent()) return;
    gp.guestPublicCount = Number(res?.guestPublicCount ?? gp.guestPublicCount);
    gp.totalApprovedCount = Number(res?.totalApprovedCount ?? gp.totalApprovedCount);
    gp.busy = false;
    showToast(
      i18n.t("admin.gpBatchUpdatedToast", {
        updated: res?.updated ?? 0,
        publicCount: gp.guestPublicCount,
      })
    );
    await Promise.all([loadAdminGuestPublic(), loadCatalog(), loadFacets()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    gp.busy = false;
    syncAdminGuestPublicView();
    showToast(err.message, true);
  }
}

function syncAdminGuestPublicView() {
  if (isLocalMode() || !els.adminGpList) return;
  const gp = state.adminGuestPublic;
  if (els.adminGpCountBadge) {
    els.adminGpCountBadge.textContent = i18n.t("admin.gpCountFmt", {
      publicCount: gp.guestPublicCount,
      totalCount: gp.totalApprovedCount,
    });
  }
  if (els.adminGpScopePills) {
    for (const btn of els.adminGpScopePills.querySelectorAll("[data-gp-scope]")) {
      const active = btn.dataset.gpScope === gp.scope;
      btn.className = active ? "pill-btn active" : "pill-btn";
      btn.setAttribute("aria-selected", String(active));
    }
  }
  const visibleIds = gp.items.map((x) => x.id);
  const selectedVisibleCount = visibleIds.filter((id) => gp.selectedIds.has(id)).length;
  if (els.adminGpSelectAll) {
    els.adminGpSelectAll.checked = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
    els.adminGpSelectAll.indeterminate = selectedVisibleCount > 0 && selectedVisibleCount < visibleIds.length;
    els.adminGpSelectAll.disabled = visibleIds.length === 0 || gp.busy;
  }
  if (els.adminGpSelectedText) {
    els.adminGpSelectedText.textContent = i18n.t("admin.gpSelectAll", { selected: gp.selectedIds.size });
  }
  if (els.btnAdminGpBatchOn) els.btnAdminGpBatchOn.disabled = gp.selectedIds.size === 0 || gp.busy;
  if (els.btnAdminGpBatchOff) els.btnAdminGpBatchOff.disabled = gp.selectedIds.size === 0 || gp.busy;
  if (els.btnAdminGpRecentOn) els.btnAdminGpRecentOn.disabled = gp.busy;

  if (els.adminGpEmpty) {
    els.adminGpEmpty.textContent = i18n.t(gp.scope === "public" && !gp.q.trim() ? "admin.gpEmptyPublic" : "admin.gpEmptyAll");
    els.adminGpEmpty.hidden = gp.items.length > 0;
  }
  if (els.adminGpMoreWrap) {
    const hasMore = gp.items.length < gp.total;
    els.adminGpMoreWrap.hidden = !hasMore;
    if (hasMore && els.btnAdminGpLoadMore) {
      els.btnAdminGpLoadMore.textContent = i18n.t("admin.gpLoadMore", { loaded: gp.items.length, total: gp.total });
      els.btnAdminGpLoadMore.disabled = Boolean(gp.loadingMore);
    }
  }

  const updateRow = (row, item) => {
    const isPub = Boolean(item.guestPublic);
    row.className = isPub ? "admin-gp-row is-public" : "admin-gp-row";
    const cb = row.querySelector(".admin-gp-check");
    cb.checked = gp.selectedIds.has(item.id);
    cb.disabled = gp.busy;

    const thumbBtn = row.querySelector(".admin-gp-thumb-btn");
    const firstImg = item.images?.[0];
    if (firstImg) {
      let img = thumbBtn.querySelector("img");
      if (!img) {
        thumbBtn.replaceChildren();
        img = document.createElement("img");
        img.className = "admin-gp-thumb-img";
        img.loading = "lazy";
        thumbBtn.appendChild(img);
      }
      if (img.dataset.imgId !== firstImg.id) {
        img.src = firstImg.thumbUrl;
        img.alt = item.title;
        img.dataset.imgId = firstImg.id;
      }
    } else if (!thumbBtn.querySelector(".admin-gp-thumb-empty")) {
      thumbBtn.replaceChildren();
      const empty = document.createElement("span");
      empty.className = "admin-gp-thumb-empty";
      empty.textContent = "—";
      thumbBtn.appendChild(empty);
    }

    const titleBtn = row.querySelector(".admin-gp-title-btn");
    titleBtn.textContent = item.title;
    titleBtn.title = item.title;

    const metaParts = [i18n.t(`cat.${item.category}`)];
    if (item.meta?.theme) metaParts.push(item.meta.theme);
    if (item.meta?.style) metaParts.push(item.meta.style);
    if (item.createdAt) metaParts.push(String(item.createdAt).slice(0, 10));
    row.querySelector(".admin-gp-sub").textContent = metaParts.join(" · ");

    const badge = row.querySelector(".admin-gp-status-badge");
    badge.className = isPub ? "badge entry-guest-public-badge admin-gp-status-badge" : "badge admin-gp-status-badge";
    badge.textContent = i18n.t(isPub ? "admin.gpRowPublicTag" : "admin.gpRowPrivateTag");

    const toggleBtn = row.querySelector(".admin-gp-toggle-btn");
    toggleBtn.className = isPub ? "btn btn-ghost btn-xs admin-gp-toggle-btn" : "btn btn-secondary btn-xs admin-gp-toggle-btn";
    toggleBtn.textContent = i18n.t(isPub ? "admin.gpRowSetOff" : "admin.gpRowSetOn");
    toggleBtn.disabled = gp.busy;
  };

  reconcileKeyedChildren(els.adminGpList, gp.items, {
    getKey: (item) => item.id,
    createNode: (item) => {
      const row = document.createElement("div");
      row.className = "admin-gp-row";
      const left = document.createElement("div");
      left.className = "admin-gp-row-left";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "admin-gp-check";
      cb.addEventListener("change", () => {
        if (cb.checked) gp.selectedIds.add(item.id);
        else gp.selectedIds.delete(item.id);
        syncAdminGuestPublicView();
      });

      const thumbBtn = document.createElement("button");
      thumbBtn.type = "button";
      thumbBtn.className = "admin-gp-thumb-btn";
      thumbBtn.addEventListener("click", () => openCatalogEntryById(item.id));

      const meta = document.createElement("div");
      meta.className = "admin-gp-meta";
      const titleBtn = document.createElement("button");
      titleBtn.type = "button";
      titleBtn.className = "admin-gp-title-btn";
      titleBtn.addEventListener("click", () => openCatalogEntryById(item.id));
      const sub = document.createElement("span");
      sub.className = "admin-gp-sub";
      meta.append(titleBtn, sub);

      left.append(cb, thumbBtn, meta);

      const right = document.createElement("div");
      right.className = "admin-gp-row-right";
      const badge = document.createElement("span");
      badge.className = "badge admin-gp-status-badge";
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "btn btn-secondary btn-xs admin-gp-toggle-btn";
      toggleBtn.addEventListener("click", async () => {
        const latest = gp.items.find((x) => x.id === item.id) || item;
        toggleBtn.disabled = true;
        await toggleSingleGuestPublic(latest.id, !latest.guestPublic);
        toggleBtn.disabled = false;
      });
      right.append(badge, toggleBtn);

      row.append(left, right);
      updateRow(row, item);
      return row;
    },
    updateNode: updateRow,
  });
}

async function loadAdminLocalEntries({ append = false } = {}) {
  if (!isLocalMode() || !isAdmin() || !els.adminLocalEntriesList) return;
  const token = adminLocalEntriesEpoch.next();
  const authCtx = captureAuthContext();
  const le = state.adminLocalEntries;
  const offset = append ? le.items.length : 0;
  if (append) {
    le.loadingMore = true;
    syncAdminLocalEntriesView();
  }
  const q = new URLSearchParams();
  q.set("moderationStatus", "approved");
  if (le.category) q.set("category", le.category);
  if (le.q.trim()) q.set("q", le.q.trim());
  q.set("limit", "40");
  q.set("offset", String(offset));
  try {
    const res = await api(`/api/v1/prompts/entries?${q.toString()}`);
    if (!adminLocalEntriesEpoch.isCurrent(token) || !authCtx.isStillCurrent() || !isAdmin()) return;
    const incoming = Array.isArray(res?.items) ? res.items : [];
    if (append) {
      const seen = new Set(le.items.map((x) => x.id));
      le.items = [...le.items, ...incoming.filter((x) => !seen.has(x.id))];
    } else {
      le.items = incoming;
    }
    le.total = Number(res?.total ?? le.items.length);
    le.loadingMore = false;
    syncAdminLocalEntriesView();
  } catch (err) {
    if (!adminLocalEntriesEpoch.isCurrent(token) || !authCtx.isStillCurrent()) return;
    le.loadingMore = false;
    syncAdminLocalEntriesView();
    showToast(err.message, true);
  }
}

async function deleteEntryFromLocalManager(entryId) {
  if (!isLocalMode() || !isAdmin() || !entryId) return;
  const authCtx = captureAuthContext();
  try {
    await api(`/api/v1/prompts/admin/entries/${encodeURIComponent(entryId)}`, { method: "DELETE" });
    if (!authCtx.isStillCurrent()) return;
    if (state.activeDetailEntry?.id === entryId) {
      if (els.modalEntry?.open) els.modalEntry.close();
      state.activeDetailEntry = null;
    }
    state.catalog.items = state.catalog.items.filter((x) => x.id !== entryId);
    state.catalog.total = Math.max(0, Number(state.catalog.total || 0) - 1);
    state.adminLocalEntries.items = state.adminLocalEntries.items.filter((x) => x.id !== entryId);
    state.adminLocalEntries.total = Math.max(0, Number(state.adminLocalEntries.total || 0) - 1);
    for (const list of [state.tasks, state.studioImageTasks]) {
      for (let i = 0; i < list.length; i++) {
        if (list[i]?.catalogEntry?.id === entryId) {
          list[i] = { ...list[i], catalogEntry: null };
        }
      }
    }
    syncCatalogGrid();
    syncTasksViews();
    syncAdminLocalEntriesView();
    showToast(i18n.t("detail.entryDeletedToast"));
    await Promise.all([loadFacets(), canGenerate() ? loadTasks() : Promise.resolve(), loadStudioParts()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

function syncAdminLocalEntriesView() {
  if (!isLocalMode() || !els.adminLocalEntriesList) return;
  const le = state.adminLocalEntries;
  if (els.adminLocalEntriesCount) {
    els.adminLocalEntriesCount.textContent = i18n.t("admin.localEntriesCountFmt", { total: le.total });
  }
  if (els.adminLocalEntriesEmpty) {
    els.adminLocalEntriesEmpty.textContent = i18n.t("admin.localEntriesEmpty");
    els.adminLocalEntriesEmpty.hidden = le.items.length > 0;
  }
  if (els.adminLocalEntriesMoreWrap) {
    const hasMore = le.items.length < le.total;
    els.adminLocalEntriesMoreWrap.hidden = !hasMore;
    if (hasMore && els.btnAdminLocalEntriesLoadMore) {
      els.btnAdminLocalEntriesLoadMore.textContent = i18n.t("admin.gpLoadMore", { loaded: le.items.length, total: le.total });
      els.btnAdminLocalEntriesLoadMore.disabled = Boolean(le.loadingMore);
    }
  }

  const updateRow = (row, item) => {
    const thumbBtn = row.querySelector(".admin-gp-thumb-btn");
    const firstImg = item.images?.[0];
    if (firstImg) {
      let img = thumbBtn.querySelector("img");
      if (!img) {
        thumbBtn.replaceChildren();
        img = document.createElement("img");
        img.className = "admin-gp-thumb-img";
        img.loading = "lazy";
        thumbBtn.appendChild(img);
      }
      if (img.dataset.imgId !== firstImg.id) {
        img.src = firstImg.thumbUrl;
        img.alt = item.title;
        img.dataset.imgId = firstImg.id;
      }
    } else if (!thumbBtn.querySelector(".admin-gp-thumb-empty")) {
      thumbBtn.replaceChildren();
      const empty = document.createElement("span");
      empty.className = "admin-gp-thumb-empty";
      empty.textContent = "—";
      thumbBtn.appendChild(empty);
    }

    const titleBtn = row.querySelector(".admin-gp-title-btn");
    titleBtn.textContent = item.title;
    titleBtn.title = item.title;

    const metaParts = [i18n.t(`cat.${item.category}`)];
    if (item.meta?.theme) metaParts.push(item.meta.theme);
    if (item.meta?.style) metaParts.push(item.meta.style);
    if (item.createdAt) metaParts.push(String(item.createdAt).slice(0, 10));
    row.querySelector(".admin-gp-sub").textContent = metaParts.join(" · ");

    const viewBtn = row.querySelector(".admin-local-view-btn");
    viewBtn.textContent = i18n.t("admin.localEntriesViewBtn");

    const delBtn = row.querySelector(".admin-local-del-btn");
    if (delBtn.dataset.armed !== item.id) {
      delBtn.className = "btn btn-ghost btn-xs btn-danger-ghost admin-local-del-btn";
      delBtn.textContent = i18n.t("admin.localEntriesDeleteBtn");
    }
  };

  reconcileKeyedChildren(els.adminLocalEntriesList, le.items, {
    getKey: (item) => item.id,
    createNode: (item) => {
      const row = document.createElement("div");
      row.className = "admin-gp-row";
      const left = document.createElement("div");
      left.className = "admin-gp-row-left";

      const thumbBtn = document.createElement("button");
      thumbBtn.type = "button";
      thumbBtn.className = "admin-gp-thumb-btn";
      thumbBtn.addEventListener("click", () => openCatalogEntryById(item.id));

      const meta = document.createElement("div");
      meta.className = "admin-gp-meta";
      const titleBtn = document.createElement("button");
      titleBtn.type = "button";
      titleBtn.className = "admin-gp-title-btn";
      titleBtn.addEventListener("click", () => openCatalogEntryById(item.id));
      const sub = document.createElement("span");
      sub.className = "admin-gp-sub";
      meta.append(titleBtn, sub);

      left.append(thumbBtn, meta);

      const right = document.createElement("div");
      right.className = "admin-gp-row-right";
      const viewBtn = document.createElement("button");
      viewBtn.type = "button";
      viewBtn.className = "btn btn-secondary btn-xs admin-local-view-btn";
      viewBtn.addEventListener("click", () => openCatalogEntryById(item.id));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-ghost btn-xs btn-danger-ghost admin-local-del-btn";
      let resetTimer = null;
      delBtn.addEventListener("click", async () => {
        if (delBtn.dataset.armed !== item.id) {
          delBtn.dataset.armed = item.id;
          delBtn.className = "btn btn-xs btn-danger-confirm admin-local-del-btn";
          delBtn.textContent = i18n.t("admin.localEntriesDeleteConfirm");
          if (resetTimer) clearTimeout(resetTimer);
          resetTimer = setTimeout(() => {
            if (delBtn.dataset.armed === item.id) {
              delBtn.dataset.armed = "";
              delBtn.className = "btn btn-ghost btn-xs btn-danger-ghost admin-local-del-btn";
              delBtn.textContent = i18n.t("admin.localEntriesDeleteBtn");
            }
          }, 4500);
          return;
        }
        if (resetTimer) clearTimeout(resetTimer);
        delBtn.disabled = true;
        await deleteEntryFromLocalManager(item.id);
        delBtn.disabled = false;
      });

      right.append(viewBtn, delBtn);
      row.append(left, right);
      updateRow(row, item);
      return row;
    },
    updateNode: updateRow,
  });
}

async function loadAdminData() {
  if (!isAdmin()) return;
  const token = adminEpoch.next();
  const recipesToken = adminRecipesEpoch.next();
  const aToken = authEpoch.current();
  const local = isLocalMode();
  try {
    const gp = state.adminGuestPublic;
    const gpQ = new URLSearchParams();
    gpQ.set("scope", gp.scope || "public");
    if (gp.category) gpQ.set("category", gp.category);
    if (gp.q.trim()) gpQ.set("q", gp.q.trim());
    gpQ.set("limit", "40");
    gpQ.set("offset", "0");

    const le = state.adminLocalEntries;
    const leQ = new URLSearchParams();
    leQ.set("moderationStatus", "approved");
    if (le.category) leQ.set("category", le.category);
    if (le.q.trim()) leQ.set("q", le.q.trim());
    leQ.set("limit", "40");
    leQ.set("offset", "0");

    const recQ = new URLSearchParams();
    if (state.adminRecipesSubject && state.adminRecipesSubject !== "all") {
      recQ.set("subjectType", state.adminRecipesSubject);
    }
    if (state.adminRecipesStatus && state.adminRecipesStatus !== "all") {
      recQ.set("status", state.adminRecipesStatus);
    }
    if (state.adminRecipesSearch.trim()) {
      recQ.set("q", state.adminRecipesSearch.trim());
    }

    const reqs = [
      local ? Promise.resolve({ items: [] }) : api("/api/v1/prompts/entries?moderationStatus=pending&limit=50"),
      api("/api/v1/prompts/admin/ai-config"),
      api("/api/v1/prompts/admin/config-health"),
      api("/api/v1/prompts/admin/parts"),
      api(`/api/v1/prompts/admin/recipes${recQ.toString() ? `?${recQ.toString()}` : ""}`),
      local ? api(`/api/v1/prompts/entries?${leQ.toString()}`) : api(`/api/v1/prompts/admin/entries/guest-public?${gpQ.toString()}`),
    ];
    if (!local) {
      reqs.push(api("/api/v1/admin/users?limit=200"));
    }
    const [pending, aiConfig, configHealth, partsRes, recipesRes, entriesMgrRes, usrRes] = await Promise.all(reqs);
    if (!adminEpoch.isCurrent(token) || !authEpoch.isCurrent(aToken) || !isAdmin()) return;
    state.pendingEntries = pending.items || [];
    state.adminAiConfig = aiConfig;
    state.adminConfigHealth = configHealth;
    state.adminParts = partsRes?.items || [];
    state.adminPartsTotal = Number(partsRes?.total ?? state.adminParts.length);
    if (adminRecipesEpoch.isCurrent(recipesToken)) {
      state.adminRecipes = recipesRes?.items || [];
      if (recipesRes?.counts) state.adminRecipesCounts = recipesRes.counts;
      if (recipesRes?.subjectCounts) state.adminRecipesSubjectCounts = recipesRes.subjectCounts;
    }
    if (local && entriesMgrRes) {
      le.items = Array.isArray(entriesMgrRes.items) ? entriesMgrRes.items : [];
      le.total = Number(entriesMgrRes.total ?? le.items.length);
      le.loadingMore = false;
    } else if (!local && entriesMgrRes) {
      gp.items = Array.isArray(entriesMgrRes.items) ? entriesMgrRes.items : [];
      gp.total = Number(entriesMgrRes.total ?? gp.items.length);
      gp.guestPublicCount = Number(entriesMgrRes.guestPublicCount ?? 0);
      gp.totalApprovedCount = Number(entriesMgrRes.totalApprovedCount ?? 0);
      gp.loadingMore = false;
    }
    if (usrRes) state.adminUsers = usrRes.items || [];
    if (!state.adminChatModels.length && Array.isArray(aiConfig?.recommendedChatModels)) {
      state.adminChatModels = aiConfig.recommendedChatModels;
    }
    syncAdminViews();
    if (!state.adminImagePricesAutoSynced && state.adminAiConfig?.imagePresets?.length) {
      state.adminImagePricesAutoSynced = true;
      syncAdminImagePresetPrices({ forceRefresh: false, showToastOnDone: false });
    }
  } catch (err) {
    if (!adminEpoch.isCurrent(token) || !authEpoch.isCurrent(aToken)) return;
    showToast(err.message, true);
  }
}

function formatTestClock() {
  const now = new Date();
  return [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
}

function renderAdminKeyTestResult(el, info) {
  if (!el) return;
  if (!info) {
    el.hidden = true;
    el.className = "ai-test-result";
    el.replaceChildren();
    return;
  }
  const statusClass =
    info.status === "ok" ? "is-ok" : info.status === "error" ? "is-error" : "is-testing";
  const prefix = info.status === "ok" ? "✓" : info.status === "error" ? "✕" : "…";
  el.hidden = false;
  el.className = `ai-test-result ${statusClass}`;
  let mainSpan = el.querySelector(".ai-test-result-main");
  let timeSpan = el.querySelector(".ai-test-result-time");
  if (!mainSpan || !timeSpan) {
    el.replaceChildren();
    mainSpan = document.createElement("span");
    mainSpan.className = "ai-test-result-main";
    timeSpan = document.createElement("span");
    timeSpan.className = "ai-test-result-time";
    el.append(mainSpan, timeSpan);
  }
  const unsavedHint = info.status === "ok" && info.unsaved
    ? (i18n.getLocale().startsWith("zh") ? "（尚未保存，请点击右上角「保存设置」）" : " (Unsaved — click Save Settings)")
    : "";
  mainSpan.textContent = `${prefix} ${info.message}${unsavedHint}`;
  timeSpan.textContent = info.time || "";
}

function syncAdminKeyTestResults() {
  renderAdminKeyTestResult(els.adminYirTestResult, state.adminKeyTest?.yir || null);
  renderAdminKeyTestResult(els.adminRhTestResult, state.adminKeyTest?.rh || null);
}

const LLM_USD_TO_CNY = 7.2;

function formatLlmShortPriceMeta(m) {
  if (!m) return "";
  if (m.free) return i18n.t("admin.llmPriceFree");
  const hasIn = m.inputPer1M !== null && m.inputPer1M !== undefined && Number.isFinite(Number(m.inputPer1M));
  const hasOut = m.outputPer1M !== null && m.outputPer1M !== undefined && Number.isFinite(Number(m.outputPer1M));
  if (!hasIn || !hasOut) return "";
  return i18n.t("admin.llmPriceMetaPerM", {
    inUsd: formatUsdPrice(Number(m.inputPer1M)),
    outUsd: formatUsdPrice(Number(m.outputPer1M)),
  });
}

function formatCnyApprox(val) {
  const n = Number(val || 0);
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n < 10) return n.toFixed(2);
  return n.toFixed(1);
}

function formatLlmDiscountTag(discountRate, isZh) {
  const r = Number(discountRate);
  if (!Number.isFinite(r) || r <= 0 || r >= 0.995) return "";
  if (isZh) {
    const fold = Number((r * 10).toFixed(1));
    return i18n.t("admin.llmDiscountTag", { fold });
  }
  const pct = Math.round((1 - r) * 100);
  return i18n.t("admin.llmDiscountTag", { pct });
}

function getMergedAdminChatModels() {
  const cfg = state.adminAiConfig;
  const chatList = state.adminChatModels.length ? state.adminChatModels : cfg?.recommendedChatModels || [];
  const merged = [...chatList];
  if (cfg?.chatModelId && !merged.some((m) => m.id === cfg.chatModelId)) {
    merged.unshift({
      id: cfg.chatModelId,
      label: cfg.chatModelId,
      vision: typeof cfg.visionCapable === "boolean" ? cfg.visionCapable : undefined,
    });
  }
  return merged;
}

function syncAdminChatModelMeta(modelsOverride = null) {
  const box = els.adminChatModelMeta;
  if (!box) return;
  const list = Array.isArray(modelsOverride) ? modelsOverride : getMergedAdminChatModels();
  const selectedId = String(els.adminChatModel?.value || state.adminAiConfig?.chatModelId || "").trim();
  const m = list.find((item) => item.id === selectedId) || (selectedId ? { id: selectedId } : null);
  if (!m) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  let rowEl = box.querySelector(":scope > .ai-llm-price-row");
  let primaryEl = rowEl?.querySelector(":scope > .ai-llm-price-primary");
  let estEl = rowEl?.querySelector(":scope > .ai-llm-price-est");
  let tagsEl = box.querySelector(":scope > .ai-llm-price-tags");
  if (!rowEl || !primaryEl || !estEl || !tagsEl) {
    rowEl = document.createElement("div");
    rowEl.className = "ai-llm-price-row";
    primaryEl = document.createElement("span");
    primaryEl.className = "ai-llm-price-primary";
    estEl = document.createElement("span");
    estEl.className = "ai-llm-price-est";
    rowEl.append(primaryEl, estEl);
    tagsEl = document.createElement("div");
    tagsEl.className = "ai-llm-price-tags";
    box.replaceChildren(rowEl, tagsEl);
  }

  const isZh = i18n.getLocale().startsWith("zh");
  const hasIn = m.inputPer1M !== null && m.inputPer1M !== undefined && Number.isFinite(Number(m.inputPer1M));
  const hasOut = m.outputPer1M !== null && m.outputPer1M !== undefined && Number.isFinite(Number(m.outputPer1M));
  if (m.free) {
    primaryEl.textContent = i18n.t("admin.llmPriceFree");
    estEl.hidden = true;
    estEl.textContent = "";
  } else if (hasIn && hasOut) {
    const inUsdNum = Number(m.inputPer1M);
    const outUsdNum = Number(m.outputPer1M);
    primaryEl.textContent = i18n.t("admin.llmPriceLine", {
      inUsd: formatUsdPrice(inUsdNum),
      outUsd: formatUsdPrice(outUsdNum),
      inCny: formatCnyApprox(inUsdNum * LLM_USD_TO_CNY),
      outCny: formatCnyApprox(outUsdNum * LLM_USD_TO_CNY),
    });
    const estUsd = (inUsdNum * 2500 + outUsdNum * 1000) / 1_000_000;
    const estCny = estUsd * LLM_USD_TO_CNY;
    estEl.hidden = false;
    estEl.textContent = i18n.t("admin.llmEstPerCall", {
      usd: formatUsdPrice(estUsd),
      cny: formatCnyApprox(estCny),
    });
  } else {
    primaryEl.textContent = i18n.t("admin.llmPriceUnknown");
    estEl.hidden = true;
    estEl.textContent = "";
  }

  const tags = [];
  if (hasIn && hasOut) {
    const discountText = formatLlmDiscountTag(m.discountRate, isZh);
    if (discountText) tags.push({ key: "discount", cls: "ai-llm-tag", text: discountText });
    tags.push({
      key: "source",
      cls: "ai-llm-tag",
      text: i18n.t(m.priceSource === "live" ? "admin.llmLivePriceTag" : "admin.llmRefPriceTag"),
    });
  }
  if (typeof m.vision === "boolean") {
    tags.push({
      key: "vision",
      cls: m.vision ? "ai-llm-tag is-vision" : "ai-llm-tag is-warn",
      text: i18n.t(m.vision ? "admin.llmVisionYes" : "admin.llmVisionNo"),
    });
  }
  if (m.reasoning) {
    tags.push({ key: "reasoning", cls: "ai-llm-tag", text: i18n.t("admin.llmReasoningTag") });
  }
  tags.push({ key: "id", cls: "ai-llm-tag is-id", text: `ID: ${m.id}` });

  reconcileKeyedChildren(tagsEl, tags, {
    getKey: (t) => t.key,
    createNode: (t) => {
      const sp = document.createElement("span");
      sp.className = t.cls;
      sp.textContent = t.text;
      return sp;
    },
    updateNode: (sp, t) => {
      if (sp.className !== t.cls) sp.className = t.cls;
      if (sp.textContent !== t.text) sp.textContent = t.text;
    },
  });
}

function syncAdminAiConfigView({ preserveChatSelection = false } = {}) {
  const cfg = state.adminAiConfig;
  if (!cfg || !els.adminAiPresetsRows) return;
  syncAdminKeyTestResults();
  if (els.adminRhKeyStatus) {
    if (cfg.apiKeyConfigured) {
      els.adminRhKeyStatus.className = "badge status-approved";
      els.adminRhKeyStatus.textContent = i18n.t("admin.keyConfiguredDb", { mask: cfg.apiKeyMask || "****" });
    } else if (cfg.envKeyConfigured) {
      els.adminRhKeyStatus.className = "badge status-approved";
      els.adminRhKeyStatus.textContent = i18n.t("admin.keyConfiguredEnv", { mask: cfg.apiKeyMask || "****" });
    } else {
      els.adminRhKeyStatus.className = "badge status-pending";
      els.adminRhKeyStatus.textContent = i18n.t("admin.keyNotConfigured");
    }
  }
  if (els.btnAdminClearRh) {
    els.btnAdminClearRh.hidden = !cfg.apiKeyConfigured;
  }
  if (els.adminYirKeyStatus) {
    if (cfg.yirApiKeyConfigured) {
      els.adminYirKeyStatus.className = "badge status-approved";
      els.adminYirKeyStatus.textContent = i18n.t("admin.keyConfiguredDb", { mask: cfg.yirApiKeyMask || "****" });
    } else if (cfg.yirEnvKeyConfigured) {
      els.adminYirKeyStatus.className = "badge status-approved";
      els.adminYirKeyStatus.textContent = i18n.t("admin.keyConfiguredEnv", { mask: cfg.yirApiKeyMask || "****" });
    } else {
      els.adminYirKeyStatus.className = "badge status-pending";
      els.adminYirKeyStatus.textContent = i18n.t("admin.yirNotConfigured");
    }
  }
  if (els.btnAdminClearYir) {
    els.btnAdminClearYir.hidden = !cfg.yirApiKeyConfigured;
  }
  const isZh = i18n.getLocale().startsWith("zh");
  if (els.adminYirStrategy) {
    const strategies = Array.isArray(cfg.yirRoutingStrategies) && cfg.yirRoutingStrategies.length
      ? cfg.yirRoutingStrategies
      : [
          { id: "lowest_price", labelZh: "最低价优先（自动比价省钱）", labelEn: "Lowest Price (Cheapest Route)" },
          { id: "auto", labelZh: "自动均衡（价格与稳定性平衡）", labelEn: "Auto Balanced" },
          { id: "fastest", labelZh: "速度优先（低延迟通道）", labelEn: "Fastest Latency" },
        ];
    reconcileKeyedChildren(els.adminYirStrategy, strategies, {
      getKey: (s) => s.id,
      createNode: (s) => {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = isZh ? s.labelZh : s.labelEn;
        return opt;
      },
      updateNode: (opt, s) => {
        opt.value = s.id;
        opt.textContent = isZh ? s.labelZh : s.labelEn;
      },
    });
    if (document.activeElement !== els.adminYirStrategy) {
      els.adminYirStrategy.value = cfg.yirRoutingStrategy || "lowest_price";
    }
  }
  if (els.adminYirMaxCost && document.activeElement !== els.adminYirMaxCost) {
    els.adminYirMaxCost.value = String(cfg.yirMaxCostUsd ?? 0);
  }

  syncAdminChatModelSelect({ preserveSelection: preserveChatSelection });

  const isZhPreset = i18n.getLocale().startsWith("zh");
  const presets = Array.isArray(cfg.imagePresets) ? cfg.imagePresets : [];
  syncAdminAiPresetRows(presets, isZhPreset);
}

// Chat model <select> + price bar only. Safe to call on locale switch: it never touches
// preset checkboxes / price inputs, so unsaved edits elsewhere in the panel survive.
function syncAdminChatModelSelect({ preserveSelection = false } = {}) {
  const cfg = state.adminAiConfig;
  if (!cfg || !els.adminChatModel) return;
  const isZh = i18n.getLocale().startsWith("zh");
  const shouldPreserveSelection = preserveSelection || state.adminChatModelDirty;
  const prevSelectedChatModel = shouldPreserveSelection ? els.adminChatModel.value : "";
  const mergedModels = getMergedAdminChatModels();
  const applyChatModelOption = (opt, m) => {
    const title = String(m.name || m.label || m.id).trim();
    const priceMeta = formatLlmShortPriceMeta(m);
    const desc = String((isZh ? m.descZh : m.descEn) || m.descZh || m.descEn || "").trim();
    const capParts = [];
    if (typeof m.vision === "boolean") {
      capParts.push(m.vision ? (isZh ? "支持看图" : "Vision") : isZh ? "纯文本" : "Text-only");
    }
    if (m.reasoning) {
      capParts.push(i18n.t("admin.llmReasoningTag"));
    }
    const summaryParts = [];
    if (desc) summaryParts.push(desc);
    else if (title !== m.id) summaryParts.push(m.id);
    if (capParts.length) summaryParts.push(capParts.join(" · "));
    const summary = summaryParts.join(" · ");

    opt.value = m.id;
    opt.dataset.label = title;
    opt.textContent = priceMeta ? `${title} · ${priceMeta}` : title;
    if (summary) opt.dataset.summary = summary;
    else delete opt.dataset.summary;
    if (priceMeta) opt.dataset.meta = priceMeta;
    else delete opt.dataset.meta;
  };
  reconcileKeyedChildren(els.adminChatModel, mergedModels, {
    getKey: (m) => m.id,
    createNode: (m) => {
      const opt = document.createElement("option");
      applyChatModelOption(opt, m);
      return opt;
    },
    updateNode: (opt, m) => {
      applyChatModelOption(opt, m);
    },
  });
  const nextChatModelId =
    shouldPreserveSelection && prevSelectedChatModel && mergedModels.some((m) => m.id === prevSelectedChatModel)
      ? prevSelectedChatModel
      : cfg.chatModelId || cfg.recommendedChatModels?.[0]?.id || "anthropic/claude-sonnet-5.5";
  els.adminChatModel.value = nextChatModelId;
  syncAdminChatModelMeta(mergedModels);
}

function syncAdminAiPresetRows(presets, isZhPreset) {
  // Only push a config value into an editable control when that config value actually changed
  // since the last sync. Re-syncs triggered by locale switches / admin refreshes must not wipe
  // unsaved checkbox or price edits (global UI continuity rule).
  const syncControlFromConfig = (control, nextValue, apply) => {
    if (!control) return;
    const nextKey = String(nextValue);
    if (control.dataset.syncedValue === nextKey) return;
    control.dataset.syncedValue = nextKey;
    apply(control);
  };
  const syncPresetRow = (row, p) => {
    const enabled = p.enabled !== false;
    syncControlFromConfig(row.querySelector(".ai-preset-enabled"), enabled, (cb) => {
      cb.checked = enabled;
    });
    row.querySelector(".ai-preset-label").textContent = p.label || p.key;
    row.querySelector(".ai-preset-ratio").textContent = p.aspectRatio || "16:9";
    const isDefault = Boolean(p.isDefault);
    syncControlFromConfig(row.querySelector(".ai-preset-default"), isDefault, (cb) => {
      cb.checked = isDefault;
    });
    row.querySelector(".ai-preset-default-text").textContent = i18n.t("admin.defaultModel");
    const descEl = row.querySelector(".ai-preset-desc");
    if (descEl) {
      const descText = String((isZhPreset ? p.descZh : p.descEn) || p.descZh || p.descEn || "").trim();
      descEl.textContent = descText;
      descEl.hidden = !descText;
    }
    const prices = p.priceByResolution && typeof p.priceByResolution === "object" ? p.priceByResolution : {};
    for (const [tier, cls] of [["1K", ".ai-preset-price-1k"], ["2K", ".ai-preset-price-2k"], ["4K", ".ai-preset-price-4k"]]) {
      const chip = row.querySelector(cls);
      if (!chip) continue;
      const val = Number(prices[tier] ?? 0);
      const nextTxt = val > 0 ? `${tier} ${formatUsdPrice(val)}` : `${tier} --`;
      if (chip.textContent !== nextTxt) chip.textContent = nextTxt;
    }
    const noteEl = row.querySelector(".ai-preset-price-note");
    if (noteEl) {
      noteEl.textContent = p.yirModel ? `ID: ${p.yirModel}` : "";
      noteEl.hidden = !noteEl.textContent;
    }
  };
  reconcileKeyedChildren(els.adminAiPresetsRows, presets, {
    getKey: (p) => p.key,
    createNode: (p) => {
      const row = document.createElement("div");
      row.className = "ai-preset-row";
      row.dataset.presetKey = p.key;

      const left = document.createElement("div");
      left.className = "ai-preset-left";
      const enLbl = document.createElement("label");
      enLbl.className = "checkbox-row";
      const enCb = document.createElement("input");
      enCb.type = "checkbox";
      enCb.className = "ai-preset-enabled";
      const title = document.createElement("strong");
      title.className = "ai-preset-label";
      enLbl.append(enCb, title);
      const ratioBadge = document.createElement("span");
      ratioBadge.className = "entry-meta-chip ai-preset-ratio";
      left.append(enLbl, ratioBadge);

      const right = document.createElement("div");
      right.className = "ai-preset-right";
      const defLbl = document.createElement("label");
      defLbl.className = "checkbox-row";
      const defRadio = document.createElement("input");
      defRadio.type = "radio";
      defRadio.name = "admin-ai-default-preset";
      defRadio.className = "ai-preset-default";
      const defTxt = document.createElement("span");
      defTxt.className = "ai-preset-default-text";
      defLbl.append(defRadio, defTxt);

      right.append(defLbl);

      const descEl = document.createElement("p");
      descEl.className = "ai-preset-desc muted";

      const pricesWrap = document.createElement("div");
      pricesWrap.className = "ai-preset-prices";
      for (const [, cls] of [["1K", "ai-preset-price-1k"], ["2K", "ai-preset-price-2k"], ["4K", "ai-preset-price-4k"]]) {
        const chip = document.createElement("span");
        chip.className = `ai-preset-price-chip ${cls}`;
        pricesWrap.append(chip);
      }
      const priceNote = document.createElement("span");
      priceNote.className = "ai-preset-price-note";
      pricesWrap.append(priceNote);

      row.append(left, right, descEl, pricesWrap);
      syncPresetRow(row, p);
      return row;
    },
    updateNode: syncPresetRow,
  });
}

function syncAdminViews() {
  els.adminPendingEmpty.textContent = i18n.t("admin.pendingEmpty");
  els.adminPendingEmpty.hidden = state.pendingEntries.length > 0;
  reconcileKeyedChildren(els.adminPendingList, state.pendingEntries, {
    getKey: (e) => e.id,
    createNode: (e) => {
      const row = document.createElement("div");
      row.className = "list-row";
      const info = document.createElement("div");
      const title = document.createElement("strong");
      const sub = document.createElement("p");
      sub.className = "muted";
      info.append(title, sub);
      const acts = document.createElement("div");
      acts.className = "row-actions";
      const approveBtn = document.createElement("button");
      approveBtn.type = "button";
      approveBtn.className = "btn btn-sm btn-primary";
      approveBtn.textContent = i18n.t("admin.approve");
      approveBtn.addEventListener("click", () => {
        const latest = state.pendingEntries.find((x) => x.id === e.id) || e;
        moderateEntry(latest.id, "approved", latest.revision);
      });
      const rejectBtn = document.createElement("button");
      rejectBtn.type = "button";
      rejectBtn.className = "btn btn-sm btn-danger";
      rejectBtn.textContent = i18n.t("admin.reject");
      rejectBtn.addEventListener("click", () => {
        const latest = state.pendingEntries.find((x) => x.id === e.id) || e;
        moderateEntry(latest.id, "rejected", latest.revision);
      });
      acts.append(approveBtn, rejectBtn);
      row.append(info, acts);
      title.textContent = `${e.title} (${e.category} · rev ${e.revision})`;
      sub.textContent = `@${e.authorUsername} · ${e.body.slice(0, 100)}`;
      return row;
    },
    updateNode: (row, e) => {
      row.children[0].children[0].textContent = `${e.title} (${e.category} · rev ${e.revision})`;
      row.children[0].children[1].textContent = `@${e.authorUsername} · ${e.body.slice(0, 100)}`;
    },
  });

  syncAdminGuestPublicView();
  syncAdminLocalEntriesView();
  syncAdminAiConfigView();
  syncAdminPartsView();
  syncAdminRecipesView();
  syncAdminUsersView();
  syncAdminAnalyticsView();
  syncAdminHealthView();
}

function getActiveLlmState() {
  const adminCfg = state.adminAiConfig;
  const studioCfg = state.studioConfig;
  const llmReady = adminCfg
    ? Boolean(adminCfg.apiKeyConfigured || adminCfg.envKeyConfigured)
    : Boolean(studioCfg?.llmConfigured);
  const chatModelId = adminCfg?.chatModelId || studioCfg?.chatModelId || "LLM";
  const visionCapable =
    typeof adminCfg?.visionCapable === "boolean"
      ? adminCfg.visionCapable
      : typeof studioCfg?.visionCapable === "boolean"
        ? studioCfg.visionCapable
        : false;
  return { llmReady, chatModelId, visionCapable };
}

async function loadAdminConfigHealth() {
  if (!isAdmin()) return;
  const authCtx = captureAuthContext();
  try {
    const report = await api("/api/v1/prompts/admin/config-health");
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    state.adminConfigHealth = report;
    syncAdminHealthView();
  } catch {
    // Non-blocking background refresh
  }
}

function syncAdminHealthView() {
  const report = state.adminConfigHealth;
  if (!els.adminHealthSummary || !els.adminHealthList) return;
  if (!report) {
    els.adminHealthSummary.replaceChildren();
    els.adminHealthList.replaceChildren();
    return;
  }
  const s = report.summary || {};
  const tiles = [
    { id: "ok", label: i18n.t("admin.healthTileOk"), val: `${s.okCount ?? 0} / ${s.total ?? 0}` },
    { id: "warn", label: i18n.t("admin.healthTileWarn"), val: String(s.warnCount ?? 0) },
    { id: "missing", label: i18n.t("admin.healthTileMissing"), val: String(s.missingCount ?? 0) },
  ];
  const syncTile = (box, t) => {
    box.children[0].textContent = t.label;
    box.children[1].textContent = t.val;
  };
  reconcileKeyedChildren(els.adminHealthSummary, tiles, {
    getKey: (t) => t.id,
    createNode: (t) => {
      const box = document.createElement("div");
      box.className = "summary-tile";
      const l = document.createElement("div");
      l.className = "label";
      const v = document.createElement("div");
      v.className = "val";
      box.append(l, v);
      syncTile(box, t);
      return box;
    },
    updateNode: syncTile,
  });

  const isZh = i18n.getLocale().startsWith("zh");
  const syncHealthRow = (card, item) => {
    card.querySelector(".health-title").textContent = isZh ? item.titleZh : item.titleEn;
    const reqTag = card.querySelector(".health-req-tag");
    reqTag.textContent = i18n.t(item.requiredForProd ? "admin.healthRequiredTag" : "admin.healthOptionalTag");
    const statusBadge = card.querySelector(".health-status-badge");
    if (item.status === "ok") {
      statusBadge.className = "badge health-status-badge health-badge-ok";
      statusBadge.textContent = i18n.t("admin.healthStatusOk");
    } else if (item.status === "warn") {
      statusBadge.className = "badge health-status-badge health-badge-warn";
      statusBadge.textContent = i18n.t("admin.healthStatusWarn");
    } else {
      statusBadge.className = "badge health-status-badge health-badge-missing";
      statusBadge.textContent = i18n.t("admin.healthStatusMissing");
    }
    card.querySelector(".health-card-detail").textContent = isZh ? item.detailZh : item.detailEn;
    const hint = card.querySelector(".health-env-hint");
    hint.textContent = item.envHint || "";
    hint.hidden = !item.envHint;
  };

  reconcileKeyedChildren(els.adminHealthList, report.items || [], {
    getKey: (it) => it.id,
    createNode: (item) => {
      const card = document.createElement("div");
      card.className = "health-card";
      const head = document.createElement("div");
      head.className = "health-card-head";
      const tg = document.createElement("div");
      tg.className = "health-card-title-group";
      const title = document.createElement("strong");
      title.className = "health-title";
      const reqTag = document.createElement("span");
      reqTag.className = "entry-meta-chip health-req-tag";
      tg.append(title, reqTag);
      const badge = document.createElement("span");
      badge.className = "badge health-status-badge";
      head.append(tg, badge);

      const detail = document.createElement("p");
      detail.className = "health-card-detail";
      const hint = document.createElement("code");
      hint.className = "health-env-hint";
      card.append(head, detail, hint);
      syncHealthRow(card, item);
      return card;
    },
    updateNode: syncHealthRow,
  });
}

async function moderateEntry(entryId, decision, expectedRevision) {
  const authCtx = captureAuthContext();
  try {
    await api(`/api/v1/prompts/admin/entries/${entryId}/moderate`, {
      method: "POST",
      body: { decision, expectedRevision },
    });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    showToast(i18n.t("toast.entryModerated", { decision }));
    await Promise.all([loadAdminData(), loadCatalog()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    if (err.code === "CONFLICT" && isAdmin()) await loadAdminData();
    showToast(err.message, true);
  }
}

// ---------- EVENT BINDINGS ----------

function applyLocaleSelection(next) {
  const normalized = normalizeLocale(next);
  if (normalized === i18n.getLocale()) return;
  const prevX = window.scrollX;
  const prevY = window.scrollY;
  i18n.setLocale(normalized);
  try {
    localStorage.setItem(STORAGE_LOCALE_KEY, normalized);
  } catch {
    // ignore
  }
  syncStaticI18n();
  if (window.scrollY !== prevY || window.scrollX !== prevX) {
    window.scrollTo(prevX, prevY);
  }
}

const shellPopovers = initShellPopovers({
  langWrap: els.langMenuWrap,
  langBtn: els.btnLang,
  langPopover: els.langPopover,
  userWrap: els.userMenuWrap,
  userBtn: els.btnUserAvatar,
  userPopover: els.userPopover,
  getLocale: () => i18n.getLocale(),
  onSelectLocale: (code) => applyLocaleSelection(code),
});

els.menuDashboard?.addEventListener("click", () => {
  shellPopovers.closeAll();
  switchTab(isAdmin() ? "admin" : "tasks", { syncHash: true });
});
els.menuProfile?.addEventListener("click", () => {
  shellPopovers.closeAll();
  openAuthModal();
});
function syncThemeUi() {
  const isDark = themeCtrl.getTheme() === "dark";
  const actionLabel = i18n.t(isDark ? "theme.switchToLight" : "theme.switchToDark");
  if (els.btnTheme) {
    els.btnTheme.setAttribute("aria-label", actionLabel);
    els.btnTheme.title = actionLabel;
    els.btnTheme.setAttribute("aria-pressed", String(isDark));
  }
  if (els.menuThemeCurrent) {
    els.menuThemeCurrent.textContent = i18n.t(isDark ? "theme.dark" : "theme.light");
  }
  if (els.localThemeCurrent) {
    els.localThemeCurrent.textContent = i18n.t(isDark ? "theme.dark" : "theme.light");
  }
}

const themeCtrl = createThemeController({
  onChange: () => syncThemeUi(),
});

els.btnTheme?.addEventListener("click", () => {
  themeCtrl.toggleTheme();
});

els.menuLang?.addEventListener("click", (ev) => {
  ev.stopPropagation();
  shellPopovers.openLangMenu();
});
els.menuTheme?.addEventListener("click", (ev) => {
  ev.stopPropagation();
  themeCtrl.toggleTheme();
});
els.menuLogout?.addEventListener("click", async () => {
  shellPopovers.closeAll();
  await performLogout();
});

for (const btn of document.querySelectorAll("[data-footer-tab]")) {
  btn.addEventListener("click", () => {
    switchTab(btn.dataset.footerTab, { syncHash: true });
  });
}

for (const btn of document.querySelectorAll("[data-info-doc]")) {
  btn.addEventListener("click", () => {
    shellPopovers?.closeAll();
    closeLocalAccountPopover();
    if (els.modalRules?.open) els.modalRules.close();
    openInfoModal(btn.dataset.infoDoc);
  });
}

// Local left sidebar navigation & mobile drawer
els.btnLocalSidebarOpen?.addEventListener("click", () => openLocalSidebarDrawer());
els.btnLocalSidebarClose?.addEventListener("click", () => closeLocalSidebarDrawer());
els.localSidebarBackdrop?.addEventListener("click", () => closeLocalSidebarDrawer());
els.desktopAccountCard?.addEventListener("click", (ev) => {
  ev.stopPropagation();
  toggleLocalAccountPopover();
});
els.localAccountPopover?.addEventListener("click", (ev) => {
  ev.stopPropagation();
});
document.addEventListener("click", (ev) => {
  if (els.localAccountPopover && !els.localAccountPopover.hidden) {
    if (!els.localAccountWrap?.contains(ev.target)) {
      closeLocalAccountPopover();
    }
  }
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && els.localAccountPopover && !els.localAccountPopover.hidden) {
    closeLocalAccountPopover();
  }
});
els.btnLocalTheme?.addEventListener("click", () => themeCtrl.toggleTheme());
els.btnLocalLang?.addEventListener("click", () => {
  applyLocaleSelection(i18n.getLocale().startsWith("zh") ? "en" : "zh");
});
els.btnGuestOpenAuth?.addEventListener("click", () => openAuthModal());
els.btnGuestWatchDemo?.addEventListener("click", () => {
  switchTab("intro", { syncHash: true });
  requestAnimationFrame(() => {
    els.introDemoSection?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});
els.btnIntroPlayHero?.addEventListener("click", () => {
  els.introDemoSection?.scrollIntoView({ behavior: "smooth", block: "start" });
  seekIntroDemoTo(0);
});
els.btnIntroGoCatalog?.addEventListener("click", () => {
  switchTab("catalog", { syncHash: true });
});
if (els.introDemoVideo) {
  els.introDemoVideo.addEventListener("play", syncIntroPlayOverlay);
  els.introDemoVideo.addEventListener("pause", syncIntroPlayOverlay);
  els.introDemoVideo.addEventListener("ended", syncIntroPlayOverlay);
  els.introDemoVideo.addEventListener("timeupdate", () => syncIntroChapterByTime(els.introDemoVideo.currentTime));
  els.introDemoVideo.addEventListener("seeked", () => {
    syncIntroChapterByTime(els.introDemoVideo.currentTime);
    syncIntroPlayOverlay();
  });
}
els.introPlayOverlay?.addEventListener("click", () => seekIntroDemoTo(els.introDemoVideo?.currentTime || 0));
for (const btn of els.introChapterBtns || []) {
  btn.addEventListener("click", () => seekIntroDemoTo(Number(btn.dataset.introSeek || 0)));
}
for (const btn of document.querySelectorAll("[data-intro-jump]")) {
  btn.addEventListener("click", () => {
    els.introDemoSection?.scrollIntoView({ behavior: "smooth", block: "start" });
    seekIntroDemoTo(Number(btn.dataset.introJump || 0));
  });
}
for (const btn of document.querySelectorAll("[data-local-cat]")) {
  btn.addEventListener("click", () => {
    const cat = btn.dataset.localCat || "";
    const prevCat = state.catalog.category;
    if (cat === prevCat && (state.activeTab !== "catalog" || !state.catalog.favorites)) {
      switchTab("catalog", { syncHash: true });
      return;
    }
    state.catalog.favorites = false;
    state.catalog.category = cat;
    syncFavFilterButton();
    if (prevCat !== cat && (prevCat === "character" || prevCat === "monster")) {
      state.catalog.gender = "";
      state.catalog.bodyType = "";
      state.catalog.sizeTier = "";
      state.catalog.style = "";
      state.catalog.ageBand = "";
      state.catalog.ageCustom = false;
      state.catalog.ageMin = 0;
      state.catalog.ageMax = 120;
      state.catalog.model = "";
      state.catalog.modelVersion = "";
    }
    state.catalog.scrollY = 0;
    switchTab("catalog", { syncHash: true });
    window.scrollTo({ top: 0, behavior: "instant" });
    syncCategoryPills();
    syncCatalogRoleFilters();
    loadCatalog();
  });
}
for (const btn of document.querySelectorAll("[data-local-tab]")) {
  btn.addEventListener("click", () => switchTab(btn.dataset.localTab, { syncHash: true }));
}
for (const btn of document.querySelectorAll("[data-local-admin]")) {
  btn.addEventListener("click", () => {
    setAdminSubtab(btn.dataset.localAdmin);
    switchTab("admin", { syncHash: true });
  });
}

for (const btn of document.querySelectorAll(".tab-btn, .site-brand-btn[data-tab]")) {
  btn.addEventListener("click", () => {
    if (btn.dataset.tab === "catalog" && state.activeTab === "catalog") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    switchTab(btn.dataset.tab, { syncHash: true });
  });
}

for (const btn of document.querySelectorAll("[data-admin-tab]")) {
  btn.addEventListener("click", () => {
    setAdminSubtab(btn.dataset.adminTab);
  });
}

$("btn-candidate-done").addEventListener("click", () => {
  els.modalCandidate.close();
  requestAnimationFrame(() => {
    if (state.activeTab !== "studio" || document.querySelector("dialog[open]")) return;
    $("studio-output-heading").focus({ preventScroll: true });
    els.step3Card.scrollIntoView({ block: "start", behavior: "instant" });
  });
});

for (const btn of document.querySelectorAll("[data-close-modal]")) {
  btn.addEventListener("click", () => {
    const dlg = $(btn.dataset.closeModal);
    if (dlg?.open) dlg.close();
  });
}

// Keep full-viewport modal backdrop coverage (no exposed right scrollbar gutter) without horizontal shift
let cachedScrollbarGutter = 0;
function sampleScrollbarGutter() {
  if (document.querySelector("dialog[open]")) return cachedScrollbarGutter;
  const docEl = document.documentElement;
  const rectWidth = docEl.getBoundingClientRect().width;
  cachedScrollbarGutter = Math.max(0, Math.round(window.innerWidth - rectWidth));
  docEl.style.setProperty("--modal-gutter-comp", cachedScrollbarGutter > 0 ? `${cachedScrollbarGutter}px` : "0px");
  return cachedScrollbarGutter;
}
function syncModalGutterLock() {
  const hasOpen = Boolean(document.querySelector("dialog[open]"));
  const docEl = document.documentElement;
  if (hasOpen) {
    if (!docEl.classList.contains("modal-open")) {
      docEl.style.setProperty("--modal-gutter-comp", cachedScrollbarGutter > 0 ? `${cachedScrollbarGutter}px` : "0px");
      docEl.classList.add("modal-open");
    }
  } else {
    docEl.classList.remove("modal-open");
    requestAnimationFrame(() => sampleScrollbarGutter());
  }
}
sampleScrollbarGutter();
window.addEventListener("resize", () => sampleScrollbarGutter(), { passive: true });
const modalOpenObserver = new MutationObserver(() => syncModalGutterLock());
for (const dlg of document.querySelectorAll("dialog")) {
  modalOpenObserver.observe(dlg, { attributes: true, attributeFilter: ["open"] });
  dlg.addEventListener("close", () => syncModalGutterLock());
}

// Allow clicking outside any modal card (on the dialog backdrop) to close it,
// while protecting drag-selections starting inside the card and open custom-select popovers.
for (const dlg of document.querySelectorAll("dialog.modal")) {
  let pointerDownOnBackdrop = false;
  dlg.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target !== dlg) {
      pointerDownOnBackdrop = false;
      return;
    }
    if (dlg.querySelector('[data-select-open="true"]')) {
      pointerDownOnBackdrop = false;
      return;
    }
    pointerDownOnBackdrop = true;
  });
  dlg.addEventListener("pointercancel", () => {
    pointerDownOnBackdrop = false;
  });
  dlg.addEventListener("close", () => {
    pointerDownOnBackdrop = false;
  });
  dlg.addEventListener("click", (e) => {
    const shouldClose = pointerDownOnBackdrop && e.target === dlg && dlg.open;
    pointerDownOnBackdrop = false;
    if (shouldClose) dlg.close();
  });
}

els.modalTask?.addEventListener("close", () => {
  taskTitleRenamer?.close();
});
els.modalEntry?.addEventListener("close", () => {
  entryTitleRenamer?.close();
  revokeEntryLocalPreviewUrl();
});

els.btnAccount?.addEventListener("click", () => openAuthModal());
els.btnQuickViewRules?.addEventListener("click", () => openRulesModal({ showAgreeButton: false }));
els.btnOtpBack?.addEventListener("click", () => {
  setOtpDigitValues("");
  setOtpStep("email");
  els.otpEmail?.focus();
});
els.btnRulesAgree.addEventListener("click", () => {
  if (els.modalRules.open) els.modalRules.close();
});
els.btnCatalogLoadMore.addEventListener("click", () => loadCatalog({ append: true }));

// Search with strict IME composition protection
els.catalogSearch.addEventListener("compositionstart", () => searchIme.onCompositionStart());
els.catalogSearch.addEventListener("compositionend", () => {
  searchIme.onCompositionEnd();
  state.catalog.q = els.catalogSearch.value;
  loadCatalog();
});
els.catalogSearch.addEventListener("input", () => {
  searchIme.runOrDefer(() => {
    state.catalog.q = els.catalogSearch.value;
    loadCatalog();
  });
});

els.catalogTheme.addEventListener("change", () => {
  state.catalog.theme = els.catalogTheme.value;
  syncCatalogRoleFilters();
  loadCatalog();
});
els.catalogSort.addEventListener("change", () => {
  state.catalog.sort = els.catalogSort.value;
  loadCatalog();
});
els.catalogPartsFilter?.addEventListener("change", () => {
  state.catalog.partsFilter = els.catalogPartsFilter.value;
  syncCatalogRoleFilters();
  loadCatalog();
});
els.btnFilterFav.addEventListener("click", () => {
  state.catalog.favorites = !state.catalog.favorites;
  syncFavFilterButton();
  syncCatalogRoleFilters();
  syncLocalSidebarActive();
  loadCatalog();
});

// ---------- MULTI-SELECT EXPORT (CATALOG & TASKS) ----------

function getExportSurfaceForActiveTab() {
  if (state.activeTab === "catalog" && state.exportSelect.catalogActive) return "catalog";
  if (state.activeTab === "tasks" && state.exportSelect.tasksActive) return "tasks";
  return "";
}

function getExportIdSet(surface) {
  return surface === "tasks" ? state.exportSelect.taskIds : state.exportSelect.catalogIds;
}

function patchExportCardNode(surface, id, checked) {
  const grid = surface === "tasks" ? els.tasksGrid : els.catalogGrid;
  const attr = surface === "tasks" ? "data-task-id" : "data-entry-id";
  const card = grid?.querySelector(`[${attr}="${CSS.escape(id)}"]`);
  if (!card) return;
  card.classList.toggle("is-export-selected", Boolean(checked));
  const cb = card.querySelector(".entry-select-cb");
  if (cb) cb.checked = Boolean(checked);
}

function setExportSelectionItem(surface, id, checked) {
  if (!id) return;
  const set = getExportIdSet(surface);
  if (checked) set.add(id);
  else set.delete(id);
  patchExportCardNode(surface, id, checked);
  syncExportSelectionBarOnly();
}

function toggleExportSelectionItem(surface, id) {
  if (!id) return;
  const set = getExportIdSet(surface);
  setExportSelectionItem(surface, id, !set.has(id));
}

function syncExportSelectionBarOnly() {
  const surface = getExportSurfaceForActiveTab();
  if (!els.exportSelectionBar) return;
  const allow = Boolean(isAdmin());
  const visible = allow && Boolean(surface);
  els.exportSelectionBar.hidden = !visible;
  if (!visible) return;
  const count = getExportIdSet(surface).size;
  if (els.exportSelectedCount) {
    els.exportSelectedCount.textContent = i18n.t("export.selectedCount", { count });
  }
  if (els.exportBundleName) {
    els.exportBundleName.placeholder = i18n.t("export.namePlaceholder");
    els.exportBundleName.disabled = state.exportSelect.exporting;
  }
  if (els.btnExportZip) {
    els.btnExportZip.textContent = state.exportSelect.exporting
      ? i18n.t("export.downloadingBtn")
      : i18n.t("export.downloadBtn", { count });
    els.btnExportZip.disabled = state.exportSelect.exporting || count === 0;
  }
  if (els.btnExportSelectAll) els.btnExportSelectAll.disabled = state.exportSelect.exporting;
  if (els.btnExportClear) els.btnExportClear.disabled = state.exportSelect.exporting || count === 0;
  if (els.btnExportExit) els.btnExportExit.disabled = state.exportSelect.exporting;
}

function syncExportSelectionUi() {
  const allow = Boolean(isAdmin());
  if (!allow) {
    state.exportSelect.catalogActive = false;
    state.exportSelect.tasksActive = false;
  }
  if (els.btnCatalogSelectMode) {
    els.btnCatalogSelectMode.hidden = !allow;
    els.btnCatalogSelectMode.textContent = state.exportSelect.catalogActive
      ? i18n.t("export.toggleActiveBtn")
      : i18n.t("export.toggleBtn");
    els.btnCatalogSelectMode.className = state.exportSelect.catalogActive
      ? "btn btn-secondary btn-sm"
      : "btn btn-ghost btn-sm";
    els.btnCatalogSelectMode.setAttribute("aria-pressed", String(state.exportSelect.catalogActive));
  }
  if (els.btnTasksSelectMode) {
    els.btnTasksSelectMode.hidden = !allow;
    els.btnTasksSelectMode.textContent = state.exportSelect.tasksActive
      ? i18n.t("export.toggleActiveBtn")
      : i18n.t("export.toggleBtn");
    els.btnTasksSelectMode.className = state.exportSelect.tasksActive
      ? "btn btn-secondary btn-sm"
      : "btn btn-ghost btn-sm";
    els.btnTasksSelectMode.setAttribute("aria-pressed", String(state.exportSelect.tasksActive));
  }
  if (els.catalogGrid) {
    els.catalogGrid.classList.toggle("is-select-mode", allow && state.exportSelect.catalogActive);
    for (const card of els.catalogGrid.querySelectorAll(".entry-card[data-entry-id]")) {
      const picked = state.exportSelect.catalogIds.has(card.dataset.entryId);
      card.classList.toggle("is-export-selected", picked);
      const cb = card.querySelector(".entry-select-cb");
      if (cb) cb.checked = picked;
    }
  }
  if (els.tasksGrid) {
    els.tasksGrid.classList.toggle("is-select-mode", allow && state.exportSelect.tasksActive);
    for (const card of els.tasksGrid.querySelectorAll(".task-card[data-task-id]")) {
      const picked = state.exportSelect.taskIds.has(card.dataset.taskId);
      card.classList.toggle("is-export-selected", picked);
      const cb = card.querySelector(".entry-select-cb");
      if (cb) cb.checked = picked;
    }
  }
  syncExportSelectionBarOnly();
}

function toggleExportSelectMode(surface) {
  if (!isAdmin()) return;
  if (surface === "tasks") {
    state.exportSelect.tasksActive = !state.exportSelect.tasksActive;
  } else {
    state.exportSelect.catalogActive = !state.exportSelect.catalogActive;
  }
  syncExportSelectionUi();
}

function selectAllVisibleForExport() {
  const surface = getExportSurfaceForActiveTab();
  if (!surface) return;
  const set = getExportIdSet(surface);
  if (surface === "tasks") {
    for (const card of els.tasksGrid?.querySelectorAll(".task-card[data-task-id]") || []) {
      const id = card.dataset.taskId;
      if (id) {
        set.add(id);
        patchExportCardNode("tasks", id, true);
      }
    }
  } else {
    for (const card of els.catalogGrid?.querySelectorAll(".entry-card[data-entry-id]") || []) {
      const id = card.dataset.entryId;
      if (id) {
        set.add(id);
        patchExportCardNode("catalog", id, true);
      }
    }
  }
  syncExportSelectionBarOnly();
}

function clearExportSelection() {
  const surface = getExportSurfaceForActiveTab();
  if (!surface) return;
  const set = getExportIdSet(surface);
  const prev = [...set];
  set.clear();
  for (const id of prev) patchExportCardNode(surface, id, false);
  syncExportSelectionBarOnly();
}

async function downloadExportBundleZip() {
  const surface = getExportSurfaceForActiveTab();
  if (!surface || state.exportSelect.exporting) return;
  const ids = [...getExportIdSet(surface)];
  if (!ids.length) {
    showToast(i18n.t("export.emptyToast"), true);
    return;
  }
  const source = surface === "tasks" ? "tasks" : "entries";
  const bundleName = els.exportBundleName ? els.exportBundleName.value.trim() : "";
  state.exportSelect.exporting = true;
  syncExportSelectionBarOnly();
  try {
    const headers = { "Content-Type": "application/json" };
    if (state.csrf) headers["X-CSRF-Token"] = state.csrf;
    const res = await fetch("/api/v1/prompts/export-bundle", {
      method: "POST",
      credentials: "same-origin",
      headers,
      body: JSON.stringify({ source, ids, bundleName }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.message || `HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const count = Number(res.headers.get("X-Export-Count") || ids.length);
    const images = Number(res.headers.get("X-Export-Images") || 0);
    const cd = res.headers.get("Content-Disposition") || "";
    const utf8Match = cd.match(/filename\*=UTF-8''([^;\s]+)/i);
    const filename = utf8Match ? decodeURIComponent(utf8Match[1]) : `${bundleName || "jingji-export"}.zip`;
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    showToast(i18n.t("export.doneToast", { count, images }));
  } catch (err) {
    showToast(i18n.t("export.failedToast", { reason: err.message || "Error" }), true);
  } finally {
    state.exportSelect.exporting = false;
    syncExportSelectionBarOnly();
  }
}

els.btnCatalogSelectMode?.addEventListener("click", () => toggleExportSelectMode("catalog"));
els.btnTasksSelectMode?.addEventListener("click", () => toggleExportSelectMode("tasks"));
els.btnExportSelectAll?.addEventListener("click", () => selectAllVisibleForExport());
els.btnExportClear?.addEventListener("click", () => clearExportSelection());
els.btnExportZip?.addEventListener("click", () => downloadExportBundleZip());
els.btnExportExit?.addEventListener("click", () => {
  const surface = getExportSurfaceForActiveTab();
  if (surface) toggleExportSelectMode(surface);
});
let ageSliderDebounce = null;
function handleAgeSliderInput(changedWhich) {
  let lo = Number(els.catalogAgeLo?.value ?? 0);
  let hi = Number(els.catalogAgeHi?.value ?? 120);
  if (lo > hi) {
    if (changedWhich === "lo") {
      lo = hi;
      if (els.catalogAgeLo) els.catalogAgeLo.value = String(lo);
    } else {
      hi = lo;
      if (els.catalogAgeHi) els.catalogAgeHi.value = String(hi);
    }
  }
  state.catalog.ageMin = lo;
  state.catalog.ageMax = hi;
  if (els.catalogAgeOutput) {
    els.catalogAgeOutput.textContent = i18n.t("catalog.ageRangeFmt", { lo, hi });
  }
  if (ageSliderDebounce) clearTimeout(ageSliderDebounce);
  ageSliderDebounce = setTimeout(() => {
    ageSliderDebounce = null;
    loadCatalog();
  }, 140);
}
els.catalogAgeLo?.addEventListener("input", () => handleAgeSliderInput("lo"));
els.catalogAgeHi?.addEventListener("input", () => handleAgeSliderInput("hi"));

// Studio events
els.studioSubjectTabs?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-studio-subject]");
  if (!btn) return;
  switchStudioSubject(btn.dataset.studioSubject);
});

function applyStep1LayoutToAllCandidates() {
  const targetSubject = state.studio.subjectType;
  const matching = state.studio.candidates.filter((c) => (c.subjectType || "character") === targetSubject);
  if (!matching.length) return;
  for (const cand of matching) {
    cand.layoutId = state.studio.layoutId;
    cand.prompt = applySubjectLayout(cand.prompt, state.studio.layoutId, targetSubject);
    refreshCandidateMetadata(cand, {
      baselineSlots: getCandidateBaselineSlots(cand),
      preserveCustomTitle: Boolean(cand.customTitle),
    });
  }
  const active = getActiveCandidate();
  if (active) {
    state.studio.finalPrompt = active.prompt;
    if (document.activeElement !== els.finalPrompt) {
      els.finalPrompt.value = active.prompt;
    }
  }
  syncCandidates();
  showToast(i18n.getLocale() === "zh" ? "已将步骤 1 版面套用到当前类型全部候选卡" : "Applied Step 1 layout to matching cards");
}

els.btnToggleLayoutTpl?.addEventListener("click", () => {
  state.studio.layoutTplPreviewOpen = !state.studio.layoutTplPreviewOpen;
  syncStep1TemplateStrip();
});
els.btnCopyLayoutTpl?.addEventListener("click", () => {
  const list = getLayoutsForSubject(state.studio.subjectType);
  const activeLayout = list.find((item) => item.id === state.studio.layoutId) || list[0];
  if (activeLayout?.instruction) copyText(activeLayout.instruction);
});
els.btnStep1ApplyAll?.addEventListener("click", () => applyStep1LayoutToAllCandidates());

els.btnLayoutZoomPrev?.addEventListener("click", () => {
  const list = getLayoutsForSubject(state.studio.subjectType);
  const idx = list.findIndex((item) => item.id === state.studio.zoomingLayoutId);
  if (idx > 0) {
    state.studio.zoomingLayoutId = list[idx - 1].id;
    syncLayoutZoomModal();
  }
});
els.btnLayoutZoomNext?.addEventListener("click", () => {
  const list = getLayoutsForSubject(state.studio.subjectType);
  const idx = list.findIndex((item) => item.id === state.studio.zoomingLayoutId);
  if (idx >= 0 && idx < list.length - 1) {
    state.studio.zoomingLayoutId = list[idx + 1].id;
    syncLayoutZoomModal();
  }
});
els.btnLayoutZoomCopy?.addEventListener("click", () => {
  const list = getLayoutsForSubject(state.studio.subjectType);
  const preset = list.find((item) => item.id === state.studio.zoomingLayoutId) || list[0];
  if (preset?.instruction) copyText(preset.instruction);
});
els.btnLayoutZoomSelect?.addEventListener("click", () => {
  const list = getLayoutsForSubject(state.studio.subjectType);
  const preset = list.find((item) => item.id === state.studio.zoomingLayoutId);
  if (preset) {
    state.studio.layoutId = preset.id;
    syncLayouts();
    syncStudioQuoteAndAgentButtons();
  }
  if (els.modalLayoutZoom?.open) els.modalLayoutZoom.close();
});
els.layoutZoomImg?.addEventListener("click", () => openLayoutZoomFullscreenViewer(els.layoutZoomImg));

els.btnMixerRandom.addEventListener("click", () => {
  const subj = normalizeStudioSubject(state.studio.subjectType);
  if (subj === "monster") {
    state.studio.slots = randomizeUnlockedMonsterSlots(state.studio.slots, {
      theme: state.studio.themeFilter,
      bodyType: state.studio.bodyTypeFilter,
      sizeTier: state.studio.sizeTierFilter,
      style: state.studio.styleFilter,
    });
  } else if (subj === "scene") {
    state.studio.slots = randomizeUnlockedSceneSlots(state.studio.slots, {
      theme: state.studio.themeFilter,
      sceneType: state.studio.sceneTypeFilter,
      sceneTime: state.studio.sceneTimeFilter,
      style: state.studio.styleFilter,
    });
  } else if (subj === "prop") {
    state.studio.slots = randomizeUnlockedPropSlots(state.studio.slots, {
      theme: state.studio.themeFilter,
      propType: state.studio.propTypeFilter,
      propMaterial: state.studio.propMaterialFilter,
      style: state.studio.styleFilter,
    });
  } else {
    state.studio.slots = randomizeUnlockedSlots(state.studio.slots, {
      theme: state.studio.themeFilter,
      gender: state.studio.genderFilter,
      ageBand: state.studio.ageBandFilter,
      style: state.studio.styleFilter,
    });
  }
  syncSlots();
});
els.btnMixerUnlock.addEventListener("click", () => {
  for (const spec of getSlotSpecsForSubject(state.studio.subjectType)) {
    if (state.studio.slots[spec.key]) state.studio.slots[spec.key].locked = false;
  }
  syncSlots();
});
els.mixGenCount.addEventListener("change", () => {
  state.studio.genCount = Math.max(1, Number(els.mixGenCount.value || 4));
  syncCandidatePromptLengthIndicators(els.finalPrompt.value);
  syncStudioQuoteAndAgentButtons();
});
function setStudioAiDraftMode(nextEnabled) {
  const prev = Boolean(state.studio.aiDraftEnabled);
  state.studio.aiDraftEnabled = Boolean(nextEnabled);
  if (els.studioAiDraftToggle) {
    els.studioAiDraftToggle.checked = state.studio.aiDraftEnabled;
  }
  if (!isStudioAiDraftEffective() && hasActiveCrossStyleRecipes(state.studio.subjectType)) {
    const targetStyle = normalizeCanonicalStyle(state.studio.styleFilter);
    clearStudioActiveRecipes();
    resetStudioAestheticModifiers();
    applyMixerFilterChange();
    showToast(i18n.t("studio.aiDraftOffClearedCrossToast", { style: targetStyle || i18n.t("studio.styleAuto") }));
  }
  if (prev !== state.studio.aiDraftEnabled || els.studioAiDraftToggle) {
    syncAestheticWorkbench();
    syncCandidatePromptLengthIndicators(els.finalPrompt.value);
    syncStudioQuoteAndAgentButtons();
  }
}
els.studioAiDraftToggle?.addEventListener("change", () => {
  setStudioAiDraftMode(Boolean(els.studioAiDraftToggle.checked));
});
els.btnGenModeFree?.addEventListener("click", () => {
  if (state.studio.aiDrafting) return;
  if (state.studio.recipeCrossStyleAi) {
    state.studio.recipeCrossStyleAi = false;
  }
  setStudioAiDraftMode(false);
});
els.btnGenModeAi?.addEventListener("click", () => {
  if (!canGenerate() || state.studio.aiDrafting) return;
  setStudioAiDraftMode(true);
});
els.btnToggleAllLayouts?.addEventListener("click", () => {
  state.studio.layoutsExpanded = !state.studio.layoutsExpanded;
  syncLayouts();
});
els.btnToggleAestheticFinetune?.addEventListener("click", () => {
  state.studio.aestheticFinetuneExpanded = !state.studio.aestheticFinetuneExpanded;
  syncStudioAestheticFinetuneUi();
});
els.btnToggleStudioSlots?.addEventListener("click", () => {
  state.studio.slotsExpanded = !state.studio.slotsExpanded;
  syncStudioSlotsDrawerUi();
});
els.btnCollapseStep1?.addEventListener("click", () => {
  state.studio.step1Collapsed = !state.studio.step1Collapsed;
  syncStudioCardFoldStates();
});
els.btnCollapseStep2?.addEventListener("click", () => {
  state.studio.step2Collapsed = !state.studio.step2Collapsed;
  syncStudioCardFoldStates();
});
els.btnCollapseStep4?.addEventListener("click", () => {
  state.studio.step4Collapsed = !state.studio.step4Collapsed;
  syncStudioCardFoldStates();
});
els.step1Card?.querySelector(".studio-card-fold-head")?.addEventListener("click", (ev) => {
  if (ev.target.closest("button")) return;
  state.studio.step1Collapsed = !state.studio.step1Collapsed;
  syncStudioCardFoldStates();
});
els.step2Card?.querySelector(".studio-card-fold-head")?.addEventListener("click", (ev) => {
  if (ev.target.closest("button")) return;
  state.studio.step2Collapsed = !state.studio.step2Collapsed;
  syncStudioCardFoldStates();
});
els.step4EmotionCard?.querySelector(".studio-card-fold-head")?.addEventListener("click", (ev) => {
  if (ev.target.closest("button")) return;
  state.studio.step4Collapsed = !state.studio.step4Collapsed;
  syncStudioCardFoldStates();
});
els.studioAestheticFinetune?.querySelector(".studio-collapsible-head")?.addEventListener("click", (ev) => {
  if (ev.target.closest("button")) return;
  state.studio.aestheticFinetuneExpanded = !state.studio.aestheticFinetuneExpanded;
  syncStudioAestheticFinetuneUi();
});
els.studioSlotsDrawer?.querySelector(".studio-slots-card-head")?.addEventListener("click", (ev) => {
  if (ev.target.closest("button")) return;
  state.studio.slotsExpanded = !state.studio.slotsExpanded;
  syncStudioSlotsDrawerUi();
});
els.btnOpenCollectionPlanner?.addEventListener("click", () => openCollectionPlannerModal());
els.btnPlannerGenerate?.addEventListener("click", () => generateCollectionPlan());
els.btnPlannerAddRow?.addEventListener("click", () => addCollectionPlanRow());
els.btnPlannerExpand?.addEventListener("click", () => expandCollectionPlanToStudio());
els.btnGenerateCandidates.addEventListener("click", () => {
  if (isStudioAiDraftEffective()) {
    submitAiDraftCandidates();
    return;
  }
  const count = Math.max(1, Number(els.mixGenCount.value || state.studio.genCount || 4));
  const subjectType = normalizeStudioSubject(state.studio.subjectType);
  const isChar = subjectType === "character";
  const baseline = state.studio.candidates.find((c) => (c.subjectType || "character") === subjectType)?.slots || null;
  const fresh = generateStudioCandidates({
    subjectType,
    layoutId: state.studio.layoutId,
    slotState: state.studio.slots,
    goal: state.studio.goal,
    theme: state.studio.themeFilter,
    gender: state.studio.genderFilter,
    ageBand: state.studio.ageBandFilter,
    bodyType: state.studio.bodyTypeFilter,
    sizeTier: state.studio.sizeTierFilter,
    sceneType: state.studio.sceneTypeFilter,
    sceneTime: state.studio.sceneTimeFilter,
    propType: state.studio.propTypeFilter,
    propMaterial: state.studio.propMaterialFilter,
    style: state.studio.styleFilter,
    backdropId: state.studio.backdropId,
    flavorIds: isChar ? state.studio.flavorIds : [],
    customFlavors: state.studio.customFlavors,
    motifId: isChar ? state.studio.motifId : "",
    paletteId: isChar ? state.studio.paletteId : "",
    emotionId: isChar ? state.studio.emotionId : "",
    customPalettePrompt: state.studio.customPalettePrompt,
    customBackdropPrompt: state.studio.customBackdropPrompt,
    count,
    baselineSlots: baseline,
    existingPrompts: state.studio.candidates.map((c) => c.prompt),
  });
  const appended = appendCandidates(state.studio.candidates, fresh, MAX_CANDIDATES);
  if (appended.addedCount === 0) {
    showToast(i18n.t("studio.limitToast"), true);
    return;
  }
  let selectedNow = state.studio.candidates.filter((c) => c.selected).length;
  for (const card of fresh) {
    if (selectedNow < 10) {
      card.selected = true;
      selectedNow += 1;
    }
  }
  state.studio.candidates = appended.list;
  state.studio.activeCandidateId = fresh[0]?.id || state.studio.activeCandidateId;
  syncCandidates();
  showToast(i18n.t("studio.appendedToast", { added: appended.addedCount, total: appended.list.length }));
  els.step3Card?.scrollIntoView({ behavior: "smooth", block: "start" });
});
els.btnAppendCandidates.addEventListener("click", () => {
  if (isStudioAiDraftEffective()) {
    submitAiDraftCandidates();
    return;
  }
  const subjectType = normalizeStudioSubject(state.studio.subjectType);
  const isChar = subjectType === "character";
  const baseline = state.studio.candidates.find((c) => (c.subjectType || "character") === subjectType)?.slots || null;
  const more = generateStudioCandidates({
    subjectType,
    layoutId: state.studio.layoutId,
    slotState: state.studio.slots,
    goal: state.studio.goal,
    theme: state.studio.themeFilter,
    gender: state.studio.genderFilter,
    ageBand: state.studio.ageBandFilter,
    bodyType: state.studio.bodyTypeFilter,
    sizeTier: state.studio.sizeTierFilter,
    sceneType: state.studio.sceneTypeFilter,
    sceneTime: state.studio.sceneTimeFilter,
    propType: state.studio.propTypeFilter,
    propMaterial: state.studio.propMaterialFilter,
    style: state.studio.styleFilter,
    backdropId: state.studio.backdropId,
    flavorIds: isChar ? state.studio.flavorIds : [],
    customFlavors: state.studio.customFlavors,
    motifId: isChar ? state.studio.motifId : "",
    paletteId: isChar ? state.studio.paletteId : "",
    emotionId: isChar ? state.studio.emotionId : "",
    customPalettePrompt: state.studio.customPalettePrompt,
    customBackdropPrompt: state.studio.customBackdropPrompt,
    count: 4,
    baselineSlots: baseline,
    existingPrompts: state.studio.candidates.map((c) => c.prompt),
  });
  const appended = appendCandidates(state.studio.candidates, more, MAX_CANDIDATES);
  if (appended.addedCount === 0) {
    showToast(i18n.t("studio.limitToast"), true);
    return;
  }
  let selectedAfterAppend = state.studio.candidates.filter((c) => c.selected).length;
  for (const card of more) {
    if (selectedAfterAppend < 10) {
      card.selected = true;
      selectedAfterAppend += 1;
    }
  }
  state.studio.candidates = appended.list;
  if (!state.studio.activeCandidateId && more[0]) {
    state.studio.activeCandidateId = more[0].id;
  }
  syncCandidates();
  showToast(i18n.t("studio.appendedToast", { added: appended.addedCount, total: appended.list.length }));
});
els.btnApplyLayoutAll.addEventListener("click", () => applyStep1LayoutToAllCandidates());
els.btnClearCandidates.addEventListener("click", () => {
  state.studio.candidates = [];
  state.studio.activeCandidateId = null;
  state.studio.finalPrompt = "";
  els.finalPrompt.value = "";
  if (els.modalCandidate?.open) els.modalCandidate.close();
  syncCandidates();
});
els.btnSelectAllCards.addEventListener("click", () => {
  let count = 0;
  for (const cand of state.studio.candidates) {
    cand.selected = count < 10;
    if (cand.selected) count += 1;
  }
  syncCandidates();
});
els.btnClearSelectedCards.addEventListener("click", () => {
  for (const cand of state.studio.candidates) cand.selected = false;
  syncCandidates();
});
const studioGoalIme = new ImeGuard();
function applyStudioGoalEdit() {
  state.studio.goal = els.studioGoal.value;
  syncGoalPresets();
  syncCandidatePromptLengthIndicators(els.finalPrompt.value);
  syncStudioQuoteAndAgentButtons();
}
els.studioGoal.addEventListener("compositionstart", () => studioGoalIme.onCompositionStart());
els.studioGoal.addEventListener("compositionend", () => {
  studioGoalIme.onCompositionEnd();
  applyStudioGoalEdit();
});
els.studioGoal.addEventListener("input", () => {
  if (studioGoalIme.isComposing()) return;
  applyStudioGoalEdit();
});
els.btnClearGoal?.addEventListener("click", () => {
  if (state.studio.aiDrafting) return;
  state.studio.goal = "";
  if (els.studioGoal) els.studioGoal.value = "";
  syncGoalPresets();
  syncCandidatePromptLengthIndicators(els.finalPrompt.value);
  syncStudioQuoteAndAgentButtons();
});
els.candPolishGoal.addEventListener("input", () => {
  const active = getActiveCandidate();
  if (active) active.polishGoal = els.candPolishGoal.value;
  syncCandidatePromptLengthIndicators(els.finalPrompt.value);
  syncStudioQuoteAndAgentButtons();
});
const finalPromptIme = new ImeGuard();
function applyFinalPromptEdit() {
  state.studio.finalPrompt = els.finalPrompt.value;
  const active = getActiveCandidate();
  if (active) {
    active.prompt = els.finalPrompt.value;
    const subj = normalizeStudioSubject(active.subjectType);
    const detectedLay = detectAnyLayout(active.prompt, subj);
    if (detectedLay) {
      active.layoutId = detectedLay.id;
    }
    if (subj === "character") {
      const detectedEm = detectCharacterEmotion(active.prompt);
      active.emotionId = detectedEm?.id || "";
      active.emotionLabel = detectedEm?.labelZh || "";
    }
    refreshCandidateMetadata(active, {
      baselineSlots: getCandidateBaselineSlots(active),
      preserveCustomTitle: false,
    });
    syncCandidates();
    if (els.modalCandidate?.open) {
      els.candModalTitle.textContent = active.headline
        ? i18n.t("studio.modalTitleWithName", { seq: active.seq, headline: active.headline })
        : i18n.t("studio.modalTitle", { seq: active.seq });
    }
  }
  syncCandidatePromptLengthIndicators(els.finalPrompt.value);
  syncStudioQuoteAndAgentButtons();
}
els.finalPrompt.addEventListener("compositionstart", () => finalPromptIme.onCompositionStart());
els.finalPrompt.addEventListener("compositionend", () => {
  finalPromptIme.onCompositionEnd();
  applyFinalPromptEdit();
});
els.finalPrompt.addEventListener("input", () => {
  finalPromptIme.runOrDefer(applyFinalPromptEdit);
});
els.modalCandidate.addEventListener("close", () => {
  candTitleRenamer?.close();
  syncCandidates();
});
els.candModalSelectCb.addEventListener("change", () => {
  const active = getActiveCandidate();
  if (!active) return;
  const checkedNow = state.studio.candidates.filter((c) => c.selected).length;
  if (els.candModalSelectCb.checked && !active.selected && checkedNow >= 10) {
    els.candModalSelectCb.checked = false;
    showToast(i18n.getLocale() === "zh" ? "单批最多勾选 10 张方案" : "Maximum 10 cards per batch", true);
    return;
  }
  active.selected = els.candModalSelectCb.checked;
  syncCandidates();
});
els.btnCandSyncLocked.addEventListener("click", () => {
  const active = getActiveCandidate();
  if (!active) return;
  const targetSubject = normalizeStudioSubject(active.subjectType);
  if (state.studio.subjectType !== targetSubject) switchStudioSubject(targetSubject);
  const slotsMap = active.slots || {};
  const lockedKeys = (active.lockedSlots || []).filter((k) => Boolean(String(slotsMap[k] || "").trim()));
  if (!lockedKeys.length) return;
  for (const key of lockedKeys) {
    state.studio.slots[key] = { value: slotsMap[key], locked: true };
  }
  state.studio.slotsExpanded = true;
  syncSlots();
  if (els.modalCandidate.open) els.modalCandidate.close();
  showToast(i18n.t("studio.syncedLockedToast", { count: lockedKeys.length }));
  els.step3OutfitCard?.scrollIntoView({ behavior: "smooth", block: "start" });
});
els.btnCandSyncAll.addEventListener("click", () => {
  const active = getActiveCandidate();
  if (!active) return;
  const targetSubject = normalizeStudioSubject(active.subjectType);
  if (state.studio.subjectType !== targetSubject) switchStudioSubject(targetSubject);
  const specs = getSlotSpecsForSubject(targetSubject);
  const slotsMap = active.slots || {};
  const lockedSet = new Set(active.lockedSlots || []);
  let loaded = 0;
  for (const spec of specs) {
    const val = String(slotsMap[spec.key] || "").trim();
    if (!val) continue;
    state.studio.slots[spec.key] = { value: val, locked: lockedSet.has(spec.key) };
    loaded += 1;
  }
  if (!loaded) return;
  state.studio.slotsExpanded = true;
  syncSlots();
  if (els.modalCandidate.open) els.modalCandidate.close();
  showToast(i18n.t("studio.syncedAllToast"));
  els.step3OutfitCard?.scrollIntoView({ behavior: "smooth", block: "start" });
});
els.btnRebuildPrompt.addEventListener("click", () => {
  const subjectType = state.studio.subjectType;
  const specs = getSlotSpecsForSubject(subjectType);
  const rebuilt = assembleSubjectPrompt(
    subjectType,
    state.studio.layoutId,
    state.studio.slots,
    state.studio.goal,
    state.studio.styleFilter,
    getCurrentStudioIdentity(),
    getCurrentStudioAesthetic()
  );
  const active = getActiveCandidate();
  if (active) {
    active.subjectType = subjectType;
    active.layoutId = state.studio.layoutId;
    active.prompt = rebuilt;
    active.customTitle = "";
    active.styleTag = state.studio.styleFilter;
    active.slots = Object.fromEntries(specs.map((s) => [s.key, String(state.studio.slots[s.key]?.value || "").trim()]));
    active.lockedSlots = specs.filter((s) => Boolean(state.studio.slots[s.key]?.locked)).map((s) => s.key);
    refreshCandidateMetadata(active, { baselineSlots: getCandidateBaselineSlots(active) });
  }
  state.studio.finalPrompt = rebuilt;
  els.finalPrompt.value = rebuilt;
  syncCandidates();
  if (els.modalCandidate.open) syncCandidateModal();
});
els.btnCopyPrompt.addEventListener("click", () => {
  copyText(els.finalPrompt.value);
  trackAnalyticsEvent("prompt_copy");
});
els.genModel.addEventListener("change", () => {
  state.studio.modelKey = els.genModel.value;
  syncStudioResolutionSelect();
  syncCandidatePromptLengthIndicators(els.finalPrompt.value);
  syncStudioQuoteAndAgentButtons();
});
els.genAspect.addEventListener("change", () => {
  state.studio.aspectRatio = els.genAspect.value;
  syncStudioModelSelect();
});
els.genResolution?.addEventListener("change", () => {
  state.studio.resolution = String(els.genResolution.value || "1K").toUpperCase();
  syncStudioModelSelect();
});
els.studioRecipeCrossStyleToggle?.addEventListener("change", () => {
  state.studio.recipeCrossStyleAi = Boolean(els.studioRecipeCrossStyleToggle.checked);
  if (!state.studio.recipeCrossStyleAi && hasActiveCrossStyleRecipes(state.studio.subjectType)) {
    clearStudioActiveRecipes();
    resetStudioAestheticModifiers();
    applyMixerFilterChange();
    showToast(i18n.t("studio.recipeCrossStyleOffClearedToast"));
  }
  syncAestheticWorkbench();
  syncStudioQuoteAndAgentButtons();
});
els.studioRecipeMultiToggle?.addEventListener("change", () => {
  state.studio.recipeMultiMode = Boolean(els.studioRecipeMultiToggle.checked);
  if (!state.studio.recipeMultiMode) {
    const selected = resolveSelectedStudioRecipes(state.studio.subjectType);
    if (selected.length > 1) {
      applyBlendedMasterRecipes([selected[0]], state.studio.subjectType, { silent: true });
      return;
    }
  }
  syncAestheticWorkbench();
});
els.studioAiAutoRecipeToggle?.addEventListener("change", () => {
  state.studio.aiAutoRecipe = Boolean(els.studioAiAutoRecipeToggle.checked);
  syncStudioQuoteAndAgentButtons();
});
els.btnClearAesthetics?.addEventListener("click", () => {
  clearStudioActiveRecipes();
  state.studio.backdropId = "";
  state.studio.flavorIds = [];
  state.studio.customFlavors = [];
  state.studio.motifId = "";
  state.studio.paletteId = "";
  state.studio.emotionId = "";
  state.studio.customPalettePrompt = "";
  state.studio.customBackdropPrompt = "";
  syncAestheticWorkbench();
  syncStudioQuoteAndAgentButtons();
  showToast(i18n.t("studio.aestheticClearedToast"));
});
els.btnToggleAllEmotions?.addEventListener("click", () => {
  state.studio.emotionsExpanded = !state.studio.emotionsExpanded;
  if (!state.studio.emotionsExpanded) {
    state.studio.emotionGroup = "all";
  }
  syncAestheticWorkbench();
});
els.candModalLayoutSelect?.addEventListener("change", () => {
  const cur = getActiveCandidate();
  if (!cur) return;
  const subjectType = normalizeStudioSubject(cur.subjectType);
  const nextLayoutId = els.candModalLayoutSelect.value;
  if (!nextLayoutId) return;
  const preset = findAnyLayout(nextLayoutId);
  if (!preset) return;
  const nextPrompt = applySubjectLayout(cur.prompt, nextLayoutId, subjectType);
  cur.layoutId = nextLayoutId;
  cur.prompt = nextPrompt;
  if (subjectType === "character") {
    const detectedEm = detectCharacterEmotion(nextPrompt);
    if (detectedEm) {
      cur.emotionId = detectedEm.id;
      cur.emotionLabel = detectedEm.labelZh;
    }
  }
  cur.edited = true;
  refreshCandidateMetadata(cur, {
    baselineSlots: getCandidateBaselineSlots(cur),
    preserveCustomTitle: Boolean(cur.customTitle),
  });
  state.studio.finalPrompt = nextPrompt;
  if (els.finalPrompt) els.finalPrompt.value = nextPrompt;
  syncCandidates();
  syncCandidateModal();
  const loc = i18n.getLocale();
  const en = getLayoutEnInfo(preset.id);
  const lbl = loc === "zh" ? preset.label : en?.label || preset.label;
  showToast(i18n.t("studio.layoutSwitchedToast", { order: preset.order, label: lbl }));
});
els.candModalEmotionSelect?.addEventListener("change", () => {
  const cur = getActiveCandidate();
  if (!cur || normalizeStudioSubject(cur.subjectType) !== "character") return;
  const nextEmotionId = els.candModalEmotionSelect.value;
  const activeLayoutId = detectAnyLayout(cur.prompt, "character")?.id || cur.layoutId || "";
  const nextPrompt = applyCharacterEmotion(cur.prompt, nextEmotionId || "__clear__", { layoutId: activeLayoutId });
  cur.emotionId = nextEmotionId;
  cur.emotionLabel = findEmotion(nextEmotionId)?.labelZh || "";
  cur.prompt = nextPrompt;
  if (cur.customTitle) {
    cur.customTitle = syncTitleEmotionSuffix(cur.customTitle, nextEmotionId);
    cur.headline = cur.customTitle;
  }
  cur.edited = true;
  state.studio.finalPrompt = nextPrompt;
  if (els.finalPrompt) els.finalPrompt.value = nextPrompt;
  syncCandidates();
  syncCandidateModal();
  const em = findEmotion(nextEmotionId);
  if (em?.isNoExpression) {
    showToast(i18n.t("studio.emotionNoExprToast"));
  } else if (em) {
    showToast(i18n.t("studio.emotionAppliedToast", { name: i18n.getLocale() === "zh" ? em.labelZh : em.labelEn }));
  } else {
    showToast(i18n.t("studio.emotionClearedToast"));
  }
});
{
  const customFlavorIme = new ImeGuard();
  const commitCustomFlavors = () => {
    if (!els.customFlavorInput) return;
    const parsed = parseCustomFlavorInput(els.customFlavorInput.value);
    if (!parsed.length) return;
    const existing = new Set(state.studio.customFlavors);
    let added = 0;
    for (const tag of parsed) {
      if (state.studio.customFlavors.length >= 24) break;
      if (!existing.has(tag)) {
        existing.add(tag);
        state.studio.customFlavors.push(tag);
        added += 1;
      }
    }
    els.customFlavorInput.value = "";
    if (added > 0) {
      clearStudioActiveRecipes();
      syncAestheticWorkbench();
      syncStudioQuoteAndAgentButtons();
      showToast(i18n.t("studio.customFlavorAddedToast", { count: added }));
    }
  };
  els.customFlavorInput?.addEventListener("compositionstart", () => customFlavorIme.onCompositionStart());
  els.customFlavorInput?.addEventListener("compositionend", () => customFlavorIme.onCompositionEnd());
  els.customFlavorInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing && !customFlavorIme.composing) {
      e.preventDefault();
      commitCustomFlavors();
    }
  });
  els.btnAddCustomFlavor?.addEventListener("click", () => commitCustomFlavors());
}
els.btnCandUndoPolish?.addEventListener("click", () => {
  const active = getActiveCandidate();
  if (!active || !active.prevPromptBeforePolish) return;
  const restored = active.prevPromptBeforePolish;
  active.prevPromptBeforePolish = null;
  active.aiPolished = false;
  active.prompt = restored;
  refreshCandidateMetadata(active, { baselineSlots: getCandidateBaselineSlots(active) });
  state.studio.finalPrompt = restored;
  els.finalPrompt.value = restored;
  syncCandidates();
  if (els.modalCandidate.open) syncCandidateModal();
  showToast(i18n.t("studio.undoPolishToast"));
});
els.btnGenerate.addEventListener("click", () => submitImageGeneration());
els.btnAgentPolish.addEventListener("click", () => submitAgentPolish());
els.btnRefreshTasksInline.addEventListener("click", () => {
  loadTasks();
  if (state.taskFilter !== "image") loadStudioImageTasks();
});
els.btnRefreshTasks.addEventListener("click", () => loadTasks());
els.btnTasksLoadMore?.addEventListener("click", () => loadTasks({ append: true }));

// Task detail modal actions
els.taskModalImg.addEventListener("click", () => {
  openTaskModalFullscreenViewer(els.taskModalImg);
});
els.btnTaskCopyOutput.addEventListener("click", () => {
  if (els.taskModalOutputText.textContent) copyText(els.taskModalOutputText.textContent);
});
els.taskModalLayoutSelect?.addEventListener("change", () => {
  const job = findTaskById(state.activeTaskId);
  state.taskModalSelectedLayoutId = els.taskModalLayoutSelect.value;
  if (job) syncTaskModalPromptView(job);
});
els.taskModalEmotionSelect?.addEventListener("change", () => {
  const job = findTaskById(state.activeTaskId);
  state.taskModalSelectedEmotionId = els.taskModalEmotionSelect.value;
  if (job) syncTaskModalPromptView(job);
});
els.btnTaskCopyPrompt.addEventListener("click", () => {
  if (els.taskModalPromptText.textContent) copyText(els.taskModalPromptText.textContent);
});
els.btnTaskDownload.addEventListener("click", () => {
  const job = findTaskById(state.activeTaskId);
  if (job) downloadTaskImage(job);
});
els.btnTaskModalCancel.addEventListener("click", () => {
  if (state.activeTaskId) cancelTask(state.activeTaskId);
});
els.btnTaskModalDelete?.addEventListener("click", () => {
  if (state.activeTaskId) deleteTask(state.activeTaskId);
});
els.btnTaskModalRetry?.addEventListener("click", () => {
  const job = findTaskById(state.activeTaskId);
  if (job) retryFailedTask(job);
});
els.btnTaskLearn?.addEventListener("click", () => {
  const job = findTaskById(state.activeTaskId);
  const text = String(job?.output?.text || job?.params?.prompt || job?.params?.goal || "").trim();
  if (text) {
    if (els.modalTask.open) els.modalTask.close();
    const taskMeta = extractTaskCardMeta(job);
    const subj = STUDIO_SUBJECT_TYPES.includes(taskMeta.category)
      ? taskMeta.category
      : detectPromptSubjectType(text, "character");
    openPartsLearnerWithPrompt(text, subj, "generated_task", String(job?.id || ""), {
      sourceStyle: normalizeCanonicalStyle(taskMeta.style || ""),
      sourceTheme: String(taskMeta.theme || ""),
    });
  }
});
els.btnTaskDistillRecipe?.addEventListener("click", () => {
  const job = findTaskById(state.activeTaskId);
  const text = String(job?.output?.text || job?.params?.prompt || job?.params?.goal || "").trim();
  if (text) {
    if (els.modalTask.open) els.modalTask.close();
    const taskMeta = extractTaskCardMeta(job);
    const subj = STUDIO_SUBJECT_TYPES.includes(taskMeta.category)
      ? taskMeta.category
      : detectPromptSubjectType(text, "character");
    const imgObj = job?.output?.image || null;
    openRecipeDistillerWithPrompt(text, subj, {
      sourceType: "generated_task",
      sourceRef: String(job?.id || ""),
      sourceImageId: String(imgObj?.id || job?.imageId || ""),
      sourceThumbUrl: String(imgObj?.thumbUrl || imgObj?.url || ""),
      sourceStyle: normalizeCanonicalStyle(taskMeta.style || ""),
      sourceTheme: String(taskMeta.theme || ""),
    });
  }
});
els.btnTaskPublishCatalog?.addEventListener("click", () => {
  const job = findTaskById(state.activeTaskId);
  if (job) openPublishTaskToCatalog(job);
});
els.btnTaskSendStudio.addEventListener("click", () => {
  const job = findTaskById(state.activeTaskId);
  const text = getActiveTaskModalPrompt(job);
  if (text) {
    const taskMeta = extractTaskCardMeta(job);
    const chosenLayoutId =
      job?.mode === "image" ? state.taskModalSelectedLayoutId || state.taskModalOriginalLayoutId || taskMeta.layoutId || "" : "";
    if (els.modalTask.open) els.modalTask.close();
    sendPromptToStudio(text, {
      subjectType: STUDIO_SUBJECT_TYPES.includes(taskMeta.category)
        ? taskMeta.category
        : job?.mode === "image"
          ? "character"
          : "",
      layoutId: chosenLayoutId,
      emotionId: state.taskModalSelectedEmotionId === "__clear__" ? "" : state.taskModalSelectedEmotionId || "",
      title: syncTitleEmotionSuffix(
        sanitizeCardTitle(job?.params?.title || taskMeta.title || ""),
        state.taskModalSelectedEmotionId || ""
      ),
      themeTag: taskMeta.theme || "",
      genderTag: taskMeta.gender || "",
      ageBandTag: taskMeta.ageBand || "",
      bodyTypeTag: taskMeta.bodyType || "",
      sizeTierTag: taskMeta.sizeTier || "",
      styleTag: taskMeta.style || "",
    });
  }
});

// Detail modal actions
els.detailMainImg.addEventListener("click", () => {
  openDetailModalFullscreenViewer(els.detailMainImg);
});
els.btnDetailLike.addEventListener("click", () => {
  if (state.activeDetailEntry) toggleReaction(state.activeDetailEntry, "like");
});
els.btnDetailFav.addEventListener("click", () => {
  if (state.activeDetailEntry) toggleReaction(state.activeDetailEntry, "favorite");
});
let detailDeleteResetTimer = null;
els.btnDetailDelete?.addEventListener("click", async () => {
  const entry = state.activeDetailEntry;
  if (!entry?.id || !isAdmin()) return;
  if (els.btnDetailDelete.dataset.armed !== entry.id) {
    els.btnDetailDelete.dataset.armed = entry.id;
    els.btnDetailDelete.className = "btn btn-sm btn-danger-confirm";
    els.btnDetailDelete.textContent = i18n.t("detail.deleteEntryConfirm");
    if (detailDeleteResetTimer) clearTimeout(detailDeleteResetTimer);
    detailDeleteResetTimer = setTimeout(() => {
      if (els.btnDetailDelete && els.btnDetailDelete.dataset.armed === entry.id) {
        els.btnDetailDelete.dataset.armed = "";
        els.btnDetailDelete.className = "btn btn-ghost btn-sm btn-danger-ghost";
        els.btnDetailDelete.textContent = i18n.t("detail.deleteEntry");
      }
    }, 4500);
    return;
  }
  if (detailDeleteResetTimer) clearTimeout(detailDeleteResetTimer);
  const authCtx = captureAuthContext();
  els.btnDetailDelete.disabled = true;
  try {
    await api(`/api/v1/prompts/admin/entries/${encodeURIComponent(entry.id)}`, { method: "DELETE" });
    if (!authCtx.isStillCurrent()) return;
    if (els.modalEntry?.open) els.modalEntry.close();
    state.activeDetailEntry = null;
    state.catalog.items = state.catalog.items.filter((x) => x.id !== entry.id);
    state.catalog.total = Math.max(0, Number(state.catalog.total || 0) - 1);
    if (isLocalMode()) {
      const prevLen = state.adminLocalEntries.items.length;
      state.adminLocalEntries.items = state.adminLocalEntries.items.filter((x) => x.id !== entry.id);
      if (state.adminLocalEntries.items.length < prevLen) {
        state.adminLocalEntries.total = Math.max(0, Number(state.adminLocalEntries.total || 0) - 1);
      }
      syncAdminLocalEntriesView();
    }
    for (const list of [state.tasks, state.studioImageTasks]) {
      for (let i = 0; i < list.length; i++) {
        if (list[i]?.catalogEntry?.id === entry.id) {
          list[i] = { ...list[i], catalogEntry: null };
        }
      }
    }
    syncCatalogGrid();
    syncTasksViews();
    showToast(i18n.t("detail.entryDeletedToast"));
    await Promise.all([loadFacets(), canGenerate() ? loadTasks() : Promise.resolve(), loadStudioParts()]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    els.btnDetailDelete.disabled = false;
    els.btnDetailDelete.dataset.armed = "";
    els.btnDetailDelete.className = "btn btn-ghost btn-sm btn-danger-ghost";
    els.btnDetailDelete.textContent = i18n.t("detail.deleteEntry");
    showToast(err.message, true);
  }
});
els.entryDetailLayoutSelect?.addEventListener("change", () => {
  state.detailSelectedLayoutId = els.entryDetailLayoutSelect.value;
  syncEntryDetailPromptView();
});
els.entryDetailEmotionSelect?.addEventListener("change", () => {
  state.detailSelectedEmotionId = els.entryDetailEmotionSelect.value;
  syncEntryDetailPromptView();
});
els.btnDetailCopyInline.addEventListener("click", () => {
  const activePrompt = getActiveEntryModalPrompt();
  if (activePrompt) {
    copyText(activePrompt);
    trackAnalyticsEvent("prompt_copy", { entryId: state.activeDetailEntry?.id || "" });
  }
});
els.btnDetailCopy.addEventListener("click", () => {
  const activePrompt = getActiveEntryModalPrompt();
  if (activePrompt) {
    copyText(activePrompt);
    trackAnalyticsEvent("prompt_copy", { entryId: state.activeDetailEntry?.id || "" });
  }
});
els.btnDetailGuestPublic?.addEventListener("click", async () => {
  const entry = state.activeDetailEntry;
  if (!entry?.id || !isAdmin()) return;
  els.btnDetailGuestPublic.disabled = true;
  try {
    await toggleSingleGuestPublic(entry.id, !entry.guestPublic);
  } finally {
    if (els.btnDetailGuestPublic) els.btnDetailGuestPublic.disabled = false;
  }
});
els.btnDetailLearn?.addEventListener("click", () => {
  if (state.activeDetailEntry?.body) {
    const entry = state.activeDetailEntry;
    els.modalEntry.close();
    openPartsLearnerWithPrompt(
      entry.body,
      STUDIO_SUBJECT_TYPES.includes(entry.category) ? entry.category : "character",
      "catalog_entry",
      String(entry.id || ""),
      {
        sourceStyle: normalizeCanonicalStyle(entry.meta?.style || entry.style || ""),
        sourceTheme: String(entry.meta?.theme || entry.theme || ""),
      }
    );
  }
});
els.btnDetailDistillRecipe?.addEventListener("click", () => {
  if (state.activeDetailEntry?.body) {
    const entry = state.activeDetailEntry;
    els.modalEntry.close();
    const firstImg = Array.isArray(entry.images) ? entry.images[0] : null;
    openRecipeDistillerWithPrompt(
      entry.body,
      STUDIO_SUBJECT_TYPES.includes(entry.category) ? entry.category : "character",
      {
        sourceType: "catalog_entry",
        sourceRef: String(entry.id || ""),
        sourceImageId: String(firstImg?.id || ""),
        sourceThumbUrl: String(firstImg?.thumbUrl || firstImg?.url || ""),
        sourceStyle: normalizeCanonicalStyle(entry.meta?.style || entry.style || ""),
        sourceTheme: String(entry.meta?.theme || entry.theme || ""),
      }
    );
  }
});
els.btnDetailStudio.addEventListener("click", () => {
  if (state.activeDetailEntry) {
    const entry = state.activeDetailEntry;
    const meta = entry.meta || {};
    const activePrompt = getActiveEntryModalPrompt() || entry.body;
    const chosenLayoutId = state.detailSelectedLayoutId || state.detailOriginalLayoutId || "";
    els.modalEntry.close();
    sendPromptToStudio(activePrompt, {
      subjectType: STUDIO_SUBJECT_TYPES.includes(entry.category) ? entry.category : "character",
      layoutId: chosenLayoutId,
      emotionId: state.detailSelectedEmotionId === "__clear__" ? "" : state.detailSelectedEmotionId || "",
      title: syncTitleEmotionSuffix(sanitizeCardTitle(entry.title || ""), state.detailSelectedEmotionId || ""),
      themeTag: meta.theme || "",
      genderTag: meta.gender || "",
      ageBandTag: meta.ageBand || "",
      bodyTypeTag: meta.bodyType || "",
      sizeTierTag: meta.sizeTier || "",
      styleTag: meta.style || "",
      sourceTag: "词库导入",
    });
  }
});

els.entryCategory?.addEventListener("change", () => syncEntryCategoryMetaVisibility());
els.entryBody?.addEventListener("input", () => syncEntryBodyCharCount());
els.entryImageFile?.addEventListener("change", () => syncEntryAttachedImagePreview());
els.btnEntryClearLocalFile?.addEventListener("click", () => {
  if (els.entryImageFile) els.entryImageFile.value = "";
  syncEntryAttachedImagePreview();
});
els.btnEntryRemoveAttachedImg?.addEventListener("click", () => {
  if (state.entrySubmitAttachedImage?.id) {
    state.entrySubmitAttachedImage = null;
  } else if (els.entryImageFile) {
    els.entryImageFile.value = "";
  }
  syncEntryAttachedImagePreview();
});
els.entryAttachedImageThumb?.addEventListener("click", () => {
  const src = els.entryAttachedImageThumb?.getAttribute("src") || "";
  if (!src) return;
  imageViewer.open({
    items: [{ url: src, title: els.entryTitle?.value?.trim() || els.entryModalTitle?.textContent || "" }],
    startIndex: 0,
    trigger: els.entryAttachedImageThumb,
  });
});
if (els.entryUploadEmpty && els.entryImageFile) {
  els.entryUploadEmpty.addEventListener("dragover", (e) => {
    e.preventDefault();
    els.entryUploadEmpty.classList.add("is-dragover");
  });
  els.entryUploadEmpty.addEventListener("dragleave", () => {
    els.entryUploadEmpty.classList.remove("is-dragover");
  });
  els.entryUploadEmpty.addEventListener("drop", (e) => {
    e.preventDefault();
    els.entryUploadEmpty.classList.remove("is-dragover");
    const file = [...(e.dataTransfer?.files || [])].find((f) => /^image\/(png|jpeg|webp)$/i.test(f.type));
    if (!file || typeof DataTransfer !== "function") return;
    const dt = new DataTransfer();
    dt.items.add(file);
    els.entryImageFile.files = dt.files;
    syncEntryAttachedImagePreview();
  });
}

// Entry submission form (Admin official catalog creation & Publish from generated task)
els.formEntrySubmit.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (state.entrySubmitting) return;
  const authCtx = captureAuthContext();
  const isAdminCreate = state.entryModalMode === "admin_create";
  state.entrySubmitting = true;
  if (els.btnEntrySubmitConfirm) {
    els.btnEntrySubmitConfirm.disabled = true;
    els.btnEntrySubmitConfirm.textContent = i18n.t("entry.savingBtn");
  }
  try {
    const imageIds = [];
    if (state.entrySubmitAttachedImage?.id) {
      imageIds.push(state.entrySubmitAttachedImage.id);
    }
    if (isAdminCreate && els.entryImageFile.files?.[0]) {
      const fd = new FormData();
      fd.append("file", els.entryImageFile.files[0]);
      const img = await api("/api/v1/prompts/admin/images", { method: "POST", body: fd });
      if (!authCtx.isStillCurrent()) return;
      if (img?.id && !imageIds.includes(img.id)) {
        imageIds.push(img.id);
      }
    }
    const category = els.entryCategory.value;
    const meta = {};
    if (els.entryTheme.value.trim()) meta.theme = els.entryTheme.value.trim();
    if (category === "character") {
      if (els.entryGender?.value) meta.gender = els.entryGender.value;
      if (els.entryAgeBand?.value) meta.ageBand = els.entryAgeBand.value;
      const rawAge = String(els.entryAge?.value || "").trim();
      if (rawAge !== "" && /^\d{1,3}$/.test(rawAge)) {
        const parsedAge = Math.max(0, Math.min(120, Number(rawAge)));
        meta.age = parsedAge;
        if (
          typeof state.entrySubmitMetaExtra?.ageEnd === "number" &&
          state.entrySubmitMetaExtra.ageEnd > parsedAge
        ) {
          meta.ageEnd = state.entrySubmitMetaExtra.ageEnd;
        }
      }
    }
    if (category === "monster") {
      if (els.entryBodyType?.value) meta.bodyType = els.entryBodyType.value;
      if (els.entrySizeTier?.value) meta.sizeTier = els.entrySizeTier.value;
    }
    if (els.entryStyle?.value) meta.style = els.entryStyle.value;
    if (els.entryModel?.value) meta.model = els.entryModel.value;
    if (els.entryModelVersion?.value.trim()) meta.modelVersion = els.entryModelVersion.value.trim();
    if (state.entrySubmitMetaExtra?.layoutId) meta.layoutId = state.entrySubmitMetaExtra.layoutId;
    if (state.entrySubmitMetaExtra?.aspectRatio) meta.aspectRatio = state.entrySubmitMetaExtra.aspectRatio;
    if (state.entrySubmitMetaExtra?.resolution) meta.resolution = state.entrySubmitMetaExtra.resolution;
    if (state.entrySubmitMetaExtra?.sourceJobId) meta.sourceJobId = state.entrySubmitMetaExtra.sourceJobId;

    const endpoint = isAdminCreate ? "/api/v1/prompts/admin/entries" : "/api/v1/prompts/member/entries";
    const createdEntry = await api(endpoint, {
      method: "POST",
      body: {
        category,
        title: els.entryTitle.value.trim(),
        body: els.entryBody.value.trim(),
        meta,
        imageIds,
        published: true,
        ...(isAdminCreate && !isLocalMode() ? { guestPublic: Boolean(els.entryGuestPublic?.checked) } : {}),
      },
    });
    if (!authCtx.isStillCurrent()) return;
    if (meta.sourceJobId && createdEntry?.id) {
      const linked = findTaskById(meta.sourceJobId);
      if (linked) {
        upsertLocalTask({
          ...linked,
          catalogEntry: {
            id: createdEntry.id,
            published: isLocalMode() || Boolean(createdEntry.published),
            moderationStatus: isLocalMode() ? "approved" : createdEntry.moderationStatus || "approved",
          },
        });
        syncTasksViews();
        if (els.modalTask?.open && state.activeTaskId === meta.sourceJobId) syncTaskModal();
      }
    }
    state.entrySubmitAttachedImage = null;
    state.entrySubmitMetaExtra = null;
    els.modalEntry.close();
    showToast(
      isAdminCreate
        ? i18n.t(isLocalMode() ? "toast.entrySavedLocal" : "toast.entrySavedAdmin")
        : i18n.t("toast.entrySubmitted")
    );
    await Promise.all([
      loadCatalog(),
      loadFacets(),
      state.user ? loadTasks() : Promise.resolve(),
      state.user && state.taskFilter !== "image" ? loadStudioImageTasks() : Promise.resolve(),
      isAdmin() ? loadAdminData() : Promise.resolve(),
    ]);
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    state.entrySubmitting = false;
    if (els.btnEntrySubmitConfirm) {
      els.btnEntrySubmitConfirm.disabled = false;
      els.btnEntrySubmitConfirm.textContent = i18n.t(
        state.entrySubmitFromTask ? "entry.publishConfirm" : "entry.submitConfirm"
      );
    }
  }
});

// Auth forms: 2-Step Passwordless Email OTP
async function sendEmailOtp(emailAddr) {
  const cleanEmail = String(emailAddr || "").trim();
  if (!isValidEmailFormat(cleanEmail)) {
    els.otpEmail?.focus();
    return;
  }
  state.otpSending = true;
  syncOtpButtons();
  if (els.btnResendOtp) els.btnResendOtp.disabled = true;
  try {
    const res = await api("/api/v1/account/email-otp/request", {
      method: "POST",
      body: { email: cleanEmail, locale: i18n.getLocale() },
    });
    state.otpEmail = res.email || cleanEmail;
    if (els.otpEmail) els.otpEmail.value = state.otpEmail;
    setOtpDigitValues(res.devCode || "");
    setOtpStep("code");
    startOtpCooldown(res.cooldownSeconds || 60);
    showToast(i18n.t(res.devCode ? "auth.otpDevToast" : "auth.otpSentToast"));
    (res.devCode ? els.otpDigitBoxes?.[5] : els.otpDigitBoxes?.[0])?.focus();
  } catch (err) {
    showToast(err.message, true);
    syncOtpCooldownUi();
  } finally {
    state.otpSending = false;
    syncOtpButtons();
  }
}

async function verifyEmailOtp() {
  const emailAddr = state.otpEmail || els.otpEmail?.value?.trim() || "";
  const code = getOtpCodeValue();
  if (!emailAddr || code.length !== 6) {
    const firstEmpty = (els.otpDigitBoxes || []).find((b) => !b.value) || els.otpDigitBoxes?.[0];
    firstEmpty?.focus();
    return;
  }
  state.otpVerifying = true;
  syncOtpButtons();
  try {
    const res = await api("/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: emailAddr, code, locale: i18n.getLocale() },
    });
    state.otpEmail = "";
    setOtpDigitValues("");
    setOtpStep("email");
    resetUserSessionState({
      nextUser: res.user,
      nextCsrf: res.csrf,
      nextCapabilities: res.capabilities || null,
      closeAuthModal: true,
      reloadData: false,
    });
    const displayName = res.user.nickname || res.user.username;
    showToast(res.isNewUser ? i18n.t("auth.welcomeNew", { name: displayName }) : i18n.t("toast.welcome", { name: displayName }));
    const reloadReqs = [loadStudioConfig(), loadCatalog(), loadFacets(), loadStudioRecipes(), loadStudioParts()];
    if (canGenerate()) reloadReqs.push(loadTasks());
    await Promise.all(reloadReqs);
  } catch (err) {
    showToast(err.message, true);
    setOtpDigitValues("");
    els.otpDigitBoxes?.[0]?.focus();
  } finally {
    state.otpVerifying = false;
    syncOtpButtons();
  }
}

els.otpEmail?.addEventListener("input", () => syncOtpButtons());

els.formEmailOtp?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await sendEmailOtp(els.otpEmail?.value);
});

els.authStepOtp?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await verifyEmailOtp();
});

els.btnResendOtp?.addEventListener("click", () => {
  sendEmailOtp(state.otpEmail || els.otpEmail?.value);
});

// 6-box OTP keyboard, paste & autofill ergonomics
for (const box of els.otpDigitBoxes || []) {
  const idx = Number(box.dataset.otpIdx || 0);
  box.addEventListener("input", () => {
    const digits = String(box.value || "").replace(/\D+/g, "");
    if (digits.length > 1) {
      const merged = getOtpCodeValue().split("");
      for (let i = 0; i < digits.length && idx + i < 6; i++) {
        merged[idx + i] = digits[i];
      }
      setOtpDigitValues(merged.join(""));
      const nextIdx = Math.min(5, idx + digits.length);
      els.otpDigitBoxes[nextIdx]?.focus();
      return;
    }
    const ch = digits.slice(-1);
    box.value = ch;
    box.classList.toggle("is-filled", Boolean(ch));
    syncOtpButtons();
    if (ch && idx < 5) {
      els.otpDigitBoxes[idx + 1]?.focus();
    }
  });

  box.addEventListener("paste", (ev) => {
    const pasted = (ev.clipboardData || window.clipboardData)?.getData("text") || "";
    const digits = pasted.replace(/\D+/g, "").slice(0, 6);
    if (!digits) return;
    ev.preventDefault();
    setOtpDigitValues(digits);
    const focusIdx = Math.min(5, Math.max(0, digits.length - 1));
    els.otpDigitBoxes[focusIdx]?.focus();
  });

  box.addEventListener("keydown", (ev) => {
    if (ev.key === "Backspace") {
      if (!box.value && idx > 0) {
        ev.preventDefault();
        const prev = els.otpDigitBoxes[idx - 1];
        if (prev) {
          prev.value = "";
          prev.classList.remove("is-filled");
          prev.focus();
          syncOtpButtons();
        }
      }
    } else if (ev.key === "ArrowLeft" && idx > 0) {
      ev.preventDefault();
      els.otpDigitBoxes[idx - 1]?.focus();
    } else if (ev.key === "ArrowRight" && idx < 5) {
      ev.preventDefault();
      els.otpDigitBoxes[idx + 1]?.focus();
    } else if (ev.key === "Enter" && getOtpCodeValue().length === 6) {
      ev.preventDefault();
      verifyEmailOtp();
    }
  });

  box.addEventListener("focus", () => {
    box.select();
  });
}

els.formProfile.addEventListener("submit", async (e) => {
  e.preventDefault();
  const authCtx = captureAuthContext();
  try {
    const res = await api("/api/v1/account/profile", {
      method: "PATCH",
      body: { nickname: els.profileNickname.value.trim(), locale: i18n.getLocale() },
    });
    if (!authCtx.isStillCurrent()) return;
    state.user = res.user;
    syncHeaderAccount();
    els.modalAuth.close();
    showToast(i18n.t("toast.profileSaved"));
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
});

async function performLogout() {
  try {
    cancelPollingAndInvalidateEpochs();
    await api("/api/v1/account/logout", { method: "POST" });
    resetUserSessionState({
      nextUser: null,
      nextCsrf: "",
      closeAuthModal: true,
      reloadData: true,
    });
    showToast(i18n.t("toast.signedOut"));
  } catch (err) {
    showToast(err.message, true);
  }
}

els.btnLogout?.addEventListener("click", () => performLogout());

// ---------- DESKTOP EDITION EMAIL OTP GATE ----------
function syncDesktopOtpCooldownUi() {
  if (!els.btnDesktopResendOtp) return;
  const remain = Math.max(0, Math.ceil((state.desktopOtpCooldownUntil - Date.now()) / 1000));
  if (remain > 0) {
    els.btnDesktopResendOtp.disabled = true;
    els.btnDesktopResendOtp.textContent = i18n.t("auth.resendOtpWait", { sec: remain });
  } else {
    els.btnDesktopResendOtp.disabled = false;
    els.btnDesktopResendOtp.textContent = i18n.t("auth.resendOtpBtn");
    if (state.desktopOtpTimerId) {
      clearInterval(state.desktopOtpTimerId);
      state.desktopOtpTimerId = null;
    }
  }
}

function startDesktopOtpCooldown(seconds = 60) {
  state.desktopOtpCooldownUntil = Date.now() + Math.max(1, Number(seconds || 60)) * 1000;
  if (state.desktopOtpTimerId) clearInterval(state.desktopOtpTimerId);
  syncDesktopOtpCooldownUi();
  state.desktopOtpTimerId = setInterval(syncDesktopOtpCooldownUi, 1000);
}

function getDesktopOtpCodeValue() {
  return (els.desktopOtpDigitBoxes || []).map((b) => String(b.value || "").replace(/\D+/g, "").slice(0, 1)).join("");
}

function setDesktopOtpDigitValues(rawStr) {
  const digits = String(rawStr || "").replace(/\D+/g, "").slice(0, 6);
  const boxes = els.desktopOtpDigitBoxes || [];
  boxes.forEach((box, idx) => {
    const ch = digits[idx] || "";
    box.value = ch;
    box.classList.toggle("is-filled", Boolean(ch));
  });
  syncDesktopOtpButtons();
}

function syncDesktopOtpButtons() {
  if (els.btnDesktopSendOtp) {
    const ready = isValidEmailFormat(els.desktopOtpEmail?.value) && !state.desktopOtpSending;
    els.btnDesktopSendOtp.disabled = !ready;
    els.btnDesktopSendOtp.textContent = i18n.t(state.desktopOtpSending ? "auth.sendingOtpBtn" : "auth.continueEmailBtn");
  }
  if (els.btnDesktopVerifyOtp) {
    const ready = getDesktopOtpCodeValue().length === 6 && !state.desktopOtpVerifying;
    els.btnDesktopVerifyOtp.disabled = !ready;
    els.btnDesktopVerifyOtp.textContent = i18n.t(state.desktopOtpVerifying ? "auth.verifyingOtpBtn" : "auth.continueVerifyBtn");
  }
}

function setDesktopOtpStep(step) {
  const showCode = step === "code";
  state.desktopOtpStep = showCode ? "code" : "email";
  if (els.desktopAuthStepEntry) els.desktopAuthStepEntry.hidden = showCode;
  if (els.desktopAuthStepOtp) els.desktopAuthStepOtp.hidden = !showCode;
  if (els.btnDesktopOtpBack) els.btnDesktopOtpBack.hidden = !showCode;
  if (els.desktopAuthSpacer) els.desktopAuthSpacer.hidden = showCode;
  if (showCode && els.desktopOtpSentHint) {
    els.desktopOtpSentHint.textContent = i18n.t("auth.otpSentTo", {
      email: state.desktopOtpEmail || els.desktopOtpEmail?.value?.trim() || "",
    });
  }
  syncDesktopOtpButtons();
}

async function sendDesktopEmailOtp(emailAddr) {
  const cleanEmail = String(emailAddr || "").trim();
  if (!isValidEmailFormat(cleanEmail)) {
    els.desktopOtpEmail?.focus();
    return;
  }
  state.desktopOtpSending = true;
  syncDesktopOtpButtons();
  if (els.btnDesktopResendOtp) els.btnDesktopResendOtp.disabled = true;
  try {
    const res = await api("/api/v1/account/email-otp/request", {
      method: "POST",
      body: { email: cleanEmail, locale: i18n.getLocale() },
    });
    state.desktopOtpEmail = res.email || cleanEmail;
    if (els.desktopOtpEmail) els.desktopOtpEmail.value = state.desktopOtpEmail;
    if (state.desktopAuth) state.desktopAuth.reason = "";
    if (els.desktopAuthReason) els.desktopAuthReason.hidden = true;
    setDesktopOtpDigitValues(res.devCode || "");
    setDesktopOtpStep("code");
    startDesktopOtpCooldown(res.cooldownSeconds || 60);
    showToast(i18n.t(res.devCode ? "auth.otpDevToast" : "auth.otpSentToast"));
    (res.devCode ? els.desktopOtpDigitBoxes?.[5] : els.desktopOtpDigitBoxes?.[0])?.focus();
  } catch (err) {
    showToast(err.message, true);
    syncDesktopOtpCooldownUi();
  } finally {
    state.desktopOtpSending = false;
    syncDesktopOtpButtons();
  }
}

async function verifyDesktopEmailOtp() {
  const emailAddr = state.desktopOtpEmail || els.desktopOtpEmail?.value?.trim() || "";
  const code = getDesktopOtpCodeValue();
  if (!emailAddr || code.length !== 6) {
    const firstEmpty = (els.desktopOtpDigitBoxes || []).find((b) => !b.value) || els.desktopOtpDigitBoxes?.[0];
    firstEmpty?.focus();
    return;
  }
  state.desktopOtpVerifying = true;
  syncDesktopOtpButtons();
  try {
    const res = await api("/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: emailAddr, code, locale: i18n.getLocale() },
    });
    state.desktopOtpEmail = "";
    setDesktopOtpDigitValues("");
    setDesktopOtpStep("email");
    if (res.desktopAuth) state.desktopAuth = res.desktopAuth;
    if (res.officialSiteUrl) state.siteMeta.officialSiteUrl = res.officialSiteUrl;
    resetUserSessionState({
      nextUser: res.user,
      nextCsrf: "",
      nextCapabilities: res.capabilities || { canManage: true, canGenerate: true, canManageInvites: false },
      closeAuthModal: true,
      reloadData: false,
    });
    const displayName = res.user.nickname || res.user.username || res.user.email;
    showToast(res.isNewUser ? i18n.t("auth.welcomeNew", { name: displayName }) : i18n.t("toast.welcome", { name: displayName }));
    await Promise.all([
      loadStudioConfig(),
      loadStudioParts(),
      loadStudioRecipes(),
      loadFacets(),
      loadCatalog(),
      loadTasks(),
    ]);
    syncLocalSidebarActive();
  } catch (err) {
    showToast(err.message, true);
    setDesktopOtpDigitValues("");
    els.desktopOtpDigitBoxes?.[0]?.focus();
  } finally {
    state.desktopOtpVerifying = false;
    syncDesktopOtpButtons();
  }
}

els.desktopOtpEmail?.addEventListener("input", () => syncDesktopOtpButtons());
els.formDesktopEmailOtp?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await sendDesktopEmailOtp(els.desktopOtpEmail?.value);
});
els.desktopAuthStepOtp?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await verifyDesktopEmailOtp();
});
els.btnDesktopResendOtp?.addEventListener("click", () => {
  sendDesktopEmailOtp(state.desktopOtpEmail || els.desktopOtpEmail?.value);
});
els.btnDesktopOtpBack?.addEventListener("click", () => {
  setDesktopOtpStep("email");
  els.desktopOtpEmail?.focus();
});
els.btnDesktopViewRules?.addEventListener("click", () => openRulesModal({ showAgreeButton: false }));
els.btnDesktopGateTheme?.addEventListener("click", () => themeCtrl.toggleTheme());
els.btnDesktopGateLang?.addEventListener("click", () => {
  applyLocaleSelection(i18n.getLocale().startsWith("zh") ? "en" : "zh");
  syncDesktopAuthUi();
  syncDesktopOtpButtons();
});

for (const box of els.desktopOtpDigitBoxes || []) {
  const idx = Number(box.dataset.otpIdx || 0);
  box.addEventListener("input", () => {
    const digits = String(box.value || "").replace(/\D+/g, "");
    if (digits.length > 1) {
      const merged = getDesktopOtpCodeValue().split("");
      for (let i = 0; i < digits.length && idx + i < 6; i++) {
        merged[idx + i] = digits[i];
      }
      setDesktopOtpDigitValues(merged.join(""));
      const nextIdx = Math.min(5, idx + digits.length);
      els.desktopOtpDigitBoxes[nextIdx]?.focus();
      return;
    }
    const ch = digits.slice(-1);
    box.value = ch;
    box.classList.toggle("is-filled", Boolean(ch));
    syncDesktopOtpButtons();
    if (ch && idx < 5) {
      els.desktopOtpDigitBoxes[idx + 1]?.focus();
    }
  });
  box.addEventListener("paste", (ev) => {
    const pasted = (ev.clipboardData || window.clipboardData)?.getData("text") || "";
    const digits = pasted.replace(/\D+/g, "").slice(0, 6);
    if (!digits) return;
    ev.preventDefault();
    setDesktopOtpDigitValues(digits);
    const focusIdx = Math.min(5, Math.max(0, digits.length - 1));
    els.desktopOtpDigitBoxes[focusIdx]?.focus();
  });
  box.addEventListener("keydown", (ev) => {
    if (ev.key === "Backspace") {
      if (!box.value && idx > 0) {
        ev.preventDefault();
        const prev = els.desktopOtpDigitBoxes[idx - 1];
        if (prev) {
          prev.value = "";
          prev.classList.remove("is-filled");
          prev.focus();
          syncDesktopOtpButtons();
        }
      }
    } else if (ev.key === "ArrowLeft" && idx > 0) {
      ev.preventDefault();
      els.desktopOtpDigitBoxes[idx - 1]?.focus();
    } else if (ev.key === "ArrowRight" && idx < 5) {
      ev.preventDefault();
      els.desktopOtpDigitBoxes[idx + 1]?.focus();
    } else if (ev.key === "Enter" && getDesktopOtpCodeValue().length === 6) {
      ev.preventDefault();
      verifyDesktopEmailOtp();
    }
  });
  box.addEventListener("focus", () => box.select());
}

els.btnDesktopLogout?.addEventListener("click", async () => {
  closeLocalAccountPopover();
  await performLogout();
});

els.btnDesktopRecheck?.addEventListener("click", async () => {
  if (!isDesktopMode()) return;
  closeLocalAccountPopover();
  els.btnDesktopRecheck.disabled = true;
  try {
    const res = await api("/api/v1/desktop/auth/recheck", { method: "POST" });
    state.desktopAuth = res.desktopAuth || null;
    if (!res.authenticated || !res.user) {
      resetUserSessionState({
        nextUser: null,
        nextCsrf: "",
        nextCapabilities: res.capabilities || { canManage: false, canGenerate: false, canManageInvites: false },
        closeAuthModal: true,
        reloadData: false,
      });
      showToast(res.desktopAuth?.reason || i18n.t("desktop.sessionExpired"), true);
    } else {
      state.user = res.user;
      syncDesktopAuthUi();
      showToast(res.desktopAuth?.offline ? i18n.t("desktop.recheckOffline") : i18n.t("desktop.recheckOk"));
    }
  } catch (err) {
    showToast(err.message, true);
  } finally {
    els.btnDesktopRecheck.disabled = false;
  }
});

// Admin actions
els.btnAdminRefreshPending.addEventListener("click", () => loadAdminData());
els.btnAdminGpRefresh?.addEventListener("click", () => loadAdminGuestPublic());
els.btnAdminJumpInvites?.addEventListener("click", () => setAdminSubtab("invites"));
els.adminGpScopePills?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-gp-scope]");
  if (!btn) return;
  const scope = btn.dataset.gpScope;
  if (!scope || state.adminGuestPublic.scope === scope) return;
  state.adminGuestPublic.scope = scope;
  state.adminGuestPublic.selectedIds.clear();
  syncAdminGuestPublicView();
  loadAdminGuestPublic();
});
els.adminGpCategory?.addEventListener("change", () => {
  state.adminGuestPublic.category = els.adminGpCategory.value;
  state.adminGuestPublic.selectedIds.clear();
  loadAdminGuestPublic();
});
{
  const gpSearchIme = new ImeGuard();
  let gpSearchTimer = null;
  const scheduleGpSearch = () => {
    if (gpSearchTimer) clearTimeout(gpSearchTimer);
    gpSearchTimer = setTimeout(() => loadAdminGuestPublic(), 220);
  };
  els.adminGpSearch?.addEventListener("compositionstart", () => gpSearchIme.onCompositionStart());
  els.adminGpSearch?.addEventListener("compositionend", () => {
    gpSearchIme.onCompositionEnd();
    state.adminGuestPublic.q = els.adminGpSearch.value;
    scheduleGpSearch();
  });
  els.adminGpSearch?.addEventListener("input", () => {
    if (gpSearchIme.isComposing()) return;
    state.adminGuestPublic.q = els.adminGpSearch.value;
    scheduleGpSearch();
  });
}
els.adminGpSelectAll?.addEventListener("change", () => {
  const gp = state.adminGuestPublic;
  if (els.adminGpSelectAll.checked) {
    for (const item of gp.items) gp.selectedIds.add(item.id);
  } else {
    for (const item of gp.items) gp.selectedIds.delete(item.id);
  }
  syncAdminGuestPublicView();
});
els.btnAdminGpBatchOn?.addEventListener("click", () => {
  batchUpdateGuestPublic([...state.adminGuestPublic.selectedIds], true);
});
els.btnAdminGpBatchOff?.addEventListener("click", () => {
  batchUpdateGuestPublic([...state.adminGuestPublic.selectedIds], false);
});
els.btnAdminGpRecentOn?.addEventListener("click", () => {
  const count = Number(els.adminGpRecentCount?.value || 20);
  openRecentGuestPublic(count);
});
els.btnAdminGpLoadMore?.addEventListener("click", () => loadAdminGuestPublic({ append: true }));
els.btnAdminLocalEntriesRefresh?.addEventListener("click", () => loadAdminLocalEntries());
els.btnAdminLocalCreateEntry?.addEventListener("click", () => openEntrySubmitModal({ asAdmin: true }));
els.adminLocalEntriesCategory?.addEventListener("change", () => {
  state.adminLocalEntries.category = els.adminLocalEntriesCategory.value;
  loadAdminLocalEntries();
});
{
  const leSearchIme = new ImeGuard();
  let leSearchTimer = null;
  const scheduleLeSearch = () => {
    if (leSearchTimer) clearTimeout(leSearchTimer);
    leSearchTimer = setTimeout(() => loadAdminLocalEntries(), 220);
  };
  els.adminLocalEntriesSearch?.addEventListener("compositionstart", () => leSearchIme.onCompositionStart());
  els.adminLocalEntriesSearch?.addEventListener("compositionend", () => {
    leSearchIme.onCompositionEnd();
    state.adminLocalEntries.q = els.adminLocalEntriesSearch.value;
    scheduleLeSearch();
  });
  els.adminLocalEntriesSearch?.addEventListener("input", () => {
    if (leSearchIme.isComposing()) return;
    state.adminLocalEntries.q = els.adminLocalEntriesSearch.value;
    scheduleLeSearch();
  });
}
els.btnAdminLocalEntriesLoadMore?.addEventListener("click", () => loadAdminLocalEntries({ append: true }));
els.btnAdminRefreshHealth?.addEventListener("click", () => loadAdminData());
els.btnAdminRefreshInvites?.addEventListener("click", () => loadAdminUsers());
els.btnAdminRefreshAnalytics?.addEventListener("click", () => loadAdminAnalytics());
els.adminAnalyticsRangePills?.addEventListener("click", (e) => {
  const btn = e.target?.closest?.("[data-analytics-days]");
  if (!btn) return;
  const days = Number(btn.dataset.analyticsDays || 7);
  if (days === state.adminAnalytics.days && state.adminAnalytics.data) return;
  loadAdminAnalytics(days);
});
els.btnAdminCreateEntry.addEventListener("click", () => openEntrySubmitModal({ asAdmin: true }));

els.adminRhKey?.addEventListener("input", () => {
  if (state.adminKeyTest.rh) {
    state.adminKeyTest.rh = null;
    syncAdminKeyTestResults();
  }
});

els.adminYirKey?.addEventListener("input", () => {
  if (state.adminKeyTest.yir) {
    state.adminKeyTest.yir = null;
    syncAdminKeyTestResults();
  }
});

els.btnAdminTestRh.addEventListener("click", async () => {
  const authCtx = captureAuthContext();
  const isZh = i18n.getLocale().startsWith("zh");
  const typedKey = els.adminRhKey.value.trim();
  els.btnAdminTestRh.disabled = true;
  state.adminKeyTest.rh = {
    status: "testing",
    message: isZh ? "正在测试文本大模型接口连通性…" : "Testing LLM API connectivity...",
    time: formatTestClock(),
    unsaved: false,
  };
  syncAdminKeyTestResults();
  const selectedChatModelId = String(els.adminChatModel?.value || state.adminAiConfig?.chatModelId || "").trim();
  try {
    const res = await api("/api/v1/prompts/admin/ai-config/test-key", {
      method: "POST",
      body: { provider: "runninghub_llm", apiKey: typedKey, chatModelId: selectedChatModelId },
    });
    if (!authCtx.isStillCurrent()) return;
    if (res.ok) {
      const bal = res.remainMoney !== undefined && res.remainMoney !== null ? ` · ${res.remainMoney} ${res.currency || ""}` : "";
      const mdl = res.model ? ` · ${res.model}` : "";
      const msg = `${i18n.t("admin.keyOkToast")}${mdl}${bal}`;
      state.adminKeyTest.rh = {
        status: "ok",
        message: msg,
        time: formatTestClock(),
        unsaved: Boolean(typedKey || state.adminChatModelDirty),
      };
      syncAdminKeyTestResults();
      showToast(msg);
    } else {
      const errMsg = res.message || (isZh ? "文本大模型连通测试失败" : "Key check failed");
      state.adminKeyTest.rh = {
        status: "error",
        message: errMsg,
        time: formatTestClock(),
        unsaved: false,
      };
      syncAdminKeyTestResults();
      showToast(errMsg, true);
    }
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    state.adminKeyTest.rh = {
      status: "error",
      message: err.message,
      time: formatTestClock(),
      unsaved: false,
    };
    syncAdminKeyTestResults();
    showToast(err.message, true);
  } finally {
    els.btnAdminTestRh.disabled = false;
  }
});

els.btnAdminTestYir?.addEventListener("click", async () => {
  const authCtx = captureAuthContext();
  const isZh = i18n.getLocale().startsWith("zh");
  const typedKey = els.adminYirKey.value.trim();
  els.btnAdminTestYir.disabled = true;
  state.adminKeyTest.yir = {
    status: "testing",
    message: isZh ? "正在测试 Yir.ai 生图网关连通性…" : "Testing Yir.ai gateway connectivity...",
    time: formatTestClock(),
    unsaved: false,
  };
  syncAdminKeyTestResults();
  try {
    const res = await api("/api/v1/prompts/admin/ai-config/test-key", {
      method: "POST",
      body: { provider: "yir", apiKey: typedKey },
    });
    if (!authCtx.isStillCurrent()) return;
    if (res.ok) {
      const bal = res.balance ? (isZh ? ` · 余额 ${res.balance}` : ` · Balance ${res.balance}`) : "";
      const msg = `${i18n.t("admin.yirKeyOkToast")}${bal}`;
      state.adminKeyTest.yir = {
        status: "ok",
        message: msg,
        time: formatTestClock(),
        unsaved: Boolean(typedKey),
      };
      syncAdminKeyTestResults();
      showToast(msg);
    } else {
      const errMsg = res.message || (isZh ? "Yir.ai 连通测试失败" : "Yir.ai key check failed");
      state.adminKeyTest.yir = {
        status: "error",
        message: errMsg,
        time: formatTestClock(),
        unsaved: false,
      };
      syncAdminKeyTestResults();
      showToast(errMsg, true);
    }
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    state.adminKeyTest.yir = {
      status: "error",
      message: err.message,
      time: formatTestClock(),
      unsaved: false,
    };
    syncAdminKeyTestResults();
    showToast(err.message, true);
  } finally {
    els.btnAdminTestYir.disabled = false;
  }
});

els.adminChatModel?.addEventListener("change", () => {
  state.adminChatModelDirty = true;
  syncAdminChatModelMeta();
});

els.btnAdminFetchLlms.addEventListener("click", async () => {
  const authCtx = captureAuthContext();
  els.btnAdminFetchLlms.disabled = true;
  try {
    const res = await api("/api/v1/prompts/admin/ai-config/chat-models?forceRefresh=true");
    if (!authCtx.isStillCurrent()) return;
    const recommended = Array.isArray(res.recommended) ? res.recommended : [];
    const liveList = Array.isArray(res.models) ? res.models : [];
    const liveMap = new Map(liveList.map((m) => [m.id, m]));
    const recIds = new Set(recommended.map((r) => r.id));
    const pinnedRecommended = recommended.map((r) => {
      const liveItem = liveMap.get(r.id);
      return liveItem
        ? {
            ...r,
            ...liveItem,
            name: r.name,
            label: r.label,
            descZh: r.descZh,
            descEn: r.descEn,
          }
        : r;
    });
    const extraLive = liveList.filter((m) => !recIds.has(m.id)).map((m) => ({
      ...m,
      label: m.label || m.id,
    }));
    state.adminChatModels = liveList.length ? [...pinnedRecommended, ...extraLive] : recommended;
    syncAdminAiConfigView({ preserveChatSelection: true });
    showToast(i18n.t("admin.llmsLoadedToast", { count: state.adminChatModels.length }));
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  } finally {
    els.btnAdminFetchLlms.disabled = false;
  }
});

async function syncAdminImagePresetPrices({ forceRefresh = false, showToastOnDone = false } = {}) {
  if (!state.adminAiConfig || !isAdmin()) return;
  const authCtx = captureAuthContext();
  if (els.btnAdminFetchImagePrices) els.btnAdminFetchImagePrices.disabled = true;
  try {
    const q = forceRefresh ? "?forceRefresh=true" : "";
    const res = await api(`/api/v1/prompts/admin/ai-config/image-prices${q}`);
    if (!authCtx.isStillCurrent() || !isAdmin() || !state.adminAiConfig) return;
    const syncedList = Array.isArray(res?.imagePresets) ? res.imagePresets : [];
    if (syncedList.length) {
      const byKey = new Map(syncedList.map((p) => [p.key, p]));
      state.adminAiConfig.imagePresets = (state.adminAiConfig.imagePresets || []).map((orig) => {
        const next = byKey.get(orig.key);
        if (!next) return orig;
        return {
          ...orig,
          priceByResolution: next.priceByResolution || orig.priceByResolution,
          priceSource: next.priceSource || orig.priceSource,
          priceProvider: next.priceProvider || orig.priceProvider || "",
          priceUpdatedAt: next.priceUpdatedAt || orig.priceUpdatedAt || 0,
        };
      });
      const isZhPreset = i18n.getLocale().startsWith("zh");
      syncAdminAiPresetRows(state.adminAiConfig.imagePresets, isZhPreset);
      if (res.liveCount > 0) {
        loadStudioConfig();
      }
    }
    if (showToastOnDone) {
      showToast(
        res?.liveCount > 0
          ? i18n.t("admin.imagePricesLoadedToast", { count: res.liveCount })
          : i18n.t("admin.imagePricesFallbackToast")
      );
    }
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    if (showToastOnDone) showToast(err.message, true);
  } finally {
    if (els.btnAdminFetchImagePrices) els.btnAdminFetchImagePrices.disabled = false;
  }
}

els.btnAdminFetchImagePrices?.addEventListener("click", () => {
  syncAdminImagePresetPrices({ forceRefresh: true, showToastOnDone: true });
});

async function saveAdminAiConfig({ clearApiKey = false, clearYirApiKey = false } = {}) {
  if (!state.adminAiConfig) return;
  const authCtx = captureAuthContext();
  const basePresets = state.adminAiConfig.imagePresets || [];
  const nextPresets = basePresets.map((orig) => {
    const row = els.adminAiPresetsRows.querySelector(`[data-preset-key="${orig.key}"]`);
    if (!row) return orig;
    return {
      key: orig.key,
      brand: orig.brand || "",
      label: orig.label || orig.key,
      aspectRatio: orig.aspectRatio || "16:9",
      enabled: Boolean(row.querySelector(".ai-preset-enabled")?.checked),
      isDefault: Boolean(row.querySelector(".ai-preset-default")?.checked),
      yirModel: orig.yirModel || "",
      priceByResolution: orig.priceByResolution || { "1K": 0.01, "2K": 0.02, "4K": 0.04 },
    };
  });
  const maxCostVal = Math.max(0, Math.min(10, Number(els.adminYirMaxCost?.value || 0) || 0));
  const selectedChatModelId =
    els.adminChatModel.value ||
    state.adminAiConfig.chatModelId ||
    state.adminAiConfig.recommendedChatModels?.[0]?.id ||
    "anthropic/claude-sonnet-5.5";
  const selectedModelMeta = getMergedAdminChatModels().find((m) => m.id === selectedChatModelId);
  try {
    const updated = await api("/api/v1/prompts/admin/ai-config", {
      method: "PUT",
      body: {
        provider: "yir",
        chatModelId: selectedChatModelId,
        ...(typeof selectedModelMeta?.vision === "boolean" ? { chatModelVision: selectedModelMeta.vision } : {}),
        imagePresets: nextPresets,
        apiKey: clearApiKey ? "" : els.adminRhKey.value.trim(),
        clearApiKey,
        yirApiKey: clearYirApiKey ? "" : (els.adminYirKey?.value.trim() || ""),
        clearYirApiKey,
        yirRoutingStrategy: els.adminYirStrategy?.value || "lowest_price",
        yirMaxCostUsd: maxCostVal,
      },
    });
    if (!authCtx.isStillCurrent() || !isAdmin()) return;
    state.adminAiConfig = updated;
    state.adminChatModelDirty = false;
    if (clearApiKey) {
      state.adminKeyTest.rh = null;
    } else if (state.adminKeyTest.rh?.unsaved) {
      state.adminKeyTest.rh = { ...state.adminKeyTest.rh, unsaved: false };
    }
    if (clearYirApiKey) {
      state.adminKeyTest.yir = null;
    } else if (state.adminKeyTest.yir?.unsaved) {
      state.adminKeyTest.yir = { ...state.adminKeyTest.yir, unsaved: false };
    }
    els.adminRhKey.value = "";
    if (els.adminYirKey) els.adminYirKey.value = "";
    syncAdminAiConfigView();
    syncAdminPartsView();
    syncAdminRecipesView();
    showToast(i18n.t("admin.aiSavedToast"));
    await Promise.all([loadStudioConfig(), loadAdminConfigHealth()]);
    if (clearYirApiKey) {
      state.yirBalance = null;
      syncYirBalanceUi();
    } else if (state.studioConfig?.yirConfigured) {
      await loadYirBalance({ forceRefresh: true });
    }
  } catch (err) {
    if (!authCtx.isStillCurrent()) return;
    showToast(err.message, true);
  }
}

els.btnLocalYirRefresh?.addEventListener("click", () => {
  loadYirBalance({ forceRefresh: true });
});

els.btnAdminExtractParts?.addEventListener("click", () => extractAdminParts());
els.btnAdminLearnGoAi?.addEventListener("click", () => setAdminSubtab("ai-config"));
els.btnAdminRecipeGoAi?.addEventListener("click", () => setAdminSubtab("ai-config"));
els.btnAdminRecipeClearSourceImg?.addEventListener("click", () => {
  state.adminRecipeSourceImageId = "";
  state.adminRecipeSourceThumbUrl = "";
  syncAdminRecipesView();
});
els.btnAdminMergeParts?.addEventListener("click", () => mergeSameSlotExtractedParts());
els.btnAdminSaveParts?.addEventListener("click", () => saveAdminExtractedParts());
els.btnAdminRefreshParts?.addEventListener("click", () => loadAdminParts());
els.btnSaveStudioRecipe?.addEventListener("click", () => openSaveStudioAsRecipeModal());
els.btnToggleAllRecipes?.addEventListener("click", () => {
  state.studio.recipesExpanded = !state.studio.recipesExpanded;
  syncAestheticWorkbench();
});
els.btnRecipeToggleAllThemes?.addEventListener("click", () => {
  state.studio.recipeShowAllThemes = !state.studio.recipeShowAllThemes;
  syncAestheticWorkbench();
});
els.btnAdminDistillRecipe?.addEventListener("click", () => distillAdminRecipe());
els.btnAdminNewRecipe?.addEventListener("click", () => openRecipeEditModal(null, { sourceType: "manual" }));
els.btnAdminRecipesPreviewBatch?.addEventListener("click", () => batchGenerateMissingRecipePreviews());
els.btnAdminRecipesApproveAll?.addEventListener("click", () => batchApprovePendingRecipes());
els.btnAdminRefreshRecipes?.addEventListener("click", () => loadAdminRecipes());
const bindPreviewOptControl = (el, key, ev = "change") => {
  el?.addEventListener(ev, () => {
    state.adminRecipePreviewOpts[key] = String(el.value || "");
    syncAdminRecipePreviewOptControls();
  });
};
bindPreviewOptControl(els.adminRecipePreviewGender, "gender", "change");
bindPreviewOptControl(els.adminRecipePreviewAge, "ageBand", "change");
bindPreviewOptControl(els.adminRecipePreviewSubject, "subjectNote", "input");
bindPreviewOptControl(els.recipePreviewModalGender, "gender", "change");
bindPreviewOptControl(els.recipePreviewModalAge, "ageBand", "change");
bindPreviewOptControl(els.recipePreviewModalSubject, "subjectNote", "input");
els.recipeEditSubject?.addEventListener("change", () => syncRecipeEditSubjectVisibility());
els.recipePreviewModalImg?.addEventListener("click", () => {
  openRecipePreviewFullscreenViewer(els.recipePreviewModalImg);
});
els.btnRecipePreviewTry?.addEventListener("click", () => {
  const rec = state.activePreviewRecipeObj;
  if (!rec) return;
  if (els.modalRecipePreview?.open) els.modalRecipePreview.close();
  tryRecipeInStudio(rec);
});
els.btnRecipePreviewGenMore?.addEventListener("click", () => {
  const rec = state.activePreviewRecipeObj;
  if (rec?.id) generateAdminRecipePreview(rec);
});
els.btnRecipePreviewApprove?.addEventListener("click", async () => {
  const rec = state.activePreviewRecipeObj;
  if (!rec?.id) return;
  await updateAdminRecipeStatus(rec, "published");
  syncRecipePreviewModal();
});
els.btnRecipePreviewSetCover?.addEventListener("click", async () => {
  const rec = state.activePreviewRecipeObj;
  const gallery = Array.isArray(rec?.previewImages) ? rec.previewImages : [];
  const chosen = gallery[state.activePreviewImageIndex];
  if (!rec?.id || !chosen?.imageId || !isAdmin()) return;
  const nextOrder = [chosen.imageId, ...gallery.map((g) => g.imageId).filter((id) => id !== chosen.imageId)];
  try {
    await api(`/api/v1/prompts/admin/recipes/${rec.id}`, {
      method: "PATCH",
      body: { previewImageId: chosen.imageId, previewImageIds: nextOrder },
    });
    showToast(i18n.t("admin.recipesCoverUpdatedToast"));
    state.activePreviewImageIndex = 0;
    await Promise.all([loadAdminRecipes(), loadStudioRecipes()]);
    syncRecipePreviewModal();
  } catch (err) {
    showToast(err.message, true);
  }
});
els.btnRecipePreviewRemoveImg?.addEventListener("click", async () => {
  const rec = state.activePreviewRecipeObj;
  const gallery = Array.isArray(rec?.previewImages) ? rec.previewImages : [];
  const chosen = gallery[state.activePreviewImageIndex];
  if (!rec?.id || !chosen?.imageId || !isAdmin()) return;
  const nextIds = gallery.map((g) => g.imageId).filter((id) => id !== chosen.imageId);
  const wasPublished = rec.status === "published";
  try {
    await api(`/api/v1/prompts/admin/recipes/${rec.id}`, {
      method: "PATCH",
      body: { previewImageId: nextIds[0] || "", previewImageIds: nextIds },
    });
    state.activePreviewImageIndex = 0;
    if (!nextIds.length && wasPublished) {
      showToast(i18n.t("admin.recipeRemovedLastPreviewToast"));
    }
    await Promise.all([loadAdminRecipes(), loadStudioRecipes()]);
    if (!nextIds.length && els.modalRecipePreview?.open) els.modalRecipePreview.close();
    else syncRecipePreviewModal();
  } catch (err) {
    showToast(err.message, true);
  }
});
els.recipeEditSwatches?.addEventListener("input", () => syncRecipeEditSwatchesPreview());
els.formRecipeEdit?.addEventListener("submit", (e) => handleRecipeEditSubmit(e, { goToRecipes: false }));
els.btnRecipeEditSaveGo?.addEventListener("click", () => handleRecipeEditSubmit(null, { goToRecipes: true }));
{
  const recipesSearchIme = new ImeGuard();
  els.adminRecipesSearch?.addEventListener("compositionstart", () => recipesSearchIme.onCompositionStart());
  els.adminRecipesSearch?.addEventListener("compositionend", () => {
    recipesSearchIme.onCompositionEnd();
    state.adminRecipesSearch = els.adminRecipesSearch.value;
    loadAdminRecipes();
  });
  els.adminRecipesSearch?.addEventListener("input", () => {
    if (recipesSearchIme.composing) return;
    state.adminRecipesSearch = els.adminRecipesSearch.value;
    loadAdminRecipes();
  });
}
els.adminPartsViewToggle?.addEventListener("click", (ev) => {
  const btn = ev.target.closest("[data-parts-view]");
  if (!btn) return;
  const next = btn.dataset.partsView === "flat" ? "flat" : "grouped";
  if (state.adminPartsViewMode === next) return;
  state.adminPartsViewMode = next;
  state.adminPartsClearConfirmKey = "";
  syncAdminPartsView();
});
els.adminPartsFilterSubject?.addEventListener("change", () => {
  state.adminPartsFilterSubject = els.adminPartsFilterSubject.value;
  state.adminPartsFilterSlot = "";
  loadAdminParts();
});
{
  const partsSearchIme = new ImeGuard();
  els.adminPartsSearch?.addEventListener("compositionstart", () => partsSearchIme.onCompositionStart());
  els.adminPartsSearch?.addEventListener("compositionend", () => {
    partsSearchIme.onCompositionEnd();
    state.adminPartsSearch = els.adminPartsSearch.value;
    loadAdminParts();
  });
  els.adminPartsSearch?.addEventListener("input", () => {
    if (partsSearchIme.isComposing()) return;
    state.adminPartsSearch = els.adminPartsSearch.value;
    loadAdminParts();
  });
}
els.btnAdminSaveAi.addEventListener("click", () => saveAdminAiConfig({ clearApiKey: false, clearYirApiKey: false }));
els.btnAdminClearRh.addEventListener("click", () => saveAdminAiConfig({ clearApiKey: true, clearYirApiKey: false }));
els.btnAdminClearYir?.addEventListener("click", () => saveAdminAiConfig({ clearApiKey: false, clearYirApiKey: true }));

// ---------- BOOTSTRAP ----------

for (const btn of document.querySelectorAll("[data-guide-jump]")) {
  btn.addEventListener("click", () => {
    const id = btn.dataset.guideJump;
    if (!id) return;
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

function applyHashDeepLink() {
  const hash = String(window.location.hash || "").toLowerCase();
  if (hash === "#catalog" || hash === "#studio" || hash === "#guide" || hash === "#tasks" || hash === "#admin") {
    switchTab(hash.slice(1));
  } else if (hash === "#login") {
    if (!state.user && !isLocalMode()) openAuthModal();
  } else if (hash === "#profile") {
    if (!isLocalMode()) openAuthModal();
  }
}

window.addEventListener("hashchange", () => applyHashDeepLink());

async function boot() {
  initCustomSelects();
  els.finalPrompt.value = state.studio.finalPrompt;
  syncStaticI18n();
  await loadSession({ verify: true });
  trackAnalyticsEvent("page_view");
  if (isDesktopMode() && !state.user) {
    syncDesktopOtpButtons();
    return;
  }
  await Promise.all([
    loadStudioConfig(),
    loadStudioParts(),
    loadStudioRecipes(),
    loadFacets(),
    loadCatalog(),
  ]);
  if (state.user && canGenerate()) await loadTasks();
  applyHashDeepLink();
  syncLocalSidebarActive();
}

boot();
