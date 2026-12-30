import { Alert, AlertTitle, Box, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import React, { memo, useContext, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { NavigatorCapability } from "../../../api/explorer.ts";
import { useAppSelector } from "../../../redux/hooks.ts";
import Boolset from "../../../util/boolset.ts";
import { Filesystem } from "../../../util/uri.ts";
import Nothing from "../../Common/Nothing.tsx";
import ArrowSync from "../../Icons/ArrowSync.tsx";
import FolderLink from "../../Icons/FolderLink.tsx";
import MoreHorizontal from "../../Icons/MoreHorizontal.tsx";
import PinOutlined from "../../Icons/PinOutlined.tsx";
import { FmIndexContext } from "../FmIndexContext.tsx";

interface EmptyFileListProps {
  [key: string]: any;
}

export const SearchLimitReached = () => {
  const { t } = useTranslation("application");
  return (
    <Alert severity="warning">
      <AlertTitle> {t("fileManager.recursiveLimitReached")}</AlertTitle>
      {t("fileManager.recursiveLimitReachedDes")}
    </Alert>
  );
};

// "Shared with me" empty state. A small, clearly decorative illustration of how to save a
// share: the share page's action group with "..." active, and the two-item menu it opens.
// Drawn once, inside its own card, so it never reads as a real (or duplicated) menu.
export const SharedWithMeEmpty = () => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const m3 = theme.m3;
  const seg = (first: boolean, last: boolean, active = false) => ({
    width: 44,
    height: 40,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    bgcolor: active ? m3.primary : m3.surfaceContainerHighest,
    color: active ? m3.onPrimary : m3.onSurfaceVariant,
    borderRadius: active ? "20px" : `${first ? 20 : 6}px ${last ? 20 : 6}px ${last ? 20 : 6}px ${first ? 20 : 6}px`,
  });
  const item = (selected: boolean) => ({
    display: "flex",
    alignItems: "center",
    gap: 1.5,
    height: 40,
    px: 1.5,
    mx: 0.5,
    borderRadius: selected ? "20px" : "12px",
    bgcolor: selected ? m3.tertiaryContainer : "transparent",
    color: selected ? m3.onTertiaryContainer : m3.onSurface,
    fontSize: "0.875rem",
    whiteSpace: "nowrap",
    "& svg": { fontSize: 20, color: selected ? m3.onTertiaryContainer : m3.onSurfaceVariant },
  });
  return (
    <Stack spacing={2.5} sx={{ alignItems: "center", textAlign: "center", maxWidth: 400, width: "100%" }}>
      <Box
        aria-hidden
        sx={{
          width: "100%",
          maxWidth: 320,
          p: 2,
          pb: 2.5,
          borderRadius: "28px",
          bgcolor: m3.surfaceContainer,
          pointerEvents: "none",
          userSelect: "none",
          animation: "m3-item-in 520ms var(--m3-spring-default-spatial) both",
        }}
      >
        <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
          <Box
            sx={{ flexGrow: 1, height: 40, borderRadius: "20px", bgcolor: m3.surfaceContainerHighest, opacity: 0.7 }}
          />
          <Box sx={{ display: "flex", gap: "2px" }}>
            <Box sx={seg(true, false)}>
              <ArrowSync fontSize="small" />
            </Box>
            <Box sx={seg(false, true, true)}>
              <MoreHorizontal fontSize="small" />
            </Box>
          </Box>
        </Box>
        <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 1 }}>
          <Box
            sx={{
              py: 0.5,
              borderRadius: "16px",
              bgcolor: theme.palette.mode == "dark" ? m3.surfaceContainerHigh : m3.surfaceContainerLowest,
              boxShadow: theme.shadows[3],
              transformOrigin: "top right",
              animation: "m3-pop 480ms 160ms var(--m3-spring-fast-spatial) both",
            }}
          >
            <Box sx={item(false)}>
              <PinOutlined />
              {t("application:fileManager.pin")}
            </Box>
            <Box sx={item(true)}>
              <FolderLink />
              {t("application:fileManager.saveShortcut")}
            </Box>
          </Box>
        </Box>
      </Box>
      <Stack spacing={1}>
        <Typography variant="h6" fontWeight={600}>
          {t("application:fileManager.shareWithMeEmpty")}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t("application:fileManager.shareWithMeEmptyDes")}
        </Typography>
      </Stack>
    </Stack>
  );
};

const EmptyFileList = memo(
  React.forwardRef(({ ...rest }: EmptyFileListProps, ref) => {
    const { t } = useTranslation("application");
    const theme = useTheme();
    // Phones use the floating + button instead of the "New" button and can't drag files in.
    const fabLayout = useMediaQuery(theme.breakpoints.down("sm"));
    const fmIndex = useContext(FmIndexContext);
    const currentFs = useAppSelector((state) => state.fileManager[fmIndex]?.current_fs);
    const search_params = useAppSelector((state) => state.fileManager[fmIndex]?.search_params);
    const recursion_limit_reached = useAppSelector((state) => state.fileManager[fmIndex].list?.recursion_limit_reached);
    const capability = useAppSelector((state) => state.fileManager[fmIndex].list?.props.capability);

    const canCreate = useMemo(() => {
      const bs = new Boolset(capability);
      return bs.enabled(NavigatorCapability.create_file);
    }, [capability]);

    return (
      <Box
        ref={ref}
        {...rest}
        sx={{
          p: 2,
          height: "100%",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          flexDirection: "column",
          ...rest.sx,
        }}
      >
        {currentFs == Filesystem.shared_with_me && (
          <>
            <SharedWithMeEmpty />
            {recursion_limit_reached && <SearchLimitReached />}
          </>
        )}
        {currentFs != Filesystem.shared_with_me && (
          <>
            <Nothing
              primary={
                search_params || !canCreate
                  ? t("fileManager.nothingFound")
                  : t(fabLayout ? "fileManager.emptyFolderTouch" : "fileManager.dropFileHere")
              }
              secondary={
                search_params || !canCreate
                  ? undefined
                  : t(fabLayout ? "fileManager.orTapFabButton" : "fileManager.orClickUploadButton")
              }
            />
            {recursion_limit_reached && <SearchLimitReached />}
          </>
        )}
      </Box>
    );
  }),
);

export default EmptyFileList;
