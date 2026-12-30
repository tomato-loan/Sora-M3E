import { Box, ButtonBase, Typography, useTheme } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../redux/hooks.ts";
import { openNewContextMenu } from "../../redux/thunks/filemanager.ts";
import { emptyTrash } from "../../redux/thunks/file.ts";
import { FileManagerIndex } from "../../component/FileManager/FileManager.tsx";
import { Filesystem } from "../../util/uri.ts";
import Add from "../../component/Icons/Add.tsx";
import DeleteOutlined from "../../component/Icons/DeleteOutlined.tsx";

// Extended FAB at the top of the expanded navigation rail.
const RailFab = () => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const { pathname } = useLocation();
  const currentFs = useAppSelector((s) => s.fileManager[FileManagerIndex.main].current_fs);
  const onFiles = pathname.startsWith("/home");
  const trash = onFiles && currentFs === Filesystem.trash;
  if (!onFiles) return <Box sx={{ height: 8 }} />;
  return (
    <Box sx={{ px: 2, pt: 0.5, pb: 2 }}>
      <ButtonBase
        onClick={(e) => (trash ? dispatch(emptyTrash(FileManagerIndex.main)) : dispatch(openNewContextMenu(FileManagerIndex.main, e)))}
        sx={{
          height: 56,
          pl: 2,
          pr: 2.75,
          gap: 1.5,
          borderRadius: "16px",
          bgcolor: trash ? theme.m3.errorContainer : theme.m3.primaryContainer,
          color: trash ? theme.m3.onErrorContainer : theme.m3.onPrimaryContainer,
          boxShadow: theme.shadows[2],
          transition:
            "border-radius 420ms var(--m3-spring-fast-spatial), box-shadow 200ms, transform 420ms var(--m3-spring-fast-spatial)",
          "&:hover": { boxShadow: theme.shadows[4] },
          "&:active": { borderRadius: "28px", transform: "scale(0.96)" },
          "& .m3-fab-icon": { transition: "rotate 500ms var(--m3-spring-fast-spatial)" },
          "&:hover .m3-fab-icon": { rotate: trash ? "0deg" : "90deg" },
        }}
      >
        <Box className="m3-fab-icon" sx={{ display: "flex" }}>
          {trash ? <DeleteOutlined /> : <Add />}
        </Box>
        <Typography sx={{ fontWeight: 700, fontSize: "1rem" }}>{trash ? t("fileManager.emptyTrash") : t("fileManager.new")}</Typography>
      </ButtonBase>
    </Box>
  );
};

export default RailFab;
