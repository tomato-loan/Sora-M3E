import { Box, ButtonBase, Typography, useTheme } from "@mui/material";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { ContextMenuTypes } from "../../redux/fileManagerSlice.ts";
import { CreateNewDialogType } from "../../redux/globalStateSlice.ts";
import { useAppDispatch, useAppSelector } from "../../redux/hooks.ts";
import { createNew, newRemoteDownload } from "../../redux/thunks/file.ts";
import { uploadClicked } from "../../redux/thunks/filemanager.ts";
import useActionDisplayOpt from "../../component/FileManager/ContextMenu/useActionDisplayOpt.ts";
import { FileManagerIndex } from "../../component/FileManager/FileManager.tsx";
import { SelectType } from "../../component/Uploader/core";
import Add from "../../component/Icons/Add.tsx";
import Upload from "../../component/Icons/Upload.tsx";
import FolderArrowUp from "../../component/Icons/FolderArrowUp.tsx";
import FolderAdd from "../../component/Icons/FolderAdd.tsx";
import FileAdd from "../../component/Icons/FileAdd.tsx";
import CloudDownloadOutlined from "../../component/Icons/CloudDownloadOutlined.tsx";
import { SP } from "../ui/springs.ts";
import { Filesystem } from "../../util/uri.ts";

// FAB menu (M3 Expressive): the FAB turns into a round close button and the related
// actions spring out above it as a stack of pill buttons.
const FabMenu = ({ bottom }: { bottom: number }) => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const parent = useAppSelector((s) => s.fileManager[FileManagerIndex.main].list?.parent);
  const fs = useAppSelector((s) => s.fileManager[FileManagerIndex.main].current_fs);
  const searching = useAppSelector((s) => !!s.fileManager[FileManagerIndex.main].search_params);
  // Phones: tuck the FAB away while scrolling down, bring it back on the way up.
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let lastY = window.scrollY;
    let raf = 0;
    let cur = false;
    const read = () => {
      raf = 0;
      const y = window.scrollY;
      const next = y > lastY + 4 && y > 80 ? true : y < lastY - 4 ? false : cur;
      lastY = y;
      if (next !== cur) {
        cur = next;
        setTucked(next);
      }
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    window.addEventListener("scroll", on, { passive: true });
    return () => {
      window.removeEventListener("scroll", on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  const selected = useAppSelector((s) => s.fileManager[FileManagerIndex.main].selected);
  const selecting = Object.keys(selected ?? {}).length > 0;
  const opt = useActionDisplayOpt([], ContextMenuTypes.new, parent, FileManagerIndex.main);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const actions = useMemo(() => {
    const a: { key: string; label: string; icon: any; run: () => void }[] = [];
    if (opt.showUpload) {
      a.push({ key: "up", label: t("fileManager.uploadFiles"), icon: Upload, run: () => dispatch(uploadClicked(0, SelectType.File)) });
      a.push({ key: "upd", label: t("fileManager.uploadFolder"), icon: FolderArrowUp, run: () => dispatch(uploadClicked(0, SelectType.Directory)) });
    }
    if (opt.showCreateFolder)
      a.push({ key: "nf", label: t("fileManager.newFolder"), icon: FolderAdd, run: () => dispatch(createNew(0, CreateNewDialogType.folder)) });
    if (opt.showCreateFile)
      a.push({ key: "nfile", label: t("fileManager.newFile"), icon: FileAdd, run: () => dispatch(createNew(0, CreateNewDialogType.file)) });
    if (opt.showRemoteDownload)
      a.push({ key: "rd", label: t("fileManager.newRemoteDownloads"), icon: CloudDownloadOutlined, run: () => dispatch(newRemoteDownload(0)) });
    return a;
  }, [opt, t]);

  // Only where creating makes sense: the user's own files, not shares, trash or search.
  const visible = pathname.startsWith("/home") && fs === Filesystem.my && !searching && actions.length > 0 && !selecting;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            key="fab-scrim"
            onClick={() => setOpen(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={SP.defaultEffects}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: theme.zIndex.speedDial - 1,
              background: theme.palette.mode === "dark" ? "rgba(0,0,0,0.55)" : "rgba(255,255,255,0.62)",
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {visible && (
          <motion.div
            key="fab"
            initial={{ scale: 0, rotate: -90 }}
            animate={{ scale: tucked && !open ? 0 : 1, rotate: 0, opacity: tucked && !open ? 0 : 1 }}
            exit={{ scale: 0, rotate: 90 }}
            transition={SP.bouncy}
            style={{
              position: "fixed",
              right: 16,
              bottom: `calc(${bottom}px + env(safe-area-inset-bottom))`,
              zIndex: theme.zIndex.speedDial,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: 8,
            }}
          >
            <AnimatePresence>
              {open &&
                actions.map((a, i) => {
                  const Icon = a.icon;
                  const fromEnd = actions.length - 1 - i;
                  return (
                    <motion.div
                      key={a.key}
                      initial={{ opacity: 0, y: 24, scale: 0.6 }}
                      animate={{ opacity: 1, y: 0, scale: 1, transition: { ...SP.bouncy, delay: fromEnd * 0.035 } }}
                      exit={{ opacity: 0, y: 16, scale: 0.7, transition: { duration: 0.12, delay: i * 0.015 } }}
                      style={{ transformOrigin: "right center" }}
                    >
                      <ButtonBase
                        onClick={() => {
                          setOpen(false);
                          a.run();
                        }}
                        sx={{
                          height: 56,
                          pl: 2.5,
                          pr: 3,
                          gap: 1.5,
                          borderRadius: 28,
                          bgcolor: theme.m3.primary,
                          color: theme.m3.onPrimary,
                          boxShadow: theme.shadows[3],
                          transition: "border-radius 380ms var(--m3-spring-fast-spatial)",
                          "&:active": { borderRadius: "16px" },
                        }}
                      >
                        <Icon sx={{ fontSize: 22 }} />
                        <Typography sx={{ fontSize: "1rem", fontWeight: 600 }}>{a.label}</Typography>
                      </ButtonBase>
                    </motion.div>
                  );
                })}
            </AnimatePresence>
            <ButtonBase
              aria-label={t("fileManager.new")}
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
              sx={{
                width: open ? 56 : 80,
                height: open ? 56 : 80,
                mt: open ? 0.5 : 0,
                borderRadius: open ? "28px" : "24px",
                bgcolor: open ? theme.m3.primary : theme.m3.primaryContainer,
                color: open ? theme.m3.onPrimary : theme.m3.onPrimaryContainer,
                boxShadow: theme.shadows[open ? 2 : 4],
                transition:
                  "width 500ms var(--m3-spring-default-spatial), height 500ms var(--m3-spring-default-spatial), border-radius 500ms var(--m3-spring-default-spatial), background-color 200ms, color 200ms, margin 400ms",
                "&:active": { borderRadius: "16px" },
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  rotate: open ? "135deg" : "0deg",
                  transition: "rotate 500ms var(--m3-spring-fast-spatial)",
                }}
              >
                <Add sx={{ fontSize: open ? 24 : 30 }} />
              </Box>
            </ButtonBase>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default FabMenu;
