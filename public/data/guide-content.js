/**
 * Beginner-friendly bilingual User Guide & FAQ data for #panel-guide.
 * Adapts cleanly across 3 modes:
 * - local: full offline + BYOK AI workflow + local CLI & Agent Skill
 * - desktop: private local library + official email auth + jingji.cmd CLI & agent-skills/ (jingji-studio + jingji-curator)
 * - online: public web library (zero API Key / Yir.ai / RunningHub / local port noise)
 */

const YIR_INVITE_URL = "https://yir.ai/";
const RH_INVITE_URL = "https://www.runninghub.ai/";

export function getGuideContent({ locale = "zh", isLocal = true, isDesktop = false, canManage = true } = {}) {
  const isZh = String(locale || "zh").startsWith("zh");
  const showLocalManagement = Boolean(isLocal && canManage);

  if (!isZh) {
    const quickStart = isLocal
      ? [
          {
            id: "qs-1",
            step: "01",
            title: "Use Immediately — Zero API Key Needed",
            desc: isDesktop
              ? "After signing in with your official email, build your private prompt library, switch 25 layouts across all 4 subjects (12 Character + 5 Monster + 4 Scene + 4 Prop), mix Master Style Recipes & slots, and copy prompts directly into GPT Image, Nano Banana, Jimeng, or Kling."
              : "Browse 1,800+ curated prompts, switch 25 layouts across all 4 subjects (12 Character + 5 Monster + 4 Scene + 4 Prop), mix 159 Master Style Recipes & slots, and copy prompts directly into GPT Image, Nano Banana, Jimeng, or Kling.",
          },
          {
            id: "qs-2",
            step: "02",
            title: "Optional: Connect Your Own AI Keys",
            desc: "Add your Yir.ai key in Site AI Settings for direct batch image rendering (live balance shows in the bottom-left corner), and your RunningHub LLM key for AI Draft, Polish, and smart trait extraction.",
          },
          {
            id: "qs-3",
            step: "03",
            title: "Grow Private Assets & Connect AI Agents",
            desc: isDesktop
              ? "Publish finished renders straight into your private library, extract traits, distill recipes, or let Claude Code / Cursor / Antigravity call jingji.cmd directly. Everything stays 100% inside your local data/ folder."
              : "Publish finished renders straight into your catalog, extract traits, distill recipes, or automate workflows via jingji CLI & Agent Skills. Everything stays 100% inside your local data/ folder.",
          },
        ]
      : [
          {
            id: "qs-1",
            step: "01",
            title: "Browse & Filter the Curated Library",
            desc: "Filter original SFW character, monster, scene, and prop prompts by theme, style, gender, age, and model. Visitors can freely browse and copy 100+ curated entries (with every new release synced here) without signing in, while signed-in members unlock the full catalog.",
          },
          {
            id: "qs-2",
            step: "02",
            title: "Mix & Customize in Prompt Studio",
            desc: "Sign in with your email code to unlock the full catalog and Prompt Studio — pick a multiview sheet (3-View, 4-View, 7-View, or Breakdown), apply Master Style Recipes, lock slots, and copy ready-to-render prompts.",
          },
          {
            id: "qs-3",
            step: "03",
            title: "Like, Favorite & Reuse Anywhere",
            desc: "Save your go-to references into My Favorites and send any catalog entry into Prompt Studio to swap outfits, styles, or camera layouts in one click, then paste into your preferred image generator.",
          },
        ];

    const modules = [
      {
        id: "mod-catalog",
        badge: "01",
        title: "Prompt Catalog & One-Click Layout Switching",
        summary: "Find references fast, inspect HD originals, and adapt any entry's multiview layout without rewriting from scratch.",
        points: isLocal
          ? [
              "Multi-dimensional filters: combine Category (Characters / Monsters / Scenes / Props / Film Styles / Voices) with Theme, Style, Age, and Model.",
              "Fast grid + HD detail: cards load lightweight WebP thumbnails for instant scrolling; clicking a card opens the full-resolution artwork and in-page fullscreen zoom viewer.",
              "Live layout rewriting & card management: inside the detail modal, rename inline (✎), switch between Hero Key Art / 3-View / 4-View / 7-View / Breakdown, delete unwanted cards in two clicks, or send to Studio.",
            ]
          : [
              "Multi-dimensional filters: combine Category pills (Characters / Monsters / Scenes / Props / Film Styles / Voices) with Theme, Style, Age, and Model.",
              "Fast grid + HD detail: cards load lightweight WebP thumbnails for instant scrolling; clicking a card opens the full-resolution artwork and in-page fullscreen zoom viewer.",
              "Live layout rewriting: inside the detail modal, switch between Hero Key Art, 3-View, 4-View, 7-View, or Detail Breakdown to rewrite the prompt automatically, or click Send to Studio to edit every slot.",
            ],
        tip: isLocal
          ? "Click ★ on any card to bookmark it, then toggle Favorites in the toolbar to filter inside the current category. Local/desktop mode also displays 'N traits' badges and an Extracted/Not Extracted filter."
          : "Click ★ on any card to bookmark it into My Favorites, then toggle Favorites in the toolbar to revisit your top references quickly.",
        action: { type: "tab", target: "catalog", label: "Open Prompt Catalog" },
      },
      {
        id: "mod-multiview",
        badge: "02",
        title: "Multiview Turnaround Layouts (25 Sheets Across Characters, Monsters, Scenes & Props)",
        summary: "Why choose a layout first? A consistent sheet layout keeps faces, silhouettes, environments, and prop geometry locked across shots.",
        points: [
          "Character 12 Sheets (R01–R12): covers 3-View, 4-View, 7-View, Collector Bible, Detail Breakdown, and R12 Hero Key Art.",
          "Monster 5 Sheets (M01–M05): covers M01 Single-Creature Hero Key Art plus Turnaround, Head + 3-View, Scale/Claw Breakdown, and Reference Sheet.",
          "Scene 4 Sheets (S01–S04): S01 Wide Cinematic Establishing Shot, S02 4-Angle Spatial Sheet, S03 4-Time Lighting Moods, and S04 Architecture/Terrain Breakdown.",
          "Prop 4 Sheets (P01–P04): P01 Hero Prop Key Art, P02 Standard 3-View, P03 Dual-State Showcase (sheathed/unsheathed, powered/unpowered), and P04 Craft & Structure Exploded Breakdown.",
          "Clean Layout Switching: switching layouts in Studio, Catalog Detail, or Task History automatically strips old layout headers and conflicting backdrops.",
        ],
        tip: "Click any layout thumbnail's zoom icon in Step 1 of Prompt Studio to preview its exact composition and prompt header.",
        action: { type: "tab", target: "studio", label: "Explore Layouts in Studio" },
      },
      {
        id: "mod-recipes",
        badge: "03",
        title: "Master Style Recipes & Aesthetic Flavors",
        summary: "Keep a whole cast in one cohesive art direction instead of random conflicting styles.",
        points: [
          "What is a Master Style Recipe? It bundles Backdrop Lighting + Color Palette + Core Motif + Rendering Craft into a single one-click preset (159 built-in recipes across 67 Character, 30 Monster, 31 Scene, and 31 Prop styles, each with visual previews).",
          "Use Aesthetic Flavors to fine-tune rendering mood (e.g., Gongbi ink, dark gothic, quiet luxury, film grain) without overwriting your subject's structure.",
          "Style Isolation & AI Style-Convert (All): Master Recipes strictly follow your selected Theme & Art Style by default. Once a text LLM key is configured, an '✨ AI Convert (All)' checkbox automatically appears (hidden when no key is set) — checking it shows all recipes (native style pinned first, cross-style cards badged ✨ AI→Realism), and checking EITHER this box OR bottom AI Draft automatically runs AI Draft with cross-style translation and realism compliance checks.",
          showLocalManagement
            ? "Have a prompt with a gorgeous art style? Open Master Recipes Manager to distill it into a reusable recipe card for Character, Monster, Scene, or Prop."
            : "Apply a recipe first, then randomize slots in Step 2 to generate a matching cast, set of scenes, or prop collection.",
        ],
        tip: "Click 'Show all' on the recipe strip in Step 2 to browse all visual previews for the currently active subject (Character / Monster / Scene / Prop).",
        action: showLocalManagement
          ? { type: "admin", target: "recipes", label: "Manage Master Recipes" }
          : { type: "tab", target: "studio", label: "Try Master Recipes" },
      },
      {
        id: "mod-studio",
        badge: "04",
        title: isLocal ? "Prompt Studio 4-Step Workflow" : "Prompt Studio 3-Step Composition Workflow",
        summary: "Go from a rough idea to 1–4 polished, ready-to-render prompt sheets in under a minute.",
        points: isLocal
          ? [
              "Step 1 — 4-Subject Mode & Layout: switch freely between Character (12), Monster (5), Scene (4), and Prop (4), then pick your turnaround or key-art layout.",
              "Step 2 — Aesthetic & 8/7/6-Slot Mixer: pick a Master Recipe, lock slots you want to keep (🔒), toggle '+ Append' multi-select to stack presets, and click Randomize or Draw 4 Cards to remix only unlocked slots.",
              "Step 3 — Candidate Cards: open any card to switch multiview layouts (R01–R12 / M01–M05 / S01–S04 / P01–P04) and E00–E36 character expressions (including E00 No Expression neutral baseline with automatic inline expression cleanup, and close-up-only scoping on turnaround sheets), tweak wording, copy the prompt directly, or select multiple cards to preview estimated batch cost and render.",
              "Step 4 — Generation History: monitor live progress, retry failed tasks in-place, download originals, or publish winners straight to your Catalog.",
            ]
          : [
              "Step 1 — 4-Subject Mode & Layout: switch freely between Character (12), Monster (5), Scene (4), and Prop (4), then pick a turnaround layout or hero key art preset.",
              "Step 2 — Aesthetic & 8/7/6-Slot Mixer: pick a Master Recipe, lock slots you want to keep (🔒), toggle '+ Append' multi-select, and click Draw 4 Cards to remix only unlocked slots.",
              "Step 3 — Refine & Copy: open any candidate card to fine-tune wording, switch layouts cleanly, and copy the complete prompt into GPT Image, Nano Banana, Jimeng, or Kling.",
            ],
        tip: "Lock Hair + Demeanor while leaving Clothing unlocked to generate multiple outfits for the exact same character.",
        action: { type: "tab", target: "studio", label: "Go to Prompt Studio" },
      },
    ];

    if (showLocalManagement) {
      modules.push(
        {
          id: "mod-ai-config",
          badge: "05",
          title: "Site AI Settings (Image Gateway, LLM, Pricing & Balance)",
          summary: "Understand both API keys, verify connections inline, customize cost estimates, and monitor your live balance.",
          points: [
            "Yir.ai Image Gateway Key: powers direct rendering for 5 models (GPT Image 2 / 2.5 / 2.6, Nano Banana 2 / Pro). Choose 'Lowest Price' routing to save costs automatically.",
            "RunningHub Text LLM Key: powers AI Draft, AI Polish, Smart Trait Extraction, and Recipe Distillation (optional — offline mixing works without it). The LLM selector displays per-1M-token USD/CNY pricing, per-call cost estimates, vision support badges, and syncs live gateway prices via \"Fetch Live Models\".",
            "Test & Save: click Test Connection to verify the green inline banner, then click Save Settings in the top-right corner so the key takes effect.",
            "Auto-Fetched Unit Pricing & Live Balance: each model's 1K / 2K / 4K lowest-channel USD price is automatically fetched from Yir.ai (with a one-click \"Refresh Live Prices\" button); once saved, the bottom-left sidebar shows your live Account Balance.",
          ],
          tip: "You can configure only Yir.ai (image-only) or only RunningHub (writing-only), or both together.",
          action: { type: "admin", target: "ai-config", label: "Open Site AI Settings" },
          links: [
            { label: "Get Yir.ai Key ↗", href: YIR_INVITE_URL },
            { label: "Get RunningHub Key ↗", href: RH_INVITE_URL },
          ],
        },
        {
          id: "mod-parts",
          badge: "06",
          title: "Trait Library: Extracting Reusable Parts from Prompts",
          summary: "Turn any great prompt you find or write into permanent building blocks for Step 2 Studio.",
          points: [
            "Paste a character, monster, scene, or prop prompt into Trait Library (or click 'Extract Traits' right inside any Catalog or Task detail modal).",
            "Click Extract Traits: with an LLM key it parses intelligently; without a key it runs the built-in offline rule parser automatically.",
            "Review & edit short labels, check the traits you want, and click Save to Library.",
            "Manage & trace provenance: filter by subject & per-slot count pills to spot empty slots, click a trait's Source chip to jump back to its original card, or click Edit to tweak its slot/label/text in place.",
            "Instant visual preview in Step 2: saved traits appear with a ★ badge plus source card thumbnail in Step 2 dropdowns, and selecting one reveals a 'Source' button to inspect the original artwork.",
          ],
          tip: "Switch the subject selector to Character / Monster / Scene / Prop before extracting so traits map accurately to 8 character, 7 monster, 6 scene, or 6 prop slots.",
          action: { type: "admin", target: "parts", label: "Open Trait Library" },
        },
        {
          id: "mod-curation",
          badge: "07",
          title: "Growing Your Library: Manual Curation & AI Skill Automation",
          summary: "Turn inspiring characters, creatures, or art-direction notes into organized entries, Step 2 traits, and Master Recipes — manually or automatically via AI Agent Skills.",
          points: [
            "Ordinary Entry (Character / Monster / Scene / Prop): Best for a concrete finished design with clean prompt & artwork. Open 'Entries' → '+ New Entry', attach images, fill theme/style/tags, and save directly into your local library (no review queue).",
            "Trait Library Extraction: When a character or monster has standout hair, merged complete outfit, accessories, color-tone surface, or scales/horns, extract it in 'Trait Library' so Step 2 grows every time you curate.",
            "Master Style Recipe Distillation: When the real gem is a transferable art style, lighting, craft texture, or 5-color palette (that works on any subject), open 'Master Recipes' → paste & distill (or click 'Save as Recipe' in Studio) — new recipes save as Draft/Pending first, and become publishable once at least 1 visual sample is generated in Master Recipes (you can optionally set ephemeral Preview Sample gender — Auto / Female / Male / Both — age band, or a short subject note without locking the recipe itself).",
            isDesktop
              ? "AI Agent Curation Skill: Load agent-skills/jingji-curator/SKILL.md into Claude Code / Cursor / Codex / Antigravity to clean, deduplicate, upload local images via jingji.cmd, and save entries, traits, or recipes automatically (see agent-skills/使用说明.txt)."
              : "AI Agent Curation Skill: Load skills/jingji-curator/SKILL.md into your coding agent to clean, deduplicate, upload local images via jingji CLI, and save entries, traits, or recipes automatically.",
          ],
          tip: "Keep external references for study/inspiration or original rewrites; Master Recipes should always strip third-party IP names and keep only transferable aesthetics, lighting, and color palettes.",
          action: { type: "admin", target: "recipes", label: "Open Master Recipes" },
        },
        {
          id: "mod-cli",
          badge: "08",
          title: "AI Agent & CLI Automation (jingji CLI + Universal Skill)",
          summary: "Let Claude Code, Cursor, Codex, OpenClaw, or Antigravity query your local library, compose prompts, render images with your own key, and publish winners straight from the terminal.",
          points: [
            isDesktop
              ? "Two dedicated Desktop Skills in agent-skills/: jingji-studio/SKILL.md (search, layout switch, compose, render via .\\jingji.cmd) + jingji-curator/SKILL.md (clean & import local folders, extract traits, distill recipes). See agent-skills/使用说明.txt for 1-minute setup."
              : "Two dedicated Skills in skills/: skills/jingji-studio/SKILL.md (search, compose, render via npm run cli --) and skills/jingji-curator/SKILL.md (clean & curate local prompts/images, extract traits, distill recipes).",
            "Search & layout switching: jingji search / jingji show <id> --layout character-seven --download-image ./ref.webp / jingji layouts / jingji recipes list.",
            "Compose & render end-to-end: jingji compose [--recipe] [--layout] [--ai] and jingji generate --prompt-file ./p.txt --wait --out ./out.webp --publish --json.",
            "Strict local security: loopback-only (127.0.0.1 / localhost), enforces desktop login authorization (AUTH_REQUIRED if signed out), and never prints raw API keys.",
          ],
          tip: "On Windows, always pass long Chinese prompts via --prompt-file <utf8.txt> and add --json for clean machine-readable output.",
          action: { type: "tab", target: "studio", label: "Open Prompt Studio" },
        }
      );
    }

    const faqs = isLocal
      ? [
          {
            id: "faq-no-key",
            q: "Can I use this tool without configuring any API key?",
            a: "Yes! Browsing your library, viewing HD sheets, switching multiview layouts, applying Master Recipes, locking/randomizing 8/7 slots, and copying prompts work 100% without any API key.",
          },
          ...(showLocalManagement
            ? [
                {
                  id: "faq-two-keys",
                  q: "What is the difference between the Yir.ai key and RunningHub key? Do I need both?",
                  a: "Yir.ai is exclusively for direct image generation (GPT Image 2/2.5/2.6 & Nano Banana 2/Pro). RunningHub is exclusively for text LLM tasks (AI Draft, AI Polish, AI Trait Extraction, Recipe Distillation). You can configure just one or both depending on what you need.",
                },
                {
                  id: "faq-test-not-saved",
                  q: "Test Connection turned green, why does generation still say key not configured?",
                  a: "Test Connection only validates the key in the input box without writing to disk. Always click the 'Save Settings' button in the top-right corner of Site AI Settings after testing.",
                },
                {
                  id: "faq-retry",
                  q: "Will clicking Retry on a failed image create duplicate cards or double-charge?",
                  a: "No. Retrying a failed task updates the exact same card in place (Failed → Generating → Done) and sends a fresh Idempotency-Key so you won't get clutter cards or accidental duplicate charges.",
                },
                {
                  id: "faq-price",
                  q: "How is the batch estimated cost calculated? Is the bottom-left balance real?",
                  a: "Batch estimates multiply the selected card count by each model's 1K/2K/4K lowest available channel price auto-fetched from Yir.ai in Site AI Settings. The bottom-left Account Balance queries your real live available balance directly from Yir.ai and refreshes automatically after each finished render.",
                },
                {
                  id: "faq-parts",
                  q: "Where do extracted traits go after I save them in Trait Library, and can I trace their original cards?",
                  a: "They immediately appear with a ★ prefix (and source thumbnail when extracted from a catalog card) inside Prompt Studio Step 2, with a quick 'Source' button to open the original artwork. In the Catalog, cards show an 'N traits' badge and you can filter Not Extracted vs Extracted.",
                },
                {
                  id: "faq-curator-skill",
                  q: "How do I decide between Ordinary Entry, Trait Extraction, and Master Recipe?",
                  a: "Rule of thumb: save concrete characters/monsters directly as Ordinary Entries, extract reusable hair/outfit/scales into Trait Library, and distill transferable lighting/style/5-color formulas into Master Recipes (saved as Draft/Pending first, then published to Studio once a sample is generated in Master Recipes).",
                },
                {
                  id: "faq-cli-agent",
                  q: "How do I let Claude Code, Cursor, Codex, OpenClaw, or Antigravity call JingJi automatically?",
                  a: isDesktop
                    ? "Keep 镜集.exe open and signed in, install the two skill folders inside agent-skills/ (jingji-studio for search/compose/render, jingji-curator for cleaning & curating local files; see agent-skills/使用说明.txt), and let your Agent call .\\jingji.cmd --json. Strictly loopback-only with zero raw key exposure."
                    : "Keep the local server running, load skills/jingji-studio/SKILL.md (creation & rendering) and skills/jingji-curator/SKILL.md (curation & learning) into your Agent, and call npm run cli -- status --json (or node server/cli.mjs).",
                },
              ]
            : []),
          {
            id: "faq-backup",
            q: isDesktop
              ? "How do I back up my private library or keep my data when upgrading Desktop Edition?"
              : "Will closing the black terminal window erase my data? How do I back up?",
            a: isDesktop
              ? "All your private prompts, images, favorites, custom recipes, learned traits, and encrypted API keys stay strictly inside the local data/ folder next to 镜集.exe. Back up or keep your data/ folder when replacing executables to upgrade cleanly."
              : "Never. All entries, generated images, favorites, custom recipes, learned traits, and encrypted API keys live inside the data/ folder. Back up or keep your data/ folder when upgrading to preserve everything.",
          },
          {
            id: "faq-port",
            q: isDesktop
              ? "Can I still open my private library when temporarily offline?"
              : "The browser won't open or port 8787 is already in use — what should I do?",
            a: isDesktop
              ? "Yes. Once signed in with your official email, Desktop Edition supports up to 72 hours of offline grace so your local private library remains accessible during temporary disconnections."
              : "Keep the startup terminal window open while using the app. If port 8787 is occupied by another program, run: node server/index.mjs --mode=local --port=8899 --open",
          },
        ]
      : [
          {
            id: "faq-online-free",
            q: "What can guests view without signing in? Are there any on-site charges?",
            a: "This site has no on-site checkout, top-ups, or subscription billing. Unauthenticated visitors can freely browse 100+ curated entries in the Free Guest Showcase — with every new update synced here — view HD sheets, like cards, switch multiview layouts, and copy full prompts. The full catalog and Prompt Studio are open to signed-in members.",
          },
          {
            id: "faq-online-invite",
            q: "How do I sign in on a new device?",
            a: "Sign in on any device with a 6-digit email verification code (up to 2 concurrent devices per email).",
          },
          {
            id: "faq-online-how-use",
            q: "How do I turn prompts from the Catalog or Studio into images?",
            a: "Click Copy Prompt on any catalog card or composed Studio candidate, then paste directly into GPT Image, Nano Banana, Jimeng, Kling, or your preferred image generator — no extra setup required on this site.",
          },
          {
            id: "faq-online-layout",
            q: "How do I switch a character card between 3-View, 4-View, 7-View, or Hero Key Art?",
            a: "Open any character, monster, scene, or prop card detail modal and choose your target layout in the top-right dropdown of the prompt card — the opening layout template is rewritten cleanly without losing the subject's identity. You can also click Send to Studio to remix individual slots.",
          },
        ];

    return {
      heroBadge: "Beginner Guide & FAQ",
      heroTitle: "Quick-Start Guide & Feature Walkthrough",
      heroDesc: isLocal
        ? "Everything explained in plain language: multiview turnaround sheets, Master Style Recipes, Prompt Studio remixing, Trait Extraction, Site AI setup, and AI Agent CLI automation."
        : "Learn how to browse the curated library, switch multiview layouts, apply Master Style Recipes, and assemble production-ready prompts in minutes.",
      jumpQuick: "30s Quick Start",
      jumpModules: "Feature Walkthrough",
      jumpFaq: "FAQ",
      quickTitle: "30-Second Quick Start",
      modulesTitle: "Core Features Explained",
      faqTitle: "Frequently Asked Questions",
      tipPrefix: "Tip: ",
      quickStart,
      modules,
      faqs,
    };
  }

  // ---------- CHINESE (DEFAULT) ----------
  const quickStart = isLocal
    ? [
        {
          id: "qs-1",
          step: "01",
          title: "零配置也能立刻上手",
          desc: isDesktop
            ? "官网邮箱登录后即可维护本地私有设定库、切换 25 套四主体版式（角色 12 + 怪物 5 + 场景 4 + 道具 4）、套用大师美学配方与 8/7/6 栏拼词，一键复制到即梦 / 可灵 / GPT / Nano Banana 出图。"
            : "无需填写任何 API Key：直接浏览 1,800+ 设定词条、切换 25 套四主体版式（角色 12 + 怪物 5 + 场景 4 + 道具 4）、套用 159 套大师配方与 8/7/6 栏拼词，一键复制到即梦 / 可灵 / GPT / Nano Banana 出图。",
        },
        {
          id: "qs-2",
          step: "02",
          title: "按需接入本机 AI（直连生图 & 写词）",
          desc: "想在软件里直接批量出图或让 AI 帮写提示词？打开「站点 AI 设置」填入你自己的 Yir.ai（生图）和 RunningHub（文本写词），测通保存后左下角即可实时查看账户余额。",
        },
        {
          id: "qs-3",
          step: "03",
          title: "沉淀私库，并支持 AI Agent 命令行调用",
          desc: isDesktop
            ? "满意的生成图一键「发布到设定库」，拆解配件与提炼配方；还可用内置 jingji.cmd 与 agent-skills/ 双技能（创作生图 + 养库学习）让 Claude Code / Cursor / Antigravity 自动协同。全部数据 100% 存本机 data/。"
            : "满意的生成图一键「发布到设定库」，拆解配件与提炼大师配方；还可通过内置 jingji CLI 与 Agent Skill 让 AI 编程助手自动查库、拼词、出图入库。全部数据 100% 存本机 data/。",
        },
      ]
    : [
        {
          id: "qs-1",
          step: "01",
          title: "免费逛 100+ 公开精选，登录解锁全库",
          desc: "未登录游客可直接免费查阅公开区 100+ 精选设定，且每期更新的新设定都会同步上架；使用邮箱验证码登录后解锁全库，按分类、题材、画风、年龄段与模型精准筛选并查看高清原图。",
        },
        {
          id: "qs-2",
          step: "02",
          title: "进工作台一键改版式与套配方",
          desc: "在「提示词工作台」自由切换角色 / 怪物 / 场景 / 道具四主体与 25 套多视图版式，套用 159 套大师美学配方，用 8/7/6 栏锁定抽卡组合出成套设定提示词并一键复制。",
        },
        {
          id: "qs-3",
          step: "03",
          title: "收藏复用，打造统一画风剧集",
          desc: "把常用设定点 ★ 加入收藏夹，或点「送入工作台」继承原角色骨相与画风，只换服装与道具批量出系列角色，复制即可粘贴到常用生图工具出图。",
        },
      ];

  const modules = [
    {
      id: "mod-catalog",
      badge: "01",
      title: "设定库浏览、筛选与「一键换版式」",
      summary: "像逛画集一样快速找参考，还能不重写整段词、直接把任意角色改成三视图或七视图。",
      points: isLocal
        ? [
            "多维联动筛选：左侧选定分类（角色 / 怪物异兽 / 场景 / 道具 / 短片样式 / 音色）后，上方可继续按题材、性别、年龄段、画风、模型精准过滤。",
            "列表秒开 + 详情全屏看图：列表默认加载轻量 WebP 缩略图不卡顿，点开详情卡片看高清大图并支持页内全屏缩放查看器与鸟瞰图定位。",
            "详情页直接换版式、改名与管理：点开角色、怪物、场景或道具详情后，标题旁点 ✎ 可原地改名，右上角下拉框可直接切换对应主体的多视图或主立绘版式，左下角支持两步确认删除多余卡片，点「送入工作台」自动进入对应主体继续逐槽修改。",
          ]
        : [
            "多维联动筛选：在上方选定分类（角色 / 怪物 / 场景 / 道具 / 短片风格 / 音色）后，可继续按题材、性别、年龄段、画风、模型精准过滤。",
            "列表秒开 + 详情全屏看图：列表加载轻量 WebP 缩略图，点开卡片即可查看高清原图（点击主图支持页内全屏缩放查看器与鸟瞰图定位）并一键复制完整提示词。",
            "详情页一键换版式：点开角色、怪物、场景或道具详情后，提示词栏右上角下拉框可直接切换目标视图版式，系统自动无损改写开头版式指令；点「送入工作台」可直达对应主体继续微调各栏细节。",
          ],
      tip: isLocal
        ? "点击卡片上的 ☆ 即可收藏，在任意分类顶部点「我的收藏」即可在当前分类内筛选；设定库还支持查看「已拆 N 部件」徽标并筛选未拆/已拆卡片。"
        : "点击卡片上的 ☆ 即可加入「我的收藏」，方便随时回看常用角色与画风参考。",
      action: { type: "tab", target: "catalog", label: "前往设定库" },
    },
    {
      id: "mod-multiview",
      badge: "02",
      title: "四主体 25 套多视图 / 拆解版式怎么选？",
      summary: "角色、怪物、场景、道具都怕「换个镜头就跑偏」，先在步骤 1 选对多视图或主立绘版式就是锁一致性的第一步。",
      points: [
        "角色 12 套（R01–R12）：覆盖标准三视图、四视图、七视图、典藏全案设定集、细节拆解板与 R12 单人主立绘。",
        "怪物 5 套（M01–M05）：涵盖 M01 单主体电影主立绘、三视图、头胸+三视图、鳞甲利爪拆解板与档案设定图。",
        "场景 4 套（S01–S04）：S01 广角概念主图、S02 四机位空间设定板、S03 四时段光影氛围板、S04 建筑地貌材质拆解板。",
        "道具 4 套（P01–P04）：P01 道具英雄主图、P02 标准三视图、P03 双态展示板（出鞘/入鞘、充能/休眠等）、P04 工艺结构爆炸拆解板。",
        "切换不堆叠：无论在工作台还是详情页切换任意视图，系统都会自动剥离旧版式前缀与冲突底色，只保留纯净主体设定。",
      ],
      tip: "在工作台步骤 1 里，点击每张版式小图右上角的放大图标，可以直接看大图示例和对应的版式提示词模板。",
      action: { type: "tab", target: "studio", label: "去工作台看 25 套四主体版式" },
    },
    {
      id: "mod-recipes",
      badge: "03",
      title: "159 套四主体「大师美学配方」与审美风味怎么用？",
      summary: "新手最容易写出「五颜六色塑料感」提示词，套用大师配方能一键把角色、怪物、场景与道具的光影、配色和高级质感定住。",
      points: [
        "什么是大师配方：把「展示底调光影 + 克制高级配色 + 核心意象 + 材质渲染词」打包好的成品画风预设（内置 67 套角色 + 30 套怪物 + 31 套场景 + 31 套道具配方，全部带实图预览）。",
        "统一整部作品画风：先选定 1 套大师配方，再去下面抽不同角色穿搭、场景地貌或道具结构，产出的系列设定天然像同一部作品里的。",
        "画风隔离与「✨ AI转画风（全配方）」开关：大师配方默认严格按上方所选题材与画风精准筛选；配置文本大模型 Key 后右上角自动出现「✨ AI转画风（全配方）」勾选框（未填 Key 自动隐藏不打扰），勾选后全显示全部配方（原生置顶、跨画风带「✨ AI转写实」等标签），且与底部「AI 起草」任一勾选即自动走 AI 起草转译并做写实材质合规核查。",
        "多套配方组合与另存：在「存为大师配方」旁勾选「多套组合（最多 3 套）」，可用第 1 套主配方定画风与底调、叠加第 2–3 套工艺词，满意后直接存为新配方。",
        showLocalManagement
          ? "从生成结果 / 设定卡提炼配方：在生成记录或设定卡详情底部点「✨ 提炼大师配方」，或在「大师配方管理」粘贴提示词由 AI 五步蒸馏（支持视觉核验）；存草稿后重跑 1 张验真样图即可上架。"
          : "叠加审美风味：套完配方后，还可以在下方多选审美风味标签或输入自定义风味词微调氛围。",
      ],
      tip: "工作台步骤 2 配方栏会按当前主体自动筛选，点右侧「展开全部」可浏览当前主体的全部实图预览配方。",
      action: showLocalManagement
        ? { type: "admin", target: "recipes", label: "打开大师配方管理" }
        : { type: "tab", target: "studio", label: "去体验大师配方" },
    },
    {
      id: "mod-studio",
      badge: "04",
      title: isLocal ? "提示词工作台：4 步从想法到成图" : "提示词工作台：3 步快速组合电影级提示词",
      summary: "不会从零写几百字长提示词也没关系，跟着步骤点点鼠标就能批量出高质量提示词方案。",
      points: isLocal
        ? [
            "步骤 1（定四主体与版式）：自由切换「角色定制 / 怪物定制 / 场景定制 / 道具定制」，再挑对应多视图或主图版式（共 25 套）；切换任意视图时，系统会自动剥离旧版面编号、画幅比例、分栏与冲突底色，避免新旧版式堆叠冲突。",
            "步骤 2（调画风、E00–E36 情绪与 8/7/6 栏抽卡）：先套大师配方，角色主体还可直接在「表情情绪」栏选「E00 · 无表情」（自动清理配方/部件残留表情并锁定中性基准）、点选带 E01–E36 编号的视觉卡片或点「展开全部 (36)」原地按 6 组筛选展开（无需二级弹窗），或开启「🎲 批量自动轮换」；AI 起草亦实行表情隔离，正文只写骨相与妆容、出稿后由系统统一插入独立可切换的表情控制行。",
            "步骤 3（候选卡精修、换多视图/情绪、改名与批量生图）：点击候选卡片可点 ✎ 改名、在头部并排无损切换多视图版面（R01–R12 / M01–M05 / S01–S04 / P01–P04）与 E00–E36 表情情绪（R02–R05 / R10 自动限定仅修改特写、三视图保持中性，切版面时自动重写限定词，选 E00 或切换情绪时自动清理旧正文残留表情短句）、微调文字或一键复制；设定卡与生成记录详情页同样支持多视图与情绪并排无损切换；勾选多张卡片后选生图模型（GPT Image / Nano Banana）与分辨率（1K / 2K / 4K），右侧会实时算出预估费用。",
            "步骤 4（生成记录闭环）：查看实时出图进度；失败卡片点「重新生成」会在原位置原地重跑不留废卡；满意成品可下载原图或一键「发布到设定库」。",
          ]
        : [
            "步骤 1（定四主体与版式）：自由切换「角色定制 / 怪物定制 / 场景定制 / 道具定制」，再挑对应多视图或主图版式（共 25 套）；切换任意视图时，系统自动剥离冲突旧版式词条，仅保留纯粹主体设定。",
            "步骤 2（调画风 & 8/7/6 栏抽卡）：先套大师配方，再在对应槽位（角色 8 栏 / 怪物 7 栏 / 场景 6 栏 / 道具 6 栏）里挑选或开启「＋叠加」多选；满意的槽位点 🔒 锁住，点「换一批造型」只换未锁部分。",
            "步骤 3（精修与一键复制）：点开任意候选卡片可原地改名、微调正文字段，确认后点「复制提示词」即可直接粘贴到 GPT Image、Nano Banana、即梦、可灵等工具出图。",
          ],
      tip: "想给同一个主角换 4 套不同穿搭？在步骤 2 把「神态骨相 + 发型 + 体态比例」点 🔒 锁住，只留「服装 + 配饰」解锁再点生成 4 组即可！",
      action: { type: "tab", target: "studio", label: "立即进入提示词工作台" },
    },
  ];

  if (showLocalManagement) {
    modules.push(
      {
        id: "mod-ai-config",
        badge: "05",
        title: "站点 AI 设置怎么配（Yir.ai 生图 + RunningHub 写词）",
        summary: "两个 Key 分工明确，全部加密存在本机，按需配置一个或两个都可以。",
        points: [
          "Yir.ai 生图网关 Key（负责出图）：接入 GPT Image 2 / 2.5 / 2.6 与 Nano Banana 2 / Pro 共 5 款模型；路由策略默认「最低价优先」帮你自动比价省钱。",
          "RunningHub 文本大模型 Key（负责写词）：仅用于「AI 一句话起草」「AI 润色」「AI 拆解配件」与「AI 提炼配方」；模型下拉栏会直接显示每款模型的百万 Token 输入/输出单价、单次调用估算与视觉看图标识，点击「拉取在线模型列表」可同步网关实时价格；不配也不影响规则拼词与手动生图。",
          "正确保存顺序：粘贴 Key → 点「测试连通性」看到绿色「✓ 连通正常」横幅 → 务必点击右上角「保存设置」才会真正保存生效！",
          "自动同步实时单价 & 左下角余额：5 款生图模型的 1K / 2K / 4K 单价无需手动填写，系统会自动从 Yir.ai 拉取最低可用通道实时价（支持点「刷新实时单价」手动同步，并自动用于工作台估价）；保存 Yir.ai Key 后，左下角会自动显示实时「账户余额」并支持点 ↻ 刷新。",
        ],
        tip: "两个平台都没有 Key？直接点下方链接注册创建 API Key 粘贴进来即可使用。",
        action: { type: "admin", target: "ai-config", label: "前往站点 AI 设置" },
        links: [
          { label: "获取 Yir.ai 生图 Key ↗", href: YIR_INVITE_URL },
          { label: "获取 RunningHub 写词 Key ↗", href: RH_INVITE_URL },
        ],
      },
      {
        id: "mod-parts",
        badge: "06",
        title: "配件词库：怎么「拆部件」让词库越用越强？",
        summary: "遇到别人写得特别好的发型、衣服或怪物鳞甲描写，不用每次手动复制，拆成部件存进词库就能反复抽卡复用。",
        points: [
          "入口一：在任意「设定库详情」或「生成记录详情」弹窗底部点「提取部件」，会自动把提示词带进配件词库并调用 AI 拆解。",
          "入口二：直接打开左侧「配件词库」，选好主体类型（角色 / 怪物 / 场景 / 道具），粘贴整段提示词后点「智能拆解提取」（纯 AI 拆解，需在「站点 AI 设置」配置文本大模型 API Key）。",
          "智能合并与色调分流：角色模式会自动合并上装/下装/鞋靴为 1 条完整穿搭，纯色调句自动归入「面料肌理」；场景/道具模式自动精准拆分到建筑/地貌/光影/构图/材质/色调或器型/结构/材质/工艺/做旧/色调 6 栏。",
          "槽位盘点、原卡溯源与原地编辑：按四主体与各槽位数量标签筛选，点击「来源卡」缩略图直达原设定卡，点「编辑」原地修改槽位或描写。",
          "工作台实时生效与原卡预览：保存后立刻带 ★ 与原卡缩略图出现在工作台步骤 2 下拉框中，设定库卡片也会自动打上「已拆 N 部件」标记。",
        ],
        tip: "拆解怪物、场景或道具提示词时，记得先在上方选好对应主体，系统就会精准落入 7 栏怪物、6 栏场景或 6 栏道具专属槽位。",
        action: { type: "admin", target: "parts", label: "打开配件词库" },
      },
      {
        id: "mod-curation",
        badge: "07",
        title: "持续养库指南：普通收录、拆配件、提大师配方与 AI Skill 闭环",
        summary: "平时积累的设定稿、TXT / Markdown 笔记或本地参考图集不用再散落各处，按 3 条清晰通道沉淀进本地库；内置养库 Skill 还支持把本地文档与图片文件夹交由 AI 自动清洗分类入库。",
        points: [
          "什么时候走「普通设定卡收录」：亮点是具体某个完整好看的角色、怪物/异兽、场景或道具（带成品图）→ 点左侧「素材条目管理 → + 新建素材条目」，传图、填好题材/画风/性别或体态标签直接入库生效（本机无审核流程）。",
          "什么时候顺手「拆配件词库」：角色或怪物的发型、整套穿搭、配饰、整体色调或鳞甲头角写得特别精致通用 → 在卡片详情点「提取部件」，系统自动合并整套穿搭并把纯色调分流到「面料肌理」，保存后自动关联来源图进步骤 2。",
          "什么时候走「提炼大师配方」：亮点是一套可迁移的画风、布光、材质工艺或 5 色配色公式（换谁套上去都高级）→ 在生成结果/设定卡详情点「✨ 提炼大师配方」或进「大师配方管理」由 AI 五步蒸馏（接入 GPT 等支持视觉的模型时还可对照原图视觉校色），新配方默认存为草稿，须用新配方重新生成至少 1 张验真样图后方可上架；生成样图时可按需选择临时「样图试跑设定」（性别：自动 / 女性 / 男性 / 男女各 1 张、年龄段与试跑主体说明），仅影响本次试跑出图，不会写死进配方本体。",
          isDesktop
            ? "进阶 AI Skill 自动化养库：桌面版目录已内置 agent-skills/jingji-curator/SKILL.md（素材学习与养库专用技能，配套 agent-skills/使用说明.txt），装入 Claude Code / Cursor / Codex / OpenClaw / Antigravity 后，即可通过 jingji.cmd 自动对本地 TXT / Markdown 与参考图目录清洗去重并分类入库。"
            : "进阶 AI Skill 自动化养库：程序目录已内置 skills/jingji-curator/SKILL.md（镜集养库 Skill），加载进 Antigravity / Claude Code / Cursor / Codex 即可通过 jingji CLI 自动对本地 TXT / Markdown 与参考图目录清洗去重并分类入库。",
        ],
        tip: "如整理外部灵感参考，请仅用于个人学习与原创化改写，勿直接分发第三方受版权保护的原图或 IP 名称；提炼大师配方时请只保留抽象的美学风格、材质与配色公式。",
        action: { type: "admin", target: "recipes", label: "前往大师配方管理" },
      },
      {
        id: "mod-cli",
        badge: "08",
        title: "AI Agent 与命令行调用（jingji CLI + 通用 Skill）",
        summary: "支持 Claude Code、Cursor、Codex、OpenClaw 与 Antigravity 直接在终端调用你的本地私库、大师配方与本机生图能力，实现「查库 → 拼词 → 批量生图落盘 → 自动入库」全自动工作流。",
        points: [
          isDesktop
            ? "零配置命令行与双专用技能：软件同级目录已内置 jingji.cmd（复用 jingji-core.exe，免装 Node.js，自动发现运行中的镜集.exe 端口）与 agent-skills/ 目录（jingji-studio/SKILL.md 专管创作查库拼词生图，jingji-curator/SKILL.md 专管素材清洗拆配件提配方，内附 agent-skills/使用说明.txt）。"
            : "内置命令行与双专用技能：项目目录下可运行 npm run cli -- <命令> --json（或 node server/cli.mjs），并配套提供 skills/jingji-studio/SKILL.md（创作查库生图）与 skills/jingji-curator/SKILL.md（素材学习养库）。",
          "查私库与一键换版式：支持 jingji status / search / show <id> --layout character-seven --download-image / layouts / recipes list / parts list。",
          "自动拼词、润色与生图落盘：支持 jingji compose [--recipe] [--layout] [--ai]、jingji polish、jingji generate --prompt-file ./p.txt --wait --out ./out.webp --publish --json，以及 entry add / parts extract / recipe distill。",
          "严格本机安全边界：CLI 仅允许连接本机回环地址（127.0.0.1），拒绝公网地址；桌面版仍受官网邮箱登录授权保护（未登录返回 AUTH_REQUIRED），且绝不输出明文 API Key。",
        ],
        tip: "在 Windows 终端给 Agent 传长中文提示词时，建议始终使用 --prompt-file <UTF-8文件> + --json，彻底避免命令行引号转义与乱码问题。",
        action: { type: "tab", target: "studio", label: "前往提示词工作台" },
      }
    );
  }

  const faqs = isLocal
    ? [
        {
          id: "faq-no-key",
          q: "完全不填 API Key，这个工具能正常用吗？",
          a: "完全可以！设定库浏览与高清大图查看、25 套四主体多视图与主图版式切换（角色 12 + 怪物 5 + 场景 4 + 道具 4）、159 套大师配方预览与套用、8/7/6 栏锁定抽卡与「＋叠加」多选以及复制提示词全部免费离线可用；只有 AI 起草/润色、纯 AI 拆部件、AI 提炼大师配方与站内生图需要配置 API Key。",
        },
        ...(showLocalManagement
          ? [
              {
                id: "faq-two-keys",
                q: "Yir.ai 和 RunningHub 两个 Key 必须都填吗？只填一个行不行？",
                a: "不需要都填，完全按需选择：只填 Yir.ai 就可以直接批量生图（拼词用免费规则抽卡）；只填 RunningHub 就可以用 AI 起草、润色与智能拆部件（提示词复制去别的平台画）；两个都填就能打通「AI 写词 → 批量生图 → 一键入库」全自动闭环。",
              },
              {
                id: "faq-test-not-saved",
                q: "我点「测试连通性」已经显示绿色通过了，为什么点生图还是提示没配置 Key？",
                a: "「测试连通性」只是临时验证你刚粘贴的 Key 是否有效，不会自动写入本地配置。测试通过后，记得点击「站点 AI 设置」右上角的「保存设置」按钮，看到「已保存」提示后才真正生效。",
              },
              {
                id: "faq-retry",
                q: "生图失败后点「重新生成」，会多出一张废卡片或重复扣费吗？",
                a: "不会。点击「重新生成」会在原失败卡片的位置原地重跑（状态直接从 失败 → 生成中 → 已完成），不会产生多余的红色废卡；同时后端会自动刷新防重复扣费的幂等键（Idempotency-Key）。",
              },
              {
                id: "faq-price",
                q: "批量生成时的「预估费用」是怎么算的？左下角「账户余额」是实时的吗？",
                a: "预估费用 = 勾选张数 × 系统从 Yir.ai 自动拉取的该模型当前分辨率（1K / 2K / 4K）最低可用通道单价（在「站点 AI 设置」可随时点「刷新实时单价」同步最新价）；左下角的「账户余额」直接读取 Yir.ai 真实可用美元余额，每生成完一张图都会自动刷新，也可手动点 ↻ 刷新。",
              },
              {
                id: "faq-parts",
                q: "在「配件词库」拆解并保存了部件后，去哪里用？怎么看哪些卡片拆过、原图长什么样？",
                a: "保存后立即实时生效：① 设定库卡片会自动出现「已拆 N 部件」绿色标记，顶部新增「未拆部件 / 已拆部件」筛选；② 配件词库支持按各槽位计数筛选、点击「来源卡」看原图及原地编辑；③ 在工作台步骤 2 选到带 ★ 的已学部件时，下拉框直接带原卡缩略图，栏位右上角也可点「来源卡」随时对照原图。",
              },
              {
                id: "faq-curator-skill",
                q: "收集到一条新提示词和图，该走普通收录、拆配件还是大师配方？自带的养库 Skill 怎么用？",
                a: isDesktop
                  ? "记住一个口诀：具体好看的单个角色/怪物走「普通收录」（直接生效到本地设定库，无需审核），其中精致通用的穿搭/发型/鳞甲顺手「拆配件」，而换谁套上去都出彩的画风/材质/布光/5 色盘则提炼为「大师配方」（先存入草稿队列，在大师配方库生成样图后即可上架工作台）。想要自动整理本地素材，可将桌面版目录内的 agent-skills/jingji-curator/SKILL.md 装入你的 AI Agent 配合运行（安装见 agent-skills/使用说明.txt）。"
                  : "记住一个口诀：具体好看的单个角色/怪物走「普通收录」（直接生效到本地设定库，无需审核），其中精致通用的穿搭/发型/鳞甲顺手「拆配件」，而换谁套上去都出彩的画风/材质/布光/5 色盘则提炼为「大师配方」（先存入草稿队列，在大师配方库生成样图后即可上架工作台）。想要自动整理本地素材，可将 skills/jingji-curator/SKILL.md 加载进你的 AI Agent 配合运行。",
              },
              {
                id: "faq-cli-agent",
                q: "怎样让 Claude Code / Cursor / Codex / OpenClaw / Antigravity 直接调用镜集自动拼词和生图？",
                a: isDesktop
                  ? "只需 3 步：① 打开「镜集.exe」并保持已登录状态；② 按 agent-skills/使用说明.txt 把「jingji-studio」（日常创作生图）和「jingji-curator」（素材学习养库）两个技能文件夹装入你的 AI Agent；③ 随后直接用自然语言对话，Agent 会自动按场景调用 .\\jingji.cmd 完成查库、拼词、批量生图落盘或清洗养库（仅限本机回环调用，绝不泄露明文 API Key）。"
                  : "只需保持本机镜集服务在线，将 skills/jingji-studio/SKILL.md（创作生图）和 skills/jingji-curator/SKILL.md（学习养库）加载进你的 AI Agent，即可通过 npm run cli -- <命令> --json（或 node server/cli.mjs）自动执行全套创作与养库闭环。",
              },
            ]
          : []),
        {
          id: "faq-backup",
          q: isDesktop
            ? "我的私有设定与 API Key 存在哪里？以后升级桌面版怎么保留数据？"
            : "关闭黑色启动窗口后数据会丢吗？以后升级新版怎么保留我的素材？",
          a: isDesktop
            ? "您新建的私有词条、图片、收藏、自定义大师配方、已学习部件以及 AES-256 加密保存的个人 API Key 全部 100% 存放在「镜集.exe」同级的 data/ 文件夹内，绝不上传服务器。日后升级时只需保留原 data/ 目录，覆盖替换程序文件即可无损继承。"
            : "不会丢失。你的所有设定词条、生成图、收藏、自定义大师配方、已学习部件以及 AES-256 加密保存的 API Key 全部存放在程序目录的 data/ 文件夹内。日常备份或换新版时，完整保留 data/ 目录即可无损继承全部数据。",
        },
        {
          id: "faq-port",
          q: isDesktop
            ? "偶发断网时还能打开我的本地私库吗？"
            : "浏览器打不开、或者提示 8787 端口被占用怎么办？",
          a: isDesktop
            ? "可以。完成官网邮箱登录后，桌面版支持最长 72 小时离线宽限期，临时断网期间您的本地私有设定库仍可正常打开查阅与整理；恢复联网后自动续期。"
            : "使用期间请保持启动弹出的黑色命令行窗口不要关闭（可最小化）。如果 8787 端口被其它软件占用，可在程序目录打开终端运行：node server/index.mjs --mode=local --port=8899 --open 即可换端口启动。",
        },
      ]
    : [
        {
          id: "faq-online-free",
          q: "不登录能看哪些内容？站内有充值或付费入口吗？",
          a: "本站不设任何在线充值、积分扣费或站内交易入口。未登录游客可以直接在「游客免费公开专区」免费查阅 100+ 精选设定，且每期更新的新设定也会同步免费上架，支持看高清大图、点赞互动、切换多视图版式并一键复制完整提示词；完整词库与提示词工作台面向登录成员开放。",
        },
        {
          id: "faq-online-invite",
          q: "换新电脑或手机如何登录？",
          a: "首次使用或更换设备时，输入邮箱收取 6 位数字验证码即可免密登录（同一邮箱最多支持 2 台设备同时在线）。",
        },
        {
          id: "faq-online-how-use",
          q: "词库和工作台里的提示词怎么拿去出图？",
          a: "点开设定库任意卡片，或在「提示词工作台」套用大师配方与 8 栏槽位组合出候选方案后，点击「复制提示词」即可直接粘贴到 GPT Image、Nano Banana、即梦、可灵等任意生图工具中使用，无需在站内配置任何额外参数。",
        },
        {
          id: "faq-online-layout",
          q: "怎么给看中的角色、怪物、场景或道具一键切换多视图或主图版式？",
          a: "点开任意角色、怪物、场景或道具详情弹窗，在提示词栏右上角的版式下拉框中直接选择目标视图（R01–R12 / M01–M05 / S01–S04 / P01–P04），系统会自动无损改写开头版式指令且保留原主体设定；如果想继续换细节或换色盘，点「送入工作台」即可直达对应主体逐槽抽卡。",
        },
      ];

  return {
    heroBadge: "新手指南 · 常见问题",
    heroTitle: "使用说明与常见问题（小白速通版）",
    heroDesc: isLocal
      ? "不用翻文档，一页看懂所有核心功能：四主体 25 套多视图怎么选、159 套大师配方怎么统一画风、提示词工作台 4 步流程、配件怎么拆、站点 AI 怎么配，以及 AI Agent 命令行怎么接。"
      : "一页看懂镜集核心玩法：设定库多维筛选、四主体 25 套多视图版式一键切换、159 套大师美学配方与提示词工作台高效组合技巧。",
    jumpQuick: "30 秒上手",
    jumpModules: "核心功能图解",
    jumpFaq: "常见问题 FAQ",
    quickTitle: "30 秒上手路径",
    modulesTitle: "核心功能逐项讲解（点击按钮可直达对应功能）",
    faqTitle: "常见问题（点击展开解答）",
    tipPrefix: "小技巧：",
    quickStart,
    modules,
    faqs,
  };
}
