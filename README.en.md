# JingJi Prompts · Local prompt studio

[简体中文](README.md) · **English**

JingJi is a local workspace for character sheets, creatures, scenes and props. Use the same hairstyle across scenes, try a different costume or expression, and copy a multiview prompt for your image tool.

[Download for Windows x64](https://github.com/notekit-dev/jingji-prompts/releases/latest/download/jingji-windows-x64.zip) · [Watch the demo (Chinese)](README.md#工作台操作演示) · [Visual examples](README.md#漫剧角色设定)

## Start in English

1. Extract the entire Windows ZIP to a writable folder and double-click **镜集.exe**. Keep `jingji-core.exe` next to it. You can start with six illustrated sample entries (two characters, two creatures, one scene and one prop) immediately, without an account.
2. Click the profile card at the bottom of the left sidebar, then click **语言 (Language)** to switch between **Simplified Chinese** and **English**. On a narrow screen, open the sidebar using ☰ first.
3. Open **Guide & FAQ** for the English walkthrough. Switching the interface language keeps your saved prompt text and entry titles in their original language.

To run from source, install Node.js 22.13 or later. From the repository root run `npm start` and open `http://127.0.0.1:8787`. Keep the terminal open while using the studio.

## Make your first character sheet

1. Open **Prompt Studio** and choose a character layout in **01**. **R01** shows full-body front, side and back views. **R09** combines four face close-ups with collar-down front and side outfit views and a full back view that keeps the hairstyle visible.
2. Choose a style recipe in **02** if desired. Expand **03** to lock the hairstyle, then reroll the other outfit slots. Choose an expression in **04**, such as **E14** for a character holding back tears, or **E00** for a neutral reference.
3. In **05**, select **Free Local Mix** and generate a candidate. Open it in **06 · Candidates & Image Output** and copy the prompt. For creatures, scenes and props, generation and candidates are in **04** and **05**.

![R09 layout showing four face angles, two collar-down outfit views and a full back view of the same character](public/assets/multiview-character-seven.webp)

## Optional AI and local data

Browsing, bookmarking, composing and exporting work offline. In **Site AI Settings**, you can save your own text key for drafting, extracting traits and distilling style recipes. An image key enables rendering. Keys saved in the settings panel are encrypted on your computer. The JingJi website does not collect them. When you use a model, your computer sends the request and its prompt or reference image to the configured provider.

To back up or move your library, close JingJi and copy the entire `data` folder, including `.secret`, the database and the media. On Windows, look next to the executable first. If its directory is read-only, the desktop app uses `%LOCALAPPDATA%\JingJiPrompts\data`. Source installations use the repository's `data` folder by default.

The code is available under the [MIT License](LICENSE). The public download includes sample entries. The separate full artwork pack is under distribution review and has its own [asset terms (Chinese)](docs/素材包使用条款.txt).
