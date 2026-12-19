# Fabric 项目知识维护
**2026-10-24 单一正式检出规范**：`D:/fabric` 同时是唯一控制入口与正式应用源码工作树，源码 `src/`、`server/`、`server.ts`、`scripts/`、`docs/` 在同一根目录。不得再从 `.agent-workspaces/v2-quality-20261020` 读取或写入现行业务代码，旧 Controller/Active 双工作树模式已废弃。临时并行任务另建 `fabric/parallel/*` worktree，审查合并后退役。开发、源码身份、构建、测试及发布预检均从 `D:/fabric` 运行，生产部署仍需独立授权。


## Windows 构建与验证的进程选择

- Fabric 的本地构建、测试、Git 和发布命令优先用 WebCodex 的 `run_process` 直接运行 `node`、`npm.cmd` 或 `git`，参数逐项传入。已有任务按原 Job ID 跟进，避免用 PowerShell 再包装或重复启动同一任务。
- 确需 PowerShell 7 时，在父进程创建 `pwsh` 前将子进程环境的 `POWERSHELL_TELEMETRY_OPTOUT` 设为 `1`。启动后再写入命令或配置文件无法阻止本次启动遥测。无法控制启动环境时，优先使用可直接执行的无遥测工具。
- 保留自动审批、网络限制和原有验证范围。遇到外发拦截先核对进程、目的地址和实际任务状态，禁止放行未知载荷或改用其他通道发送。能离线完成的验证仅使用本地资源。

## 知识治理强制前置 Gate

**唯一业务事实**是 `docs/project/项目需求总览.md` 按ID维护的规则；`docs/product-master/product-master-v2-requirements.md` 已改为只含AC验收，不再作为第二份业务需求。每次改需求先运行 `npm run knowledge:impact -- 需求ID`，改 AC 则使用 `npm run knowledge:impact -- AC-编号`；每条 AC 的第二列必须列出有效当前需求 ID；修改后执行 `npm run knowledge:changed` 和 `npm run knowledge:check`，按影响域人工核对代码、测试与权限/数据迁移风险。知识图谱可用 `npm run knowledge:map`、`node scripts/fabric-knowledge-graph.mjs map --mermaid` 或 `--json` 动态查看，图谱候选关系不是已验证的代码覆盖。

**绝不新建阶段过程文档**：需求迭代直接修改唯一需求条目、现行设计/API与项目现状，不产生新计划/评审/复盘/交付结果Markdown或过程JSON。`scripts/fabric-knowledge-registry.json` 是文档准入及影响域登记，CI阻断未登记文档、日期过程文件、重复业务需求与缺失的需求域映射；即使想登记新文档，也必须先获得用户明确批准且证明现有文件无法承载。详细根因与维护协议统一见 `docs/maintenance/知识维护规则.md`，不单独新增知识治理总结文件。

## 工作空间命令位置（2026-10-24）

D:/fabric 为唯一正式应用、规范和命令入口；src/server/scripts/docs 均位于根目录，所有常用 npm、业务与专项检查命令在根目录执行。docs/project/fabric-v2-active-workspace.json 的 application 角色指向本根目录；不再使用已退役的 Controller/Active 路由。全新检出先运行 workspace:init 建立本地清单；初始化不授予发布权限。

## 工程目录与 HTML 入口强制规则
根目录只保留正式应用入口 `index.html`；禁止把 UI 样板、评审、验收、V2 沙箱/联调 HTML 放回根目录。对应入口分别归档到 `tools/ui-preview/entries/`、`tools/ui-review/entries/`、`tools/v2-sandbox/entries/`，实际组件仍放在 `src/` 或 `tools/ui-preview/`。新增/移动入口必须同步 Vite 配置、浏览器测试、QA 脚本、CI 和文档引用；不得通过删除验收测试或放宽沙箱门禁使检查变绿。运行 `npm run structure:check` 验证根目录与生产 `dist/` 只含正式 HTML；该检查纳入 `test:all` 和 CI。隔离评审构建只能输出到 `artifacts/` 或 `tmp/`，绝不进入生产 `dist/`。


