# 拾笺 · 本地离线便签

> 把灵感轻轻收好。

**拾笺**是一款为 Android 打造的轻量便签应用：支持自定义分组与标签、全文搜索、排序筛选、富文本与图片编辑、局部字号、查找替换、回收站与自动快照、ZIP 备份合并 / 覆盖导入、六种格式的分享面板与节选分享、深色模式，以及 **4 位 PIN / 复杂密码 / 指纹面容** 多种应用锁方式。应用完全离线运行，所有便签只保存在这台设备上。

<p align="center">
  <img src="docs/app-icon-1024.png" width="132" alt="拾笺应用图标">
</p>

## 立即安装

| 项目 | 信息 |
| --- | --- |
| 安装包 | [GitHub Releases](https://github.com/936895302/shijian-notes/releases)（约 259 KB，APK 不随源码提交） |
| 应用名称 | 拾笺 |
| 包名 / 版本 | `com.shijian.notes` / `3.2.2`（versionCode 9） |
| 系统要求 | Android 8.0 及以上（minSdk 26，targetSdk 34） |
| 签名方案 | APK Signature Scheme v2 + v3（项目自签名） |
| SHA-256 | `bd821ce655d5f2ffd1727deb6ee1ffa610f205524293bc69c20982e6f738f1c5` |

安装方法：把 APK 发送到 Android 手机，点击文件并按提示允许「安装未知来源应用」；或连接手机后执行：

```bash
adb install -r Shijian-Notes-v3.2.2.apk
```

> 从旧版本升级时使用同一个签名密钥，版本号已提升，可直接覆盖安装，原有便签与图片会自动保留。后续升级请保留 `signing/shijian-release.keystore`（默认口令 `shijian2026`，别名 `shijian`）。

## 界面预览

| 首页与标签 | 搜索 | 深色模式 |
| :---: | :---: | :---: |
| <img src="docs/screenshots/home.png" width="245" alt="首页"> | <img src="docs/screenshots/search.png" width="245" alt="搜索"> | <img src="docs/screenshots/dark-home.png" width="245" alt="深色模式"> |
| **图片与富文本** | **标签编辑** | **查找与替换** |
| <img src="docs/screenshots/image-editor.png" width="245" alt="图片与富文本"> | <img src="docs/screenshots/tag-editor.png" width="245" alt="标签编辑"> | <img src="docs/screenshots/find-replace.png" width="245" alt="查找与替换"> |
| **排序与筛选** | **设置中心** | **快照恢复** |
| <img src="docs/screenshots/list-options.png" width="245" alt="排序与筛选"> | <img src="docs/screenshots/settings.png" width="245" alt="设置"> | <img src="docs/screenshots/snapshots.png" width="245" alt="快照恢复"> |
| **复杂密码锁屏** | **PIN 锁屏** | **导入方式** |
| <img src="docs/screenshots/lock-password.png" width="245" alt="复杂密码锁屏"> | <img src="docs/screenshots/lock-pin.png" width="245" alt="PIN 锁屏"> | <img src="docs/screenshots/import-mode.png" width="245" alt="导入方式"> |
| **分享面板** | **防截屏与安全设置** | **数据与回收站设置** |
| <img src="docs/screenshots/share-sheet.png" width="245" alt="分享面板"> | <img src="docs/screenshots/settings-security.png" width="245" alt="安全设置"> | <img src="docs/screenshots/settings-data.png" width="245" alt="数据设置"> |

更多截图见 [`docs/screenshots/`](docs/screenshots/)（含局部字号、样式浮层、密码表单等）。

## 3.0 更新概览

这次围绕六个方向做了一轮系统优化，并保留 **PIN / 复杂密码可选** 的应用锁设计。

### 1. 数据安全与可恢复性

- **每日自动快照**：每天首次打开时自动保留一份数据快照，原生端保留最近 7 份；在「设置 → 数据 → 恢复快照」中可随时查看时间并恢复。
- **导入 / 恢复前自动快照**：合并导入、覆盖导入、恢复历史快照之前，都会先为当前数据保存一份「导入前自动」快照（最多 5 份），误操作可撤回。
- **回收站自动清理**：「设置 → 数据 → 回收站自动清理」支持 7 天 / 30 天 / 90 天 / 永不；默认 30 天。启动时自动清理过期条目，不会影响未过期便签。
- **导入支持三种决策**：选择备份文件后，会先看到备份内容统计，再选择 **合并导入**（保留当前数据，只新增备份里没有的便签与分组，按 ID 去重，同名分组自动合并）、**覆盖导入**（二次确认后完全替换，应用锁与本地偏好保留）或取消返回设置。
- 快照保存在应用私有目录 `snapshots/`，不会被打包进备份，也不会上传到任何地方。

### 2. 图片与大数据性能

- **图片外置存储**：新插入的图片由原生层解码、纠正 EXIF 方向、缩放到最长边 1280px、压缩成 WebP 后，保存到应用私有目录 `images/`；便签 HTML 中只保存类似 `https://shijian.local/images/img_xxx.webp` 的引用。
- **内部图片服务**：WebView 通过 `shouldInterceptRequest` 从私有目录读取并返回图片，仍然不申请网络权限；图片带长期缓存头，加载更快。
- **主数据文件更轻**：图片不再以 Base64 塞进 `notes_data.json`，自动保存、启动加载和快照都只处理轻量的文字 JSON。旧版本留下的内嵌 Base64 图片仍然兼容。
- **ZIP 备份**：Android 原生导出备份改为 `.zip`，内含 `backup.json` 和 `images/` 下实际被引用的图片文件；导入时自动识别 ZIP，校验并解包图片后再交给页面处理。浏览器预览环境仍退回单文件 JSON。
- **图片展示宽度**：轻点正文图片，可在弹出菜单里选择「小图 / 中图 / 通栏」，也可以删除图片；图片宽度样式会随便签保存。
- 为避免破坏旧快照与回收站引用，删除便签或图片时不会立即删除 `images/` 下的原文件，可能留下少量孤立图片；需要彻底清理时可清除应用数据。

### 3. 应用锁与隐私

- **PIN 与复杂密码可选**：开启应用锁或修改密码时，可在「4 位 PIN」和「复杂密码」之间选择。
  - PIN：固定 4 位数字。
  - 复杂密码：6–32 位，必须同时包含字母和数字，可含常见符号，不能包含空格。
- 两种密码都只保存「随机盐 + SHA-256 摘要」，不保存明文；旧版仅 PIN 的用户自动按 PIN 类型迁移。
- 锁屏会根据类型自动切换：PIN 使用圆点 + 数字键盘；复杂密码使用密码输入框（支持显示 / 隐藏、回车解锁），同时保留指纹 / 面容按钮。
- 密码模式下仍支持 Android 9+ 的系统 `BiometricPrompt` 指纹 / 面容解锁。
- **失败冷却**：连续输错 5 次后锁定输入 30 秒并显示倒计时；失败次数与冷却截止时间会本地持久化，重启应用也无法绕过。
- **防截屏与最近任务隐藏**：设置中提供「防截屏与最近任务隐藏」开关（默认开启），通过 `FLAG_SECURE` 禁止截屏并隐藏最近任务缩略图。
- 应用锁仍用于防止他人随手翻看，**不会加密便签文件与 ZIP 备份**；忘记密码只能清除应用数据。Android 8.x 仅支持密码解锁。

### 4. 编辑体验

- **局部字号**：在正文中选中一段文字后点「字号」，字号条标题会变成「所选字号」，调整只作用于选中的文字（相对整条便签字号缩放：小 0.86× / 标准 1× / 大 1.16× / 特大 1.34×）；不选文字时调整整条便签的正文字号。局部字号同样会随全局字号变化。
- **字号条不遮挡正文**：字号选择仍然是底部工具栏内的同高度选项条，可连续切换并实时查看效果。
- **三级标题与对齐**：样式浮层新增 H3，以及左对齐 / 居中 / 右对齐 / 两端对齐按钮；清除格式会同时还原对齐与局部字号。
- **查找与替换**：便签「更多操作 → 查找与替换」打开段内查找条（位于正文区域上方，不覆盖文字）。支持匹配计数、上一个 / 下一个、单次替换、全部替换，大小写不敏感；支持记忆当前查询与回车操作。
- **删除后即时撤销**：删除便签不再弹出确认框，直接移入回收站并在底部出现「撤销」按钮，几秒内可一键恢复。
- 原有加粗、斜体、下划线、删除线、文字颜色、高亮、列表、待办清单、引用、分割线、粘贴纯文本、自动保存、置顶、移动分组、复制、分享、Markdown 导出全部保留。

### 5. 整理与检索

- **标签**：每条便签最多 8 个标签，每个标签不超过 16 个字。编辑页标题上方可增删标签，卡片会显示前两个标签，完整标签参与搜索（输入标签名或 `#标签` 均可命中）并高亮。
- **排序**：首页列表标题右侧新增排序与筛选按钮，支持「最近更新 / 最近创建 / 按标题」；置顶便签始终优先。
- **筛选**：支持「全部便签 / 仅置顶 / 含图片 / 含待办」；筛选为空时有专门空状态，可一键清除筛选。
- 排序与筛选会同时作用于首页和搜索结果，并在设置中持久化；导入备份不会覆盖本机排序与筛选偏好。
- 原有分组管理、按分组计数、分组名称搜索全部保留。

### 6. 系统集成与打磨

- **桌面快捷方式**：长按应用图标可出现「新建便签」快捷方式，直接进入编辑页并聚焦标题。
- **接收分享文本**：从其他应用分享纯文本到拾笺时，会自动新建便签（首行较短时作为标题，其余作为正文）；应用在后台、甚至处于锁屏状态时会先排队，解锁后再执行。
- **单条便签导出 Markdown**：「更多操作 → 导出为 Markdown」通过系统文件选择器保存 `.md` 文件，支持标题、粗体、斜体、删除线、列表、待办、引用、分割线和标签；图片输出为应用内文件名引用。
- **深色启动页**：新增 `values-night` 颜色资源，系统处于深色模式时启动窗口与启动页也使用深色，减少闪白。
- 原有深色 / 浅色 / 跟随系统主题、状态栏导航栏同步、四档全局字号、空白便签清理、返回键分层处理均保留。

## 分享功能增强（3.1 / 3.2）

- **分享前选择面板**：编辑页「更多操作 → 分享便签」或首页卡片右下角分享按钮都会先打开分享面板，显示内容预览、字数、图片数量、格式选择与「包含标题 / 包含标签」开关。
- **六种分享格式**：
  - **纯文本**：标题 + 正文 + 可选标签，兼容所有文本分享目标。
  - **富文本**：`ACTION_SEND` 同时提供带样式的 `Spanned`、`EXTRA_HTML_TEXT` 和 `ClipData.newHtmlText`，保留标题、粗体、斜体、删除线、颜色、列表、待办勾选符号与引用样式；图片以「［图片］」占位；可一键复制富文本。
  - **Markdown 文件**：生成 `.md` 文件，可通过系统分享面板发送或复制 Markdown 文本。
  - **HTML 文件**：生成带完整排版样式、内嵌全部引用图片（Base64 data URL）的独立 `.html` 网页文件，可在浏览器直接打开或发给他人离线查看；通过只读 `ShareFileProvider` 临时授权分享。
  - **PDF 文件（100% 所见即所得）**：原生不再使用 `Html.fromHtml` 近似重绘，而是创建一个隐藏的导出 WebView，加载复用 App 真实编辑页 DOM 与 `styles.css` 的页面（同一主题变量、字号、衬线标题、暖纸 / 深色底色与光晕、可选标签、待办方框、圆角图片、引用卡片、局部字号等全部由 App 自己的 CSS 渲染；分组信息不会出现在分享内容中），再通过 `WebView.enableSlowWholeDocumentDraw()` + `webView.draw(canvas)` 按当前设备宽度绘制到 `PdfDocument`。PDF 页面宽度与 App 视口一致、高度随内容自适应（超长时按 8000 CSS px 分页），打开后与 App 内编辑页看到的排版、颜色和样式一致（不包含顶部工具栏等应用界面控件）。
  - **长图（100% 所见即所得）**：先生成与 PDF 完全相同的 WebView 渲染 PDF（单页长页面，超长时按 8000 CSS px 分页），再用 `PdfRenderer` 按 900px 输出宽度（平板页面按比例提升到最高 1600px）栅格化为高质量 JPEG；内容像素超过单张上限时自动拆分为多张图片并通过 `ACTION_SEND_MULTIPLE` 分享，因此长图、PDF 与 App 内编辑页共用同一套渲染结果。
- **仅分享选中文字**：编辑页选中一段文字后打开「更多操作」，会出现「分享所选文字（N 字）」入口。分享面板只预览并处理选中的片段，不包含整条便签标题，隐藏标题 / 标签开关；同样支持纯文本、富文本、Markdown、HTML、PDF、长图全部格式，导出文件名自动附带 `-节选`。
- **分享内容不包含分组信息**：所有六种分享格式（纯文本、富文本、Markdown、HTML、PDF、长图）都只包含标题、正文与按开关选择的标签；分组名称和分组胶囊仅用于本机整理，不会出现在预览或导出文件中。
- **复制方式随格式变化**：纯文本 / 富文本 / Markdown 提供「复制」按钮；纯文本、富文本系统分享附带 `ClipData` 预览、标题与主题；HTML / PDF / 长图只提供「生成并分享」。
- **长文本与图片提示**：正文超过约 6000 字的纯文本 / 富文本分享会提示可能被截断，并推荐 Markdown / PDF / 长图；图片占位提示与各文件格式说明会随所选格式显示。
- **首页卡片分享入口**：每张便签卡片新增分享按钮，不进入编辑页即可分享。
- **分享进来支持图片**：支持从其他应用分享单张或多张图片（`ACTION_SEND` / `ACTION_SEND_MULTIPLE`，上限 10 张），复用原生图片压缩流程保存为便签；锁屏状态下排队，解锁后自动创建。文本分享能力保留。
- 浏览器预览环境退回 `navigator.share` / 下载 / 剪贴板写入；PDF 与长图在浏览器中会提示仅在 Android 应用内生成，便于自动化测试。
- 导出页面的 HTML/CSS 复用效果可直接预览：[分享渲染预览](docs/screenshots/share-wysiwyg-preview.png)（与 App 编辑页使用同一份样式表）。
- 如果隐藏 WebView 导出管线在某些设备上加载超时或绘制失败，会自动退回之前的原生兼容渲染模式并提示，保证仍能生成可分享文件。

## 数据与隐私

- **不申请网络权限**，也没有统计、广告或第三方 SDK；图片通过 WebView 内部拦截从私有目录读取，不经过网络。
- **不申请存储权限**：备份 ZIP 的导出 / 导入、图片选择、Markdown 导出全部通过系统文件选择器（SAF）完成。
- 仅声明指纹 / 面容识别普通权限（`USE_BIOMETRIC`，以及 Android 9 及以下的 `USE_FINGERPRINT`），且只在开启指纹解锁时使用。
- 便签、图片、快照都保存在应用私有目录：
  - `notes_data.json` / `notes_data.backup.json`：主数据与上一版数据。
  - `images/`：WebP 图片文件。
  - `snapshots/`：每日自动快照与导入前快照。
- 数据写入先写临时文件并 `fsync`，再原子替换主文件；备份文件可自动回退；失败时界面会提示「保存失败」并写入浏览器备用存储，下次启动按 `savedAt` 选择较新的一份。
- 关闭了系统备份（`allowBackup=false`），卸载应用会清除全部便签、图片与快照。
- **ZIP 备份与 Markdown 导出都是明文文件**（包含正文与图片），请妥善保管；应用锁不加密这些文件。
- 通过系统分享 Markdown / HTML / PDF / 长图文件时，会写入应用缓存目录 `cache/share/` 并通过只读 `ShareFileProvider` 临时授权给目标应用；每次再次生成分享文件前会清理旧的缓存文件。PDF 与长图在内存中生成，不上传任何数据。
- 防截屏默认开启，可在设置中关闭；关闭后系统允许截屏且最近任务会显示便签画面。

## 技术结构

应用采用「单 Activity + 本地 WebView 界面」的轻量架构：界面资源全部打包在 `assets/www` 中，通过最小化的 JavaScript 桥接调用原生能力；没有 AndroidX、Gradle 插件或第三方运行时依赖。

```text
shijian-notes/
├── AndroidManifest.xml              # 权限、分享接收、快捷方式、minSdk 26 / targetSdk 34
├── src/com/shijian/notes/
│   ├── MainActivity.java            # WebView 容器、图片服务、ZIP 读写、快照、分享桥接、WebView 所见即所得导出、BiometricPrompt
│   └── ShareFileProvider.java       # 只读 ContentProvider：向分享目标临时授权 cache/share 下的文件
├── assets/www/
│   ├── index.html                   # 首页 / 编辑页 / 查找条 / 设置 / 标签 / 锁屏 / 锁屏密码输入
│   ├── styles.css                   # 浅色/深色变量、字号条、标签、排序筛选、查找替换、复杂密码锁屏
│   └── app.js                       # 数据迁移、标签、排序筛选、局部字号、查找替换、快照、导入模式、六种分享格式与节选分享、应用锁
├── res/
│   ├── values*/                     # 主题与颜色（含 values-night 深色启动背景）
│   ├── xml/shortcuts.xml            # 静态“新建便签”快捷方式
│   ├── mipmap-*/                    # 应用图标
│   └── mipmap-anydpi-v26/           # 自适应图标
├── scripts/
│   ├── build_apk.sh                 # aapt2 → javac → D8 → zipalign → apksigner
│   └── make_icons.py                # 生成应用图标
├── signing/shijian-release.keystore # 签名密钥（本地保留，不提交）
├── tests/
│   ├── e2e.mjs                      # 旧版核心功能回归
│   ├── v3-e2e.mjs                   # 3.0 新功能浏览器端到端测试
│   ├── v3-native.mjs                # 3.0 原生桥接模拟测试
│   ├── share-e2e.mjs                # 3.1 分享面板浏览器测试
│   ├── share-native.mjs             # 3.1 原生分享桥接模拟测试
│   └── fixtures/sample.png          # 测试图片
├── docs/                            # 应用图标与界面截图
└── dist/Shijian-Notes-v3.2.2.apk    # 本地构建产物，不提交源码仓库
```

### 数据格式

`notes_data.json` 主要结构（version 3）：

```json
{
  "version": 3,
  "folders": [{ "id": "inbox", "name": "随手记", "color": "coral", "createdAt": 0 }],
  "notes": [{
    "id": "n_x", "title": "", "html": "<p>…<img src=\"https://shijian.local/images/img_x.webp\"></p>",
    "plain": "", "folderId": "inbox", "pinned": false, "tags": ["灵感"],
    "createdAt": 0, "updatedAt": 0
  }],
  "trash": [{ "id": "n_y", "title": "", "html": "", "plain": "", "folderId": "inbox", "pinned": false, "tags": [], "createdAt": 0, "updatedAt": 0, "deletedAt": 0 }],
  "settings": {
    "theme": "system", "fontSize": "medium",
    "lockEnabled": true, "lockType": "pin", "pinHash": "…", "pinSalt": "…", "biometricEnabled": false,
    "screenSecurity": true, "trashRetentionDays": 30, "sortBy": "updated", "filterMode": "all"
  },
  "savedAt": 0
}
```

旧版（version 1 / 2）数据会自动迁移：补齐 `tags`、`trash`、`settings` 新字段；旧的仅 PIN 应用锁自动标记为 `lockType: "pin"`，旧的内嵌 Base64 图片保持原样可用。

ZIP 备份结构：

```text
backup.json            # 与导出的备份封装格式一致
images/img_xxx.webp    # 正文与回收站中引用到的图片（最多 500 张，单张与总量均有限制）
```

### 桥接接口

`MainActivity.NativeBridge` 向网页层暴露以下能力：

| 方法 | 说明 |
| --- | --- |
| `loadData()` / `saveData(json)` | 读取并校验主数据（损坏回退备份）、首次加载时维护每日快照；校验后原子落盘 |
| `createSnapshot(json, kind)` / `listSnapshots()` / `readSnapshot(name)` | 创建 / 列出 / 读取本地快照（`auto` / `preimport`），自动按类型裁剪数量 |
| `copyText(text)` / `copyRichText(plain, html)` | 写入纯文本 / 富文本（HTML）剪贴板 |
| `shareText(title, text)` | 纯文本系统分享，附带 `ClipData` 预览与标题 / 主题 |
| `shareRichText(title, plain, html)` | 富文本系统分享：`Spanned` + `EXTRA_HTML_TEXT` + `ClipData.newHtmlText` |
| `shareTextFile(text, name, mime, title)` | 将缓存文件通过 `ShareFileProvider` 以 `content://` URI 分享（Markdown 文件） |
| `shareHtmlFile(html, name, title)` | 把 HTML 中的内部图片替换为 Base64 内嵌数据，写入缓存并分享 `.html` 文件 |
| `shareNotePdf(html, title, name)` | 将导出 HTML 写入缓存并用隐藏 WebView 加载，通过 `enableSlowWholeDocumentDraw` + `webView.draw` 生成与 App 同宽的自适应长页面 PDF 后分享 |
| `shareNoteImage(html, title)` | 使用同一 WebView 渲染结果生成 PDF，再用 `PdfRenderer` 栅格化为 JPEG；超出单张上限时拆分并通过 `ACTION_SEND_MULTIPLE` 分享 |
| `setSystemBarStyle(dark)` | 切换状态栏、导航栏颜色与图标深浅，并记住主题 |
| `setScreenSecurity(enabled)` | 动态添加 / 清除 `FLAG_SECURE` |
| `exportBackup(json, name, imageNamesJson)` / `importBackup()` / `consumeImport()` | 导出 ZIP（数据 + 图片）/ 选择 ZIP 或 JSON 并解包 / 读取备份 JSON |
| `exportTextFile(text, name, mime)` | 通用文本文件导出（Markdown） |
| `pickImage()` / `consumePickedImage()` | 选择图片 → 原生解码、EXIF 旋转、缩放、WebP 压缩并存入 `images/` → 返回内部 URL |
| `getBiometricStatus()` / `authenticateBiometric()` | 查询生物识别可用状态 / 调起系统 `BiometricPrompt`，结果通过 `__onBiometricResult` 回调 |

网页侧对所有桥接方法都做了存在性判断与异常保护；在普通浏览器中打开 `assets/www/index.html` 时，会自动退回 `localStorage` 快照 / 存储、浏览器下载、文件输入框和 Base64 图片，方便开发与测试。Android 生命周期回调 `__onAppHidden` / `__onAppShown` 用于退到后台后重新锁定；系统文件选择器与分享面板不会触发误锁。快捷方式与分享内容通过 `__openNewNote` / `__receiveSharedText` / `__receiveSharedImages` 进入页面，锁屏时会排队到解锁后执行。

## 重新构建

### 依赖

- JDK 17 或更高版本（已用 OpenJDK 21 验证）
- `aapt2`、`zipalign`、`apksigner`（Android SDK build-tools 34+ 即可）
- `zip`、`unzip`、`curl`、Python 3（仅重新生成图标时需要 Pillow）

Ubuntu / Debian：

```bash
sudo apt-get update
sudo apt-get install -y openjdk-21-jdk-headless aapt android-sdk-build-tools \
    zipalign apksigner zip unzip curl
```

### 一键构建

```bash
chmod +x scripts/build_apk.sh
./scripts/build_apk.sh
```

脚本自动完成：资源编译 → 清单链接 → Java 编译 → D8 生成 `classes.dex` → 打包 → 4 字节对齐 → v2/v3 签名与校验。首次运行时如果缺少 Android 平台 jar 与 R8（D8），会自动下载到 `.toolchain/`。默认输出 `dist/Shijian-Notes-v3.2.2.apk`。

使用官方 Android SDK 时可通过环境变量指定工具路径：

```bash
export ANDROID_JAR="$ANDROID_HOME/platforms/android-34/android.jar"
export R8_JAR="/path/to/r8-9.6.3.jar"
export AAPT2="$ANDROID_HOME/build-tools/35.0.1/aapt2"
export ZIPALIGN="$ANDROID_HOME/build-tools/35.0.1/zipalign"
export APKSIGNER="$ANDROID_HOME/build-tools/35.0.1/apksigner"
./scripts/build_apk.sh
```

可配置变量还有：`VERSION_NAME`、`VERSION_CODE`、`KEYSTORE`、`KEYSTORE_PASS`、`KEY_ALIAS`、`TOOLCHAIN_DIR`、`BUILD_DIR`、`DIST_DIR`。

### 重新生成图标

```bash
python3 scripts/make_icons.py
```

## 测试

```bash
npm install
npx playwright install chromium
npm run test:e2e
```

测试分为五组，全部通过：

1. **`tests/e2e.mjs`**：旧版核心功能回归——搜索、分组筛选与 CRUD、富文本命令、清单续行与勾选、纯文本粘贴、空白便签丢弃、重载恢复、Android 返回键、原生桥接保存失败与备用恢复、删除后入回收站与撤销。
2. **`tests/v3-e2e.mjs`**：浏览器端到端测试——标签编辑与搜索高亮、排序与过滤、筛选空状态、局部与整条字号、H3 与对齐、查找单次 / 全部替换、撤销删除、图片宽度、每日 / 导入前快照与恢复、合并 / 覆盖 / 取消导入、回收站过期清理、复杂密码开启与校验、5 次失败冷却及持久化、PIN 切换、后台重锁与锁屏分享排队、快捷入口、Markdown 导出、关闭应用锁。
3. **`tests/v3-native.mjs`**：原生桥接模拟——防截屏调用、图片私有 URL 与拦截加载、ZIP 导出参数与图片列表、Markdown 文本导出、ZIP 内容覆盖导入与导入前快照、快照列表与恢复、指纹自动解锁与后台重锁。
4. **`tests/share-e2e.mjs`**：分享面板浏览器测试——首页卡片分享入口、预览与六种格式切换、HTML / PDF / 长图提示与复制按钮显隐、包含标题 / 标签开关、Markdown 与 HTML 文件下载、富文本剪贴板写入与 HTML 校验、仅分享选中文字的预览 / 复制 / Markdown、编辑页分享入口、纯文本复制、分享进来的图片与非法 URL 过滤。
5. **`tests/share-native.mjs`**：原生分享桥接模拟——纯文本 / 富文本 / Markdown / HTML / PDF / 长图分享调用与 HTML 内容校验、HTML 文件与 PDF 文件名、复制调用、仅分享选中文字不包含整条便签标题、导出内容不包含分组信息、分享图片创建便签。

测试需要 Node.js 18+。如果 Playwright 浏览器下载缓慢，可以使用镜像：

```bash
PLAYWRIGHT_DOWNLOAD_HOST=https://npmmirror.com/mirrors/playwright npx playwright install chromium
```

> 自动化测试运行在桌面 Chromium 的无头移动端模拟环境；APK 已通过清单、权限、资源、DEX、对齐与签名校验。当前环境没有 Android 模拟器或真机，因此以下原生界面未做真机自动测试：系统文件选择器（ZIP 导出 / 导入、Markdown 导出）、相册图片选择与私有图片 URL 拦截加载、`BiometricPrompt` 指纹 / 面容弹窗、桌面快捷方式与系统分享接收（含图片分享进来）、`ShareFileProvider` 文件 URI 授权与各目标应用的富文本显示、WebView 所见即所得导出（`enableSlowWholeDocumentDraw` + `webView.draw` → PDF → `PdfRenderer` 长图）在真实 Android 设备上的绘制效果、内存占用与兜底切换、`ACTION_SEND_MULTIPLE` 多图分享、`FLAG_SECURE` 实际截屏限制。逻辑分别通过模拟桥接与构建校验覆盖。

## 更新记录

### v3.2.2（versionCode 9）

- **分享内容移除分组信息**：PDF / 长图等复用编辑页样式的导出页面不再显示分组胶囊和分组名称；纯文本、富文本、Markdown、HTML、PDF、长图所有格式均只分享标题、正文与可选标签。
- 标签仍由分享面板的「包含标签」开关控制；标题、字数与更新时间保留。

### v3.2.1（versionCode 8）

- **PDF 与长图改为 WebView 100% 所见即所得渲染**：导出时创建隐藏 WebView，加载复用 App 真实编辑页 DOM 与 `styles.css` 的页面（相同主题变量、字号、字体、背景光晕、可选标签、待办方框、圆角图片、引用卡片、局部字号），通过 `WebView.enableSlowWholeDocumentDraw()` + `webView.draw(canvas)` 直接绘制到 PDF 页面。
- PDF 页面宽度与 App 视口一致、高度随内容自适应（超长按 8000 CSS px 分页）；长图由同一份 WebView 渲染 PDF 经 `PdfRenderer` 栅格化为高质量 JPEG，必要时自动拆分为多张图片分享。
- 导出 HTML 写入缓存文件并通过 `loadUrl` 加载（避免大数据 `loadDataWithBaseURL` 限制），图片通过内部拦截器从应用私有目录读取；生成完成后清理临时 HTML / PDF。
- 保留原生近似渲染作为失败兜底：若隐藏 WebView 加载超时或绘制失败，会自动切换到兼容模式生成并提示。
- 新增 `share-wysiwyg-preview.png` 展示复用 App 样式后的导出页面效果。

### v3.2.0（versionCode 7）

- 新增 **HTML 文件分享**：生成带排版样式并内嵌全部图片的独立 `.html` 网页文件。
- 新增 **PDF 分享**：原生将便签渲染为 A4 分页 PDF，支持文字样式、列表、待办、引用、图片与页码。
- 新增 **长图分享**：原生渲染 900px 宽 JPEG 长图，超长内容自动拆分为多张图片分享。
- 新增 **仅分享选中文字**：编辑页选中文字后可从更多菜单进入节选分享，支持全部六种格式并自动附带 `-节选` 文件名。
- 分享格式面板升级为 2 列 6 格式布局；文件格式不再显示无意义的复制按钮。

### v3.1.0（versionCode 6）

- 新增 **分享面板**：内容预览、纯文本 / 富文本 / Markdown 文件三种格式、包含标题 / 包含标签开关、复制与系统分享按钮、长文本与图片占位提示。
- 系统分享升级：纯文本与富文本加入 `ClipData` 内容预览、`EXTRA_TITLE` / `EXTRA_SUBJECT`；富文本同时提供 `Spanned`、`EXTRA_HTML_TEXT` 与 HTML 剪贴板；新增富文本复制。
- 新增 **Markdown 文件分享**：通过只读 `ShareFileProvider` 暴露缓存文件并授予临时读取权限；首页便签卡片新增分享按钮。
- 分享进来支持单张 / 多张图片（最多 10 张），锁屏时解锁后创建；文本分享保持原有能力。

### v3.0.0（versionCode 5）

- 新增每日自动快照（最近 7 份）、导入 / 恢复前自动快照（最近 5 份）与快照恢复界面。
- 新增回收站自动清理设置（7 / 30 / 90 天或永不，默认 30 天）。
- 备份改为 ZIP（`backup.json` + `images/`），导入支持合并与覆盖两种模式，导入前自动快照；浏览器环境退回 JSON。
- 图片改为私有目录 WebP 文件 + 内部 URL 拦截加载，主数据 JSON 不再包含新图片的 Base64；旧内嵌图片兼容。
- 应用锁支持 4 位 PIN 与复杂密码（6–32 位含字母和数字）自由选择与互相切换；连续失败 5 次冷却 30 秒并持久化；新增防截屏 / 最近任务隐藏开关（默认开启）。
- 编辑体验：段落内选区局部字号、H3、四种对齐、段内查找替换、删除便签即时撤销、图片小图 / 中图 / 通栏宽度。
- 整理检索：标签（最多 8 个）、按标题 / 创建时间 / 更新时间排序、仅置顶 / 含图片 / 含待办筛选。
- 系统集成：桌面「新建便签」快捷方式、接收其他应用分享的文本（锁屏时解锁后执行）、单条便签导出 Markdown、系统深色模式下的深色启动底色。
- 数据版本升级为 3，自动迁移旧数据。

### v2.0.1（versionCode 4）

- 修复编辑页字号调整面板遮挡正文的问题：改为原地替换底部工具栏的同高度字号条，实时预览并在切换时自动保持当前编辑位置可见。

### v2.0.0（versionCode 3）

- 新增插入图片、回收站、深色模式、四档字号、应用锁 / 指纹解锁、备份导出导入。

### v1.0.1（versionCode 2）

- 修复 Android 11+ 上 `getInsetsController()` 在 `setContentView()` 之前调用导致的启动闪退。

### v1.0.0（versionCode 1）

- 首个版本：分组管理、搜索、富文本编辑、本地存储与分享。

## 已知范围与后续方向

当前版本有意保持轻量，以下方向尚未包含，可作为后续迭代：

- 云同步 / WebDAV / 多设备同步；提醒通知与桌面小组件；带密码的加密分享文件。
- 便签多选批量操作；文件夹拖动排序与嵌套；拼音 / 模糊搜索与搜索历史。
- 带密码的加密 ZIP 备份；便签文件加密（当前应用锁只保护界面访问）。
- 孤立图片文件的自动回收（当前为保证旧快照与回收站可恢复而保留文件）。
- 独立的界面字号设置（当前字号设置作用于便签正文；局部字号也已支持）。
- PDF / 长图现在通过 WebView 复用 App 样式实现所见即所得；页面宽度按手机视口而不是 A4 纸张宽度生成（PDF 查看器会显示为窄长页面），超长内容按 8000 CSS px 分页；若 WebView 导出失败会退回原生兼容渲染，此时细节会少于 App 内效果。
- 在真实 Android 设备上对各品牌系统文件选择器、相册、指纹 / 面容弹窗与分享入口做完整回归测试（含目标应用对富文本、`.md`、`.pdf`、长图与 `ACTION_SEND_MULTIPLE` 的兼容性）。
