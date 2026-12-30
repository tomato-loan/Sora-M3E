# 更新日志 / Changelog

空盒 Sora 的版本号独立于 Cloudreve。每个版本都注明它所基于的 Cloudreve 版本。
Sora versions are numbered on their own; each entry names the Cloudreve release it is built on.

## sora v1.0.0 — 2026-12-30

基于 Cloudreve 4.20.0（`4ed77c1`）与 cloudreve/frontend `092c1f5`。这是空盒 Sora 的第一个版本，包含相对 Cloudreve 社区版的全部改动。
Built on Cloudreve 4.20.0 (`4ed77c1`) and cloudreve/frontend `092c1f5`. The first Sora release, covering every change from the Cloudreve community edition.

### 新增 / Added

- 每日签到领取存储空间，空间一直累计（设置项 `sora_checkin_*`，表 `sora_checkins`）。
  Daily check-in that adds storage, kept cumulatively.
- 站内信与全体公告，管理面板“站内信”页发送并查看已读情况。
  In-site mail and announcements to everyone, sent from the dashboard with read status.
- 第三方登录：OIDC、GitHub、QQ 互联，可自动注册、同步头像，用户可在设置中绑定或解绑。
  Third-party sign-in (OIDC, GitHub, QQ) with auto sign-up, avatar sync and account binding.
- 增值服务：积分、容量包、可购买的会员用户组（到期退回原组）、兑换码、订单，易支付（EPay）在线付款与积分支付，支付回执邮件。
  Value-added services: points, storage packs, purchasable membership groups (reverted on expiry), redeem codes, orders, EPay and points payment, receipt email.
- 付费分享：分享可按现金定价出售，分享者按分成比例获得积分，支持匿名在线购买。
  Paid shares priced in cash; sharers earn points from each sale; anonymous purchase.
- 存储：用户组可配置多个存储策略与负载均衡策略，文件夹可指定存储策略，新增“迁移存储策略”任务，用户可选择节点。
  Storage: several storage policies and load-balanced policies per group, per-folder policy, storage policy relocation task, node choice for users.
- 注册与账号：注册邮箱域名白名单/黑名单、新用户默认快捷方式、容量超额提醒邮件与冻结缓冲期。
  Sign-up email domain allow/block lists, default shortcuts for new users, over-quota reminder email and freeze grace period.
- 站点公告弹窗（内容变化后重新弹出）、侧边栏反馈与论坛入口。
  Site announcement pop-up (shown again when it changes), feedback and forum links in the side bar.
- 审计日志（管理面板“事件”）与分享举报处理（“滥用举报”）。
  Audit log (dashboard Events) and share abuse reports.
- 官网首页：头图、真实界面截图、功能展示、盒子商店、常见问题、开源区（仓库星标、许可证、访问仓库分割按钮、网盘下载）、站长。
  Public home page: hero, real screenshots, features, shop, FAQ, open-source section (stars, license, repository split button, cloud drive download) and site owner.
- 侧边栏“关于”页面（标题随站点名称）：站长昵称、头像、介绍与社交链接，全部在“参数设置 → 站点信息”中配置，社交图标可在图标选择器中挑选。
  "About" page in the side bar (titled after the site name) with the owner's nickname, avatar, introduction and social links, all configured in Settings → Site information.
- 图标选择器：按图标集浏览或全局搜索（数据来自 Iconify），用于社交链接、自定义导航、文件图标与自定义属性。
  Icon picker that browses icon sets or searches all of them (data from Iconify), used for social links, custom navigation, file icons and custom properties.
- 管理面板“概况”新增空盒 Sora 区域：版本、所基于的 Cloudreve 版本、改版开发者、仓库与文档、更新日志；Cloudreve 信息与公告合为一块。
  Dashboard summary gains a Sora block (version, Cloudreve base, developer, repository, docs, changelog); Cloudreve info and announcements are joined into one block.

### 优化 / Improved

- 前端整体按 Material Design 3 Expressive 重新设计：动态主题色（7 种）、浅色/深黑/跟随系统、形状库与形状变形、弹簧动效、连接按钮组、分段列表、M3E 滑块与进度条、页面转场（View Transitions）。
  Frontend redesigned in Material Design 3 Expressive: seven accent colours, light/black/system modes, shape morphing, spring motion, connected button groups, segmented lists, M3E slider and progress, page transitions.
- 手机端：顶栏菜单抽屉、锚定弹出菜单、居中对话框、全屏搜索、文件列表按屏宽收窄、新建按钮滚动时收起。
  Phone layouts: menu drawer, anchored menus, centred dialogs, full-screen search, narrower list columns, a FAB that hides on scroll.
- 界面文案改为简短白话，不再用点号拼接词组；三封空盒邮件模板文案重写。
  Interface copy rewritten as short plain sentences; the three Sora email templates rewritten.
- 性能：入场动画限量错开、长列表 content-visibility、触屏不做悬停变形。
  Performance: capped entrance staggering, content-visibility for long lists, no hover morphing on touch screens.

### 修复 / Fixed

- 手机上点开任务里的文件路径预览后，预览一直不关并锁住页面滚动，导致所有页面都无法滑动。
  On phones, the file path preview in a task stayed open and locked scrolling on every page.
- 存储策略迁移任务进度中显示 `setting.transferringRelocateDes`、`setting.relocateFinishing` 等原始翻译键。
  Raw translation keys in the storage policy relocation progress.
- 按钮、菜单项长按时圆角回弹变直角；电脑上官网无法上下滚动。
  Pill corners overshooting to square on long press; the home page not scrolling on desktop.