## 开发前

## 产品主数据 V2 项目技能

进行花型库（含数字配色版本）、面料库、产品库、图片、Excel导入或三种单据选品的实现/评审/验收时，先加载 `.agents/skills/fabric-product-master-v2/SKILL.md`。该技能负责路由现行需求、P0～P7计划、已批准/待审边界和验收证据；具体业务事实始终以 `docs/product-master/README.md` 所指的当前需求为准。若运行时未发现Superpowers通用技能，必须据实说明并执行对应检查，不得声称已调用；项目技能不代表允许部署。

**Fabric跨模块Orchestrator V2（中央队列与ACP执行适配阶段）**：最新业务队列参见[项目任务调度说明](docs/project/Fabric-Multi-Agent-Orchestrator-V2.md)。`node scripts/fabric-v2-orchestrator.mjs --plan`默认只读，零确认席位、零自动派发；`--plan 2`仅假设容量。显式占位与交接不得冒充真实ACP执行，旧单AC intake、可信基线、ACP实际run_id、SHA256 Gate和总控验收仍分别强制执行；新跨模块任务合并时须传`fabric-v2-acp-merge-gate.mjs ... --task QUEUE_TASK_ID`核对实际任务精确edit白名单。全量测试与tsc lint不能在主项目并行（临时测试文件清理竞态）；任务派发后最新需求文件SHA变化则禁止直接--review，必须提供独立审查证据并显式`--reconcile TASK evidence.json`，保留派发旧SHA和当前新SHA；禁止将Runner普通Job并发上限当作ACP容量。

