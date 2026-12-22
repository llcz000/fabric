# Fabric UI 规范入口

> 仅用于现行界面设计与验收，不再保留“某年某月某日修复版本”作为规范副本。现行业务要求以[项目需求](../project/项目需求总览.md)为准。

**开工即执行 `npm run ui:preflight`。** 仅在已有用户批准的范围内修改 UI；页面、组件与弹窗合并审查，不做 PPT 式展示或无关大改。

| 需要解决的问题 | 对应规范 |
|---|---|
| 内部网页视觉、间距、列宽、行密度 | [design-system](design-system.md) |
| 微信原生展厅、作品集、选样册 | [页面任务与用色](design-system.md#微信原生展厅) · [按场景验收](ui-review-checklist.md#微信原生展厅验收) |
| 搜索、多选、上传、弹窗、关闭/取消/错误处理、草稿保护 | [component-rules](component-rules.md) |
| 产品内外定位：内部工作台、色卡分享 H5、微信原生展厅 | [product-positioning](product-positioning.md) |
| 微信 H5 分享、手机滚动和大图 | [wechat-card-share](wechat-card-share.md) |
| 一轮完成组件 + 页面 + 浏览器核验 | [实际页面视觉复查方法](ui-page-visual-review.md) |
| 验收清单与最低证据 | [UI检查项](ui-review-checklist.md) 与 [唯一UI交付门禁](ux-delivery-gate.md) |
| WebCodex/ACP 交接 | [collaboration-workflow](collaboration-workflow.md) |

**强制区分**：工程测试通过、浏览器交互通过、人工视觉通过、生产发布是四种不同结论。网页新 UI 使用正式 React 组件，原生小程序沿用 WXML/WXSS 和微信开发版验收；用户允许低效时弃用Stitch，只有明确使用远程画布才另做画布审查。

原生小程序从上表进入设计与验收，触控、安全区、图片预算与真机路径参见 [fabric-miniapp-ui](../../.agents/skills/fabric-miniapp-ui/SKILL.md)。

旧色卡、面料、客户和开单页面各轮截图/发布记录已做外部可恢复备份，且不再作为当前规范；旧工作区已退役，历史文件按恢复索引移出，不能从旧截图复原已修改的正式页面。来源可通过[恢复索引](../maintenance/文档整合与恢复.md)找回。
