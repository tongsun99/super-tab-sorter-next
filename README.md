# Super Tab Sorter Next

[中文](#中文) · [English](#english)

[Chrome Web Store / Chrome 应用商店](https://chromewebstore.google.com/detail/super-tab-sorter-next/nelgdhihpijihhodjhmjcpmjancbmijm) · [Source / 源码](https://github.com/tongsun99/super-tab-sorter-next) · [Privacy / 隐私政策](https://github.com/tongsun99/super-tab-sorter-next/blob/master/PRIVACY.md) · [Support / 问题反馈](https://github.com/tongsun99/super-tab-sorter-next/issues)

## 中文

整理当前 Chrome 窗口，支持中英文界面和深浅两种外观。

- 按网址或标题排序，也可以选择「沿用网站顺序」。三种方式都会保留 Chrome 标签组。
- 可选整理固定标签页、重复网址去重（按标签 ID 保留最新页面）。
- 支持定时自动整理，也可在新建或关闭标签页时自动整理。
- 保留休眠扩展兼容设置，全部选项集中在一个页面。

**安装：** 推荐[从 Chrome 应用商店安装](https://chromewebstore.google.com/detail/super-tab-sorter-next/nelgdhihpijihhodjhmjcpmjancbmijm)。如需从源码安装，打开 `chrome://extensions`，开启开发者模式，点击“加载已解压的扩展程序”，选择 `src` 目录。右键点击工具栏图标，选择「选项」即可修改设置。

### 工具栏和外观

左键点击图标的初始设置为「按默认配置整理」。如需每次都先打开面板，在「其他」→「左键点击图标」中选择「自定义整理」，然后点击「保存」。安装或更新后首次左键点击会打开设置。

无论左键偏好如何，右键点击扩展图标都能使用这两项操作。

- **按默认配置整理** 会立即按已保存的排序方式和范围整理当前窗口。只有开启「按默认配置整理或自动整理时去重」才会同时去重。
- **自定义整理** 在图标下展开面板，等你选择范围和操作。若面板未显示，扩展会在原窗口重试一次。仍未成功时，图标会短暂显示感叹号，悬停可查看提示。

设置页铺满标签页。外观和语言独立设置。外观可跟随系统或固定为浅色、深色，保存后也会应用到自定义整理面板。原生右键菜单的外观由浏览器控制。

### 新标签页位置

在「排序规则」中设置 Chrome 自带的新标签页位置。即使关闭自动整理，打开新标签页时也会生效。

- **最下方**（默认）在标签组内新建时，将新页放在该组末尾。当前页未分组时，将新页放在窗口末尾。如果标签组统一靠后，未分组的新页放在标签组之前的未分组区域末尾。
- **当前标签页下方** 将新页放到刚才浏览的页面后面。当前页在标签组内时，新页跟随该组。当前页已固定时，新页放在固定页区域之后。

使用横向标签栏时，这两个位置对应标签组或窗口的最右侧，以及当前标签页右侧。新标签页打开网站后，会按原有排序规则参与整理。通过链接直接打开的网站沿用原有规则。

### 标签组位置和顺序

在「标签组与固定页」中可以分别设置组内标签页排序和整个标签组的位置。固定页始终在最前面。

- **保持原位** 保留标签组与未分组标签页的相对位置，组间排序停用。组内标签页仍可按上方开关单独排序。
- **最上方／最左侧**（默认）把标签组放在未分组标签页之前。
- **最下方／最右侧** 把标签组放在未分组标签页之后。

组间默认按标题升序排列。选择「按创建时间」后，可选「升序（最早在前）」（默认）或「降序（最新在前）」。想让最新创建的组排在顶部，选择「最上方／最左侧」和「降序（最新在前）」。

扩展会在本机记录标签页组的创建顺序，浏览器重启后尽量恢复。无法唯一识别的旧组保持当前顺序。组内页面仍使用「排序规则」中的设置。仅去重或单独整理某个组时，其他组不会移动。

### 自定义整理

- 「排序」保留所有页面。「去重」仅关闭较早打开的副本，保留其余页面的原顺序。「都做」同时执行两项操作。
- 在「标签组与固定页」中分别设置哪些操作随窗口执行。关闭某项后，就能在面板中对单个标签组或固定页单独执行该项。
- 点击重复数量可查看将关闭和保留的页面。每个区域独立保留标签 ID 最大的页面，包括当前页较旧时。仅在实际网址相同或命中已保存的去重规则时关闭副本。
- 灰勾表示自动整理负责该项。绿勾表示面板中的手动操作已成功。临时排序方式只作用于本次操作。
- 设置页的实时预览仅使用本地示例，保存设置不会立即整理真实页面。

自动整理默认关闭。间隔设置为 0.1～3600 秒，默认 0.1 秒（100 毫秒）用于事件防抖，周期性后台整理从 1 秒开始启用。新建、移动、改名或关闭标签页组和标签页时，会在约 100 毫秒后批量整理。后台休眠可能造成延迟。不同标签组、未分组区域和固定页区域各自去重。

**正则去重：** 在「去重规则」中选择「正则表达式」。如需按默认配置整理或自动整理时也去重，开启对应开关。点击“添加 B 站首页示例”，保存后即可将 `https://www.bilibili.com/` 与 `https://www.bilibili.com/?spm_id_from=333.1007.0.0` 视为重复。视频页和其他参数不受这条示例规则影响。

每条规则填写 JavaScript 正则正文（不含 `/` 分隔符）、替换内容（支持 `$1`、`$2` 等捕获组）以及可选标志 `gimsu`。按从上到下第一条命中的规则生成比较结果；没有命中或结果为空时使用完整网址。实际标签页网址不变，手动和自动整理使用同一规则。默认仍为精确网址去重。可展开“测试规则”，每行输入一个网址，预览当前未保存规则的命中和重复分组，测试不会关闭标签页。

**隐私：** 网址、标题和标签组信息仅在浏览器中处理，不向开发者发送；配置通过 Chrome 同步存储保存。详见 [隐私政策](PRIVACY.md)。

**打包：** 运行 `./package_for_web_store.sh`，产物位于 `dist/`。发布准备见 [发布说明](docs/RELEASING.md)。

致敬 Peter White 的 [Super Tab Sorter](https://github.com/pwhite2/super-tab-sorter) 和 [Simple Tab Sorter](https://github.com/pwhite2/simple-tab-sorter)。本项目是独立维护的衍生版本，新增自动整理、去重策略及简洁双语界面，使用 **GPL v3**，不提供担保。详见 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)。

## English

A simple Chrome tab sorter with English and Chinese settings.

- Sort by URL, title, or existing site order while preserving Chrome tab groups.
- Optionally sort pinned tabs and close duplicate URLs, keeping the highest tab ID.
- Run automatic cleanup on a schedule or when tabs open or close.
- Suspender compatibility and all settings on one page.

**Install:** Install from the [Chrome Web Store](https://chromewebstore.google.com/detail/super-tab-sorter-next/nelgdhihpijihhodjhmjcpmjancbmijm). To install from source instead, open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `src`. Right-click the toolbar icon and choose **Options** to configure the extension.

### Toolbar and appearance

The default left-click action is **Use saved settings**. To open the panel on left click, choose **Other → Left-click icon → Custom cleanup** and save. The first left click after installation or an update opens settings.

Right-clicking the icon offers two actions regardless of your left-click preference.

- **Use saved settings** immediately sorts this window using your saved order and scope. It removes duplicates only if you have enabled duplicate removal for saved settings and automatic cleanup.
- **Custom cleanup** opens a panel under the icon and lets you choose a scope and action. If the panel fails to appear, the extension retries once in the same window. If both attempts fail, hover over the temporary exclamation mark on the icon for help.

Appearance and language are independent. Select **System**, **Light** or **Dark** for the settings tab and custom panel. Chrome controls the appearance of its own context menu.

### New tab position

Choose where Chrome’s New Tab page opens under **Sorting → New tab position**. This works even when automatic cleanup is off.

- **At the bottom** (default) places the new tab at the end of the current group. If the current tab is ungrouped, the new tab goes to the end of the window, or just before the groups when groups are set to **Bottom / right**.
- **Below the current tab** places the new tab after the tab you were viewing, within the same group where applicable. If the current tab is pinned, the new tab follows the pinned area.

With horizontal tabs, these positions correspond to the right edge of the group or window and immediately to the right of the current tab. Once you navigate to a site, regular sorting rules apply. Tabs opened directly to websites keep their usual sorting behavior.

### Group position and order

In **Groups & pins**, group-member sorting and whole-group placement are separate settings. Pinned tabs always come first.

- **Keep in place** leaves groups among ungrouped tabs in their current positions. Group-member sorting can still run independently.
- **Top / left** (default) puts groups before ungrouped tabs.
- **Bottom / right** puts groups after ungrouped tabs.

Groups sort by title in ascending order by default. Choose **By creation time** to select **Oldest first (ascending)** (default) or **Newest first (descending)**. To place the newest group at the top, combine **Top / left** with **Newest first (descending)**.

Group creation order is saved locally and restored on a best-effort basis after browser restarts. Groups that cannot be identified uniquely keep their current order. Tabs inside each group follow the regular sorting settings. Deduplication alone and single-group actions leave other groups in place.

### Custom cleanup

- **Sort** keeps every tab. **Dedup** closes older copies without reordering the survivors. **Both** runs both operations.
- **Groups & pins** controls which actions run with the window. Turn an action off here to offer it separately for each group or the pinned area.
- Click a duplicate count to see the tabs to keep or close. Each scope keeps the highest tab ID even if an older copy is active.
- A gray check marks automatic actions. A green check confirms a successful manual action. A temporary sort choice applies once.
- Settings previews use local sample tabs. Saving preferences does not run cleanup.

Automatic cleanup is off by default. Intervals range from 1 to 3600 seconds. Values of 60 seconds or more round up to whole minutes. Background suspension may delay cleanup. Duplicates are handled separately within each group, the ungrouped area, and included pinned tabs.

**Regex deduplication:** Choose **Duplicates → Regular expressions**. Enable automatic duplicate removal separately if desired. Add the Bilibili homepage example and save to treat the bare homepage and its `?spm_id_from=…` variant as duplicates. This example leaves video pages and other parameters intact.

Each rule has a JavaScript pattern without `/` delimiters, replacement text supporting capture groups such as `$1`, and optional `gimsu` flags. The first matching rule generates the comparison key; unmatched URLs and empty results use the full URL. Actual tab URLs stay unchanged. Manual and automatic cleanup share the same rules. Exact URL matching remains the default. **Test rules** previews unsaved rules and duplicate sets for one URL per line without closing any tabs.

**Privacy:** URLs, titles, and group information stay in your browser and are not sent to the developer. Preferences use Chrome storage sync. See [Privacy Policy](PRIVACY.md).

**Package:** Run `./package_for_web_store.sh`; archives appear in `dist/`. See [release notes](docs/RELEASING.md).

Thanks to Peter White for [Super Tab Sorter](https://github.com/pwhite2/super-tab-sorter) and [Simple Tab Sorter](https://github.com/pwhite2/simple-tab-sorter). This independently maintained derivative adds automatic cleanup, updated deduplication, and a simple bilingual interface. Licensed under **GPL v3**, without warranty. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