**ACP实测收益强制记账**：每次新编码任务在真正调用ACP之前启动`node scripts/fabric-v2-acp-efficiency.mjs begin RUN ROLE AC`，仅观察到RED/GREEN时记录，收到run终态再记agent_done，总控合并及全量质量Gate通过才记verified；`report`查看实际墙钟窗口、返工/测试、token缺失与无串行基线限制，严禁虚报提速。参见[协作手册](docs/product-master/product-master-v2-agent-context-handbook.md#持续衡量-acp-收益)。

多Agent拆分任务先使用只读`node scripts/fabric-v2-acp-task-intake.mjs --audit`核实当前角色上下文与所有权，使用`--task tmp/one-ac.json`验证**单AC、单剩余Gate、精确改动/只读文件和当前哈希**；之后可用`node scripts/fabric-v2-agent-brief.mjs A|B|C|D|E`查询角色边界；一次只读取任务相关AC、小段源码及1～2条复盘，不将整份需求或历史记录复制给子Agent。**ACP协作强制执行：新源码哈希基线→全新隔离Project/新鲜度Gate→实际ACP run_id及观察→TDD与需求/质量双审→三方SHA256冲突Gate→总控最小合并及串行质量检查。** 禁止多个Agent共享编辑`D:\\fabric`、整目录覆盖、使用过期489文件基线/旧HEAD派发，C/E选样组件严格区分所有权。工具`fabric-v2-acp-prepare.mjs`与`fabric-v2-acp-merge-gate.mjs`的执行边界见[并行开发与合并规范](docs/development/Fabric并行开发与合并规范.md#生命周期和门禁)；此简报或规则不代替当前需求、skill加载或OS级写权限沙箱。

本仓库已放置官方Superpowers的项目级离线核心技能副本：`writing-plans`、`executing-plans`、`test-driven-development`、`systematic-debugging`、`requesting-code-review`、`verification-before-completion`。如有相关任务，先以当前WebCodex技能列表/实际加载结果为准；来源和MIT许可见 `.agents/skills/SUPERPOWERS-UPSTREAM.md`。未确认可用的多Agent子任务调度不得擅自宣称。

**一期P0–P7交付判定强制Go/No-Go Gate**：在宣称“正式交付”“可上线”或开始接正式server/App前，必须运行只读`node scripts/check-fabric-v2-phase1-delivery.mjs --status`并查看[交付检查说明](docs/operations/运行与部署.md#交付检查与证据边界)。检查出的正式入口、生产MySQL/备份回滚、权限、COS、七页UI、xlsx与三单据、P7 E2E等Gate需要独立真实证据；全量单测、lint、build或隔离沙箱绿色不得充当生产上线许可。即使预检变成`readyForReview:true`，`releaseAuthorized`仍恒为false，真实DB DDL/DML、正式路由切流、旧库清退和部署另行取得用户批准。

项目知识库唯一入口为 `docs/00-首页.md`；按读者、文档类型及关键词查 `docs/文档分类与检索.md`。业务要求只读唯一需求对应小节，任务状态只查当前进度，过程证据/相关复盘按任务最多先读1～2篇，禁止默认展开整库。阅读对应领域当前说明及 `docs/retrospectives/README.md` 中最近相关经验；区分当前源码、历史方案和线上验证，不能把实施计划当完成记录。

## 开发任务路由与自我反馈（强制）

**开发与发布分开选测试**。开发看 `change:plan` 的 `selectedTests`，P1/P2/P3 是改动风险等级。发布按[统一发布工具](docs/operations/统一发布工具.md#自动浏览器验证范围)的 P0/P1/P2 用例优先级选取。两套编号不可互换。新组件、共享入口或新测试须在开发时检查 `releaseReview`，补齐精确影响路径和复现用例。需求和源码按规定核对后、提交前运行只读 `npm run release -- plan`。以最后已核验生产版本到整个候选的差异为准，区分本任务、此前积累的改动和缺失证据。

**禁止见到 full 直接追加参数**。先核对新增/删除、未映射、迁移、缺失必测项与构建输入证据。可安全登记的精确范围先补正并重算，仍有共享风险时说明文件、理由、保留的专项检查，再显式使用 `--full-ui`。缺少必测项先补齐。不得为缩小范围伪造基线、修改历史回执、排除未审核变更或绕过备份、权限和回退。生产发布仍须独立授权。

每个涉及代码、配置或工程文档的任务，先用 `npm run change:plan -- <REQ-ID|AC-ID|项目相对路径> --kind <类型> [--file 项目相对路径]` 生成最小任务计划；按实际改动文件复核等级，改动范围变化时重新路由。P1 仅限现有 CSS/SCSS/SASS/LESS 样式文件且确认不改变行为；TSX/JSX、交互和普通业务逻辑至少 P2；权限、数据库、迁移、事务、安全及订单核心边界为 P3。未知或未映射默认 P2，不得自行降级。

**测试选择纪律**：路由器的 `selectedTests` 才是默认可执行的定向测试；`domainCandidateTestCount` 和知识图谱的领域推导测试只是检索候选，绝不是测试清单。P1 样式小修核对精确 diff、相关视口截图并确认无行为变化；P2 只运行精确伴随测试/明确 AC 标注测试；没有映射时补一个聚焦测试或报告缺口，不得用整域测试代替。P3 按风险执行安全、数据、事务、真实隔离数据库等专项；全量测试仅在高风险、跨域、共享入口或发布门禁明确要求时评估。代码/测试输入未变化，不重复已经通过的命令。

**每个开发任务进入反馈账本**。按实际任务执行 `npm run dev-feedback -- begin --tier <等级> --kind <类型> --selector <需求ID、AC或路径>`，保留 RUN ID。流程整改用 `governance`。先用 `npm run dev-feedback -- --help` 核对有效代码，问题用 `issue RUN --category ... --cause ... --fix ...`，额外返工用 `rework RUN --cause ...`。收尾用 `finish RUN --status done|blocked|cancelled --context-files N [--changed-files N] [--test "实际命令"]`。只有混入其他任务且能准确核对范围时才覆盖文件数量。仅宿主提供真实 Token 数时传 `--tokens N`。账本不得记录提示词、客户资料或凭据。每完成 5 个有效任务或出现重复问题时查看 `npm run dev-feedback -- report`，口径见[开发与验证规范](docs/development/开发与验证规范.md#默认开发路由与自我反馈闭环)。将根因修入现有规则或工具，不新建日期复盘。

**停止条件**：同一问题连续两轮修复仍失败，停止叠加补丁，重新复现并分析根因；测试环境/浏览器出现基础设施错误时先确认环境，不把连接失败当业务失败，也不继续跑剩余无效用例。

## UI Design 项目规范

发布验收仅使用已接入实际业务入口的正式组件和 CSS；按 [UI/UX Gate](docs/ui-design/ux-delivery-gate.md) 的风险级别选择证据，不把桌面和手机逐屏回归套用到 P1-lite。用户批准后仅发布同一候选；影响已验收界面、交互或接线时重新验收。独立 HTML 原型只用于设计讨论。

**Fabric UI 新会话启动门禁**：所有 UI 任务改码前执行 `npm run ui:preflight`，检查失败为 NO-GO；规范版本不一致时，经授权使用 `npm run ui:preflight -- --sync` 从根目录唯一权威规范同步后重试。先按 Change Router 分级：P1 仅 CSS/SCSS/SASS/LESS 样式小修，只读匹配的设计令牌/组件规则，不加载多套专家技能；P2/P3 新建或明显改版读取 `ux-delivery-gate.md`、`ui-page-visual-review.md`、`ui-review-checklist.md`，加载 fabric-ui-design、fabric-ui-ux-qa，重大视觉重排再按需加载 ui-ux-pro-max、frontend-design、web-design-guidelines。未能加载须记「未验证」。活动工作区以 `docs/project/fabric-v2-active-workspace.json` 为准，不允许修改旧根源码冒充上线代码。发布状态按[跨端状态核对](docs/operations/统一发布工具.md#git-源码与收尾)判定，不能仅凭当前检出或旧失败任务推断现网。

**单轮 UI 交付强制收尾（按风险执行）**：P1 仅限已存在样式文件的纯 CSS 变更，必须核对精确 diff、确认没有事件/状态/数据/API变化，提供一个相关视口的真实截图和差异审查证据；使用 `npm run ui:template -- --lite --page 页面名称 --file src/...css` 与 `npm run ui:verify`，不要求独立 HTML 预览、Playwright 交互回归或第二张无关截图。P2/P3 新建或明显改版仍执行完整视觉、交互、窄屏、错误/取消/Esc/焦点及定向工程验收，使用完整 `ui:template` / `ui:verify`。浏览器 PASS 不替代视觉 PASS；截图 PASS 不替代行为测试。正式发布仍须用户明确授权并使用统一发布器；CSS-only P1 发布仍执行构建和必要发布检查，但不跑无关 Playwright 页面套件。


**2026-10-21 用户明确定位：全 Fabric 系统仅内部业务人员使用；只有通过色卡分享链接打开的页面面向客户。** 内部工作台以操作效率、表单与筛选稳定、少跳转和快速迭代为首要目标；客户分享页面才强调大图及面料/细节/效果图展示。优先复用现有 React 组件与业务模型，普通改动不强制 A/B、Stitch、Figma 或全量测试。开发前读取 `docs/ui-design/product-positioning.md`，区分客户分享操作与客户可见内容，不要用展示型页面改造全部内部工作台。色卡分享客户页面 `/c/` 以**手机微信 H5**为主，读取 `docs/ui-design/wechat-card-share.md`；浏览器模拟与微信真机验收必须分开记录。

P2/P3 UI设计、组件交互、视觉评审或 WebCodex/Codex ACP UI 交接时，读取 `.agents/skills/fabric-ui-design/SKILL.md`，按需查阅 `docs/ui-design/`；P1 样式小修仅查匹配规则。业务事实仍以当前需求为准，规范不构成应用实施或部署授权。
P2/P3 新建或显著修改 UI 的验收以 `docs/ui-design/ux-delivery-gate.md` 为强制入口，并加载 `.agents/skills/fabric-ui-ux-qa/SKILL.md` 执行完整门禁；P1 样式小修走经验证的 P1-lite 路径。行为变更不能用静态截图代替交互测试；失败、未测不得标记 UX PASS；独立样板不构成正式接线或生产发布批准。

2026-10-14用户允许效率低时弃用Stitch：默认复用现有React组件并交付可交互预览，Stitch按需使用，取消新页面/大布局必须先进入Stitch的要求。新方案UI接受、应用接线与部署分别登记；已有授权范围内的修订继续推进。已有Stitch稿及用户修改保留作参考，不自行删除。

## Stitch UI 设计与交付（使用该工具时）

用户指定Stitch或实际操作其远程页面时，先读`docs/product-master/product-master-v2-ui-iteration-workflow.md`第8节及相关交付复盘。开工前按已授权范围列出预期页面，不能只登记已生成页面。

修改前读取目标页最新远程HTML/截图并核对画布，与上次同步稿和本轮要求对照；保留用户独立修改。产品列表的列数与备注位置按最新需求、正式当前页面核对，不能沿用历史12列模板；交付清单声明当前受保护列。

远程Stitch交付时逐页核对真实画布、屏幕身份、HTML/截图及知识库登记，并使用最新读取快照运行`scripts/check-stitch-review-delivery.mjs`；脚本不替代实时工具和视觉核验。仅本地有稿不能声称远程交付；未采用Stitch的React预览任务不要求生成画布或运行Stitch专项。清理远程旧稿只在已授权范围内，先验证新稿与登记。

## 开发结束后

**Git 收尾强制门禁**：每轮任务完成前审查本轮精确文件及已有改动，暂存已核对文件，通过 `npm run workspace:commit -- --message "提交说明"` 提交并同步本地源码校验基线，随后推送当前分支并执行 `npm run workspace:verify`。该命令要求工作区干净并通过实际远端分支查询核对 HEAD，不能用缓存的 origin 引用代替推送证据。推送失败必须继续诊断，仍有阻塞时明确报告本地提交与远端差异，不得报告收尾完成。发布器在构建前、制品冻结前和生产部署前核验同一已推送提交，发布回执绑定源码提交。部署后产生的发布指针和现状记录须再次提交推送，再运行 `workspace:verify` 完成发布收尾。保留其他任务改动，不能为了干净工作区丢弃或混入未经审查的文件。

实质开发或故障处理只将可复用教训合并到已有 `docs/development/开发与验证规范.md`、`docs/retrospectives/README.md` 或对应运维规则；不要按每轮日期新建复盘。视频制作内容已移出本应用项目，不再维护相关工作流或复盘入口。同主题优先更新已有复盘，不以每轮测试数量拆新篇；使用 `docs/Templates/开发复盘模板.md`，记录触发条件、根因、处理、实际验证与剩余问题，并更新复盘索引。只有已验证且有适用条件的经验才能回流开发或运维规范。

**强制任务收尾 Gate：验收后历史文档治理。** 每个P0～P7、B1～B3或其他开发任务在报告“完成”前，必须记录：验收范围/证据、未完成Gate、当前唯一状态文档、对应过程/复盘的`保留｜归档候选｜不适用`判定。只有**该任务所需验收全部通过**，或**旧记录已被正式新专题替代且独有约束与未完成Gate完整转移**，才能列入候选。先提炼规则并修复入口，取得仓库外逐文件SHA256可恢复备份，然后使用`node scripts/check-fabric-v2-doc-archive.mjs <review-plan.json>`只读核验；不通过不得移出。实际删除/移动仍受本次清理白名单与权限约束，不能因单测绿、无人引用或时间久自动删文档。详情见[知识维护规则](docs/maintenance/知识维护规则.md#任务完成后的强制归档-gate)。

## 清理与更新

更新现有文档，不复制第二套知识库。删除被替代文档前提取独有约束、更新引用并记录替代位置；保留仍未实现的独有批准方案。运行数据、客户数据、媒体成片、本机配置不属于旧知识，禁止随知识库清理删除。不得在文档保存密钥或敏感数据。详见 `docs/maintenance/知识维护规则.md`。
