# 本次验证 / Validation

## 1.2.0 · 2026-12-20

- `node --test tests/*.test.mjs` 通过 48 项检查，覆盖持久化组记录、重复组指纹、改名别名、100 毫秒事件防抖和已有排序功能。
- `node tests/ui.cjs` 通过中英文设置、保存、同步、验证和窄屏布局检查。
- `node tests/extension.cjs` 通过真实 Chrome 扩展检查，覆盖手动整理、自动整理、新标签页位置、组位置、固定页和去重。
- 临时 Chrome 配置在关闭并重新启动后，反向创建同名组仍按原创建时间恢复顺序，本机记录数量保持稳定。

## 1.1.0 · 2026-12-14

- `node --test tests/*.test.mjs` 通过 37 项检查，覆盖新标签页的两种位置、窗口隔离、固定页边界、标签组、网址延迟出现、页面跳转和原有去重规则。
- `node tests/ui.cjs` 验证了中英文选项、实时预览、保存、重新加载、撤销和恢复默认值。旧配置默认使用「最下方」。
- `node tests/extension.cjs` 分别在无界面和有界面模式加载解压后的 1.1.0 安装包。关闭自动整理时，组内新建的空白页可单独移至窗口末尾。选择「当前标签页下方」时，自动排序后新页仍紧跟来源页，访问网站后按常规规则排序。
- 在 macOS Chrome 的垂直标签栏使用「在下方新增标签页」，确认本地试用版将新页移至窗口最下方。1.1.0 安装包与试用版仅在版本号、源码链接和修改声明上有差异，未新增权限。

## 1.0.2 · 2026-12-14

- `node --test tests/*.test.mjs` 通过 30 项检查。模拟右键点击，验证两种左键偏好下均按已保存的排序、去重和范围设置整理目标窗口。无效窗口和已移除的旧菜单项不会触发整理。
- `node tests/ui.cjs` 验证了中英文左键选项、右键菜单说明和提示中的两个操作名称一致。
- `node tests/extension.cjs` 从 1.0.2 安装包解压目录加载扩展。Chrome 注册了 `default` 和 `custom` 两项，旧快捷操作和分隔线已移除。调用自定义整理入口 6 次，面板均可见，没有新增窗口、移动标签页或修改偏好。
- 在 macOS Chrome 的本地试用版核对了原生右键菜单和设置页，均显示「按默认配置整理」和「自定义整理」。1.0.2 安装包与该试用版仅在版本号、源码链接和修改声明上有差异。

## 1.0.1 · 2026-12-14

- `node --test tests/*.test.mjs` 通过 30 项检查。覆盖两种左键偏好下的三种快捷操作、窗口隔离、重复点击、弹窗显示确认、超时重试和失败提示。三种快捷整理的右键事件由单元测试模拟。
- `node tests/ui.cjs` 验证了 320～1920 像素的中英文界面、整页布局、外观和语言独立保存、撤销及正则规则保存状态。确认「排序规则」不再显示工具栏操作，左键偏好保留在「其他」。
- 修复前在隔离 Chrome 中观察到面板存在且三个按钮已生成，文档却停在 `interactive` 和 `hidden`。将图标和菜单初始化移到首次 `load` 后，扩展收到目标窗口的可见信号才确认打开。原窗口重试失败时不再创建独立窗口。
- `node tests/extension.cjs` 与 `STSN_HEADFUL=1 node tests/extension.cjs` 分别使用无界面和有界面的临时 Chrome 配置。两轮各调用右键处理函数 6 次，覆盖两种左键偏好和自动整理开关。每次均核对 `complete`、`visible`、三个操作按钮、标签顺序、窗口列表及原入口恢复情况。
- 在 macOS 的 Chrome 原地重载本地试用版，独立窗口和日常窗口各通过原生右键菜单打开面板 3 次，均在图标下展开。已确认首次左键打开设置，后续左键按保存的偏好打开面板。没有对日常窗口执行快捷整理。

## 1.0.0 · 2026-12-14

- `node --test tests/*.test.mjs` 通过 24 项检查，包括 16 种标签组和固定页开关组合、重复副本选择、跨组隔离、休眠页、触发条件与闹钟。模拟连续 1,000 次网址更新，仅触发一轮自动整理，没有重复读取同步存储。
- `node tests/ui.cjs` 覆盖中英文、320～1280 像素布局、旧设置、首次点击、直接整理、撤销、保存失败重试、实时预览和正则规则编辑。
- `node tests/extension.cjs` 在无头 Chrome 的一次性配置目录加载实际商店包解压目录。手动菜单文档在扩展标签页打开，便于切换焦点时保持可见。验证了三种操作、自动灰勾与手动绿勾、去重预览、过期预览保护、折叠组、穿插在标签组中的普通页、固定页、其他窗口隔离以及自动正则去重。已生成 1280 × 800 中英文截图。
- 对照未改动的 psl 1.9.0，逐条核对 9,374 条内置规则的示例主机名，结果一致。另测了通配符、例外、国际化域名和无效输入。

