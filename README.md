<div align="center">
  <img src="src/assets/app-icon.png" alt="MDView logo" width="96" height="96" />
  <h1>MDView</h1>
  <p><strong>面向 AI 场景的轻量 Markdown 阅读器。</strong><br />A lightweight Markdown reader for AI workflows.</p>
  <p>打开轻快 · 排版清爽 · 本地读写 · 免费无广告<br />Quick to open · Easy to read · Local files · Free and ad-free</p>
  <p>
    <a href="https://github.com/isunky/MDView/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/isunky/MDView?style=flat-square&color=0f8f83" /></a>
    <a href="LICENSE"><img alt="GPL-3.0 license" src="https://img.shields.io/github/license/isunky/MDView?style=flat-square" /></a>
    <img alt="Windows, macOS, and Edge" src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Edge-334155?style=flat-square" />
  </p>
  <p>
    <a href="#中文">中文</a>
    · <a href="#english">English</a>
    · <a href="#install">下载与安装 / Installation</a>
    · <a href="#ai-build">AI 辅助编译 / Build with AI</a>
  </p>
  <p>
    <a href="https://github.com/isunky/MDView/releases/latest"><img alt="下载 MDView，获取最新版本" src="https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD%20MDView-%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC-087f75?style=for-the-badge&amp;logo=github&amp;logoColor=white&amp;labelColor=164b45" /></a>
    &nbsp;
    <a href="docs/USER_GUIDE.zh-CN.md"><img alt="图文使用手册，立即查阅" src="https://img.shields.io/badge/%E5%9B%BE%E6%96%87%E4%BD%BF%E7%94%A8%E6%89%8B%E5%86%8C-%E7%AB%8B%E5%8D%B3%E6%9F%A5%E9%98%85-087f75?style=for-the-badge&amp;logo=readthedocs&amp;logoColor=white&amp;labelColor=164b45" /></a>
  </p>
  <p><strong>Version / 版本：</strong>3.10.0 · <a href="https://www.sunky.net">Sunky</a></p>
</div>

## 界面预览 / Preview

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/assets/screenshots/main2.png"><img src="docs/assets/screenshots/main2.png" alt="MDView 阅读工作区与目录导航 / Reading workspace and outline" width="100%" /></a>
      <br /><sub>阅读工作区 / Reading workspace</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/assets/screenshots/main.png"><img src="docs/assets/screenshots/main.png" alt="MDView 欢迎页与最近文件 / Welcome screen and recent files" width="100%" /></a>
      <br /><sub>欢迎页与最近文件 / Welcome screen and recent files</sub>
    </td>
  </tr>
</table>

<a id="中文"></a>

## 给 Markdown 一个好读的地方

让 AI 写了一份长方案、拆解了一段复杂源码，或是手头攒了几份技术笔记。打开文件时，你想要的往往不是一个庞大的知识库系统，也不是冷冰冰的纯文本源码，而是一个**排版舒服、打开即读、随时能改**的地方。

**MDView** 是一款为沉浸式阅读与轻量编辑打造的本地 Markdown 工作台。它由 Tauri 2 驱动，**打开轻快，免费、无广告、无需登录**，让你的注意力回到内容本身。

### 为什么选择 MDView？

#### 📖 为 AI 场景的阅读体验而生

AI 生成的方案往往篇幅不短，还夹着表格、流程图和公式。用 MDView 打开 `.md` 文件，不必转换格式，排版清爽的正文、**Mermaid 架构图**与 **LaTeX 数学公式**就能一起读。目录随正文滚动高亮，上次读到哪，下次打开还能接着读。

#### ⚡ 轻快打开，随用随走

不需要把资料导入知识库，手边的 Markdown 文件打开就能看。写代码或做汇报时，可以在桌面版开启**窗口置顶（Always on Top）**，把参考文档放在屏幕一角，随手可查。

#### ✏️ 读到哪改到哪，不打断思路

发现错别字，或想补上一句说明？切到**双栏分屏**，源码和预览并排显示，两边可同步滚动。

