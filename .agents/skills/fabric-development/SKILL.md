---
name: fabric-development
description: Use for Fabric 项目功能开发、修复、界面调整、工程文档和流程整改，从定位到验证和 Git 收尾。纯问答、营销素材、单独上线和查询发布状态不触发。
---

# Fabric 开发

只在 D:/fabric 使用。先对照 AGENTS.md 和 [开发规范](../../../docs/development/开发与验证规范.md)。同一轮沿用已核实的范围、计划、RUN、Job 和证据，以下各步只补未完成部分。

1. 用一句话明确用户目标和可复现的成功条件。查现有改动及真实入口，先找可复用实现。需求变更按知识维护规则先做影响分析。仅评估时不擅自改码。
2. 按实际路径运行 `npm run change:plan -- <ID或路径> --kind <类型> [--file 相对路径]`。查看 tier、skills、selectedTests 和 releaseReview。用 dev-feedback begin 记实际等级和类型，保留 RUN。文件范围变化时重算，勿重复开账。
3. skills 是路径提示。按任务语义补缺、去重。业务事实查唯一需求。产品主数据先查 fabric-product-master-v2。网页 P2/P3 界面改动由 fabric-ui-design 设计、fabric-ui-ux-qa 验收，小程序原生页面查 fabric-miniapp-ui。P1 现有纯样式只查命中规则和 lite 证据。所有 UI 改码前 ui:preflight。各专项共用同一次计划、记账和提交。
4. 先复现再最小修改。只执行 selectedTests 和适用专项。缺映射补聚焦测试或列明缺口。去掉排行榜角标仍属 TSX，检查次数、排序和筛选，不重新设计页面。候选及测试输入未变时沿用有效证据。不可把开发通过当发布验收。
5. 工具中断先按原 Job 查状态，环境首错停止无效后续。连续两轮失败，停止叠加补丁并重建复现。保留安全限制。问题和返工记入原 RUN。
6. 核对精确差异、审核摘要、执行只读 `npm run release -- plan`。遇到 full、缺失证据或明确发布任务交给 fabric-release 分析。未获独立授权只能预检。按项目入口提交推送并实查 workspace:verify。报告实际命令、结果、未验项及历史处置。
7. 用同一 RUN finish，真实执行本流程时加 `--workflow skills`，每次测试命令分别记 --test，失败返工用 rework。未知数据留空。五个可比任务后看报告，复发立即复查。
