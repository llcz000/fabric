# Fabric 工作入口

只在 `D:/fabric` 正式根目录执行。新检出先 `npm run workspace:init`。禁止使用退役双工作树。初始化、测试通过或预检均不授予生产权限。

## 每项开发按此顺序执行

开发用 fabric-development，发布分析或执行用 fabric-release。按 change:plan 的 skills 结合实际范围补充专项。优先加载项目技能，缺失读 `.agents/skills/<名称>/SKILL.md`。同轮去重，冲突以现行规范和程序门禁为准。

1. **定位**　核对 Git 现有改动，从[首页](docs/00-首页.md)查[现状](docs/project/项目现状.md)、对应设计和最近 1～2 条[复盘](docs/retrospectives/README.md)。只读相关章节。
2. **计划**　代码、配置和工程文档先运行 `npm run change:plan -- <ID或路径> --kind <类型> [--file 相对路径]`。按实际文件重新分级，范围改变就重算。
3. **记账**　`npm run dev-feedback -- begin --tier <等级> --kind <类型> --selector <ID或路径>`，保留 RUN。流程整改用 governance。问题、返工及收尾见[反馈](docs/development/开发与验证规范.md#反馈账本)。
4. **验证**　只执行 [开发分级](docs/development/开发与验证规范.md#默认开发路由与自我反馈闭环) 的 `selectedTests` 和适用专项。后台 UI 带 `uiSelfcheck` 时必须执行计划输出的三层桌面自验命令，提交门禁核验同源证据。缺映射先补精确契约，不以全量兜底。领域候选不能替代清单。输入不变不重跑。连续两轮失败重查根因，环境错误先停测。
5. **评估发布**　核对需求、源码和 `releaseReview`，提交前运行 `npm run release -- plan --summary`。按[发布判定](docs/operations/统一发布工具.md#自动浏览器验证范围)自查新增、共享依赖和复现用例，补证纠偏后重算。全量回归必须单独说明并等用户确认，禁止自行加 `--full-ui` 或绕行。
6. **保存**　[审查精确文件](docs/development/开发与验证规范.md#开始与结束)，保护其他工作。暂存后 `npm run workspace:commit -- --message "提交说明"`，推送当前分支，运行 `npm run workspace:verify` 实查远端。失败继续诊断并报告差异。
7. **生产须独立授权**　只用[统一发布工具](docs/operations/统一发布工具.md)，同一已批准候选，保留权限、备份、回退和线上验证。部署后提交推送指针及现状，再核验远端。
8. **收尾**　执行反馈 finish 和[强制任务收尾 Gate](docs/maintenance/知识维护规则.md#任务完成后的强制归档-gate)，写清证据、未过项、唯一状态及保留或归档判定。不得擅自删除或移动。

## 按触发条件加载

- **知识修改**　业务唯一依据是[项目需求总览](docs/project/项目需求总览.md)，产品主数据 AC 只写验收并关联有效 ID。修改前 `npm run knowledge:impact -- <需求或AC编号>`，修改后 `npm run knowledge:changed` 和 `npm run knowledge:check`，核对代码、测试、权限和迁移。按[维护规则](docs/maintenance/知识维护规则.md)原位更新，禁止新增过程文档或 JSON，保护数据、媒体、本机配置和密钥。
- **UI**　编码前 `npm run ui:preflight`，失败即停，授权后才可同步。读[产品定位](docs/ui-design/product-positioning.md)及[UI 验收](docs/ui-design/ux-delivery-gate.md)。P1 仅已有纯样式，走 lite。P2/P3 按规范加载设计与 QA，未加载注明未验证。客户分享另读[微信 H5](docs/ui-design/wechat-card-share.md)。Stitch 按需，见[交付](docs/development/开发与验证规范.md#ui设计与交付)。
- **工程入口与进程**　根目录和生产 dist 仅正式 index.html，变更执行 `npm run structure:check`。优先 WebCodex run_process 直接运行 node、npm.cmd、git，沿用原 Job。详见[运行规则](docs/development/开发与验证规范.md#执行环境与工程入口)。
- **产品主数据**　花型、数字配色、面料、产品、图片、Excel 导入及三单据选品先读 `.agents/skills/fabric-product-master-v2/SKILL.md` 和[产品入口](docs/product-master/README.md)。一期交付声明及接正式 server/App 前执行 `node scripts/check-fabric-v2-phase1-delivery.mjs --status`，按[交付检查](docs/operations/运行与部署.md#交付检查与证据边界)逐项取证。真实库写入、切流及清退另行授权。
- **并行任务**　默认单 Agent。[Orchestrator V2](docs/project/Fabric-Multi-Agent-Orchestrator-V2.md) 只读规划。多 Agent 先跑 fabric-v2-acp-task-intake.mjs --audit，按[并行规范](docs/development/Fabric并行开发与合并规范.md#与原-acp-orchestrator-的接口)落实“ACP协作强制执行”和“ACP实测收益强制记账”。

## 营销内容创作强制前置检查

小红书、抖音、视频号和时尚大片，包括简短接续指令，创作前从首页进入[营销专题](docs/marketing/印花面料推广与获客.md)，先查工具选择与重试，再查同平台最近复盘和交稿检查。摘要不足查本地专题与素材。

打开上款已发布成品与文案，对照本款实拍、制作记录和最新意见。区分通过、待验和否决及原因，缺证据标未核实，不凭编号猜定稿或恢复否决稿。动手前说明沿用、改动及客户收获。先查素材和失败记录再补缺，接续只复查变化。

小红书先看无字封面及整组缩略图，逐页增加信息。核色与规格用实拍和供应资料，生成穿搭仅供参考。短片逐镜核对取舍，片尾回到印花面料、品牌、款号。营销经验只在专题维护。
