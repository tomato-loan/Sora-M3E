import { Box, Typography, useMediaQuery, useTheme } from "@mui/material";
import { AnimatePresence, motion } from "motion/react";
import { useContext, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { FileType } from "../../api/explorer.ts";
import { useAppSelector } from "../../redux/hooks.ts";
import { Filesystem } from "../../util/uri.ts";
import { FmIndexContext } from "../../component/FileManager/FmIndexContext.tsx";
import { M3Shape } from "../ui/Shape.tsx";
import { SP } from "../ui/springs.ts";
import { useScrollProgress } from "../ui/useScrollProgress.ts";
import { ShapeName } from "../shapes.ts";

const FS_SHAPE: Record<string, ShapeName> = {
  my: "cookie9",
  trash: "clover4",
  shared_with_me: "flower",
  share: "sunny",
  shared_by_me: "softBurst",
};

// Large flexible header for the file manager: the folder name in display type, item counts
// below, and a library shape that changes with the place you are in.
const FmTitle = () => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down("sm"));
  const fmIndex = useContext(FmIndexContext);
  const fs = useAppSelector((s) => s.fileManager[fmIndex].current_fs);
  const list = useAppSelector((s) => s.fileManager[fmIndex].list);
  const search = useAppSelector((s) => s.fileManager[fmIndex].search_params);
  const ref = useRef<HTMLDivElement>(null);
  useScrollProgress(ref, 120);

  const title = useMemo(() => {
    if (search) return t("navbar.searchFiles");
    const name = list?.parent?.name;
    if (name) return name;
    if (fs === Filesystem.trash) return t("navbar.trash");
    if (fs === Filesystem.shared_with_me) return t("navbar.sharedWithMe");
    return t("navbar.myFiles");
  }, [list?.parent?.name, fs, search, t]);

  const counts = useMemo(() => {
    const files = list?.files ?? [];
    const folders = files.filter((f) => f.type === FileType.folder).length;
    return { folders, files: files.length - folders };
  }, [list?.files]);

  const shape = FS_SHAPE[fs ?? "my"] ?? "cookie9";

  // Shared links get the share card, not a "my files" title.
  if (fs === Filesystem.share) return null;

  return (
    <Box
      ref={ref}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: compact ? 1.5 : 2,
        px: compact ? 2 : 1,
        pt: compact ? 0.5 : 0.5,
        pb: compact ? 0.5 : 0.5,
        minWidth: 0,
      }}
    >
      <M3Shape
        shape={shape}
        size={compact ? 36 : 64}
        color={theme.m3.primaryContainer}
        sx={{ rotate: "calc(var(--sp, 0) * 120deg)", transition: "clip-path 600ms var(--m3-spring-slow-spatial)" }}
      >
        <Box
          sx={{
            width: compact ? 12 : 22,
            height: compact ? 12 : 22,
            borderRadius: "6px",
            bgcolor: theme.m3.primary,
            rotate: "calc(var(--sp, 0) * -120deg)",
          }}
        />
      </M3Shape>
      <Box sx={{ minWidth: 0, flexGrow: 1 }}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={title}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={SP.defaultSpatial}
          >
            <Typography
              component="h1"
              noWrap
              sx={{
                fontSize: compact ? "1.375rem" : "2.5rem",
                fontWeight: 700,
                lineHeight: 1.15,
                letterSpacing: "-0.02em",
              }}
            >
              {title}
            </Typography>
          </motion.div>
        </AnimatePresence>
        {list && !compact && (counts.folders > 0 || counts.files > 0) && (
          <Box sx={{ display: "flex", gap: 1.5, mt: 0.25, color: "text.secondary", typography: "body2" }}>
            {counts.folders > 0 && <span>{t("navbar.m3Folders", { n: counts.folders })}</span>}
            {counts.files > 0 && <span>{t("navbar.m3Files", { n: counts.files })}</span>}
          </Box>
        )}
      </Box>
    </Box>
  );
};

export default FmTitle;
