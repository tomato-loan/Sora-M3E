// 空盒 Sora: envelope in the top bar with unread badge, mail popover, and broadcast popup on entry.
import {
  Badge,
  Box,
  Button,
  Divider,
  IconButton,
  List,
  ListItemButton,
  Popover,
  Skeleton,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getMyMails, markAllMailRead, markMailRead, SoraMail } from "../../api/sora.ts";
import { useAppDispatch } from "../../redux/hooks.ts";
import TimeBadge from "../Common/TimeBadge.tsx";
import MailOutlined from "../Icons/MailOutlined.tsx";
import MailDialog from "./MailDialog.tsx";

const pollInterval = 60 * 1000;

const MailButton = () => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const dispatch = useAppDispatch();
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [mails, setMails] = useState<SoraMail[] | undefined>();
  const [unread, setUnread] = useState(0);
  const [viewing, setViewing] = useState<SoraMail[]>([]);
  const [viewOpen, setViewOpen] = useState(false);
  const [isBroadcastPopup, setIsBroadcastPopup] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const broadcastChecked = useRef(false);
  const seen = useRef<Set<number>>(new Set());

  const load = useCallback(
    (checkBroadcast = false) =>
      dispatch(getMyMails())
        .then((res) => {
          setMails(res.mails);
          setUnread(res.unread);
          if (checkBroadcast && !broadcastChecked.current) {
            broadcastChecked.current = true;
            const pending = res.mails.filter((m) => m.is_broadcast && !m.read);
            if (pending.length > 0) {
              setViewing(pending);
              setIsBroadcastPopup(true);
              setViewOpen(true);
            }
          }
        })
        .catch(() => {}),
    [dispatch],
  );

  useEffect(() => {
    load(true);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        load();
      }
    }, pollInterval);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const markLocalRead = useCallback((ids: number[]) => {
    setMails((prev) => prev?.map((m) => (ids.includes(m.id) ? { ...m, read: true } : m)));
  }, []);

  const onView = useCallback(
    (mail: SoraMail) => {
      if (mail.read || seen.current.has(mail.id)) {
        return;
      }
      seen.current.add(mail.id);
      markLocalRead([mail.id]);
      dispatch(markMailRead(mail.id))
        .then((r) => setUnread(r.unread))
        .catch(() => {});
    },
    [dispatch, markLocalRead],
  );

  const openMail = (mail: SoraMail) => {
    setIsBroadcastPopup(false);
    setViewing([mail]);
    setViewOpen(true);
    setOpen(false);
  };

  const closeView = () => {
    setViewOpen(false);
    if (isBroadcastPopup) {
      // Closing the entry popup counts as having seen every broadcast it offered.
      viewing.filter((m) => !m.read).forEach((m) => onView(m));
    }
  };

  const markAll = () => {
    setMarkingAll(true);
    dispatch(markAllMailRead())
      .then((r) => {
        setUnread(r.unread);
        setMails((prev) => prev?.map((m) => ({ ...m, read: true })));
      })
      .catch(() => {})
      .finally(() => setMarkingAll(false));
  };

  const onOpen = () => {
    setOpen(true);
    load();
  };

  const preview = (body: string) => body.replace(/\s+/g, " ").trim();

  const list = useMemo(() => {
    if (!mails) {
      return (
        <Box sx={{ px: 2, py: 1.5 }}>
          {[0, 1, 2].map((i) => (
            <Box key={i} sx={{ py: 1 }}>
              <Skeleton variant={"text"} width={"60%"} />
              <Skeleton variant={"text"} width={"90%"} />
            </Box>
          ))}
        </Box>
      );
    }
    if (mails.length === 0) {
      return (
        <Stack alignItems={"center"} spacing={1} sx={{ py: 5, color: "text.disabled" }}>
          <MailOutlined sx={{ fontSize: 40 }} />
          <Typography variant={"body2"} color={"text.secondary"}>
            {t("sora.noMail")}
          </Typography>
        </Stack>
      );
    }
    return (
      <List disablePadding sx={{ maxHeight: isMobile ? "60vh" : 420, overflowY: "auto", py: 0.5 }}>
        {mails.map((m) => (
          <ListItemButton
            key={m.id}
            onClick={() => openMail(m)}
            sx={{ alignItems: "flex-start", px: 2, py: 1, gap: 1.25 }}
          >
            <Box
              sx={{
                mt: "7px",
                width: 7,
                height: 7,
                flexShrink: 0,
                borderRadius: "50%",
                bgcolor: m.read ? "transparent" : "primary.main",
              }}
            />
            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
              <Stack direction={"row"} spacing={1} alignItems={"baseline"} justifyContent={"space-between"}>
                <Typography
                  variant={"body2"}
                  noWrap
                  sx={{ fontWeight: m.read ? 400 : 600, minWidth: 0 }}
                  color={m.read ? "text.secondary" : "text.primary"}
                >
                  {m.is_broadcast && (
                    <Typography
                      component={"span"}
                      variant={"body2"}
                      color={"primary"}
                      sx={{ fontWeight: "inherit", mr: 0.75 }}
                    >
                      {t("sora.broadcast")}
                    </Typography>
                  )}
                  {m.subject}
                </Typography>
                <TimeBadge
                  variant={"caption"}
                  color={"text.secondary"}
                  datetime={m.created_at}
                  sx={{ flexShrink: 0, whiteSpace: "nowrap" }}
                />
              </Stack>
              <Typography
                variant={"caption"}
                color={"text.secondary"}
                sx={{
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                  wordBreak: "break-word",
                  mt: 0.25,
                }}
              >
                {preview(m.body)}
              </Typography>
            </Box>
          </ListItemButton>
        ))}
      </List>
    );
  }, [mails, isMobile, t]);

  return (
    <>
      <Tooltip title={t("sora.mail")} enterDelay={300}>
        <IconButton ref={anchorRef} onClick={onOpen} size="large">
          <Badge
            badgeContent={unread}
            max={99}
            color={"primary"}
            sx={{ "& .MuiBadge-badge": { fontSize: 11, height: 18, minWidth: 18, px: 0.5 } }}
          >
            <MailOutlined />
          </Badge>
        </IconButton>
      </Tooltip>
      <Popover
        open={open}
        anchorEl={anchorRef.current}
        onClose={() => setOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: {
            sx: { width: isMobile ? "calc(100vw - 32px)" : 360, maxWidth: "calc(100vw - 32px)" },
          },
        }}
      >
        <Stack direction={"row"} alignItems={"center"} justifyContent={"space-between"} sx={{ pl: 2, pr: 1, py: 1 }}>
          <Typography variant={"subtitle1"} sx={{ fontWeight: 500 }}>
            {t("sora.mail")}
          </Typography>
          <Button size={"small"} disabled={unread === 0 || markingAll} onClick={markAll}>
            {t("sora.markAllRead")}
          </Button>
        </Stack>
        <Divider />
        {list}
      </Popover>
      <MailDialog open={viewOpen} mails={viewing} onClose={closeView} onView={onView} />
    </>
  );
};

export default MailButton;
