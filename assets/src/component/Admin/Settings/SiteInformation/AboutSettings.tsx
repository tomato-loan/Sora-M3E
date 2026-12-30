// 空盒 Sora: the owner card shown on the “关于<站点名称>” page, and the download link of the
// home page's open-source section.
import { Add, ArrowDownward, ArrowUpward, DeleteOutline } from "@mui/icons-material";
import { Box, FormControl, IconButton, Tooltip, Typography, useMediaQuery, useTheme } from "@mui/material";
import { useContext, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AboutLink } from "../../../../api/site.ts";
import IconPicker from "../../../Common/IconPicker.tsx";
import { DenseFilledTextField, SecondaryButton } from "../../../Common/StyledComponents.tsx";
import SettingForm from "../../../Pages/Setting/SettingForm.tsx";
import { NoMarginHelperText, SettingSection, SettingSectionContent } from "../Settings.tsx";
import { SettingContext } from "../SettingWrapper.tsx";

const parseLinks = (raw?: string): AboutLink[] => {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v) ? v.map((l) => ({ icon: l?.icon ?? "", name: l?.name ?? "", url: l?.url ?? "" })) : [];
  } catch {
    return [];
  }
};

const AboutSettings = () => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const m = theme.m3;
  const narrow = useMediaQuery(theme.breakpoints.down("md"));
  const { setSettings, values } = useContext(SettingContext);
  const links = useMemo(() => parseLinks(values.sora_about_links), [values.sora_about_links]);
  const save = (next: AboutLink[]) => setSettings({ sora_about_links: JSON.stringify(next) });
  const edit = (i: number, patch: Partial<AboutLink>) => save(links.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const move = (i: number, d: number) => {
    const next = [...links];
    const [it] = next.splice(i, 1);
    next.splice(i + d, 0, it);
    save(next);
  };

  return (
    <SettingSection>
      <Typography variant="h6" gutterBottom>
        {t("soraAbout.title", { name: values.siteName ?? "" })}
      </Typography>
      <SettingSectionContent>
        <SettingForm title={t("soraAbout.name")} lgWidth={5}>
          <FormControl fullWidth>
            <DenseFilledTextField
              fullWidth
              value={values.sora_about_name ?? ""}
              onChange={(e) => setSettings({ sora_about_name: e.target.value })}
              inputProps={{ maxLength: 64 }}
            />
          </FormControl>
        </SettingForm>
        <SettingForm title={t("soraAbout.avatar")} lgWidth={5}>
          <FormControl fullWidth>
            <DenseFilledTextField
              fullWidth
              value={values.sora_about_avatar ?? ""}
              onChange={(e) => setSettings({ sora_about_avatar: e.target.value })}
            />
            <NoMarginHelperText>{t("soraAbout.avatarDes")}</NoMarginHelperText>
          </FormControl>
        </SettingForm>
        <SettingForm title={t("soraAbout.bio")} lgWidth={5}>
          <FormControl fullWidth>
            <DenseFilledTextField
              fullWidth
              multiline
              minRows={2}
              value={values.sora_about_bio ?? ""}
              onChange={(e) => setSettings({ sora_about_bio: e.target.value })}
              inputProps={{ maxLength: 500 }}
            />
          </FormControl>
        </SettingForm>
        <SettingForm title={t("soraAbout.links")} lgWidth={8}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            {links.map((l, i) => {
              const first = i === 0;
              const last = i === links.length - 1;
              return (
                <Box
                  key={i}
                  sx={{
                    display: "grid",
                    gridTemplateColumns: narrow ? "auto minmax(0,1fr)" : "auto minmax(0,2fr) minmax(0,4fr) auto",
                    alignItems: "center",
                    gap: 1,
                    p: 1,
                    bgcolor: m.surfaceContainerHigh,
                    borderRadius: `${first ? 20 : 6}px ${first ? 20 : 6}px ${last ? 20 : 6}px ${last ? 20 : 6}px`,
                  }}
                >
                  <IconPicker value={l.icon} onChange={(icon) => edit(i, { icon })} />
                  <DenseFilledTextField
                    fullWidth
                    value={l.name}
                    placeholder={t("soraAbout.linkName")}
                    inputProps={{ "aria-label": t("soraAbout.linkName"), maxLength: 40 }}
                    onChange={(e) => edit(i, { name: e.target.value })}
                  />
                  <DenseFilledTextField
                    fullWidth
                    value={l.url}
                    placeholder={t("soraAbout.linkUrl")}
                    inputProps={{ "aria-label": t("soraAbout.linkUrl"), inputMode: "url" }}
                    onChange={(e) => edit(i, { url: e.target.value })}
                    sx={narrow ? { gridColumn: "1 / -1" } : undefined}
                  />
                  <Box sx={{ display: "flex", justifyContent: "flex-end", gridColumn: narrow ? "1 / -1" : undefined }}>
                    <Tooltip title={t("soraAbout.moveUp")}>
                      <span>
                        <IconButton aria-label={t("soraAbout.moveUp")} disabled={first} onClick={() => move(i, -1)}>
                          <ArrowUpward fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Tooltip title={t("soraAbout.moveDown")}>
                      <span>
                        <IconButton aria-label={t("soraAbout.moveDown")} disabled={last} onClick={() => move(i, 1)}>
                          <ArrowDownward fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Tooltip title={t("soraAbout.remove")}>
                      <IconButton
                        aria-label={t("soraAbout.remove")}
                        onClick={() => save(links.filter((_, j) => j !== i))}
                      >
                        <DeleteOutline fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </Box>
              );
            })}
            <Box sx={{ mt: 1 }}>
              <SecondaryButton startIcon={<Add />} onClick={() => save([...links, { icon: "", name: "", url: "" }])}>
                {t("soraAbout.addLink")}
              </SecondaryButton>
            </Box>
            <NoMarginHelperText>{t("soraAbout.linksDes")}</NoMarginHelperText>
          </Box>
        </SettingForm>
        <SettingForm title={t("soraAbout.panUrl")} lgWidth={5}>
          <FormControl fullWidth>
            <DenseFilledTextField
              fullWidth
              type="url"
              value={values.sora_opensource_pan_url ?? ""}
              onChange={(e) => setSettings({ sora_opensource_pan_url: e.target.value })}
            />
            <NoMarginHelperText>{t("soraAbout.panUrlDes")}</NoMarginHelperText>
          </FormControl>
        </SettingForm>
      </SettingSectionContent>
    </SettingSection>
  );
};

export default AboutSettings;
