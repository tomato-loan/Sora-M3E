// 空盒 Sora: single app-root host for the share abuse report dialog.
// Anywhere in the UI call openShareReport(shareId, name); the dialog itself is mounted
// once in GlobalDialogs, outside the file manager / explorer tree.
import { SvgIcon, SvgIconProps } from "@mui/material";
import { useEffect, useState } from "react";
import ReportShareDialog from "./ReportShareDialog.tsx";

const EVENT = "sora:report-share";

export function openShareReport(shareId: string, shareName?: string) {
  // defer so the menu / popover that triggered it can close first
  setTimeout(() => window.dispatchEvent(new CustomEvent(EVENT, { detail: { shareId, shareName } })), 0);
}

const ReportShareHost = () => {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<{ shareId: string; shareName?: string } | null>(null);

  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent).detail as { shareId: string; shareName?: string };
      if (!d?.shareId) return;
      setTarget(d);
      setOpen(true);
    };
    window.addEventListener(EVENT, h);
    return () => window.removeEventListener(EVENT, h);
  }, []);

  if (!target) return null;
  return (
    <ReportShareDialog
      open={open}
      onClose={() => setOpen(false)}
      shareId={target.shareId}
      shareName={target.shareName}
    />
  );
};

export default ReportShareHost;

// Fluent-style flag icon used for report entries.
export const FlagIcon = (props: SvgIconProps) => (
  <SvgIcon {...props}>
    <path d="M3 3.75A.75.75 0 0 1 3.75 3h15.5a.75.75 0 0 1 .62 1.15l-3.59 5.475 3.59 5.474a.75.75 0 0 1-.62 1.151H4.5v4a.75.75 0 0 1-1.5 0V3.75ZM4.5 14.75h13.36l-3.1-4.711a.75.75 0 0 1 0-.828L17.86 4.5H4.5v10.25Z" />
  </SvgIcon>
);