- **顺手的编辑细节**：列表和任务项自动续行；普通表格里按 `Tab` 跳到下一格，末格再按就能添一行；选中一段单行文字后粘贴网址，就能生成 Markdown 链接。中文输入法选词时，编辑器不会把回车和 `Tab` 当成编辑操作。
- **看得见的细节**：识别到的十六进制色值旁会显示色块。单击图片或双击 Mermaid 图表可打开独立预览，缩放、拖动看细节；图片可按原格式保存，Mermaid 图表可保存为 PNG。

#### 📤 截一段就能分享，整份也能交付

- **选区长图**：想把报告里的一张表或一段结论发到微信、飞书？选中内容并右键，可以带格式复制、复制纯文本，或导出为**一张 PNG 长图**，不用手动截图拼接。
- **Word 双向转换**：收到同事发来的 `.docx`？桌面版可在本机导入为 Markdown 草稿，不改动原文件。定稿后可导出排版整洁的 Word，保留可编辑正文和已渲染的 Mermaid 图表；也可导出独立 HTML 或打印为 PDF。首次准备 Word 导入组件需要联网。

#### 💾 文档留在本机，修改有备份

阅读和编辑不用把文档上传到云端。桌面版发现文件被其他编辑器修改时会提醒你，未保存的内容也会在本机备份为草稿，方便下次恢复。

<a id="english"></a>

## A Comfortable Place to Read Markdown

An AI tool has written the first draft. Now you need to read it, check the details, and pass it on. Open the `.md` file in **MDView** to see tables, diagrams, and formulas alongside the text, without an account or a trip through Word. Switch to split view to make a few edits, or share just the passage someone needs.

### Key Features

#### Reading

- **Keep your place.** The outline follows the current section, footnotes open in place, and reopening a document brings you back to where you left off.
- **See technical details in context.** Preview Mermaid diagrams, LaTeX formulas, and highlighted code. Recognized hex colors appear with a swatch.
- **Make the page comfortable to read.** Choose a light, dark, or system theme, then adjust size, spacing, width, and zoom. The desktop app also supports system fonts.

#### Editing

- **See changes as you make them.** Switch between reader, source, and split views. The split panes can scroll together, and the divider is adjustable.
- **Spend less time on routine edits.** Continue lists automatically, use `Tab` to move through regular table cells, or add a row from the last cell. On desktop, pin the window above other apps while consulting a reference.

#### Sharing and Conversion

- **Share just the relevant part.** Right-click a selection to copy it with formatting, copy plain text, or export one long PNG.
- **Pass on the whole document.** Export to Word with editable text and rendered Mermaid diagrams as images, save standalone HTML, or print to PDF. The desktop app can import a `.docx` as a Markdown draft without changing the original. Initial converter setup requires internet access.

#### Local Files and Drafts

- **Work on your own device.** No cloud upload is needed to read or edit a document. The desktop app warns about external changes and keeps a local copy of unsaved edits for draft recovery.

<a id="install"></a>

## 下载与安装 / Installation

