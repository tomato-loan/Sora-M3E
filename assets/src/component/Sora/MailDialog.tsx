// 空盒 Sora: shows one mail, or steps through several (used for broadcast mail on entry).
import { Box, Button, Chip, DialogContent, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { SoraMail } from "../../api/sora.ts";
import { formatLocalTime } from "../../util/datetime.ts";
import DraggableDialog from "../Dialogs/DraggableDialog.tsx";
import MailText from "./MailText.tsx";

export interface MailDialogProps {
  open: boolean;
  mails: SoraMail[];
  onClose: () => void;
  onView?: (mail: SoraMail) => void;
}

const MailDialog = ({ open, mails, onClose, onView }: MailDialogProps) => {
  const { t } = useTranslation("application");
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setIndex(0);
    }
  }, [open, mails]);

  const mail = mails[Math.min(index, mails.length - 1)];

  useEffect(() => {
    if (open && mail && onView) {
      onView(mail);
    }
  }, [open, mail?.id]);

  if (!mail) {
    return null;
  }

  const multiple = mails.length > 1;

  return (
    <DraggableDialog
      title={mail.subject}
      showActions
      okText={t("sora.gotIt")}
      onAccept={onClose}
      secondaryAction={
        multiple ? (
          <Stack direction={"row"} spacing={1} alignItems={"center"}>
            <Button size={"small"} disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
              {t("sora.prev")}
            </Button>
            <Typography variant={"caption"} color={"text.secondary"}>
              {index + 1} / {mails.length}
            </Typography>
            <Button size={"small"} disabled={index >= mails.length - 1} onClick={() => setIndex((i) => i + 1)}>
              {t("sora.next")}
            </Button>
          </Stack>
        ) : undefined
      }
      dialogProps={{
        open,
        onClose,
        fullWidth: true,
        maxWidth: "sm",
      }}
    >
      <DialogContent sx={{ pt: 0 }}>
        <Stack direction={"row"} spacing={1} alignItems={"center"} sx={{ mb: 2 }}>
          {mail.is_broadcast && <Chip size={"small"} label={t("sora.broadcast")} />}
          <Typography variant={"caption"} color={"text.secondary"}>
            {formatLocalTime(mail.created_at)}
          </Typography>
        </Stack>
        <Box sx={{ maxHeight: "60vh", overflowY: "auto" }}>
          <MailText text={mail.body} />
        </Box>
      </DialogContent>
    </DraggableDialog>
  );
};

export default MailDialog;
