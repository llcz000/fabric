# Fabric UI 规范入口

> 仅用于现行界面设计与验收，不再保留“某年某月某日修复版本”作为规范副本。现行业务要求以[项目需求](../project/项目需求总览.md)为准。

**开工即执行 `npm run ui:preflight`。** 仅在已有用户批准的范围内修改 UI；页面、组件与弹窗合并审查，不做 PPT 式展示或无关大改。

| 需要解决的问题 | 对应规范 |
|---|---|
| 后台控件查找、交互预览与复验 | [Fabric UI 可视化组件库](#fabric-ui) |
| 内部网页视觉、间距、列宽、行密度 | [design-system](design-system.md) |
| 微信原生展厅、作品集、选样册 | [页面任务与用色](design-system.md#微信原生展厅) · [按场景验收](ui-review-checklist.md#微信原生展厅验收) |
| 搜索、多选、上传、弹窗、关闭/取消/错误处理、草稿保护 | [component-rules](component-rules.md) |
| 产品内外定位：内部工作台、色卡分享 H5、微信原生展厅 | [product-positioning](product-positioning.md) |
| 微信 H5 分享、手机滚动和大图 | [wechat-card-share](wechat-card-share.md) |
| 一轮完成组件 + 页面 + 浏览器核验 | [实际页面视觉复查方法](ui-page-visual-review.md) |
| 验收清单与最低证据 | [UI检查项](ui-review-checklist.md) 与 [唯一UI交付门禁](ux-delivery-gate.md) |
| WebCodex/ACP 交接 | [collaboration-workflow](collaboration-workflow.md) |

**强制区分**：工程测试通过、浏览器交互通过、人工视觉通过、生产发布是四种不同结论。网页新 UI 使用正式 React 组件，原生小程序沿用 WXML/WXSS 和微信开发版验收；用户允许低效时弃用Stitch，只有明确使用远程画布才另做画布审查。

<a id="fabric-ui"></a>
## Fabric UI 可视化组件库

**桌面验收基准**　2026-12-29 用户确认 0.2 版 19 项全部通过，含 17 个基础组件、选择客户组合示例、花影织色设计变量。复验通过的三项是单日历选起止日期、列表上下同步分页与跳转、印花面料配色。保留原始意见。手机适配和正式页面替换另行验收，新增组件不继承本次通过状态。

后台界面开发前先查[组件目录](../../tools/ui-preview/fabric-ui-catalog.mjs)，再看[组件实现](../../src/components/ui/fabric/index.tsx)和[设计变量](../../src/components/ui/fabric/fabric.css)。先复用已通过的能力，再评估扩展或新增。已有页面按明确范围分批迁移，未迁移部分保持原样。微信原生界面与客户分享页面另按各自规范执行。

| 任务 | 在项目根目录执行 |
|---|---|
| 按中文或组件名查找 | `node tools/ui-preview/fabric-ui.mjs --list 日期`，省略关键词列出全部 |
| 启动或更新本机预览 | `node tools/ui-preview/fabric-ui.mjs --serve`，打开 [桌面组件库](http://127.0.0.1:52973/)。服务停止后用同一命令恢复 |
| 生成独立离线版 | `node tools/ui-preview/fabric-ui.mjs`，打开 `artifacts/fabric-ui-desktop/Fabric-UI.html` |
| 组件库自身改动 | `node scripts/run-ts-tests.mjs src/components/ui/fabric/index.test.ts` 核对导出和目录，再用 `node tools/ui-preview/fabric-ui.mjs --check` 验证桌面示例、交互及离线版。仅查询或使用现有组件无需重查整库 |

新增或扩展组件时，同步维护目录、[真实示例和用法](../../tools/ui-preview/fabric-ui.tsx)及关联用例。保持已有组件标识稳定。本机预览将验收结果和意见保存在项目的 `.local/fabric-ui-desktop.sqlite`，首次打开补入同来源的浏览器旧记录，已有项目记录优先。独立离线版仅存浏览器。换设备或清理项目前先导出。桌面基准、逐项版本在 [验收规则](../../tools/ui-preview/fabric-ui-reviews.mjs) 维护。控件外观或行为改变时只递增受影响项的 revisions（含共享依赖影响），先前结论保留为待复验，新增项单独验收。目录扩展、预览外壳及文案调整不递增。保留本地验收证据，不提交个人意见或运行截图。

原生小程序从上表进入设计与验收，触控、安全区、图片预算与真机路径参见 [fabric-miniapp-ui](../../.agents/skills/fabric-miniapp-ui/SKILL.md)。

旧色卡、面料、客户和开单页面各轮截图/发布记录已做外部可恢复备份，且不再作为当前规范；旧工作区已退役，历史文件按恢复索引移出，不能从旧截图复原已修改的正式页面。来源可通过[恢复索引](../maintenance/文档整合与恢复.md)找回。
