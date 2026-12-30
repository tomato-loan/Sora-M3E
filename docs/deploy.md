# 空盒 Sora 部署文档

适用版本：空盒 Sora sora v1.0.0（基于 Cloudreve 4.20.0）。下面以一台 Linux 服务器（x86_64 或 arm64）为例，从编译到上线、升级、回退一步步走完。

- [1. 准备](#1-准备)
- [2. 编译](#2-编译)
- [3. 首次启动](#3-首次启动)
- [4. 用 systemd 常驻](#4-用-systemd-常驻)
- [5. 反向代理与 HTTPS](#5-反向代理与-https)
- [6. 上线后要做的设置](#6-上线后要做的设置)
- [7. 从 Cloudreve 4.20.0 迁移](#7-从-cloudreve-4200-迁移)
- [8. 升级空盒 Sora](#8-升级空盒-sora)
- [9. 回退](#9-回退)
- [10. 常见问题](#10-常见问题)

## 1. 准备

| 用途 | 要求 |
| --- | --- |
| 编译后端 | Go 1.26（`go.mod` 指定 toolchain go1.26.5） |
| 编译前端 | Node.js 20 或更高、Yarn 1.x、zip |
| 运行 | 任意 Linux，无需 Node；数据库默认 SQLite，也可用 MySQL / PostgreSQL |
| 可选 | ffmpeg、libvips、LibreOffice（缩略图）、Aria2 或 qBittorrent（离线下载） |

国内网络编译时可以设置镜像：

```bash
export GOPROXY=https://goproxy.cn,direct
yarn config set registry https://registry.npmmirror.com
```

## 2. 编译

```bash
git clone https://github.com/tomato-loan/Sora-M3E.git
cd Sora
```

### 2.1 前端

前端源码在 `assets/`。上游提供的脚本会安装依赖、编译，并把产物打包成 `application/statics/assets.zip` 内置进后端：

```bash
bash .build/build-assets.sh 4.20.0
```

参数 `4.20.0` 是写进前端的版本号，**必须和后端的 `BackendVersion` 一致**，否则启动时会提示静态资源版本不匹配。空盒 Sora 自己的版本号（sora v1.0.0）不在这里填。

前端编译比较吃内存，脚本已设置 `NODE_OPTIONS=--max-old-space-size=8192`，建议机器至少有 4 GB 内存或开启 swap。

### 2.2 后端

```bash
CGO_ENABLED=0 go build -trimpath -ldflags "-s -w \
  -X 'github.com/cloudreve/Cloudreve/v4/application/constants.BackendVersion=4.20.0' \
  -X 'github.com/cloudreve/Cloudreve/v4/application/constants.LastCommit=4ed77c1-sora'" \
  -o cloudreve .
```

交叉编译到 arm64 只需在前面加 `GOOS=linux GOARCH=arm64`。产物 `cloudreve` 是单个文件，约 80 MB，前端已经在里面。

## 3. 首次启动

```bash
sudo mkdir -p /opt/sora
sudo cp cloudreve /opt/sora/
cd /opt/sora
sudo ./cloudreve
```

首次启动会生成 `data/conf.ini` 和 SQLite 数据库 `data/cloudreve.db`，默认监听 `:5212`。浏览器打开 `http://服务器IP:5212`，**第一个注册的账号自动成为管理员**。确认能打开后按 `Ctrl+C` 停止，继续配置常驻服务。

要改监听地址，编辑 `data/conf.ini`：

```ini
[System]
Mode = master
Listen = 127.0.0.1:5212
```

只给反向代理访问时，监听 `127.0.0.1` 更安全。使用 MySQL / PostgreSQL 时在同一文件加 `[Database]` 段，写法与 Cloudreve 官方文档相同。

## 4. 用 systemd 常驻

`/etc/systemd/system/sora.service`：

```ini
[Unit]
Description=Sora (Cloudreve based cloud drive)
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/sora
ExecStart=/opt/sora/cloudreve
Restart=on-failure
RestartSec=5
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now sora
sudo systemctl status sora
journalctl -u sora -f          # 看日志
```

## 5. 反向代理与 HTTPS

以 Nginx 为例（证书可用 certbot 或面板申请）：

```nginx
server {
    listen 443 ssl http2;
    server_name pan.example.com;

    ssl_certificate     /path/to/fullchain.pem;
    ssl_certificate_key /path/to/privkey.pem;

    # 上传大文件时不限制请求体，由 Sora 自己的分片上传处理
    client_max_body_size 0;

    location / {
        proxy_pass http://127.0.0.1:5212;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_redirect off;
        proxy_buffering off;
        proxy_request_buffering off;
        proxy_read_timeout 3600s;
    }
}
```

改完 `nginx -t && systemctl reload nginx`。走 Cloudflare 等 CDN 时，注意 CDN 自身的单次上传大小限制，可在存储策略里把分片大小调到限制以内。

## 6. 上线后要做的设置

用管理员账号进入 **管理面板**：

1. **参数设置 → 站点信息**：填写站点名称、**站点 URL**（必须是用户实际访问的 https 地址，否则分享链接、第三方登录回调和支付回调都会出错）。
2. **参数设置 → 站点信息 → 关于（站点名称）**：站长昵称、头像、介绍和社交链接，显示在侧边栏“关于”页面；“源码网盘下载链接”填写后，官网开源区会出现“网盘下载”按钮。
3. **参数设置 → 邮件**：配置 SMTP，注册激活、找回密码、容量超额提醒、支付回执都靠它。
4. **参数设置 → 用户会话**：注册开关、默认用户组、签到奖励范围、注册邮箱域名过滤、第三方登录（OIDC / GitHub / QQ）。
5. **存储策略 / 用户组**：按需添加存储策略，给用户组分配可用策略。
6. **参数设置 → 增值服务**（默认关闭）：商品、积分、易支付商户信息。易支付异步通知地址为 `https://你的域名/api/v4/sora/vas/notify/epay`。

## 7. 从 Cloudreve 4.20.0 迁移

空盒 Sora 不修改 Cloudreve 已有的表结构，新增数据放在 `sora_` 开头的独立表里，启动时自动创建；新增设置项缺失时自动写入默认值。所以 4.20.0 的数据可以直接使用：

```bash
sudo systemctl stop cloudreve
cd /opt/cloudreve                                    # 你的 Cloudreve 目录
sudo cp -a cloudreve cloudreve.4.20.0.orig           # 备份原二进制
sudo cp -a data data.bak-$(date +%Y%m%d)              # 备份数据（含数据库）
sudo cp /path/to/Sora/cloudreve ./cloudreve
[ -d data/statics ] && sudo mv data/statics data/statics.bak-$(date +%Y%m%d)
sudo systemctl start cloudreve
```

如果你曾用 `./cloudreve eject` 导出过静态资源（`data/statics` 存在），一定要移走或替换，否则会继续显示旧前端。替换 `data/statics` 后需要重启服务才会生效。

使用 MySQL / PostgreSQL 时，备份数据库改用 `mysqldump` / `pg_dump`。

## 8. 升级空盒 Sora

```bash
cd Sora && git pull
bash .build/build-assets.sh 4.20.0
CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X 'github.com/cloudreve/Cloudreve/v4/application/constants.BackendVersion=4.20.0' -X 'github.com/cloudreve/Cloudreve/v4/application/constants.LastCommit=4ed77c1-sora'" -o cloudreve .

sudo systemctl stop sora
sudo cp -a /opt/sora/cloudreve /opt/sora/cloudreve.bak-$(date +%Y%m%d)
sudo cp -a /opt/sora/data/cloudreve.db /opt/sora/data/cloudreve.db.bak-$(date +%Y%m%d)
sudo cp cloudreve /opt/sora/cloudreve
sudo systemctl start sora
```

每个版本的改动和是否需要额外操作写在 [CHANGELOG.md](../CHANGELOG.md)，也会显示在管理面板“概况”的空盒区域。

## 9. 回退

- **回到上一个空盒版本**：停止服务，换回 `cloudreve.bak-日期`，再启动。
- **回到官方 Cloudreve 4.20.0**：停止服务，换回 `cloudreve.4.20.0.orig`（若有 `data/statics` 也换回备份），再启动。空盒新增的表和设置留在库里，不影响 Cloudreve 运行；但签到增加的容量不再计入，站内信、商店等入口会消失。
- 需要连数据一起回到升级前时，用升级前备份的数据库覆盖 `data/cloudreve.db`，会丢失升级后产生的新数据。

## 10. 常见问题

**启动日志提示 Static resource version mismatch**
前端编译时传入的版本号和后端 `BackendVersion` 不一致，按 2.1 用 `4.20.0` 重新编译前端；或删除旧的 `data/statics`。

**换了前端但页面还是旧的**
`data/statics` 存在时优先使用它，替换后要重启服务；浏览器端可强制刷新一次。

**分享链接、第三方登录回调地址不对**
检查“站点 URL”是否填成了用户实际访问的 https 地址，反向代理是否传了 `Host` 和 `X-Forwarded-Proto`。

**图标选择器加载不出图标**
图标数据来自 `api.iconify.design`，需要浏览器能访问它；也可以直接在输入框里填写 Iconify 图标名，例如 `material-symbols:home-rounded`。

**官网开源区的星标数不显示**
星标数由浏览器直接请求 GitHub API，访问不到时只显示“星标”，不影响其他功能。
