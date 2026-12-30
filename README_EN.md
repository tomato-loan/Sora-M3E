<h1 align="center">Sora (M3E)</h1>

<p align="center"><b>Cloudreve community edition with self-written Pro features and a public website</b></p>

<p align="center">
  <a href="https://sora.tomato.loan"><b>Website sora.tomato.loan</b></a> ·
  Developer <a href="https://github.com/tomato-loan">番茄酱诶 (@tomato-loan)</a> ·
  <a href="README.md">中文</a>
</p>

<p align="center">
  <img alt="Sora" src="https://img.shields.io/badge/sora-v1.0.0-2f6aa6">
  <img alt="Based on Cloudreve" src="https://img.shields.io/badge/based%20on-Cloudreve%204.20.0-0b57d0">
  <img alt="UI" src="https://img.shields.io/badge/UI-Material%20Design%203%20Expressive-6750a4">
  <img alt="License" src="https://img.shields.io/badge/license-GPL--3.0-6b7280">
</p>

Sora (空盒) is a personal cloud drive built on the [Cloudreve](https://github.com/cloudreve/cloudreve) community edition **4.20.0** (commit `4ed77c1`). Pro features missing from the community edition were written from scratch by the developer, and a public website was added; the frontend UI was also redone in Material Design 3 Expressive (M3E). Frontend and backend live in this repository: the Go backend at the root and the React frontend in `assets/`.

## Preview

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/site-hero.jpg" alt="Home page"><br>Home page</td>
    <td align="center" width="33%"><img src="docs/screenshots/site-features.jpg" alt="Features"><br>Features</td>
    <td align="center" width="33%"><img src="docs/screenshots/site-store.jpg" alt="Store"><br>Store</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/files.jpg" alt="My files"><br>My files</td>
    <td align="center" width="33%"><img src="docs/screenshots/appearance.jpg" alt="Theme and accent color"><br>Theme and accent color</td>
    <td align="center" width="33%"><img src="docs/screenshots/navigation.jpg" alt="Navigation drawer"><br>Navigation drawer</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/site-opensource.jpg" alt="Open source"><br>Open source</td>
    <td align="center" width="33%"><img src="docs/screenshots/about.jpg" alt="About"><br>About</td>
    <td align="center" width="33%"><img src="docs/screenshots/shop.jpg" alt="Shop"><br>Shop</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/admin-home.jpg" alt="Dashboard"><br>Dashboard</td>
    <td align="center" width="33%"><img src="docs/screenshots/admin-sora.jpg" alt="Sora"><br>Sora</td>
    <td align="center" width="33%"><img src="docs/screenshots/admin-settings.jpg" alt="Settings"><br>Settings</td>
  </tr>
</table>

## Added features

**Self-written Pro features**

- Value-added services: points, storage packs, membership groups (reverted on expiry), redeem codes and orders, paid online via EPay or with points
- Paid shares: put a price on a share, the sharer earns points, anonymous purchase supported
- Third-party sign-in: OIDC, GitHub and QQ, with auto sign-up and avatar sync
- Storage: several storage policies and load-balanced policies per group, per-folder storage policy, storage policy relocation, node choice for users
- Audit log and share abuse reports
- Sign-up email domain allow/block lists, over-quota reminder and freeze grace period

**Website**

- Public home page (features, shop, FAQ, open source, site owner)
- "About" page in the side bar, titled after the site name; owner nickname, avatar, introduction and social links are set in the dashboard

**Other additions**

- Daily check-in that adds storage, kept cumulatively
- In-site mail and announcements to everyone, with read status
- Default shortcuts for new users, site announcement pop-up, feedback and forum links
- Icon picker that browses icon sets or searches all of them (data from Iconify), used for social links, custom navigation, file icons and custom properties
- The dashboard summary shows the Sora version and changelog

**Fixed**

- Every page refused to scroll on phones after tapping a file path in a task
- Raw translation keys in the storage policy relocation progress

Full history: [CHANGELOG.md](CHANGELOG.md).

## Material Design 3 Expressive (M3E) frontend

The frontend UI was redone against the [M3 Expressive](https://m3.material.io/blog/building-with-m3-expressive) guidance: dynamic color, M3E shapes and shape morphing, spring motion, new components such as connected button groups and segmented lists, and reworked phone layouts, across the user pages, the admin panel and the website.

> **AI-assisted development**: the Sora changes were written and reviewed with the help of **Claude Opus 5.5**. Every change was confirmed and tested by the developer before it was merged.

## Version and origin

| Item | Details |
| --- | --- |
| Sora version | sora v1.0.0 (see [CHANGELOG.md](CHANGELOG.md)) |
| Upstream backend | [cloudreve/cloudreve](https://github.com/cloudreve/cloudreve) tag `4.20.0`, commit `4ed77c12b03fc4bba6b42cc06b941e35166aa2ad` |
| Upstream frontend | [cloudreve/frontend](https://github.com/cloudreve/frontend) commit `092c1f54dfbead46213fc7d389283d8528779fc9`, modified and kept in `assets/` |
| License | GPL-3.0, same as upstream, see [LICENSE](LICENSE) and [NOTICE](NOTICE) |

Internally the program still reports Cloudreve `4.20.0` (database migrations and the static bundle check depend on it). The Sora version, `sora v1.0.0`, is tracked separately and shown on the dashboard summary.

## Deploy

Step-by-step guide (Chinese): **[docs/deploy.md](docs/deploy.md)**. The short version:

### 1. Build from source

Requires Go 1.26, Node.js 20+, Yarn 1.x and zip.

```bash
git clone https://github.com/tomato-loan/Sora-M3E.git
cd Sora-M3E

# Frontend: build and pack into the backend (the version must be 4.20.0 to match the backend)
bash .build/build-assets.sh 4.20.0

# Backend
CGO_ENABLED=0 go build -trimpath -ldflags "-s -w \
  -X 'github.com/cloudreve/Cloudreve/v4/application/constants.BackendVersion=4.20.0' \
  -X 'github.com/cloudreve/Cloudreve/v4/application/constants.LastCommit=4ed77c1-sora'" \
  -o cloudreve .
```

`cloudreve` is a single executable with the frontend built in.

### 2. Run

```bash
mkdir -p /opt/sora && cp cloudreve /opt/sora/ && cd /opt/sora
./cloudreve          # first start creates data/conf.ini and a SQLite database, listening on :5212
```

Open `http://SERVER_IP:5212`; the first account to sign up is the administrator. For production, add a systemd service and an HTTPS reverse proxy as described in the guide.

### 3. Upgrading from Cloudreve 4.20.0

The database is compatible: Sora's tables and settings are created on start-up and Cloudreve's own tables are not changed. Back up `data/` and the old binary, stop the service, put the new `cloudreve` in place, remove an old `data/statics` if you ever ejected static files, and start it again. To go back, start the original binary; the extra Sora data stays in the database and does not affect Cloudreve.

## Credits and copyright

- Sora is a modified version of [Cloudreve](https://cloudreve.org). Copyright in Cloudreve and its frontend belongs to their authors and contributors; see [LICENSE](LICENSE) and the notices in the source files. The original upstream READMEs are kept in [docs/upstream](docs/upstream).
- Sora modifications © 2026 番茄酱诶 ([@tomato-loan](https://github.com/tomato-loan)), also released under GPL-3.0.
- Icons: Google Material Icons / Material Symbols, Fluent UI System Icons, and icon sets that site admins pick from [Iconify](https://iconify.design) in the icon picker (each set under its own license).

Issues and ideas: [Issues](https://github.com/tomato-loan/Sora-M3E/issues). Improvements are welcome as [pull requests](https://github.com/tomato-loan/Sora-M3E/pulls).
