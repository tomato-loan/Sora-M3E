// 空盒 Sora batch F: 站点公告 — shown once to logged-in users, again whenever
// the announcement text changes (seen version kept per user in localStorage).
import { DialogContent, Link, Typography } from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppSelector } from "../../redux/hooks.ts";
import SessionManager from "../../session";
import DraggableDialog from "../Dialogs/DraggableDialog.tsx";

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36) + s.length.toString(36);
};

const URL_RE = /(https?:\/\/[^\s<>"'，。）)]+)/g;

const Linkified = ({ text }: { text: string }) => (
  <>
    {text.split(URL_RE).map((part, i) =>
      i % 2 == 1 ? (
        <Link key={i} href={part} target={"_blank"} rel={"noopener noreferrer"}>
          {part}
        </Link>
      ) : (
        <span key={i}>{part}</span>
      ),
    )}
  </>
);

const SoraAnnouncement = () => {
  const { t } = useTranslation("application");
  const announcement = useAppSelector((state) => state.siteConfig.basic.config.sora_announcement);
  const user = SessionManager.currentLoginOrNull();
  const uid = user?.user?.id;
  const [open, setOpen] = useState(false);
  const key = useMemo(() => (uid ? `sora_announcement_seen_${uid}` : ""), [uid]);
  const version = useMemo(() => (announcement ? hash(announcement) : ""), [announcement]);

  useEffect(() => {
    if (!key || !version) {
      setOpen(false);
      return;
    }
    setOpen(localStorage.getItem(key) != version);
  }, [key, version]);

  const close = () => {
    if (key && version) localStorage.setItem(key, version);
    setOpen(false);
  };

  if (!announcement || !uid) return null;
  return (
    <DraggableDialog
      title={t("soraF.announcement")}
      showActions
      okText={t("soraF.gotIt")}
      onAccept={close}
      dialogProps={{ open, onClose: close, fullWidth: true, maxWidth: "sm" }}
    >
      <DialogContent>
        <Typography variant={"body2"} sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
          <Linkified text={announcement} />
        </Typography>
      </DialogContent>
    </DraggableDialog>
  );
};

export default SoraAnnouncement;
