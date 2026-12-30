<h1 align="center">空盒 Sora（M3E）</h1>

<p align="center"><b>基于 Cloudreve 社区版，自写实现 Pro 功能，加入官网</b></p>

<p align="center">
  <a href="https://sora.tomato.loan"><b>官网 sora.tomato.loan</b></a> ·
  改版开发者 <a href="https://github.com/tomato-loan">番茄酱诶（@tomato-loan）</a> ·
  <a href="README_EN.md">English</a>
</p>

<p align="center">
  <img alt="Sora" src="https://img.shields.io/badge/sora-v1.0.0-2f6aa6">
  <img alt="Based on Cloudreve" src="https://img.shields.io/badge/based%20on-Cloudreve%204.20.0-0b57d0">
  <img alt="UI" src="https://img.shields.io/badge/UI-Material%20Design%203%20Expressive-6750a4">
  <img alt="License" src="https://img.shields.io/badge/license-GPL--3.0-6b7280">
</p>

空盒 Sora 是基于 [Cloudreve](https://github.com/cloudreve/cloudreve) 社区版 **4.20.0**（提交 `4ed77c1`）改版的个人云盘。社区版没有的 Pro 功能由改版开发者自己写代码实现，并加入了官网首页；前端 UI 同时改为 Material Design 3 Expressive（M3E）。前后端都在这个仓库：Go 后端在根目录，React 前端在 `assets/`。

## 预览

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/site-hero.jpg" alt="官网首页"><br>官网首页</td>
    <td align="center" width="33%"><img src="docs/screenshots/site-features.jpg" alt="官网功能"><br>官网功能</td>
    <td align="center" width="33%"><img src="docs/screenshots/site-store.jpg" alt="盒子商店"><br>盒子商店</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/files.jpg" alt="我的文件"><br>我的文件</td>
    <td align="center" width="33%"><img src="docs/screenshots/appearance.jpg" alt="显示模式与主题色"><br>显示模式与主题色</td>
    <td align="center" width="33%"><img src="docs/screenshots/navigation.jpg" alt="导航抽屉"><br>导航抽屉</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/site-opensource.jpg" alt="开源区"><br>开源区</td>
    <td align="center" width="33%"><img src="docs/screenshots/about.jpg" alt="关于"><br>关于</td>
    <td align="center" width="33%"><img src="docs/screenshots/shop.jpg" alt="商店"><br>商店</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/admin-home.jpg" alt="面板首页"><br>面板首页</td>
    <td align="center" width="33%"><img src="docs/screenshots/admin-sora.jpg" alt="空盒 Sora"><br>空盒 Sora</td>
    <td align="center" width="33%"><img src="docs/screenshots/admin-settings.jpg" alt="参数设置"><br>参数设置</td>
  </tr>
</table>

## 增加的功能

**自写实现的 Pro 功能**

- 增值服务：积分、容量包、会员用户组（到期自动退回）、兑换码、订单管理，支持易支付在线付款与积分支付
- 付费分享：分享可定价出售，分享者按比例获得积分，支持匿名购买
- 第三方登录：OIDC、GitHub、QQ 互联，可自动注册并同步头像
- 存储：用户组多存储策略与负载均衡策略、文件夹指定存储策略、存储策略迁移任务、用户选择节点
- 审计日志与分享举报处理
- 注册邮箱域名白名单与黑名单、容量超额提醒与冻结缓冲期

**官网**

- 官网首页：功能、盒子商店、常见问题、开源、站长
- 侧边栏“关于”页面（标题随站点名称），站长昵称、头像、介绍与社交链接都可在管理面板设置

**其他新增**

- 每日签到领取存储空间，空间一直累计
- 站内信与全体公告，管理面板可发送并查看已读情况
- 新用户默认快捷方式、站点公告弹窗、反馈与论坛入口
- 图标选择器：浏览图标集或全局搜索（数据来自 Iconify），用于社交链接、自定义导航、文件图标和自定义属性
- 管理面板概况加入空盒 Sora 版本信息和更新日志

**修复**

- 手机上点开任务里的文件路径后，所有页面都无法滑动
- 存储策略迁移任务进度显示原始翻译键

完整记录见 [CHANGELOG.md](CHANGELOG.md)。

## Material Design 3 Expressive（M3E）前端

前端 UI 按 [M3 Expressive](https://m3.material.io/blog/building-with-m3-expressive) 规范重做：动态配色、M3E 形状与形状变形、弹簧动效、连接按钮组与分段列表等新组件，手机端排版重新整理，覆盖用户端、管理面板和官网。

> **AI 辅助开发声明**：本项目的改版代码在开发过程中使用 **Claude Opus 5.5** 辅助编写与审查，所有改动均由改版开发者确认、测试后合入。

## 版本与来源

| 项目 | 说明 |
| --- | --- |
| 空盒 Sora 版本 | sora v1.0.0（见 [CHANGELOG.md](CHANGELOG.md)） |
| 上游后端 | [cloudreve/cloudreve](https://github.com/cloudreve/cloudreve) 标签 `4.20.0`，提交 `4ed77c12b03fc4bba6b42cc06b941e35166aa2ad` |
| 上游前端 | [cloudreve/frontend](https://github.com/cloudreve/frontend) 提交 `092c1f54dfbead46213fc7d389283d8528779fc9`，改版后放在 `assets/` |
| 许可证 | GPL-3.0，与上游相同，见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE) |

程序内部的版本号仍是 Cloudreve 的 `4.20.0`（数据库迁移和静态资源校验依赖它），空盒 Sora 的版本单独记为 `sora v1.0.0`，显示在管理面板“概况”里。

## 部署

详细步骤见 **[docs/deploy.md](docs/deploy.md)**，这里是最短路径。

### 1. 从源码编译

需要 Go 1.26、Node.js 20 以上、Yarn 1.x、zip。

```bash
git clone https://github.com/tomato-loan/Sora-M3E.git
cd Sora-M3E

# 前端：编译并打包进后端（版本号必须是 4.20.0，和后端一致）
bash .build/build-assets.sh 4.20.0

# 后端
CGO_ENABLED=0 go build -trimpath -ldflags "-s -w \
  -X 'github.com/cloudreve/Cloudreve/v4/application/constants.BackendVersion=4.20.0' \
  -X 'github.com/cloudreve/Cloudreve/v4/application/constants.LastCommit=4ed77c1-sora'" \
  -o cloudreve .
```

得到的 `cloudreve` 是单个可执行文件，前端已经内置。

### 2. 运行

```bash
mkdir -p /opt/sora && cp cloudreve /opt/sora/ && cd /opt/sora
./cloudreve          # 首次启动生成 data/conf.ini 和 SQLite 数据库，默认监听 :5212
```

浏览器打开 `http://服务器IP:5212`，第一个注册的账号就是管理员。生产环境请配置 systemd 和反向代理（HTTPS），见部署文档。

### 3. 从 Cloudreve 4.20.0 升级

数据库直接兼容：空盒 Sora 的数据表和设置项在启动时自动创建，不改动 Cloudreve 原有的表结构。升级前先备份 `data/` 目录和二进制文件，停止服务，换上新的 `cloudreve`，删除旧的 `data/statics`（如果你导出过静态资源），再启动即可。回退时换回原来的二进制即可运行，空盒新增的数据留在库里不影响 Cloudreve。

## 目录

```
.            Go 后端（Cloudreve 4.20.0 + 空盒 Sora）
assets/      React 前端（cloudreve/frontend + 空盒 Sora）
pkg/sora/    空盒 Sora 新增的业务：签到、站内信、增值服务、单点登录、审计、关于页
docs/        部署文档与上游 README
```

## 致谢与版权

- 空盒 Sora 由 [Cloudreve](https://cloudreve.org) 修改而来。Cloudreve 及其前端的版权归原作者与贡献者所有，见 [LICENSE](LICENSE) 和各源文件中的声明；上游原始 README 保存在 [docs/upstream](docs/upstream)。
- 改版部分 © 2026 番茄酱诶（[@tomato-loan](https://github.com/tomato-loan)），同样以 GPL-3.0 发布。
- 图标：Google Material Icons / Material Symbols、Fluent UI System Icons，以及用户在图标选择器中从 [Iconify](https://iconify.design) 选取的图标集（各自许可证见图标集说明）。

问题与建议请提交到 [Issues](https://github.com/tomato-loan/Sora-M3E/issues)，改进欢迎发 [Pull Request](https://github.com/tomato-loan/Sora-M3E/pulls)。