### Performance

`node scripts/benchmark.mjs` runs a local CPU benchmark with synthetic tabs. Measurements on Node 26.7.0 use three warmups and the median of nine timed runs. For comparison, the 0.1.0 URL comparator and original psl build were run against the same input. Both orders were checked for equality. The 1.0.0 run below includes building batches and planning the window sort.

| Tabs | Distinct hosts | 0.1.0 psl calls | 1.0.0 psl calls | 0.1.0 median | 1.0.0 median |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 50 | 1,006 | 50 | 181.44 ms | 0.14 ms |
| 1,000 | 50 | 15,960 | 50 | 2,361.97 ms | 0.60 ms |

These measurements exclude worker startup, Chrome API calls, tab movement and rendering. An already ordered layout issues zero moves. A changed contiguous run uses one batched move. Independent groups and interleaved loose tabs can require more operations. Browser suspension, the native toolbar frame and third-party suspenders have not been exhaustively tested.

## 0.1.0 · 2026-10-21

## 商店发布准备复核 / Store preparation recheck · 2026-10-22

- 16 项 Node 回归检查通过。
- 隔离 Chrome 界面检查通过：旧配置、双语切换与保存、表单校验、规则编辑与预览、窄屏布局。
- 真实 Chrome 扩展检查通过：安装、本地化、图标解码及刷新、同步设置、排序、去重、固定页排除、标签组保留及事件触发的正则去重。
- 本次真实扩展检查生成中英文商店截图，尺寸均为 1280 × 800。
- 移除旧的 `STS_Custom_Sort_Demo.mp4` 演示视频；保留 Git 历史及许可证、依赖源码和测试。
- 补全实际项目、隐私政策、反馈和版本源码地址；隐私说明明确用户填写的正则规则属于 Chrome 同步设置。

All 16 Node checks, isolated Chrome UI checks, and native Chrome extension checks passed. The native check generated English and Chinese 1280 × 800 screenshots. Store submission and approval remain separate manual steps.

## 正则去重增量验证 / Regex deduplication checks

- 15 项 Node 检查通过，覆盖首条命中、捕获组替换、全局正则状态重置、空结果及无效同步规则回退、B 站首页合并、视频参数和分批范围保留。
- 隔离 Chrome 界面检查通过：规则新增、删除、上下移动、无效正则禁止保存、保存及刷新恢复、中英文测试预览、390px 窄屏无横向溢出。截图位于 `test-results/`。
- 真实 Chrome 扩展检查通过：标签页事件自动触发正则去重，保留最新标签页，保留未匹配参数的页面，且不修改保留页面的网址；已有标题排序、固定页排除、标签组保留检查继续通过。
- Vivaldi 隔离测试未完成启动，已终止测试；尚不能据此确认 Vivaldi 实际运行结果。

All 15 Node checks, isolated Chrome UI checks, and native Chrome extension checks passed, including event-triggered regex deduplication. Vivaldi's isolated test did not finish starting and was stopped; Vivaldi still needs real-use verification.

### 工具栏图标兼容处理 / Toolbar icon refresh

Vivaldi 当前窗口中观察到扩展按钮存在、图像空白。补充 32px 图标，并在后台启动和安装／更新事件中调用 `action.setIcon` 重新发布图标。Node 检查增至 16 项并通过；真实 Chrome 检查确认声明图标均可解码且 `setIcon` 成功，排序与自动正则去重继续通过。尚未确认该处理能消除 Vivaldi 重新加载后的显示问题，需要在其工具栏中复验。

## 原有验证 / Previous checks

- 8 项 Node 回归检查全部通过：网址、标题、自定义方向及顺序、休眠页、去重、分批去重范围、自动排序间隔、双语文案覆盖。
- 隔离 Chrome 155 中的界面检查通过：旧配置读取、跟随浏览器语言、中英文切换、保存及刷新恢复、依赖控件、间隔校验、保存失败后重试和 390px 窄屏无横向溢出。已检查页面截图。
- 真实扩展检查通过：Chrome 加载 manifest、本地化信息、实际同步存储、标题排序、最大 ID 去重、固定页排除、移动后保留标签组。
- 原始 LICENSE 和 `psl.min.js` 与改动前逐字节一致。补齐 psl 1.9.0 和其内含 punycode.js 1.4.1 的 MIT 声明及可读源码。
- 上传 ZIP 根目录包含 manifest，另有对应源码 ZIP 和 SHA-256 校验文件。

These checks passed locally. They do not establish Chrome Web Store approval. Background suspension, full multi-window workflows and third-party suspender extensions still need real-use checks before a public release. Current auto-sort timing and sorting algorithms are retained from the previous version.

检查结果不代表商店审核通过。正式发布前仍需实际使用验证后台休眠、多窗口流程和第三方休眠扩展；本次保留原有自动排序时序及排序算法。
