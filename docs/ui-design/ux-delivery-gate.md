# Fabric UI/UX Gate（新 UI 开发强制工作流）

**后台页面先验收桌面端，再适配手机端。** 桌面方案迭代只做桌面开发、预览和定向验证。用户明确确认桌面功能与布局两项均通过后，才开始手机适配与窄屏验证。自动测试通过、收到下一轮修改意见或预览已生成均不能替代用户确认。桌面阶段保留现有手机实现，不逐轮同步、不采集手机截图、不复用旧图冒充新版验收。以下跨端交付要求用于确认后的完整验收，桌面阶段标记手机待适配，禁止据此声明跨端完成或可发布。


**唯一 UI 交付门禁**：适用于新建或明显改动的 Fabric Web UI。业务规则只读取[唯一需求总览](../project/项目需求总览.md)，复用[fabric-ui-design](../../.agents/skills/fabric-ui-design/SKILL.md)；此流程不授权生产部署。

## 按风险级别执行
P1-lite 只核对实际页面的一个相关视口与精确样式 diff；P2/P3 才按实际影响组合视觉、交互及浏览器证据。实际视觉核对方法见[单轮页面审查方法](ui-page-visual-review.md)，具体检查项只在[UI清单](ui-review-checklist.md)维护；普通字段修改不强制A/B。
先依 [内部效率与客户分享定位](product-positioning.md) 判定页面类型：内部操作/色卡链接客户展示。内部页面不借客户展示名义添加大 Hero、营销介绍或无关图片；客户页不泄露内部管理字段。
1. **理解实际任务**：先确认当前源码和最新要求，写清操作者、目标、最短操作路径，列出旧页面已批准的内容。
2. **设计前**　按[新会话检查](#新会话检查与单轮完成门禁)加载适用技能。P2/P3 新建或明显改版另查 ui-page-visual-review.md、ui-review-checklist.md，重大调整按需使用 ui-ux-pro-max、frontend-design、web-design-guidelines。记录筛选、弹窗、空态、错误、取消和键盘行为。
   - **按风险交付**：P1-lite 仅限现有 CSS/SCSS/SASS/LESS 文件的纯样式修改，使用实际页面一个相关视口截图与差异审查，不制作独立 HTML 预览、不跑 Playwright；TSX/JSX、布局结构、按钮/表单/交互规则均至少 P2。P2/P3 新建或明显改版才交付可交互预览，桌面/窄屏复用当次候选的正式组件及 CSS；只有用户确需比较方案时才做 A/B。
3. **实现**：内部后台先执行 [Fabric UI 查库与补库流程](README.md#fabric-ui)。记录控件映射，有缺口先入库并经用户验收，再接业务页。沿用适用的数据 model；复杂弹窗优先采用成熟 accessible primitives；没有明确必要不换整套 UI 框架。
4. **浏览器证据（P2/P3）**：使用 Playwright + 预构建的隔离本机静态评审页面，按受影响 spec 执行定向检查，覆盖主路径及必要的空态/关闭/焦点/窄屏。P1-lite 不改变行为，使用一个相关视口截图和精确 diff 复核；一旦发现 TSX/JSX、事件、状态或数据变化，立即升级 P2。代码检查不是视觉接受。
5. **验收报告**：P2/P3 按[UI 清单](ui-review-checklist.md)分别记录视觉、浏览器和工程 PASS / FAIL / 未验证；P1-lite 必须有一个真实截图、精确变更文件清单、样式-only 声明和 diff-review 证据。任何必要证据缺失均 NO-GO；P1-lite 不得用于行为变更。
   - **双重关卡**：视觉评审检查层级、留白、文字尺寸、色彩对比、素材真实性及桌面/手机截图；交互测试单独记录主路径、取消/失败、键盘、焦点和响应式行为。两者分别给出 PASS/待批准/FAIL，不能互相替代。
6. **用户验收与发布**。发布验收页由已接入实际业务入口的正式组件和 CSS 构建，使用脱敏数据或授权测试环境。按本节风险等级和实际设备影响核对确认稿；P1-lite 不做双端逐屏核对，P2/P3 也不默认全量回归。登记验收页摘要、候选提交与用户确认。用户说“可以上线”后发布同一候选；若页面、交互或接线发生变化，先更新候选并重新交付验收。独立方案稿只用于讨论设计。

## 可交互页面证据

- P2/P3 每个受影响流程都要有可打开的预览入口；同一页面能覆盖多个流程时复用它。预览覆盖本次改动的主要操作、必要的取消/确认/错误或空态及窄屏操作。P1-lite 不创建交互预览。
- P2/P3 将交付的 HTML 快照保存在 `artifacts/` 候选目录，`interactivePreviews` 记录 `{path, sha256, delivery}`，浏览器证据用 `previewSha256s` 绑定实际预览。P1-lite 只保存一个真实 PNG 与 diff-review 证据，不生成 HTML。
- `ui:verify` 检查入口文件、摘要、交付链接和浏览器证据的对应关系。用户确认仍由用户本人给出。截图可辅助查看布局，不能替代可操作入口。
- 微信小程序原生页面改版用微信开发版预览码交付真机验收，明确记录验收对应的提交和版本。按[微信小程序发布流程](../operations/统一发布工具.md#微信候选与签名轮换)处理预览环境、提审和发布。

## 工程级 UI Gate 接线

活动发布器 `scripts/release/cli.mjs` 的普通 `prepare` 按源码变更识别 UI Gate。P2/P3 浏览器前端源码更改时，先核对同版本两张以上页面或弹窗截图及与前次已核验版本一致的评审范围，再按[统一发布工具](../operations/统一发布工具.md#自动浏览器验证范围)选择并执行浏览器检查；P1-lite CSS-only 变更使用一个相关视口截图，不执行无关 Playwright 页面套件。定向和完整回归均需保留各自对应的视觉证据。可交互预览、视觉与浏览器证据绑定同一候选。用户确认后才启动生产发布。


## 新会话检查与单轮完成门禁

**唯一规范来源**：`D:/fabric` 的本文件、相关 UI 规范和项目技能；当前 workspace 为 `.`，根目录就是正式业务源码。preflight 按实际指针和 SHA256 核验，禁止凭旧内嵌工作区路径判断源码归属。

1. **每个 UI 任务编码前**执行 `npm run ui:preflight`；检查失败为 NO-GO。只有明确授权的 `--sync` 可同步规范。P1-lite 只查匹配的样式规则；P2/P3 加载 `fabric-ui-design`、`fabric-ui-ux-qa`，重大视觉调整再按需加载专家设计技能。工具不可用须说明，不能虚报已加载。
2. **正式组件同轮评审**：P1-lite 核对一个相关真实视口和 CSS diff；P2/P3 核对正式页面及受影响弹窗，按响应式影响审查桌面/窄屏，Playwright 覆盖主路径、取消、Esc、焦点、失效和未保存草稿，执行受影响定向测试与必要构建。不能只验孤立样板或用 build PASS 代替视觉审查。
3. **先核对并更新候选源码清单**：先运行 `node scripts/ui-workflow-gate.mjs inspect` 区分 `source-refresh-required`（清单过期，列出遗漏/变更UI）、`review-required`（清单已新鲜，需相应评审）和 `no-ui-changes`（与已核验发布无UI差异）。`verify/template` 在使用评审前会核对实际全部UI源码，不允许旧清单漏记新增文件；实际UI与候选及已发布版本均一致时，`verify` 返回 `required:false`，不复用旧报告冒充本轮评审。进入活动工作区执行 `node scripts/release/source-automation.mjs inspect` 查看全部变更；人工逐个核对后执行 `node scripts/release/source-automation.mjs accept <inspect列出的全部精确变更路径>`（必须完整审查，拒绝自动接受未知文件）。确保 `sourceManifest` 指向本轮候选完整源文件身份，且上一已验证发布的源码清单可读；旧指针、过期快照不能进入交付。报告必须覆盖候选相对已验证发布的**全部**前端变更文件，不能只挑几个已经测试的路径。
**P1-lite 模板例外**：仅对已存在的纯样式文件使用 `npm run ui:template -- --lite --page 页面名称 --file src/...css`。只需一个相关视口 PNG、`visual.viewport`、`scopeConfirmation=visual-only-no-behavior-change` 和真实 diff-review 证据；不要求交互预览或浏览器证据。此例外不适用于 TSX/JSX、结构、交互、数据或 API 改动。

4. **P2/P3 自动创建未通过的报告模板**：`npm run ui:template -- --page 新建单据 --file src/components/.../File.tsx`（多个实际变更文件重复 `--file`）。生成 `artifacts/ui-workflow/<评审标识>.json`，初始均为 not-verified，**不得直接当 PASS**。填入实际评审人、独立视觉 PASS 与至少两张真实 PNG（必须同时覆盖桌面宽 ≥1000px、窄屏宽 ≤600px，可另含弹窗），`visual.screenshots` 的每项为 `{\"path\":\"artifacts/...png\",\"sha256\":\"真实文件SHA256\"}`；浏览器测试 JSON 含 `checks` 非空数组和 `errors` 空数组，`interaction.browserEvidence` 与 `interaction.browserSha256` 对应实际文件；`engineering.evidence` 每项为 `{\"path\":\"artifacts/...log\",\"sha256\":\"真实文件SHA256\"}`，至少一项，保存测试/构建日志并禁止事后无痕替换。`uiRulesSha256`、`candidateManifestSha256`、`uiSourceSha256`、`reviewIdentity` 均由模板初始写入，审查后不得擅自重写以绕过过期证据。评审标识绑定已验证发布基线、候选清单内容和 UI 规则，Git 提交只刷新清单提交元数据时沿用同一报告。发布器直接封存并收录已核验报告，另行运行浏览器回归。用户签收只能是 `pending` 或 `not-attested-by-tool`，`unverified=[]` 且 `releaseReady=false`；任何证据状态不满足均 NO-GO。
5. **任务完成前**执行 `npm run ui:verify`。已完成实际审查并填好的PASS报告可运行 `npm run ui:seal` 保存候选专属截图快照；seal先验证整份证据，只修改快照路径，不提升任何未通过状态，也不代签用户接受。统一发布器在完整浏览器回归前自动seal，回归后再次verify，防止通用截图被覆盖造成重复准备。它验证规范/技能 SHA、候选与已发布清单的 UI 变更范围、UI 文件 SHA、截图/浏览器/工程证据及状态，缺失/过期/FAIL 一律 NO-GO。脚本仅可将工作流标为本地候选已检，不会代替用户签收，报告 `userAcceptance` 必须保持 pending 或 not-attested-by-tool，`releaseReady=false`。
6. **发布前**现有统一发布器 `scripts/release/cli.mjs prepare` 强制运行只读 preflight，以及 UI 变更时的 `ui:verify`。保留源码绑定的视觉证据，浏览器按实际范围重新执行并记录结果。纯后端任务单独记录实际选中的浏览器验证范围。生产部署仍需用户明确授权。

**命令边界**：`npm run test:ui:workflow` 测上述新门禁；`npm run test:ui:ux` 是根目录正式浏览器回归；当前从唯一根目录执行同名命令。新页面的视觉/交互报告和用户生产验收各自记录，不能互相代替。

## 微信客户分享验收专项

仅对公开的 `/c/` 色卡分享客户页面，优先 iOS/Android 微信中 375～430px 常见屏宽：首屏花型/色卡身份、配色快速定位、受控三类图、点击大图/返回、响应式安全区、懒加载及缺图/失效状态；Playwright UA 与触屏模拟只作为前置测试，**微信真机未测不得标记微信验收 PASS**。具体见 [微信 H5 专项](wechat-card-share.md)。

## 可执行命令
- `npm run test:ui:ux` — 本机 Edge + 预构建静态 mock 回归（端口52992，独立输出 site-test）；不启动正式 server.ts，可与 52991 人工预览同时运行。
- `npm run test:unit` / `npm run lint` / `npm run build` — 按实际改动范围在受保护工作区串行验证。
- UI 规范检索：`python .agents/skills/ui-ux-pro-max/scripts/search.py "modal dialog accessibility" --stack react`。

任何分享/复制前先确认 URL 来源、公开可达性与授权。禁止用 demo 链接冒充生产链接。
