# Fabric V2：GitHub 远端构建与安全部署门禁

本页说明仓库当前 GitHub CI 配置与部署边界；当前应用已发布，状态见[项目现状](../project/项目现状.md)。CI 工作流没有自动部署任务，不代表应用尚未上线。

## 已纳入审查分支的远端 CI

工作流：.github/workflows/fabric-v2-review-build.yml，运行环境 ubuntu-24.04 / Node 24。

- `master` 推送及目标为 `master` 的 PR 均由一个 review 工作流执行，并保留隔离可写工作台构建、正式制品排除校验、HTML 结构校验；core 工作流只处理原历史分支推送。当前开发分支 `codex/fabric-single-root-20261024` 及原审查分支的推送仍运行 review 工作流，推送验证与 PR 的合并提交验证分别留证。若未来启用必需状态检查，以实际 review 运行生成的检查为准，不引用已退役的 core PR 检查。
- npm ci 安装 package-lock.json 精确依赖，运行离线安全契约检查、npm run test:unit、后端/前端/脚本三个分片 TypeScript 检查、B1/B3 边界 TypeScript 检查、文档导航与 npm run build。 后端 TypeScript 分片显式加载 `scripts/release/sql.d.ts`；小程序迁移的 SQL 文件仍由实际构建器处理，不新增重复类型声明或放宽类型检查。
- 成功时发布短期（7天） dist 审查制品，不上传 sourcemap、.env、数据库、上传文件或其他本机配置。
- Token 仅 contents: read；Checkout 不持久化凭据。**没有 SSH/COS/MySQL 凭据、环境声明或部署任务**，远端构建不会修改 /opt/fabric、PM2 或现有 fabric_db。
- 本地与 GitHub Ubuntu 的行为可能不同；必须以 GitHub Actions 实际 run 的日志和可下载产物确认远端成功，不能把本地绿色伪装成 GitHub 绿色。

操作：推送对应分支之后，打开 [GitHub Actions](https://github.com/llcz000/fabric/actions) 检查 Fabric V2 review build (no deploy) 的 run/日志/制品。工作流只存在于开发分支时，自动推送触发是首选；手动 workflow_dispatch 要求工作流先存在于默认分支，故当前未配置手动触发。

## 如需引入 GitHub CD

GitHub runner 可以编译并校验制品。若启用 CD，仍应将同一精确 Git SHA 的冻结制品传入独立暂存区，再由[统一发布工具](统一发布工具.md)原子更新 `/opt/fabric/dist/` 并定向重启 PM2 `fabric`。生产运行目录固定为 `/opt/fabric`，运行配置、持久 uploads、Excel 模板及 COS 配置由线上独立维护。

部署前必须获得实际目标的独立审查与签收：

1. **代码门禁**：PR 审核通过，远端 CI 实际全绿，分片 TypeScript 的资源限制有正式说明，精确 Git SHA 与制品哈希可核对；最好补齐原始单一 lint OOM 问题。
2. **P1 数据与回滚**：核实目标数据库身份/当前 schema、只读差异清单；先做可恢复的生产备份和实际恢复演练，得到迁移、回退负责人批准。禁止把 CI 当成任何生产数据库 DDL 许可证。
3. **P2–P6 业务**：在经批准的**隔离预发布**服务/独立测试 MySQL 实测角色、三库真实 CRUD/COS、七页 UI、xlsx 事务、三个单据的历史回读/打印；不允许在当前业务库测试破坏性场景。
4. **P7 切换**：真实账号端到端/P95 验收通过，准备旧 API、PM2、静态资源、数据库、媒体各自回滚路径；使用 GitHub production 环境的人工审批与分支限制（仓库套餐可能影响规则能力），且应禁止自助审批/管理员绕过。
5. **上线与复核**：仅在业务负责人明确签收后的独立部署执行中更新 /opt/fabric；检查 /api/health 的 storage=mysql、账号隔离、实际业务 API、附件、打印与关键性能，并能按统一发布工具回退程序；V2 新数据产生后不得恢复旧可写应用或覆盖数据库。

当前 GitHub 工作流**刻意没有** deploy job、生产 Secret、workflow_dispatch、SSH、PM2 指令或数据库初始化；后续不得仅添加一次 SSH 远端命令就称作安全自动部署。

## 历史证据与当前风险核查

10-17 的 CI 成功、失败修复、依赖升级及漏洞数量是历史快照，原件已存[恢复包](../maintenance/文档整合与恢复.md)，不作为当前风险数量或未上线结论。精确依赖取 package-lock.json；只有实际运行的审计才能报告当前风险，不能为清理文档启动网络审计或伪造安全通过。

正式入口是否装配由只读一期检查核对；生产签收按对应版本、环境及证据判定，不要求源码已接线的当前版本仍报告“未接线”。CI 不含部署 Secret，新增 CD 需单独设计和明确授权；日常发布使用[统一发布工具](统一发布工具.md)，不另造一套手工日期脚本。
