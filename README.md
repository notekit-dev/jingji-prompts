<div align="center">

# 镜集 · JingJi Prompts

**在自己的电脑上整理角色、怪物、场景和道具设定，拼出提示词，制作多视图设定图。**

*Local-first prompt library and multiview design studio*

**简体中文** · [English quick start](README.en.md)

![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.13%20%7C%2024%20LTS-111111?style=flat-square)
![Dependencies](https://img.shields.io/badge/Runtime%20Deps-0-111111?style=flat-square)
![Database](https://img.shields.io/badge/Storage-node%3Asqlite%20(Built--in)-111111?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-111111?style=flat-square)

[下载 Windows 完整版（1,829 条设定）](https://github.com/notekit-dev/jingji-prompts/releases/download/V2.0.1/jingji-full-windows-x64.zip) · [已有镜集？下载独立素材包](https://github.com/notekit-dev/jingji-prompts/releases/download/V2.0.1/jingji-catalog-1829.zip) · [观看操作演示](#工作台操作演示) · [使用教程](docs/01-先看使用教程.md) · [镜集官网](https://jingji.creatplane.cn)

</div>

---

| 使用方式 | 第一步 |
| --- | --- |
| Windows 第一次使用 | 下载上方完整版，完整解压到新文件夹，打开「镜集桌面版」，双击 **镜集.exe**。在「提示词库」里选一张卡即可开始。 |
| 已经有自己的镜集词库 | 下载上方独立素材包，关闭镜集后合并导入，已有设定和收藏会保留。[导入步骤](#素材下载与导入) |
| 想先试用 | [下载轻量版（6 张示例卡）](https://github.com/notekit-dev/jingji-prompts/releases/download/V2.0.1/jingji-windows-x64.zip)，解压后双击 **镜集.exe**。 |
| 源码本地版 | 安装 Node.js 后运行 `npm start`。[从源码启动](#启动本地工作台) |
| 镜集官网 | 浏览公开设定，邮箱登录后可查完整词库、收藏和手动拼词。[打开官网](https://jingji.creatplane.cn) |

**本地界面支持简体中文和 English。** 点击左侧栏最底部的头像卡片，再点「语言」即可切换。内置「使用说明 & FAQ」也有中英文两版。自己保存的设定标题和提示词保留原文。

本地版可以选填自己的文本和生图 Key。镜集官网不收集这些 Key。[API Key 与本地数据](#api-key-与本地数据)

## 工作台操作演示

https://github.com/user-attachments/assets/b3ea3013-172c-4f1d-96da-5f2ec2777cb3

视频约 1 分 25 秒，演示如何选多视图版式、锁定发型与服装、复制提示词，以及从成图提取配件和风格配方。画面录自早期版本，当前界面的操作步骤见[使用教程](docs/01-先看使用教程.md)。[单独打开视频](https://jingji.creatplane.cn/assets/online/jingji-demo.mp4?v=3)。

---

## 漫剧角色设定

### 纸娃娃换装，锁定发型再换衣装

同一位主角从宫宴换到雨夜追逐戏，可以沿用发型，重新搭配衣服和随身器物。在工作台的「造型与服装控制」里，角色有 8 个可单独锁定的部位。下图锁定了「墨玉红梅高盘垂腰长发」，服装仍可替换。点「换一批造型」只会重选未锁定的部位，再用「免费本地拼词」生成候选提示词。这一步可以离线完成。

![纸娃娃换装界面中，墨玉红梅高盘垂腰长发已锁定，旁边的长裙仍可更换](docs/screenshots/paper-doll-outfit-locks.webp)

### 切换角色全身三视图和无头穿搭多视图

做分镜前，可以用 **R01 全身三视图** 核对同一角色从正面、侧面和背面看是什么样。需要同时画脸部近景和衣装细节时，可以切到 **R09 七视图**。下面两张是工作台里同一名白裙、红发带角色的版式参考图。

| R01 · 全身三视图 | R09 · 四张面部特写与三向穿搭 |
| --- | --- |
| ![白裙角色从头到脚的正面、侧面和背面三视图](public/assets/multiview-character-three.webp) | ![同一角色的正脸、左右 45° 侧脸和纯侧脸，旁边是正侧无头穿搭和完整背面](public/assets/multiview-character-seven.webp) |

常说的**无头多视图**，在镜集里是隐形人台式穿搭。正面、侧面从领口画到鞋底，方便对照领型、袖口和衣摆。背面保留完整头部和发型，能看清长发与背部服饰的关系。**R07 五视图、R08 六视图、R09 七视图**分别配 2、3、4 张头部特写。在设定卡详情里切换版式即可复制对应的提示词，交给生图工具出图。

### 用 36 种情绪写角色反应镜头

同一段重逢戏，可以先用 **E01 温柔微笑** 写见面，再用 **E14 强忍眼泪** 写听到消息的一瞬，最后用 **E36 冷淡疏离** 写角色转身前的反应。在「表情与情绪」逐镜选好表情即可写入提示词。使用 R09 时，表情描述只作用于四张面部特写，穿搭和背面沿用原设定。制作基础设定卡时还可以选 **E00 无表情**。

![表情选择器展示同一张脸的九种常用微表情，当前选中 E14 强忍眼泪](docs/screenshots/character-emotion-picker.webp)

### 提炼大师配方，把画风用到下一个角色

想让同一部漫剧的不同角色共享画风，可以在本地版配好文本模型 Key，打开设定卡或生成结果，点「提炼大师配方」。配方会记录可复用的配色、材质和布光。连接支持看图的模型后，还能用成图校准颜色。新配方先存为草稿，生成样图检验效果后即可上架，在工作台换个角色试用。

下图左边的「墨韵仙侠 · 典藏 CG」把工笔水墨透纱、做旧古铜浮雕和暗墨轮廓光写进同一份配方，并列出五个色值。给另一位角色设计衣装时，可以沿用这套材质和光线，再单独换发型、服饰和道具。

![大师配方库中的两张实录样卡，每张展示角色样图、风格公式、五色配色及材质词](docs/screenshots/master-style-recipes.webp)

<details>
<summary>更多工作台界面截图</summary>

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/01-catalog-gallery.webp" alt="设定库画册视图" />
      <p align="center"><sub><b>设定库画册视图</b> · 16:9 大图优先、多维联动筛选与多选 ZIP 导出</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/02-entry-detail-modal.webp" alt="宽幅双栏展板详情" />
      <p align="center"><sub><b>双栏展板详情</b> · 无损多视图/36 情绪切换、页内全屏缩放鸟瞰图</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/03-prompt-studio.webp" alt="提示词工作台 01-06 流程" />
      <p align="center"><sub><b>提示词工作台（01–06）</b> · 25 套版式、大师配方、纸娃娃槽位与三模式出方案</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/04-dark-mode-parts.webp" alt="深色主题与按来源卡分组配件库" />
      <p align="center"><sub><b>深色主题 · 配件词库</b> · 按来源设定卡分组溯源、原地编辑不断焦点</sub></p>
    </td>
  </tr>
</table>

</details>

---

## 工作台能做什么

| 我想做什么 | 在镜集里的操作 |
| --- | --- |
| 整理一套角色设定 | 把提示词和参考图一起收进设定库，按题材、画风或版式筛选。 |
| 给同一角色换装 | 在工作台锁定发型或服装，选版式，拼出多组候选提示词。 |
| 把一张成图的风格用到下一张 | 配好自己的模型 Key 后，从成图拆出配件，或提炼可复用的风格配方。 |
| 把设定交给别人 | 多选设定卡，导出带提示词、原图和离线预览页的 ZIP。 |

<details>
<summary>展开完整功能和版式说明</summary>

- **四主体设定资产库**：覆盖 **角色 / 怪物异兽 / 场景 / 道具**，内置双规格 WebP 媒体管理（列表轻量缩略图 + 详情高清原图）、页内全屏缩放查看器（鼠标指针锚点缩放 10%–800%、拖拽平移与可交互鸟瞰图）、一键多选打包标准 UTF-8 ZIP（含提示词清单 + 离线 HTML 图文预览 + 编号原图）。
- **提示词工作台（`01–06` 渐进式分区流程）**：
  - `01` **版面与定位**：内置 **25 套四主体多视图与主图版式**（角色 `R01–R12` / 怪物 `M01–M05` / 场景 `S01–S04` / 道具 `P01–P04`），切换版面自动剥离冲突前缀与底色，单选直切题材 / 性别 / 年龄 / 画风。
  - `02` **风格选定**：支持大师风格配方多套组合与画风强隔离，配置文本模型后解锁「`✨ AI 转画风`」跨画风转译与写实材质合规核查；底色、40 项工艺词、意象与色盘收纳在可折叠微调区。
  - `03` **造型与服装控制（独立可折叠纸娃娃器）**：角色 8 栏 / 怪物 7 栏 / 场景 6 栏 / 道具 6 栏槽位，支持单槽锁定、多选叠加与来源图溯源；收起态直接展示可一键解锁的锁定芯片，并对免费拼词、AI 直出与合集企划全局生效。
  - `04` **表情与情绪（角色专属）**：36 种微表情（`E01–E36`）、中性基准 `E00`与批量自动轮换，详情页与生成记录页均可无损切情绪。
  - `05` **三模式方案生成**：支持 **`🎲 免费本地拼词`**（0 额度离线秒拼）、**`✨ AI 灵感直出`**（跨轮防重发散）与 **`📋 系列合集企划 (8–20 套)`**（内置 LLM 赛道分层、色环去重与批量扩写）。
  - `06` **候选精修与批量生图队列**：支持原地改名、精修、多图并发生成与 3×3 九宫格任务进度追踪。
- **纯 AI 拆解与五步视觉蒸馏**：一键从成品设定卡或生成结果拆解通用配件入库（支持按来源设定卡分组管理），或通过五步蒸馏流程（接入视觉模型时自动视觉校色与材质核验）去 IP 提炼可复用的「大师美学配方」。
- **内置本地 CLI 与 AI Agent 技能**：通过 `node server/cli.mjs` 自动发现本机回环服务端口，配合 `skills/jingji-studio` 与 `skills/jingji-curator` 技能文件，支持外部 AI Agent 自动化查库、拼词、批量出图与素材归档。

</details>

---

## API Key 与本地数据

**镜集官网不收集本地版的个人 API Key。** Windows 版和源码本地版都可以在「站点 AI 设置」填写自己的文本和生图 Key。程序用 AES-256-GCM 加密后存入本机的 `data/jingji.sqlite`。验证 Key、查询模型或余额、生成内容时，本机会使用对应的 Key 直接向模型服务验证身份。生成请求会附上本次使用的提示词或参考图。

词库、图片、收藏和生成记录也保存在本机。换电脑时先关闭镜集，再备份整个 `data` 文件夹，包括保存加密密钥的 `.secret`。备份请自己保管。

## 工程与架构亮点

![镜集工作台与本地存储、官网和模型服务的关系](docs/architecture.svg)

工作台在本机读取词库和图片。浏览、拼词、收藏、导出都可以离线完成。打开官网时在浏览器中使用邮箱账号；在工作台发起 AI 请求时，提示词或参考图直接发往用户配置的模型服务。

| 维度 | 实现亮点 |
| :--- | :--- |
| **零运行期第三方依赖** | 彻底不依赖 `node_modules`，直接基于 Node.js 22+/24 内置 `node:sqlite`、`node:crypto`、`node:http`、`node:zlib` 实现 SQLite 存储、AES-256-GCM API Key 本地加密库、标准 UTF-8 ZIP 打包器与异步任务队列。 |
| **全局界面连续性引擎** | `public/shared/continuity.js` 结合 keyed DOM 局部协调，保证筛选、折叠、输入、轮询、批量勾选等高频状态变更不触发整根重建；完整保持滚动位置、输入焦点选区与 IME 输入法组合态，所有异步加载绑定 epoch 防迟到响应覆盖。 |
| **AI 工程化与质量护栏** | 支持自由接入图像网关与 OpenAI 兼容文本模型，内置写实材质防串味规则纠偏、跨画风配方转译、五步视觉校色蒸馏、草稿配方样图验真上架门禁与合集企划色环去重。 |
| **零依赖自动化测试体系** | 不依赖 Jest / Playwright，直接使用 `node:test` + 原生 WebSocket 驱动无头 **Chrome DevTools Protocol (CDP)** 完成端到端后端接口、CLI 安全边界、ZIP 完整性与 `1280×790` / `720×520` 双视口 UI 连续性回归。 |

---

## 30 秒快速启动

### 环境要求
- **Node.js `>= 22.13.0`**（推荐 **Node.js 24 LTS**，内置 `node:sqlite` 与原生 `WebSocket`）
- **零 `npm install` 步骤**，无需配置外部数据库

### 启动本地工作台

```bash
git clone https://github.com/notekit-dev/jingji-prompts.git
cd jingji-prompts
npm start
```

打开浏览器访问 `http://127.0.0.1:8787` 即可使用（Windows 也可直接双击根目录 `一键启动.bat`）。  
首次启动会自动在 `./data/` 初始化 SQLite 数据库与覆盖四主体的示例设定卡。  
浏览、换版面、免费本地拼词、收藏与 ZIP 导出 **100% 离线可用**；如需使用 AI 起草、系列合集企划、拆部件、提炼配方或直接生图，在左侧栏「站点 AI 设置」填入兼容的网关 API Key 即可（保存后以本机随机密钥 AES-256-GCM 加密落盘）。

如需自定义端口或数据目录：

```bash
node server/index.mjs --port=8899 --data-dir=./my-data --open
```

---

## 自建网站与邮箱登录

1. 复制 `.env.example` 为 `.env`。填写 `SITE_URL`、`SUPPORT_EMAIL` 和自己的 `ADMIN_EMAILS`。
2. 配置 `RESEND_API_KEY` 和已验证的 `RESEND_FROM`，或填写 SMTP 配置。生产站点使用 HTTPS 反向代理，设置 `COOKIE_SECURE=1`、`DEV_LOG_OTP=0`。
3. 运行 `npm run start:online`。访客可浏览站点公开的设定。任何人首次通过 6 位邮箱验证码验证后即可成为普通成员，收藏和访问完整库。官网仅管理员可以配置和调用站点 AI。普通成员可在多台设备同时登录。

源码联调时，可以在另一个终端启动桌面模式。两个服务使用不同的端口和数据目录。

```bash
npm run start:desktop -- --port=8788 --data-dir=./data-desktop
```

## Windows 桌面发行包

桌面版首次启动即可使用。浏览、拼词、收藏和导出均可长期离线运行。

完整版和轻量版都自带运行环境。完整解压到可写目录，在「镜集桌面版」里双击 **镜集.exe**，并将 `jingji-core.exe` 与它放在一起。

自行打包需要 Windows x64、Node.js 24、Rust stable 的 MSVC x64 工具链、Visual Studio C++ 构建工具及 Windows SDK。运行桌面窗口需要 WebView2 Runtime。在项目根目录运行下列命令。

```powershell
npm ci --prefix tools/desktop-builder
npm run build:desktop --
```

发行文件位于 `dist/desktop-release/镜集桌面版-win-x64.zip`。构建脚本只打包程序、内置界面资源、CLI、Agent 技能和许可文件。登录网站的数据库、发信配置和用户工作台数据独立存放。发布时可将 ZIP 附在对应源码版本的 Release 下。

## 素材下载与导入

V2.0.1 素材库共 **1,829 条设定**（角色 1,681、怪物 70、场景 47、道具 31），另有 168 套风格配方和 129 条配件。完整版已预装这些内容，只需下载一个 ZIP。

| 手上的文件 | 用法 |
| --- | --- |
| [Windows 预装完整版](https://github.com/notekit-dev/jingji-prompts/releases/download/V2.0.1/jingji-full-windows-x64.zip) | 解压到新的可写文件夹，打开「镜集桌面版」，双击 `镜集.exe`。 |
| [独立素材包](https://github.com/notekit-dev/jingji-prompts/releases/download/V2.0.1/jingji-catalog-1829.zip) | 关闭镜集，完整解压。将含 BAT 的「镜集官方设定库数据包」与含 EXE 的「镜集桌面版」放在同一级，双击素材包里的 **合并导入到镜集桌面版.bat**。看到「导入完成」后重新打开镜集。重复导入会跳过已有条目。 |
| 源码工作台和独立素材包 | 关闭工作台，在源码根目录运行 `npm run import:catalog -- "解压出来的素材包文件夹路径"`。 |

发布者在 Windows 上可使用已整理的本地库生成独立素材 ZIP 和预装桌面 ZIP。先运行上面的桌面构建命令，再执行下列命令。转换图片时需要 FFmpeg。如需在分发包中排除个别卡片，可在源数据目录放置 `catalog-pack-exclusions.json`，填入要排除的设定条目 ID 数组。

```powershell
npm run build:catalog-pack -- --source-data="D:/镜集素材库/data" --desktop-zip="dist/desktop-release/镜集桌面版-win-x64.zip"
```

软件源码采用 MIT 许可。素材包暂按禁止转售处理，详见[素材包使用条款](docs/素材包使用条款.txt)。

## 本地 CLI 与 AI Agent 技能

本机服务启动后，CLI 会通过 `runtime.json` 自动发现工作台地址。Windows 默认位于 `%LOCALAPPDATA%\JingJiPrompts\runtime.json`，其他系统位于 `~/.jingji-prompts/runtime.json`。可在终端或 AI Agent 中调用。

```bash
node server/cli.mjs status --json
node server/cli.mjs search "仙侠" --json
node server/cli.mjs show seed_char_jianzong --layout character-seven --json
node server/cli.mjs compose --subject character --layout character-sheet --count 4 --json
```

配套技能文件位于 `skills/`：
- `skills/jingji-studio/SKILL.md`：查库、无损换版面/情绪、套大师配方拼词与批量出图入库
- `skills/jingji-curator/SKILL.md`：清洗外部图文/TXT 目录、去重入库、拆配件与提炼大师配方
- `skills/jingji-misty-bjd/SKILL.md`：雾瓷伪 BJD 风格提示词专精示例技能

---

## 运行自动化测试

```bash
npm test
```

- `tests/backend.test.mjs`：覆盖 SQLite 设定库 CRUD、multipart 传图、双规格媒体、AI 网关/合规纠偏/视觉提炼/合集企划、36 情绪、样图门禁、UTF-8 ZIP 打包与 CLI 回环安全边界。
- `tests/browser-ui.test.mjs`：自动发现本机 Chrome / Edge（支持通过 `CHROME_BIN` 指定），以无头 CDP 在 `1280×790` 与 `720×520` 双视口验证核心工作流与 DOM 连续性。

---

## 目录结构

```text
.
├── server/                 # Node.js 零依赖后端（HTTP / node:sqlite / AI / Media / ZIP / CLI）
├── public/                 # 原生 ES Module 前端、四主体版式/情绪数据与 shared 连续性引擎
├── skills/                 # 配套 AI Agent 技能文档（Studio / Curator / BJD 专精）
├── tests/                  # 后端 + 无头 CDP 浏览器端到端自动化测试套件
├── docs/                   # 本地使用指南与界面截图
├── .env.example            # 可选环境变量配置模板
└── 一键启动.bat            # Windows 一键启动脚本
```

---

## 问题反馈

遇到问题或有功能建议，可以先搜索已有记录，再附上镜集版本、操作步骤和截图。提交截图前请遮住个人信息和 API Key。[查看或提交 GitHub Issue](https://github.com/notekit-dev/jingji-prompts/issues)

## 开源协议

项目源码基于 [MIT License](LICENSE) 开源。
