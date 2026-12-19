---
name: fabric-miniapp-ui
description: Design, review and fix Fabric's WeChat mini program (miniprogram/ gallery, 展厅底栏, 选样册, 我的) with platform-correct touch targets, safe areas, image budgets, state completeness and aria rules; use for any miniprogram WXML/WXSS/JS or 后台小程序展厅 UI work.
---

# Fabric Miniapp UI

面向 `miniprogram/`（歌朗印花面料展厅）与后台「小程序展厅」入口的 UI 设计、评审与修复。业务事实仍以 `docs/project/项目需求总览.md` 的 MINIAPP-01~03 为准；本技能只固化平台约束与验收口径，不授权部署、真机自动回归或需求扩张。

## 先确认边界

复用 fabric-development 的路由与记账。原生 WXML/WXSS 不套用网页 P1-lite 或 Playwright 验收。后台网页涉及展厅时才叠加网页设计与 QA。微信色卡分享 H5 不属于原生小程序。

- 仅涉及微信色卡分享 H5 时读 `docs/ui-design/wechat-card-share.md`；内部后台沿用 `fabric-ui-design`。
- 小程序没有独立测试环境：真机回归由用户手动执行。不得声称已做真机验证。
- UI 改码前确认 ui:preflight 通过，按共用流程统一收尾。

## 平台约束（WXML/WXSS）

- 尺寸用 `rpx`（750 设计宽）；只有需要物理尺寸的地方用 `px`：热区、字号阶梯上限、`createSelectorQuery` 返回值、安全区。
- 触控热区 ≥44×44px（≈88rpx）。视觉图标可以小，热区用 padding/`min-height` 撑开；`.chip`、关闭按钮、文字链接最常偏小。
- 安全区：固定底栏/弹层底部用 `env(safe-area-inset-bottom)`；页面容器保留 `padding-bottom` 抵消固定底栏，弹层打开（底栏隐藏）时把该留白清零，否则出现死区。
- `scroll-view` 滚动方向必须定高，否则不滚；`swiper` 内避免重绘整列表，`skip-hidden-item-layout` 只在布局稳定时开。
- `setData` 只发变化字段，避免定时器里全量下发；轮播/手势类高频更新按帧合并。
- `image` 必须给 `mode`；首屏大图给固定宽高比容器，避免 `widthFix` 加载后跳动。
- 弹层用 `catchtouchmove` 阻断穿透滚动，关闭后恢复页面滚动。

## 图片与带宽

服务端变体宽度（`server/miniapp/workImages.ts`）：`cover 640`、`theme 800`、`view 960`、`detail 1600`、`thumb 320`、`detail-thumb 240`。水印只合成在 `detail/view/detail-thumb`。

- 按「展示像素 × DPR」选最小够用变体：全宽封面 ≥640，3x 屏偏软时提变体，而不是给 CSS 加锐化。
- 点开预览必须用不小于当前展示清晰度的变体；用 `view` 做预览而主图是 `detail` 属于降级，禁止。
- 媒体响应是 `private, no-cache`：每次进页都会重新下载。首屏图数量、列表缩略图批量接口（`/work-thumbnails`，每批 ≤40）要克制。

## 状态完整性

每个异步区块都要有：加载态、空态（说明为什么空）、错误态 + 重试按钮、不可用态（置灰 + 文案说明原因）。

- 加载态只做骨架或一行文案，不要留白让用户以为页面坏了。
- 失败不得清空用户已填内容；重试要复用用户输入。
- 提交按钮在请求中 `disabled` + `aria-busy`；同一笔提交用互斥标志防重复。

## 数据一致性

- 提交内容以**当前界面状态**为准，不以历史草稿为准；草稿只用于复用幂等键（`requestId`），内容变化必须换新 `requestId`。
- 客户端先做与服务端一致的上限校验（如选样 100 个配色），避免服务端 `invalid_input` 被误报成「请检查公司名称」。
- 列表 `wx:key` 用稳定业务 id，不用数组下标拼接。
- 计数文案与真实语义一致：配色数不能写成「作品数」。

## 无障碍

- 微信用 `aria-label` / `aria-role` / `aria-hidden` / `aria-pressed`；`role`、`aria-modal` 不是微信标准属性，写了可能无效。
- 弹层打开时给页面主体 `aria-hidden`，关闭按钮有可读标签；图标按钮必须有 `aria-label`。
- 触控目标之间有足够间距，不要把移除热区叠在缩略图上。

## 真机回归清单（按影响选取，由用户执行）

1. 首页：精选轮播手势、暂停按钮、主题滑动、下滑到主题墙。
2. 作品集：筛选、搜索、切主题、返回后筛选与滚动位置是否保留。
3. 详情抽屉：配色切换、底布切换、点图放大清晰度、加选样册。
4. 选样册：增删、不可选置灰、提交（成功/网络失败/部分下架）。
5. 我的：登录、历史选样分页、改单。
6. 底栏：切换是否即时、结果页是否正确显示/隐藏。

## 交付

给出改动文件、`node --check`/单测结果、浏览器或开发者工具截图、真机未验证的明确声明。静态检查通过不等于视觉验收，视觉通过也不等于真机通过。
