---
name: jingji-curator
description: 把本地整理的 TXT / Markdown 提示词文档、参考图文文件夹或爆款风格提示词，按规则清洗、去重、三通道分流并自动写入本机运行的「镜集」：支持普通设定卡直发入库（角色/怪物/场景/道具/短片样式/音色）、拆解沉淀到四主体 8/7/6/6 栏配件词库（自动关联来源缩略图），以及去 IP 提炼为四主体大师风格配方。适用于 Claude Code、Cursor、Codex、OpenClaw 与 Antigravity。
---

# 镜集素材学习与养库技能（JingJi Curator Skill）

本 Skill 用于把你本机准备好的素材（TXT / Markdown 提示词文档、带图与文本的参考目录、爆款画风笔记或设定稿）**标准化清洗、去重、分流判定，并通过本机 `jingji` 命令行自动沉淀到你的镜集私库**，持续扩充设定库、步骤 2 配件词库与大师风格配方库。

> 如果用户只是要**查私库、套配方拼词、换版面或调用 API Key 生图**，请改用同目录的 **`jingji-studio`** 技能。

> **职责与安全边界**：
> - 仅处理用户本机已有的文字与图片素材，不抓取外部网站；
> - 全程通过本机回环命令 `node server/cli.mjs` 执行（自动发现本地运行端口、UTF-8 文件传参防中文乱码、绝不读取明文 API Key）；
> - 本 Skill 不执行删除现有词条操作。

---

## 一、前置体检（确认本地服务在线）

在项目目录下使用 `node server/cli.mjs` 或 `npm run cli --`（自动通过 `%LOCALAPPDATA%\JingJiPrompts\runtime.json` 或默认 `http://127.0.0.1:8787` 发现正在运行的本地服务）。

执行任何写入前，先做连通体检：

```powershell
node server/cli.mjs status --json
```

确认返回 `ok: true`：
- 返回 `SERVER_UNREACHABLE`：提示用户先运行 `npm start`（或双击 `一键启动.bat`）启动本地服务。

> **Windows 传长中文避坑铁律**：所有中文提示词正文一律先写入 UTF-8 临时文件，再通过 `--prompt-file <路径>` 传入，并始终加 `--json`。

---

## 二、核心分流判定（三通道口诀）

拿到一组「图片 + 文案/提示词」后，先做清洗（去掉 `#话题标签`、社交引流话术、`点赞收藏`、多余水印说明以及相互冲突的旧排版编号），再按下面 3 条通道决定落库方式（**同一份精品素材可同时走多条通道**）：

| 通道 | 适用场景 | 写入目标与命令 | 生效方式 |
| --- | --- | --- | --- |
| **A. 普通设定卡入库** | 具体且完整的单个角色、怪物/异兽、场景、道具、短片样式或音色设定（建议附带成品参考图） | 设定库 6 大分类：`entry add` | **直接上架生效**（本地无审核队列） |
| **B. 拆解入配件词库** | 角色/怪物/场景/道具的造型、结构、建筑地貌、光影构图、器型工艺或材质色调描写精致通用，适合拿去混搭抽卡 | 步骤 2 动态配件库（角色 8 栏 / 怪物 7 栏 / 场景 6 栏 / 道具 6 栏）：`parts extract --subject character\|monster\|scene\|prop --save --source-entry <ent_id>` | 自动去重并关联来源卡缩略图，实时生效于工作台步骤 2 |
| **C. 提炼大师风格配方** | 亮点在于**可迁移的整套画风、布光氛围、材质工艺或 5 色配色公式**（换任何角色/怪物/场景/道具套用都出彩） | 四主体大师风格配方库：`recipe distill --subject character\|monster\|scene\|prop --save`（支持 `--source-image <img_id>` 视觉核验） | 统一存为草稿，须在大师配方库生成至少 1 张验真样图后方可上架工作台 |

### 判定口诀
- 看到**一个好看的具体人/怪/场景** → 走 **A（普通入库）**；如果穿搭/发型/鳞甲特别通用，顺手加走 **B（拆配件）**。
- 看到**一套高级的画风/材质/光影/5 色盘公式**（例如「青瓷金缮暗墨风」「胶片雨夜霓虹」「宣纸古卷工笔」）→ 走 **C（提炼大师配方）**，务必彻底剥离具体人物姓名、特定穿搭款式和第三方 IP 名称。

---

## 三、标准执行工作流（全 CLI 零乱码）

### 第 1 步：写入前先去重检索

```powershell
node server/cli.mjs search "<核心词>" --limit 10 --json
node server/cli.mjs recipes list --q "<风格关键词>" --status all --json
```

如发现库中已存在高度雷同的设定卡或配方，先告知用户是否跳过或改做变体，不要盲目重复灌库。

### 第 2 步：通道 A — 清洗并录入设定卡（支持多图自动上传）

先把清洗后的纯净中文提示词写入临时 UTF-8 文件（如 `./tmp-prompt.txt`），再执行：

