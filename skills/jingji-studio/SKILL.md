---
name: jingji-studio
description: 通过本机命令行 `jingji` 调用运行中的「镜集」进行日常创作与出图：检索私有设定库、无损切换四主体 25 套多视图版面（角色 12 + 怪物 5 + 场景 4 + 道具 4）、下载高清参考图、套用大师风格配方拼词或 AI 润色、调用本机 API Key 批量生图落盘并一键上架。全部支持 `--json` 输出，适用于 Claude Code、Cursor、Codex、OpenClaw 与 Antigravity。
---

# 镜集创作与生图技能（JingJi Studio Skill）

本 Skill 用于日常 **查私库 → 换多视图版面 → 套大师配方拼词 / AI 润色 → 调本机 Key 批量生图落盘 → 精选上架** 全流程自动化。

> 如果用户是要**整理外部图文文件夹、批量学习提示词、拆解配件词库或去 IP 提炼大师配方**，请改用同目录的 **`jingji-curator`** 技能。

> **安全边界**：
> - 仅连接本机回环地址（`127.0.0.1` / `localhost`），绝不访问公网或篡改远端数据；
> - `status` 只返回脱敏后的 API Key 状态与余额，绝不输出明文密钥；
> - 本 Skill 不执行批量删库操作。

---

## 一、命令入口与防乱码规范

项目目录下运行 `node server/cli.mjs` 或 `npm run cli --`（自动发现正在运行的本机回环端口）。

下文统一示例为 `node server/cli.mjs`。

> **Windows 中文提示词防乱码铁律**：传递包含中文、换行或引号的长提示词/目标时，**一律先写入 UTF-8 临时文件，再通过 `--prompt-file <路径>` 或 `--goal-file <路径>` 传入**，并始终加上 `--json` 获取结构化结果。

---

## 二、标准执行流程

### 第 1 步：体检服务状态

执行任何操作前先调用：

```powershell
node server/cli.mjs status --json
```

核对结果：
- `ok: true`：可正常执行；
- `SERVER_UNREACHABLE`：提示用户先运行 `npm start`（或双击 `一键启动.bat`）启动本地服务；
- 生图前核对 `data.ai.yirConfigured === true`；使用 `--ai` 起草或 `polish` 前核对 `data.ai.llmConfigured === true`。

### 第 2 步：检索私库、查看版面与大师配方

```powershell
# 1. 按关键词 / 分类 / 题材 / 画风检索私库（默认精简字段，省上下文）
node server/cli.mjs search "剑修" --category character --theme 古风仙侠 --limit 10 --json

# 2. 读取完整提示词，支持一键无损切换为任意多视图版面、切换人物情绪或导出原图
node server/cli.mjs show ent_xxxxxxxx --layout character-seven --emotion 羞涩脸红 --download-image ./ref.webp --json

# 3. 查看全部 25 套四主体版面 ID 与 36 种人物表情情绪 ID
node server/cli.mjs layouts --json
node server/cli.mjs layouts --subject scene --json
node server/cli.mjs emotions --json

# 4. 查看已上架的大师风格配方与动态配件词库（--subject 支持 character|monster|scene|prop，可按 --style / --theme 精确筛选）
node server/cli.mjs recipes list --subject character --style 真人写实 --status published --json
node server/cli.mjs recipes list --subject scene --status published --json
node server/cli.mjs parts list --subject prop --slot material --json
```

### 第 3 步：套大师配方拼词或 AI 润色

```powershell
# 免费离线拼装：套用大师配方 + 指定版面 + 可选人物情绪（支持具体情绪或 rotate 批量轮换）+ 8/7/6/6 栏随机混搭
node server/cli.mjs compose --subject character --layout character-collector-bible --recipe 青瓷 --theme 古风仙侠 --gender 女 --emotion rotate --goal-file ./goal.txt --count 4 --json
node server/cli.mjs compose --subject scene --layout scene-four-angles --theme 古风仙侠 --count 2 --json
node server/cli.mjs compose --subject prop --layout prop-breakdown --theme 古风仙侠 --count 2 --json

# AI 深度起草（需已配置文本大模型 Key；支持跨画风套用大师配方自动转译并做写实材质合规核查）
node server/cli.mjs compose --subject character --layout character-sheet --theme 现代都市 --style 真人写实 --recipe 青瓷 --goal-file ./goal.txt --count 2 --ai --json

# AI 定向润色已有提示词
node server/cli.mjs polish --prompt-file ./draft.txt --goal-file ./polish-goal.txt --json
```

### 第 4 步：批量生图、落盘并可选一键上架私库

```powershell
# 同步等待生图完成、下载高清成品图到指定目录，并直接上架到本地设定库
node server/cli.mjs generate --prompt-file ./prompt.txt --title "青瓷女剑修" --model gpt-2 --aspect 2:3 --res 1K --out ./outputs/hero.webp --publish --category character --theme 古风仙侠 --style 半写实国漫 --json

# 异步提交与任务管理
node server/cli.mjs generate --prompt-file ./prompt.txt --model gpt-2 --aspect 16:9 --res 1K --json
node server/cli.mjs task list --filter image --limit 10 --json
node server/cli.mjs task status tsk_xxxxxxxx --wait --out ./outputs/ --json
node server/cli.mjs task cancel tsk_xxxxxxxx --json
```

---

## 三、退出码约定

- `0`：执行成功（`--json` 输出 `{"ok":true,"data":...}`）
- `1`：运行异常或上游生图/大模型调用失败（`{"ok":false,"code":"...","message":"..."}`）
- `2`：参数缺失、非回环拦截（`LOOPBACK_ONLY`）或服务未启动（`SERVER_UNREACHABLE`）
