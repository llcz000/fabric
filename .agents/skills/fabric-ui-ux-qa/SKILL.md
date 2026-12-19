---
name: fabric-ui-ux-qa
description: Fabric P2/P3 网页交互及视觉验收，验证真实入口和定向浏览器证据。已有纯样式 P1-lite、原生微信小程序和纯后台逻辑不触发。
---

# Fabric UI/UX QA Gate
复用 fabric-development 的计划和源身份。P1-lite 仅核实一个视口、差异及行为不变，使用 lite 模板和 ui:verify 后结束。P2/P3 按实际改动验收。

Start by classifying the screen against `docs/ui-design/product-positioning.md`: all Fabric business workspaces are **internal productivity UI**; only a color-card public share link is **customer presentation UI**. For internal changes prioritize task steps, density, continuity and minimal regression scope. A/B visual prototypes are optional for major redesigns, not mandatory for routine feature work.

Read `docs/ui-design/ux-delivery-gate.md` and `docs/ui-design/ui-review-checklist.md` plus current related business requirements. The UI UX Pro Max, Web Interface Guidelines and Fabric UI Design skills provide guidance; passing a lint/build alone does not prove UX.

For any new or significantly changed UI, first evaluate a real rendered desktop/mobile page for visual hierarchy, typography, color contrast, content/image priority, action clarity and appropriate professional brand quality. For a major layout redesign with an unresolved visual direction, optionally compare A/B layouts and submit evidence for user approval; passing a browser test is NOT visual acceptance. Then add an applicable Playwright case with real browser interactions, check main task, empty/error/cancel/focus behavior and 360px layout. Reuse an existing matching case first. Run Playwright only for the affected spec and cases. Inspect screenshots and traces. Use ui:template and ui:verify. Record visual, interaction, API and deployment evidence separately. Missing or failed evidence is UX NO-GO.

This Skill does not authorize production release, clean dirty repositories or invent public share links.
