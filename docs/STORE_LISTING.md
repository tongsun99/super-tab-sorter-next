# Chrome Web Store listing · v1.2.0

Draft for version 1.2.0, prepared 2026-12-20.

## Links and package

- Name: Super Tab Sorter Next
- Category: Productivity / Workflow & Planning (choose the corresponding dashboard category)
- Languages: English and Simplified Chinese
- Homepage: https://github.com/tongsun99/super-tab-sorter-next
- Support: https://github.com/tongsun99/super-tab-sorter-next/issues
- Privacy policy: https://github.com/tongsun99/super-tab-sorter-next/blob/master/PRIVACY.md
- Exact v1.2.0 source: https://github.com/tongsun99/super-tab-sorter-next/archive/refs/tags/v1.2.0.zip
- Package: `dist/super-tab-sorter-next-v1.2.0.zip`
- Icon: `dist/store-assets/icon-128.png`
- Small promotional tile: `dist/store-assets/promo-440x280.png`
- Marquee promotional tile: `dist/store-assets/promo-1400x560.png` (1400 × 560)
- English screenshot (also global/default screenshot): `dist/store-assets/screenshot-en.png` (1280 × 800)
- Chinese screenshot: `dist/store-assets/screenshot-zh.png` (1280 × 800)
- Distribution: Free, public; no in-app purchases, ads, or login required.

The source and privacy URLs must be publicly accessible before review submission.

## English description

Super Tab Sorter Next organizes tabs in your current window while preserving native tab groups. The default left-click action is Use saved settings. To open the panel instead, choose Other → Left-click icon → Custom cleanup.

• Right-click the icon and choose Use saved settings to organize this window immediately or Custom cleanup to choose a scope and action. In the panel, click a duplicate count to preview which tabs would close. Gray checks mark automatic actions and green checks confirm manual ones.
• In Groups & pins, choose which actions run with the window. Turn an action off to run it separately for a single group or pinned tabs.
• Choose whether whole groups stay in place, move to the top/left, or move to the bottom/right. Order groups by title or by oldest/newest creation time. Group placement is independent from sorting tabs inside each group.
• Choose where Chrome’s New Tab page opens. “At the bottom” places it last in the window, outside groups. “Below the current tab” keeps it next to the tab you were viewing. Sites sort normally after navigation.
• Sort by website address or page title. Site order follows the existing order of website hosts, read from left to right or right to left.
• Optionally close duplicate tabs, keeping the newest tab by tab ID. Choose exact URL matching or your own regular-expression rules, with a preview to test rules before using them.
• Each group, pinned area and ungrouped area keeps its own copy. Preview your rules in settings with sample tabs.
• Run automatic cleanup on a schedule or when tabs open or close. Automatic cleanup and duplicate removal are off by default.
• Use English or Simplified Chinese settings.

Privacy: Open-tab URLs, titles, and group information are processed inside your browser and are not sent to the developer. Preferences, including user-entered regex rules, use Chrome storage sync. No analytics, ads, trackers, or remotely executed code.

Timing: Tab and group events are batched and sorted after about 100 milliseconds. The 0.1-second default is used for event debounce, while periodic background sorting starts at 1 second. Background-worker suspension can delay either path.

An independently maintained GPL v3 derivative of Peter White's Super Tab Sorter and Simple Tab Sorter.

Source: https://github.com/tongsun99/super-tab-sorter-next
Source for this version: https://github.com/tongsun99/super-tab-sorter-next/archive/refs/tags/v1.2.0.zip
Privacy: https://github.com/tongsun99/super-tab-sorter-next/blob/master/PRIVACY.md
Support: https://github.com/tongsun99/super-tab-sorter-next/issues

## 中文说明

Super Tab Sorter Next 帮你整理当前窗口的标签页，保留浏览器原生标签组。左键点击图标的初始设置为「按默认配置整理」，也可在「其他」→「左键点击图标」中选择「自定义整理」。

