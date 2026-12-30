// 空盒 Sora: report a share link (滥用举报).
// Rendered once at the app root (see ReportShareHost / GlobalDialogs), never inside the
// explorer tree, so pointer / touch / key handlers of the file manager can't interfere with
// typing on mobile. Uses a plain (non-draggable) MUI Dialog, a native <select> and a standard
// multiline TextField for maximum robustness with soft keyboards / IMEs.
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { enqueueSnackbar } from "notistack";
import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { reportShare } from "../../api/sora.ts";
import { useAppDispatch } from "../../redux/hooks.ts";
import { DefaultCloseAction } from "../Common/Snackbar/snackbar.tsx";

export interface ReportShareDialogProps {
  open: boolean;
  onClose: () => void;
  shareId: string;
  shareName?: string;
}

const stop = (e: React.SyntheticEvent) => e.stopPropagation();
// Keep every interaction inside the dialog from bubbling (through the React portal tree)
// to ancestors that might preventDefault / steal focus.
const stopHandlers = {
  onClick: stop,
  onMouseDown: stop,
  onMouseUp: stop,
  onMouseMove: stop,
  onPointerDown: stop,
  onPointerUp: stop,
  onTouchStart: stop,
  onTouchEnd: stop,
  onTouchMove: stop,
  onKeyDown: stop,
  onKeyUp: stop,
  onKeyPress: stop,
  onContextMenu: stop,
  onDragStart: stop,
  onCompositionStart: stop,
  onCompositionUpdate: stop,
  onCompositionEnd: stop,
  onInput: stop,
};

const ReportShareDialog = ({ open, onClose, shareId, shareName }: ReportShareDialogProps) => {
  const { t } = useTranslation("application");
  const dispatch = useAppDispatch();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [reason, setReason] = useState(0);
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const rawOptions = t("vas.reportReasonOptions", { returnObjects: true });
  const options = Array.isArray(rawOptions) ? (rawOptions as string[]) : [];

  useEffect(() => {
    if (open) {
      setReason(0);
      setDescription("");
      setLoading(false);
    }
  }, [open, shareId]);

  const close = useCallback(() => {
    if (!loading) onClose();
  }, [loading, onClose]);

  const submit = () => {
    if (loading) return;
    setLoading(true);
    dispatch(reportShare(shareId, reason, description.trim()))
      .then(() => {
        enqueueSnackbar({ message: t("vas.reportAbuseSuccess"), variant: "success", action: DefaultCloseAction });
        onClose();
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      fullWidth
      maxWidth={"xs"}
      disableRestoreFocus
      scroll={"body"}
      {...stopHandlers}
      slotProps={{ paper: { sx: { m: isMobile ? 2 : 4, width: isMobile ? "calc(100% - 32px)" : undefined } } }}
    >
      <DialogTitle>{t("vas.report")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {shareName && (
            <div>
              <Typography variant={"subtitle2"} sx={{ mb: 0.5 }}>
                {t("vas.reportTarget")}
              </Typography>
              <Typography variant={"body2"} color={"text.secondary"} sx={{ wordBreak: "break-all" }}>
                {shareName}
              </Typography>
            </div>
          )}
          <TextField
            select
            fullWidth
            size={"small"}
            label={t("vas.reportReason")}
            value={reason}
            onChange={(e) => setReason(parseInt(e.target.value as string) || 0)}
            SelectProps={{ native: true }}
            inputProps={{ id: "sora-report-reason", "data-testid": "sora-report-reason" }}
          >
            {options.map((o, i) => (
              <option key={i} value={i}>
                {o}
              </option>
            ))}
          </TextField>
          <TextField
            fullWidth
            multiline
            minRows={3}
            maxRows={8}
            label={t("vas.reportDescription")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            autoComplete={"off"}
            inputProps={{ maxLength: 1000, id: "sora-report-desc", "data-testid": "sora-report-desc" }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={loading}>
          {t("common:cancel")}
        </Button>
        <Button variant={"contained"} onClick={submit} disabled={loading} data-testid={"sora-report-submit"}>
          {t("common:ok")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ReportShareDialog;
