import { Box, ButtonBase, IconButton, Tooltip, Typography, useMediaQuery, useTheme } from "@mui/material";
import { AnimatePresence, motion } from "motion/react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { clearSelected, ContextMenuTypes } from "../../redux/fileManagerSlice.ts";
import { useAppDispatch, useAppSelector } from "../../redux/hooks.ts";
import { downloadFiles } from "../../redux/thunks/download.ts";
import { deleteFile, dialogBasedMoveCopy, openFileContextMenu, openShareDialog, renameFile, restoreFile } from "../../redux/thunks/file.ts";
import { openViewers } from "../../redux/thunks/viewer.ts";
import useActionDisplayOpt from "../../component/FileManager/ContextMenu/useActionDisplayOpt.ts";
import { FileManagerIndex } from "../../component/FileManager/FileManager.tsx";
import Dismiss from "../../component/Icons/Dismiss.tsx";
import Download from "../../component/Icons/Download.tsx";
import ShareOutlined from "../../component/Icons/ShareOutlined.tsx";
import FolderArrowRightOutlined from "../../component/Icons/FolderArrowRightOutlined.tsx";
import DeleteOutlined from "../../component/Icons/DeleteOutlined.tsx";
import MoreHorizontal from "../../component/Icons/MoreHorizontal.tsx";
import Open from "../../component/Icons/Open.tsx";
import RenameOutlined from "../../component/Icons/RenameOutlined.tsx";
import HistoryOutlined from "../../component/Icons/HistoryOutlined.tsx";
import CopyOutlined from "../../component/Icons/CopyOutlined.tsx";
import { SP } from "../ui/springs.ts";

// Floating toolbar for selection mode (M3 Expressive toolbar, vibrant color).
const SelectionToolbar = ({ bottom }: { bottom: number }) => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const compact = useMediaQuery(theme.breakpoints.down("sm"));
  const { pathname } = useLocation();
  const selected = useAppSelector((s) => s.fileManager[FileManagerIndex.main].selected);
  const targets = useMemo(() => Object.keys(selected ?? {}).map((k) => selected[k]), [selected]);
  const opt = useActionDisplayOpt(targets, ContextMenuTypes.file);
  const show = targets.length > 0 && pathname.startsWith("/home");

  const acts = [
    opt.showOpen && !compact && { k: "open", l: t("fileManager.open"), i: Open, r: () => dispatch(openViewers(0, targets[0])) },
    opt.showDownload && { k: "dl", l: t("fileManager.download"), i: Download, r: () => dispatch(downloadFiles(0, targets)) },
    opt.showShare && { k: "share", l: t("fileManager.share"), i: ShareOutlined, r: () => dispatch(openShareDialog(0, targets[0])) },
    opt.showCopy && !compact && { k: "copy", l: t("fileManager.copy"), i: CopyOutlined, r: () => dispatch(dialogBasedMoveCopy(0, targets, true)) },
    opt.showMove && { k: "move", l: t("fileManager.move"), i: FolderArrowRightOutlined, r: () => dispatch(dialogBasedMoveCopy(0, targets, false)) },
    opt.showRename && !compact && { k: "rename", l: t("fileManager.rename"), i: RenameOutlined, r: () => dispatch(renameFile(0, targets[0])) },
    opt.showRestore && { k: "restore", l: t("fileManager.restore"), i: HistoryOutlined, r: () => dispatch(restoreFile(FileManagerIndex.main, targets)) },
    opt.showDelete && { k: "del", l: t("fileManager.delete"), i: DeleteOutlined, r: () => dispatch(deleteFile(0, targets)) },
  ].filter(Boolean) as { k: string; l: string; i: any; r: () => void }[];

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="sel-toolbar"
          initial={{ y: 120, scale: 0.8, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          exit={{ y: 120, scale: 0.9, opacity: 0, transition: { duration: 0.18 } }}
          transition={SP.bouncy}
          style={{
            position: "fixed",
            left: 0,
            right: 0,
            bottom: `calc(${bottom}px + env(safe-area-inset-bottom))`,
            zIndex: theme.zIndex.appBar + 1,
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <Box
            sx={{
              pointerEvents: "auto",
              display: "flex",
              alignItems: "center",
              gap: 0.5,
              p: 1,
              borderRadius: "32px",
              bgcolor: theme.m3.primaryContainer,
              color: theme.m3.onPrimaryContainer,
              boxShadow: theme.shadows[6],
              maxWidth: "calc(100vw - 24px)",
            }}
          >
            <Tooltip title={t("navbar.m3Close")}>
              <IconButton
                onClick={() => dispatch(clearSelected({ index: FileManagerIndex.main, value: undefined }))}
                sx={{ color: "inherit", bgcolor: theme.m3.surfaceContainerLowest + "55" }}
              >
                <Dismiss />
              </IconButton>
            </Tooltip>
            <Box sx={{ position: "relative", minWidth: 28, px: 1, overflow: "hidden", height: 28 }}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={targets.length}
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -20, opacity: 0 }}
                  transition={SP.fastSpatial}
                >
                  <Typography sx={{ fontWeight: 700, fontSize: "1.125rem", lineHeight: "28px", whiteSpace: "nowrap" }}>
                    {compact ? targets.length : t("navbar.m3Selected", { num: targets.length })}
                  </Typography>
                </motion.div>
              </AnimatePresence>
            </Box>
            {acts.map((a) => {
              const Icon = a.i;
              return (
                <Tooltip title={a.l} key={a.k}>
                  <ButtonBase
                    onClick={a.r}
                    aria-label={a.l}
                    sx={{
                      width: 48,
                      height: 48,
                      borderRadius: "24px",
                      color: "inherit",
                      transition: "border-radius 380ms var(--m3-spring-fast-spatial), background-color 150ms",
                      "&:hover": { bgcolor: "rgba(127,127,127,0.14)" },
                      "&:active": { borderRadius: "12px", bgcolor: "rgba(127,127,127,0.22)" },
                    }}
                  >
                    <Icon />
                  </ButtonBase>
                </Tooltip>
              );
            })}
            <ButtonBase
              onClick={(e) => dispatch(openFileContextMenu(FileManagerIndex.main, targets[0], false, e as any))}
              aria-label={t("fileManager.moreActions")}
              sx={{
                width: 48,
                height: 48,
                borderRadius: "16px",
                bgcolor: theme.m3.primary,
                color: theme.m3.onPrimary,
                transition: "border-radius 380ms var(--m3-spring-fast-spatial)",
                "&:active": { borderRadius: "24px" },
              }}
            >
              <MoreHorizontal />
            </ButtonBase>
          </Box>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SelectionToolbar;
