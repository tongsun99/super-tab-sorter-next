# Privacy Policy / 隐私政策

Super Tab Sorter Next · Updated / 更新日期：2026-12-20

## 中文

本扩展在浏览器内读取打开的标签页网址、标题、ID、固定状态及标签组信息，仅用于排序、分组排列和重复标签页去重。扩展不保存浏览历史，也不向开发者或其他服务发送标签页数据。

为支持按创建时间排列标签组，扩展在 `chrome.storage.session` 中临时记录当前会话的标签组 ID，并在 `chrome.storage.local` 中保存少量本机元数据，包括创建顺序、时间和由组标题、颜色及组内网址生成的指纹。指纹不保存原始网址，不跨设备同步。重启浏览器后会尝试恢复顺序，无法唯一识别的组保持当前顺序。

设置预览使用本地示例。「自定义整理」中的重复页预览在浏览器内临时计算，不会写入同步存储。扩展只在工具栏图标的右键菜单中添加操作项。

偏好设置（工具栏行为、标签组与固定页范围、排序设置、新标签页位置、你填写的正则去重规则、自动整理、休眠扩展 ID、外观、语言及安装版本标记）通过 `chrome.storage.sync` 保存。如果启用了 Chrome 同步，Chrome 可能通过你的 Google 账号在设备间同步这些设置，由 Google 的隐私政策管理。扩展从打开的标签页读取的网址和标题不写入同步存储。你自行填写在规则中的内容作为偏好设置同步。

扩展没有分析统计、广告、追踪器或远程执行代码。致谢中的外部链接仅在你主动点击时打开，目标网站适用其自身的隐私政策。

你可以关闭自动整理或修改设置。卸载会移除本地扩展数据；Chrome 账号同步数据的管理遵循 Chrome 的同步设置。

对通过 Google API 获取的信息的使用遵守 Chrome Web Store 用户数据政策，包括“有限使用”要求。

隐私问题可在[本项目的 GitHub Issues](https://github.com/tongsun99/super-tab-sorter-next/issues) 中提出。请勿在公开 issue 中附上私密网址或个人数据。[项目源码](https://github.com/tongsun99/super-tab-sorter-next)。

## English

The extension reads open-tab URLs, titles, IDs, pinned status, and tab-group information inside your browser solely to sort, arrange groups, and remove duplicate tabs. It does not store browsing history or send tab data to the developer or other services.

To sort groups by creation time, the extension keeps current-session group IDs in `chrome.storage.session` and stores small local metadata in `chrome.storage.local`. The local metadata contains creation order, timestamps, and fingerprints derived from group title, color, and member URLs. It does not store the original URLs and never syncs across devices. After a browser restart, the extension attempts to restore the order and leaves groups in place when their identity cannot be matched uniquely.

The settings preview uses local sample data. Custom cleanup computes duplicate previews in memory and never writes them to sync storage. The extension adds context menu items only to its own toolbar icon.

Preferences (toolbar action, group and pinned-tab scope, sorting settings, new tab position, user-entered regex deduplication rules, automatic cleanup, suspender extension ID, appearance, language, and installation/version flags) are stored using `chrome.storage.sync`. If Chrome sync is enabled, Chrome may synchronize these settings across devices through your Google account, subject to Google's privacy policy. URLs and titles read from open tabs are not written to sync storage. Content you enter into rules is synchronized as part of your preferences.

There are no analytics, ads, trackers, or remotely executed code. External attribution links open only when you click them; the destination's own privacy policy applies.

You may disable automatic cleanup or change settings. Uninstalling removes local extension data; account-synced data is managed through Chrome sync settings.

The use of information received from Google APIs adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements.

For privacy questions, open an issue at [GitHub Issues](https://github.com/tongsun99/super-tab-sorter-next/issues) without including private URLs or personal data. [Project source](https://github.com/tongsun99/super-tab-sorter-next).
