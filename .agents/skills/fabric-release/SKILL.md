---
name: fabric-release
description: Use for Fabric 发布预检、全量回归原因分析、直接发布上线、进度核查、故障恢复或回退。仅咨询只读。普通开发不启动部署，原生小程序发布另按对应流程。
---

# Fabric 发布判定

以 [统一发布工具](../../../docs/operations/统一发布工具.md) 和真实计划为准。调用本流程不授予生产权限。

1. 先辨别意图。进度或断线用原 Job、发布 ID 的 progress 或 status，不重新运行。追溯历史读取原 ID 的 report、计划及回执。区分实际生产版本、远端提交、本机改动和旧失败记录。仅问原因时在给出证据后结束。
2. 新候选先以实际迁移参数执行只读 `npm run release -- plan --summary`，不预加 --full-ui。相同候选已有有效计划直接复用。核对基线、候选、当前任务与累积改动。缺少 sourceReviewPending 对应审核、missingChecks 必测文件、missingMigrations 登记或备份证据时先补齐，禁止用扩大测试替代。
3. **回归确认门禁**：任何发布回归（含首次 release self-test）先用只读 plan --summary 输出具体文件/标题、P0/P1、单测/专项、预计耗时、排除与复用依据；候选模块仅供分析，未解析到具体用例须按真实引用逐文件登记 `--regression-scope artifacts/release-scope-review/NAME.json`，可用 `--regression-inventory` 只列候选不执行。把最终清单发给用户，明确同意后传 `--confirm-regression KEY`；工具显示 key 不代表同意，不能自行填充。基线、源码、迁移、执行清单变更须重新确认。相同批准计划可用 self-test 生成正式可复用证据，run 不重复执行该同输入检查；开发三层自验仅在原始报告、回执、输入完全一致并逐项匹配 P1 时允许复用；按清单区分实际执行与复用，P0 仍执行，证据变化停止并重新确认。none 保留工程与构建检查。scoped 核对公共 P0 和受影响 P1。full 先按 automaticReason 或 reason 查新增删除、未映射、共用入口、构建证据和迁移。只修正已验证的精确映射并重算。自查 importReview、triggerFiles、blockers 和 uiEvidence，主动补齐实际验证材料并重算。仍需全量时说明剩余理由、局部替代方案和预计成本，单独询问用户并等明确同意。直接上线、历史授权和确认码均不算同意。禁止自批或绕行。获准后才可传 --full-ui --confirm-full-ui 加对应确认码，候选、基线或迁移变化必须重新确认。P2 专项另验。不得伪造基线、改历史回执或缩小未经审查的候选。
4. 生产须用户独立授权。实查已推送提交、批准的 UI 与同一候选。根据统一工具选择贯穿或分段方式，不重复构建。检查目标身份、备份、加密离机、必要的隔离恢复演练和回退条件。真实库写入及回退按授权边界执行。结果未知先 status。只读计划不得触发线上操作。
5. 核对服务端与独立公网结果，界面按规范记录生产只读检查。提交推送发布指针和现状并执行 workspace:verify。反馈发布 ID、源提交、验证范围、耗时与遗留项。与开发同一任务复用 RUN，独立发布按项目规则记账，真实使用时 finish 加 --workflow skills。
