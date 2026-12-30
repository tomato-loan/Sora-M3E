// 空盒 Sora: daily check-in card, shown above the storage card in the sidebar.
import { LoadingButton } from "@mui/lab";
import { Box, Collapse, Fade, styled, Typography } from "@mui/material";
import { enqueueSnackbar } from "notistack";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckinStatus, getCheckinStatus, sendCheckin } from "../../api/sora.ts";
import { AppError } from "../../api/request.ts";
import { useAppDispatch } from "../../redux/hooks.ts";
import { updateUserCapacity } from "../../redux/thunks/filemanager.ts";
import { sizeToString } from "../../util";
import { DefaultCloseAction } from "../Common/Snackbar/snackbar.tsx";
import { RadiusFrame } from "../Frame/RadiusFrame.tsx";

const StyledBox = styled(RadiusFrame)(({ theme }) => ({
  padding: theme.spacing(1, 2, 1, 2),
  margin: theme.spacing(0, 2, 0, 2),
}));

const HeaderRow = styled("div")(() => ({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  minHeight: 26,
}));

const MiB = 1024 * 1024;
// Keep setTimeout within its 32-bit limit.
const maxTimer = 2 ** 31 - 1;

const CheckinCard = memo(() => {
  const { t } = useTranslation("application");
  const dispatch = useAppDispatch();
  const [status, setStatus] = useState<CheckinStatus | undefined>();
  const [show, setShow] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [earned, setEarned] = useState<CheckinStatus | undefined>();
  const nextResetRef = useRef<number>(0);

  const refresh = useCallback(() => {
    dispatch(getCheckinStatus())
      .then((s) => {
        setStatus(s);
        nextResetRef.current = s.next_reset;
        const visible = s.enabled && !s.checked_in;
        if (visible) {
          setEarned(undefined);
          setMounted(true);
          setShow(true);
        } else {
          setShow(false);
        }
      })
      .catch(() => {});
  }, [dispatch]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Come back after 00:00 (Asia/Shanghai, decided by the server) without a page reload.
  useEffect(() => {
    if (!status) {
      return;
    }
    const wait = Math.min(maxTimer, Math.max(1000, status.next_reset - Date.now() + 1500));
    const timer = setTimeout(refresh, wait);
    return () => clearTimeout(timer);
  }, [status, refresh]);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible" && nextResetRef.current && Date.now() > nextResetRef.current) {
        refresh();
      }
    };
    const interval = setInterval(check, 60 * 1000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refresh]);

  const onCheckin = useCallback(() => {
    setLoading(true);
    dispatch(sendCheckin())
      .then((s) => {
        setEarned(s);
        nextResetRef.current = s.next_reset;
        dispatch(updateUserCapacity(0));
        setTimeout(() => {
          setShow(false);
          setStatus(s);
        }, 2600);
      })
      .catch((e) => {
        if (e instanceof AppError && e.code == 409) {
          setShow(false);
          refresh();
          return;
        }
        enqueueSnackbar({
          message: e instanceof AppError && e.code == 40019 ? t("sora.checkinDisabled") : e?.message ?? "",
          variant: "error",
          action: DefaultCloseAction,
        });
      })
      .finally(() => setLoading(false));
  }, [dispatch, refresh, t]);

  if (!mounted) {
    return null;
  }

  return (
    <Collapse in={show} appear onExited={() => setMounted(false)}>
      <Box sx={{ pb: 1 }}>
        <StyledBox withBorder>
          {!earned ? (
            <Box>
              <HeaderRow>
                <Typography variant={"subtitle2"}>{t("sora.checkinTitle")}</Typography>
                <LoadingButton
                  size={"small"}
                  variant={"contained"}
                  disableElevation
                  loading={loading}
                  onClick={onCheckin}
                  sx={{ minWidth: 0, px: 1.5, py: 0.25, lineHeight: 1.6 }}
                >
                  <span>{t("sora.checkinAction")}</span>
                </LoadingButton>
              </HeaderRow>
              <Typography variant={"caption"} color={"text.secondary"} component={"div"} sx={{ mt: 0.5 }}>
                {t("sora.checkinHint")}
              </Typography>
            </Box>
          ) : (
            <Fade in>
              <Box>
                <HeaderRow>
                  <Typography variant={"subtitle2"} color={"primary"}>
                    {t("sora.checkinEarned", { size: `${Math.round(earned.today_bonus / MiB)} MB` })}
                    {(earned.today_points ?? 0) > 0 &&
                      `，${t("soraVas.checkinPointsEarned", { num: earned.today_points })}`}
                  </Typography>
                </HeaderRow>
                <Typography variant={"caption"} color={"text.secondary"} component={"div"} sx={{ mt: 0.5 }}>
                  {earned.streak > 1
                    ? t("sora.checkinTotalStreak", { total: sizeToString(earned.total_bonus), days: earned.streak })
                    : t("sora.checkinTotal", { total: sizeToString(earned.total_bonus) })}
                </Typography>
              </Box>
            </Fade>
          )}
        </StyledBox>
      </Box>
    </Collapse>
  );
});

export default CheckinCard;