MSI、ZIP 和 DMG 安装包可从 [GitHub Releases](https://github.com/isunky/MDView/releases/latest) 获取。上文描述主分支功能，安装包以发布说明为准。 / Check the release notes for features available in your build.

| 平台 / Platform | 安装方式 / Installation |
| --- | --- |
| Windows | **[从 Microsoft Store 下载 / Get it from Microsoft Store](https://apps.microsoft.com/detail/9PGXH0KGHRP0)** |
| Windows | **MSI**：可关联 Markdown 文件，支持应用内更新 / File associations and in-app updates |
| Windows 绿色版 / Portable | **ZIP**：解压后运行 / Extract and run |
| macOS | **[推荐在本机编译 / Build locally](#macos-build)**：发布包未经 Apple 公证，可能被系统拦截 / Published DMG is not Apple-notarized |
| Microsoft Edge | **Extension ZIP**：解压后加载 / Extract and load unpacked |

**Windows：**需要预先安装 [WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)，安装包不附带。 / WebView2 Runtime is required and not bundled.

<details>
<summary>兼容性与更新 / Compatibility and updates</summary>

- Windows MSI 安装界面为英文；应用语言可在「应用」菜单切换。安装版可在此检查并安装更新，绿色版需下载新版 ZIP。 / Change the app language or check for updates in the App menu. Portable updates are delivered as a new ZIP.
- Mermaid 需要支持 ES2024 的浏览器内核（Safari 17.4 或更新版本）。Word 导出会保留未能渲染的图表源码。 / Mermaid requires an ES2024-capable engine. Word export retains the source of diagrams that cannot render.

</details>

<details>
<summary>Edge 扩展与 Windows 部署 / Edge and Windows deployment</summary>

**Edge：**在 `edge://extensions` 开启开发人员模式，选择“加载解压缩的扩展”，选中解压后含 `manifest.json` 的文件夹。

**Edge:** enable Developer mode at `edge://extensions`, choose **Load unpacked**, and select the extracted folder containing `manifest.json`.

**Windows：**MSI 默认关联 `.md` 和 `.markdown`，安装时可取消。静默安装时可通过以下参数禁用关联，请替换为实际 MSI 文件名。

**Windows:** Markdown associations are enabled by default and can be deselected. To disable them during unattended installation, replace the example filename below with your MSI:

```powershell
msiexec /i MDView_x64.msi ASSOCIATE_MARKDOWN_FILES=0 /qn
```

签名状态以对应的 [GitHub 发布说明](https://github.com/isunky/MDView/releases)为准。 / See the corresponding [GitHub release notes](https://github.com/isunky/MDView/releases) for signing status.

</details>

<a id="macos-build"></a>
<a id="ai-build"></a>

## 用 AI 帮你编译 / Build with AI

1. 下载并解压[正式版源码](https://github.com/isunky/MDView/releases/latest)（**Source code (zip)**）或[主分支源码](https://github.com/isunky/MDView/archive/refs/heads/main.zip)。
2. 在目标系统上，用能操作终端的 AI 编程工具打开项目目录。
3. 发送下面的提示词。首次安装依赖需要联网。

**直接使用这段提示词**

```text
请根据本项目的构建说明，在本机编译 MDView。先检查并协助安装缺失的依赖。
macOS 生成适合本机架构的 DMG；Windows 使用一键打包脚本生成 MSI、绿色版 ZIP 和校验文件，并检查 WebView2。
保留现有改动和系统安全设置，沿用本地签名配置，不上传或发布产物。
成功后给出安装包的完整路径和安装方法；失败则指出具体原因。
```

<details>
<summary>English instructions and build prompt</summary>

Extract the release or main-branch source linked above. Open it in an AI coding tool with terminal access on the target OS. Initial setup requires an internet connection.

```text
Build MDView locally using the project instructions. Check for and help install missing prerequisites first.
On macOS, build a DMG for this Mac. On Windows, use the packaging script for the MSI, portable ZIP, and checksums, and check WebView2.
Keep my existing changes, local signing settings, and system security protections. Do not publish artifacts.
Report the package paths and installation steps, or the specific blocker if the build fails.
```

</details>

<details>
<summary>Mac 环境、手动命令与签名 / Mac prerequisites, commands, and signing</summary>

准备 [Node.js 26](https://nodejs.org/en/download)、[Rust/Cargo 1.90 或更新的 stable 版本](https://rustup.rs/) 和 Xcode Command Line Tools；详见 [Tauri 环境要求](https://v2.tauri.app/start/prerequisites/)。

Install Node.js 26, Rust/Cargo 1.90 or newer (stable recommended), and Xcode Command Line Tools. See the Tauri prerequisites linked above.

```bash
# 仅在缺少 Apple 编译工具时执行 / Only if Apple's build tools are missing
xcode-select --install

# 在解压后的源码目录执行 / Run from the extracted source directory
npm ci
npm run desktop:build -- --bundles dmg
```

默认构建当前 Mac 架构的版本。签名机制参见 [Tauri macOS 签名说明](https://v2.tauri.app/distribute/sign/macos/)。

The default build targets your Mac's architecture. See the Tauri macOS signing guide above for signing details.

默认产物位于 `src-tauri/target/release/bundle/dmg/`，打开 DMG 后将 MDView 拖入“应用程序”。本地构建使用 ad-hoc 签名，不等于 Apple 公证，也不保证消除所有安全提示。

Find the DMG in `src-tauri/target/release/bundle/dmg/`, open it, and drag MDView into Applications. Local builds use ad-hoc signing, are not Apple-notarized, and may still show security prompts.

</details>

## 使用参考 / Reference

快捷键、Word 导入和图文操作见[使用手册](docs/USER_GUIDE.zh-CN.md)。 / See the [Chinese user guide](docs/USER_GUIDE.zh-CN.md) for shortcuts, Word import, and examples.

<details>
<summary>开发与打包 / Development and packaging</summary>

技术栈 / Stack：Tauri 2 · React 19 · TypeScript · Vite。

准备 Node.js 26、Rust/Cargo 1.90 或更新版本和[对应平台构建工具](https://v2.tauri.app/start/prerequisites/)，在源码目录运行： / Install Node.js 26, Rust/Cargo 1.90 or newer, and platform build tools, then run from the source directory:

```bash
npm ci
npm run desktop:dev
```

| 目标 / Target | 命令 / Command |
| --- | --- |
| Windows MSI | `npm run desktop:build -- --bundles msi` |
| Windows MSI + Portable ZIP + SHA-256 | `npm run package:windows` |
| Microsoft Store MSIX | [`docs/WINDOWS-MSIX.md`](docs/WINDOWS-MSIX.md) |
| macOS DMG | `npm run desktop:build -- --bundles dmg` |
| Edge ZIP | `npm run edge:package` |

验证命令 / Verification：`npm test` · `npm run lint` · `npm run build` · `npm run test:e2e`。

版本管理 / Versioning：`npm run version:sync -- <major.minor.patch>`，然后 / then `npm run version:check`。

维护者资料 / Maintainer docs: [`ROADMAP.md`](ROADMAP.md) · [`工程目录说明 / Project structure`](docs/PROJECT_STRUCTURE.md)。

</details>

<details>
<summary>CI、发布与签名 / CI, releases, and signing</summary>

普通推送与 PR 执行质量检查；手动运行 CI 额外生成桌面安装包。推送 `v*` Tag 或运行 Release 工作流可发布 GitHub Release。

Pushes and PRs run quality checks; manual CI runs also build desktop installers. A `v*` tag or the Release workflow publishes a GitHub Release.

| 集成 / Integration | 配置 / Configuration |
| --- | --- |
| Tauri updater | Secrets: `TAURI_SIGNING_PRIVATE_KEY`、`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` |
| Edge Add-ons | Secret: `EDGE_ADDONS_API_KEY`；Variables: `EDGE_ADDONS_CLIENT_ID`、`EDGE_ADDONS_PRODUCT_ID` |

Windows 发布包不做 Authenticode 签名；MSI 应用内更新仍通过独立的 Tauri 签名验证。Edge 首次发布需在 Microsoft Partner Center 创建产品。macOS Developer ID 签名与公证尚未配置。

Windows release packages are not Authenticode-signed. MSI in-app updates still use separate Tauri signature verification. Create the initial Edge product in Microsoft Partner Center. macOS Developer ID signing and notarization are not yet configured.

</details>

## 项目信息 / Project

| 项目 / Item | 内容 / Value |
| --- | --- |
| 当前版本 | 3.10.0 |
| Version | 3.10.0 |
| 作者 / Author | [Sunky](https://www.sunky.net) |
| 许可证 / License | [GPL-3.0](LICENSE) |

第三方依赖保留原许可证。 / Third-party dependencies retain their original licenses.