• 右键点击图标可选择「按默认配置整理」或「自定义整理」。前者立即整理当前窗口，后者打开面板，供你选择范围和操作。点击重复数量可预览要关闭和保留的页面。灰勾代表自动整理，绿勾代表手动操作成功。
• 在「标签组与固定页」中分别设置哪些操作随窗口执行。关闭某项后，可在「自定义整理」面板中对单个标签组或固定页单独执行。
• 可选择标签页组保持原位、放在最上方／最左侧或最下方／最右侧，也可按标题或最早／最新创建时间排序。组间位置和组内标签页排序分别控制。
• 在「排序规则」中选择新标签页位置。Chrome 自带的新标签页默认放在窗口最下方，必要时自动移出标签组。也可选「当前标签页下方」。打开网站后按正常规则排序。
• 按网址或页面标题排序。「沿用网站顺序」会按网站在标签栏中的出现顺序聚拢同站页面，支持从左到右或从右到左。
• 可选关闭重复标签页，按标签 ID 保留最新页面。支持精确网址匹配或自定义正则表达式，并可先预览规则效果。
• 标签组、未分组和固定页分别去重。可在设置中用示例标签页预览效果。
• 可定时自动整理，也可在新建或关闭标签页时自动整理。自动整理和去重默认关闭。
• 提供简体中文和英文设置页。

隐私：打开的标签页网址、标题和分组信息仅在浏览器内处理，不向开发者发送。偏好设置（包括你填写的正则去重规则）通过 Chrome 同步存储保存。没有分析统计、广告、追踪器或远程执行代码。

标签页和标签组事件会在约 100 毫秒后批量自动整理。0.1 秒默认值用于事件防抖，周期性后台整理从 1 秒开始，后台休眠可能导致两种路径延迟。

本项目是基于 Peter White 的 Super Tab Sorter / Simple Tab Sorter 独立维护的 GPL v3 开源衍生版本。

源码：https://github.com/tongsun99/super-tab-sorter-next
本版本源码：https://github.com/tongsun99/super-tab-sorter-next/archive/refs/tags/v1.2.0.zip
隐私政策：https://github.com/tongsun99/super-tab-sorter-next/blob/master/PRIVACY.md
问题反馈：https://github.com/tongsun99/super-tab-sorter-next/issues

## Single purpose

Organize browser tabs and native tab groups through sorting and optional duplicate removal.

## Permission justifications

| Permission | Justification |
| --- | --- |
| tabs | Read open-tab URLs and titles to sort and identify duplicates; move tabs and close duplicates only when requested or enabled. No tab URLs or titles are transmitted to the developer. |
| tabGroups | Query and move native tab groups and preserve group membership while sorting. Duplicate removal is scoped to each group or ungrouped area. |
| storage | Save and sync sorting preferences, new tab position, user-entered regex deduplication rules, automatic cleanup options, appearance, language, and installation/version flags using Chrome storage sync. Open-tab URLs and titles are not stored in sync. |
| alarms | Schedule automatic cleanup when the user enables it. Automatic cleanup is off by default. |
| contextMenus | Add Use saved settings and Custom cleanup to the extension icon’s right-click menu. |

Remote code: No. All executable code is bundled with the extension.

## User data handling

The extension handles web browsing activity (open-tab URLs and titles) locally for its single purpose. It does not send that data to the developer or analytics services. Preferences and user-entered regex rules use Chrome storage sync. Do not describe the extension as handling no user data: local processing and Chrome sync must still be disclosed.

The publisher confirms that data is not sold or transferred outside the permitted uses, is not used for unrelated purposes, and is not used for creditworthiness or lending.

## Reviewer test instructions

No login, account, payment, or external service is required.

1. Install the extension and click its toolbar icon. The first click opens settings.
2. Select a sort mode and save. Open several ordinary web pages in one browser window, then click the toolbar icon again to sort them.
3. Optionally enable duplicate removal and open the same URL twice. Click the icon to retain the tab with the higher tab ID. Tabs in different native groups are not deduplicated together.
4. To test regex rules, select Regular expressions, add the Bilibili homepage example, and use Test rules with `https://www.bilibili.com/` and `https://www.bilibili.com/?spm_id_from=example`. The preview identifies them as duplicates without changing or closing tabs.
5. Automatic cleanup is opt-in. Enable it, save, and create or close a tab to test its event triggers. Background suspension can delay short timer intervals.
6. In Other, set Left-click icon to Custom cleanup. Disable both grouped-tab switches in Groups & pins and save. Open the panel, expand a duplicate count and try Sort, Dedup and Both beside a group.
7. In Sorting, test both New tab position choices. Save each choice, select a tab in the middle of the window, then open Chrome’s New Tab page. Verify that it opens last or just after the selected tab. Navigate to a website and verify that the usual sorting rules apply.