```powershell
node server/cli.mjs entry add `
  --title "青瓷金缮女剑修" `
  --category character `
  --theme "古风仙侠" `
  --gender "女" `
  --age-band "青年" `
  --style "半写实国漫" `
  --model "GPT" `
  --model-version "GPT Image 2" `
  --layout "character-collector-bible" `
  --summary "冷白瓷肌与天青云锦劲装，金缮裂隙微光点缀的仙侠女剑修设定" `
  --prompt-file ./tmp-prompt.txt `
  --image ./cover.webp `
  --image ./detail.webp `
  --json
```

> 怪物/异兽条目请补充 `--category monster --body-type "四足走兽|人形妖魔|飞翼龙禽|水族蛇虫|灵体机关" --size-tier "萌宠伴生|普通小怪|精英坐骑|巨型BOSS"`；多图可重复传入多个 `--image`（最多 12 张）。

#### 设定卡文本清洗要点
- **标题规范**：4–14 字简短精准名号（如 `青瓷金缮女剑修`、`熔棘烬王飞龙`），绝不写 `R11·典藏全案设定集`、`【M04·...】` 或 `方案 1`。
- **版面与正文隔离**：如果原提示词摘自外部多视图画册，**只保留纯净主体描述**，删掉互相矛盾的 `2:3竖版画册`、`极细灰金分栏`、`双语注释`、`底部细节格` 等杂质，这样在镜集详情页切换 R01–R12 / M01–M05 / S01–S04 / P01–P04 任意版面时都能干净无损套用。
- **元数据填齐**：尽量填全 `--theme`、`--style`、`--gender`/`--age-band`（角色）或 `--body-type`/`--size-tier`（怪物），否则前端筛选栏筛不到。

### 第 3 步：通道 B — 拆解沉淀到「配件词库」

拿到通道 A 返回的 `data.id`（例如 `ent_xxxxxxxx`）后，直接运行：

```powershell
node server/cli.mjs parts extract `
  --subject character `
  --prompt-file ./tmp-prompt.txt `
  --save `
  --source-entry ent_xxxxxxxx `
  --json
```

- `--subject` 支持 `character`（8 栏）、`monster`（7 栏）、`scene`（6 栏：`architecture/terrain/lighting/composition/materials/palette`）与 `prop`（6 栏：`form/structure/material/craft/wear/palette`）。
- 服务端**强制调用已配置的文本大模型进行纯 AI 拆解**（已取消低质量本地规则回退，未配置 Key 时返回 `AI_KEY_MISSING`），并自动完成两项结构规范化：
  1. **整套穿搭自动合并**：上衣、外袍、下装、腰封、鞋靴自动合一为 1 条完整 `clothing`；
  2. **纯色调自动分流**：不含服装结构的整体主色调与氛围句自动归入 `surface`（面料肌理）。
- 传入 `--source-entry ent_xxxxxxxx` 后，工作台步骤 2 的配件下拉会自动附带该卡缩略图与「来源卡」跳转按钮；若无对应卡片可省略 `--source-entry`。

### 第 4 步：通道 C — 去 IP 提炼「大师风格配方」

对画风、材质、布光、5 色盘出彩的提示词，先预览提炼结果或直接存为草稿：

```powershell
# 先提炼并存为草稿（--subject 支持 character / monster / scene / prop；若接入 GPT/Claude/Gemini 等支持视觉的模型，可传 --source-image img_xxx 启用视觉校色与材质核验）
node server/cli.mjs recipe distill --subject character --prompt-file ./tmp-style.txt --save --json
node server/cli.mjs recipe distill --subject character --prompt-file ./tmp-style.txt --source-image img_xxxxxxxx --save --json

# 若用户明确要求立即生效于工作台（需先具备验真样图）
node server/cli.mjs recipe distill --subject scene --prompt-file ./tmp-scene-style.txt --save --json
```

核对返回结果中的 `data.duplicateWarning`、`data.visionVerified`、`data.suitability` 与 `data.draft`：
- 该能力为**纯 AI 五步蒸馏**（需先配置文本大模型 API Key，不再回退本地规则）；
- 若 `duplicateWarning === true`，提醒用户已有相似配方（见 `data.similarRecipes`）；
- 确认提炼结果已剥离具体人物姓名与第三方 IP，完整包含反差公式、5–7 条美学工艺短语、5 色 HEX 色盘与 60/25/10/5 色盘说明；保存为草稿后须在大师配方库生成至少 1 张验真样图再上架。

---

## 四、批量整理与汇报规范

1. **逐条容错处理**：批量处理多份 TXT / Markdown / 图片文件夹时，逐条执行「清洗 → 去重 → 入库（→ 视情况拆配件 / 提配方）」，单条失败时记录原因并继续处理其余素材，不静默吞错。
2. **临时文件清理**：用完的临时 `--prompt-file` 文件及时删除，保持用户目录整洁。
3. **版权与原创边界**：外部参考仅用于个人学习与原创化改写，不直接搬运第三方受版权保护的 IP 名称或商用原图；大师配方只沉淀抽象画风、材质与色盘公式。
4. **最终汇报清单**：结束后用简短表格向用户汇总：
   - 新增设定卡（标题、分类、`id`、附带图片数）
   - 新增配件数量与归属槽位（跳过重复数）
   - 新增大师配方名称与状态（草稿 / 已上架）
   - 跳过或失败条目及原因。
