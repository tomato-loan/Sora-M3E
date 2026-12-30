import { LinearProgress, linearProgressClasses, Skeleton, styled, Typography } from "@mui/material";
import WavyProgress from "../../../m3/ui/WavyProgress.tsx";
import { memo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks.ts";
import { updateUserCapacity } from "../../../redux/thunks/filemanager.ts";
import { sizeToString } from "../../../util";
import { RadiusFrame } from "../RadiusFrame.tsx";

const StyledBox = styled(RadiusFrame)(({ theme }) => ({
  padding: theme.spacing(1.75, 2.5, 1.5, 2.5),
  margin: theme.spacing(0, 1, 0, 1),
  borderRadius: 24,
  backgroundColor: theme.m3.surfaceContainerLowest,
}));

const StorageHeaderContainer = styled("div")(() => ({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
}));

// M3 Expressive determinate progress: rounded active indicator, a small gap before the
// track, and a stop dot at the end of the track.
const BorderLinearProgress = styled(LinearProgress)<{ warning: boolean }>(({ theme, warning }) => ({
  height: 8,
  borderRadius: 4,
  overflow: "hidden",
  position: "relative",
  [`&.${linearProgressClasses.colorPrimary}`]: {
    backgroundColor: warning ? theme.m3.warningContainer : theme.m3.secondaryContainer,
  },
  [`& .${linearProgressClasses.bar}`]: {
    borderRadius: 4,
    backgroundColor: warning ? theme.palette.warning.main : theme.palette.primary.main,
    boxShadow: `4px 0 0 0 ${theme.palette.background.paper}`,
  },
  "&::after": {
    content: '""',
    position: "absolute",
    right: 2,
    top: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: warning ? theme.palette.warning.main : theme.palette.primary.main,
  },
  marginTop: theme.spacing(1),
}));

const StorageSummary = memo(() => {
  const { t } = useTranslation("application");
  const dispatch = useAppDispatch();
  const capacity = useAppSelector((state) => state.fileManager[0].capacity);
  useEffect(() => {
    if (!capacity) {
      dispatch(updateUserCapacity(0));
      return;
    }
  }, [capacity]);
  return (
    <StyledBox withBorder>
      <StorageHeaderContainer>
        <Typography variant={"subtitle2"}>{t("application:navbar.storage")}</Typography>
      </StorageHeaderContainer>
      {capacity && (
        <WavyProgress
          sx={{ mt: 1, mb: 0.5 }}
          color={capacity.used > capacity.total ? "warning.main" : undefined}
          value={Math.max(2, Math.min(100, (capacity.used / capacity.total) * 100))}
        />
      )}
      {!capacity && <Skeleton sx={{ mt: 1, height: 8 }} variant="rounded" />}
      <Typography variant={"caption"} color={"text.secondary"}>
        {capacity ? (
          `${sizeToString(capacity.used)} / ${sizeToString(capacity.total)}`
        ) : (
          <Skeleton sx={{ width: "50%" }} variant="text" />
        )}
      </Typography>
    </StyledBox>
  );
});

export default StorageSummary;
