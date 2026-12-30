// 空盒 Sora: edition facts shown in 管理面板 → 概况 and on the public home page.
// SORA_VERSION is the Sora edition version; the Cloudreve base it is built on keeps its own
// version (the backend reports it, and the static bundle must match it).

export const SORA_VERSION = "sora v1.0.0";
export const SORA_BASE_CLOUDREVE = "4.20.0";
export const SORA_BASE_COMMIT = "4ed77c1";

export const SORA_REPO_SLUG = "tomato-loan/Sora-M3E";
export const SORA_AUTHOR = "番茄酱诶";

export const SoraLinks = {
  site: "https://sora.tomato.loan",
  repo: "https://github.com/tomato-loan/Sora-M3E",
  clone: "https://github.com/tomato-loan/Sora-M3E.git",
  docs: "https://github.com/tomato-loan/Sora-M3E/blob/main/docs/deploy.md",
  changelog: "https://github.com/tomato-loan/Sora-M3E/blob/main/CHANGELOG.md",
  issues: "https://github.com/tomato-loan/Sora-M3E/issues/new",
  pulls: "https://github.com/tomato-loan/Sora-M3E/pulls",
  author: "https://github.com/tomato-loan",
  upstream: "https://github.com/cloudreve/cloudreve",
  api: "https://api.github.com/repos/tomato-loan/Sora-M3E",
};

// Release notes, newest first. Each item is an i18n key under `soraEdition.log` in the
// dashboard namespace, so the text follows the interface language.
export interface SoraRelease {
  version: string;
  date: string;
  added: string[];
  improved: string[];
  fixed: string[];
}

export const SORA_RELEASES: SoraRelease[] = [
  {
    version: "sora v1.0.0",
    date: "2026-12-30",
    added: [
      "v100.checkin",
      "v100.mail",
      "v100.sso",
      "v100.vas",
      "v100.paidShare",
      "v100.policy",
      "v100.signup",
      "v100.audit",
      "v100.home",
      "v100.about",
      "v100.iconPicker",
    ],
    improved: ["v100.m3e", "v100.mobile", "v100.dashboard", "v100.copy"],
    fixed: ["v100.scrollLock", "v100.relocateText"],
  },
];
