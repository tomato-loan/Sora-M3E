// 空盒 Sora: admin audit log (事件) page.
import {
  Box,
  Button,
  Checkbox,
  Container,
  DialogContent,
  FormControl,
  Link,
  ListItemText,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import { enqueueSnackbar } from "notistack";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { adminCleanupAudit, adminListAudit, SoraAuditFilter, SoraAuditLog } from "../../../api/sora.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import { formatLocalTime } from "../../../util/datetime.ts";
import { DefaultCloseAction } from "../../Common/Snackbar/snackbar.tsx";
import {
  DenseFilledTextField,
  DenseSelect,
  NoWrapTableCell,
  SecondaryButton,
  StyledTableContainerPaper,
} from "../../Common/StyledComponents.tsx";
import DraggableDialog from "../../Dialogs/DraggableDialog.tsx";
import { SquareMenuItem } from "../../FileManager/ContextMenu/ContextMenu.tsx";
import ArrowSync from "../../Icons/ArrowSync.tsx";
import Broom from "../../Icons/Broom.tsx";
import PageContainer from "../../Pages/PageContainer.tsx";
import PageHeader from "../../Pages/PageHeader.tsx";
import { getEventName, supportedAuditTypes } from "../Settings/Event/Events.tsx";
import TablePagination from "../Common/TablePagination.tsx";

const emptyFilter: SoraAuditFilter = { types: "", user_id: "", ip: "", target: "", from: "", to: "" };

// datetime-local value -> RFC3339 with the browser's offset
const toRFC3339 = (v?: string) => {
  if (!v) return "";
  const d = new Date(v);
  return isNaN(d.getTime()) ? "" : d.toISOString();
};

const contentText = (l: SoraAuditLog) => {
  if (!l.content) return "";
  try {
    return JSON.stringify(l.content);
  } catch {
    return "";
  }
};

const AuditLogList = () => {
  const { t } = useTranslation("dashboard");
  const dispatch = useAppDispatch();
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<SoraAuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [draft, setDraft] = useState<SoraAuditFilter>(emptyFilter);
  const [filter, setFilter] = useState<SoraAuditFilter>(emptyFilter);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleanupBefore, setCleanupBefore] = useState("");
  const [cleanupTypes, setCleanupTypes] = useState<number[]>([]);
  const [cleaning, setCleaning] = useState(false);

  const eventLabel = (type: number) => t(`settings.event.${getEventName(type)}`, getEventName(type));

  const fetchLogs = useCallback(() => {
    setLoading(true);
    dispatch(adminListAudit(page, pageSize, { ...filter, from: toRFC3339(filter.from), to: toRFC3339(filter.to) }))
      .then((res) => {
        setLogs(res.logs);
        setTotal(res.total);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [dispatch, page, pageSize, filter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const apply = (f: SoraAuditFilter) => {
    setDraft(f);
    setFilter(f);
    setPage(1);
  };

  const doCleanup = () => {
    const before = toRFC3339(cleanupBefore);
    if (!before) return;
    setCleaning(true);
    dispatch(adminCleanupAudit(before, cleanupTypes))
      .then((n) => {
        enqueueSnackbar({ message: `${t("event.cleanup")}: ${n}`, variant: "success", action: DefaultCloseAction });
        setCleanupOpen(false);
        fetchLogs();
      })
      .catch(() => {})
      .finally(() => setCleaning(false));
  };

  const typeOptions = supportedAuditTypes.map((tp) => (
    <SquareMenuItem key={tp} value={tp.toString()}>
      <ListItemText slotProps={{ primary: { variant: "body2" } }}>{eventLabel(tp)}</ListItemText>
    </SquareMenuItem>
  ));

  return (
    <PageContainer>
      <DraggableDialog
        title={t("event.cleanupAuditLog")}
        showActions
        showCancel
        loading={cleaning}
        disabled={!cleanupBefore}
        onAccept={doCleanup}
        dialogProps={{ open: cleanupOpen, onClose: () => setCleanupOpen(false), fullWidth: true, maxWidth: "xs" }}
      >
        <DialogContent>
          <Stack spacing={2}>
            <Typography variant={"body2"} color={"text.secondary"}>
              {t("event.cleanupAuditLogDescription")}
            </Typography>
            <FormControl fullWidth>
              <Typography variant={"subtitle2"} sx={{ mb: 0.5 }}>
                {t("event.cleanupNotAfter")}
              </Typography>
              <DenseFilledTextField
                type={"datetime-local"}
                value={cleanupBefore}
                onChange={(e) => setCleanupBefore(e.target.value)}
              />
            </FormControl>
            <FormControl fullWidth>
              <Typography variant={"subtitle2"} sx={{ mb: 0.5 }}>
                {t("event.cleanupEventTypes")}
              </Typography>
              <DenseSelect
                multiple
                value={cleanupTypes.map((x) => x.toString())}
                onChange={(e) => setCleanupTypes((e.target.value as string[]).map((x) => parseInt(x)))}
                renderValue={(v: any) => (v as string[]).map((x) => eventLabel(parseInt(x))).join("、")}
              >
                {supportedAuditTypes.map((tp) => (
                  <SquareMenuItem key={tp} value={tp.toString()} dense>
                    <Checkbox size={"small"} checked={cleanupTypes.includes(tp)} sx={{ p: 0, mr: 1 }} />
                    <ListItemText slotProps={{ primary: { variant: "body2" } }}>{eventLabel(tp)}</ListItemText>
                  </SquareMenuItem>
                ))}
              </DenseSelect>
              <Typography variant={"caption"} color={"text.secondary"}>
                {t("event.cleanupEventTypesDes")}
              </Typography>
            </FormControl>
          </Stack>
        </DialogContent>
      </DraggableDialog>
      <Container maxWidth="xl">
        <PageHeader title={t("nav.events")} />
        <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: "wrap", gap: 1 }} useFlexGap>
          <DenseSelect
            value={draft.types ?? ""}
            displayEmpty
            onChange={(e) => apply({ ...draft, types: e.target.value as string })}
            sx={{ minWidth: 160 }}
          >
            <SquareMenuItem value={""}>
              <ListItemText slotProps={{ primary: { variant: "body2" } }}>{t("event.allTypes")}</ListItemText>
            </SquareMenuItem>
            {typeOptions}
          </DenseSelect>
          <DenseFilledTextField
            placeholder={t("event.userID")}
            value={draft.user_id}
            onChange={(e) => setDraft({ ...draft, user_id: e.target.value.replace(/\D/g, "") })}
            sx={{ width: 110 }}
          />
          <DenseFilledTextField
            placeholder={t("event.ip")}
            value={draft.ip}
            onChange={(e) => setDraft({ ...draft, ip: e.target.value.trim() })}
            sx={{ width: 150 }}
          />
          <DenseFilledTextField
            placeholder={t("event.target")}
            value={draft.target}
            onChange={(e) => setDraft({ ...draft, target: e.target.value })}
            sx={{ width: 180 }}
          />
          <Tooltip title={t("event.from")}>
            <DenseFilledTextField
              type={"datetime-local"}
              value={draft.from}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            />
          </Tooltip>
          <Tooltip title={t("event.to")}>
            <DenseFilledTextField
              type={"datetime-local"}
              value={draft.to}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            />
          </Tooltip>
          <Button variant={"contained"} onClick={() => apply(draft)}>
            {t("event.applyFilter")}
          </Button>
          <SecondaryButton variant={"contained"} onClick={() => apply(emptyFilter)}>
            {t("event.resetFilter")}
          </SecondaryButton>
          <SecondaryButton onClick={fetchLogs} disabled={loading} variant={"contained"} startIcon={<ArrowSync />}>
            {t("node.refresh")}
          </SecondaryButton>
          <SecondaryButton onClick={() => setCleanupOpen(true)} variant={"contained"} startIcon={<Broom />}>
            {t("event.cleanup")}
          </SecondaryButton>
        </Stack>
        <TableContainer component={StyledTableContainerPaper}>
          <Table size="small" sx={{ width: "100%", tableLayout: "fixed", minWidth: 1000 }}>
            <TableHead>
              <TableRow>
                <NoWrapTableCell width={70}>{t("group.#")}</NoWrapTableCell>
                <NoWrapTableCell width={170}>{t("event.time")}</NoWrapTableCell>
                <NoWrapTableCell width={150}>{t("event.event")}</NoWrapTableCell>
                <NoWrapTableCell width={180}>{t("event.initiator")}</NoWrapTableCell>
                <NoWrapTableCell width={140}>{t("event.ip")}</NoWrapTableCell>
                <NoWrapTableCell>{t("event.target")}</NoWrapTableCell>
                <NoWrapTableCell>{t("event.details")}</NoWrapTableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading &&
                Array.from(Array(5)).map((_, i) => (
                  <TableRow key={`l-${i}`}>
                    {Array.from(Array(7)).map((__, j) => (
                      <TableCell key={j}>
                        <Skeleton variant={"text"} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              {!loading && logs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} sx={{ py: 6, textAlign: "center", borderBottom: "none" }}>
                    <Typography component={"div"} sx={{ position: "sticky", left: 16, width: "min(100%, calc(100vw - 64px))", textAlign: "center" }} variant={"body2"} color={"text.secondary"}>
                      {t("event.noEvents")}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {!loading &&
                logs.map((l) => (
                  <TableRow key={l.id} hover sx={{ "&:last-child td, &:last-child th": { border: 0 } }}>
                    <TableCell>{l.id}</TableCell>
                    <NoWrapTableCell>
                      <Typography variant={"body2"} color={"text.secondary"}>
                        {formatLocalTime(l.created_at)}
                      </Typography>
                    </NoWrapTableCell>
                    <TableCell>
                      <Link
                        component={"button"}
                        type={"button"}
                        underline={"hover"}
                        color={l.type === 4 ? "error" : "inherit"}
                        onClick={() => apply({ ...filter, types: l.type.toString() })}
                        sx={{ textAlign: "left" }}
                      >
                        <Typography variant={"body2"} noWrap>
                          {eventLabel(l.type)}
                        </Typography>
                      </Link>
                    </TableCell>
                    <TableCell>
                      {l.user_id > 0 ? (
                        <Link
                          component={"button"}
                          type={"button"}
                          underline={"hover"}
                          color={"inherit"}
                          onClick={() => apply({ ...filter, user_id: l.user_id.toString() })}
                          sx={{ display: "block", maxWidth: "100%", textAlign: "left" }}
                        >
                          <Typography variant={"body2"} noWrap>
                            {l.user ? l.user.nick || l.user.email : `#${l.user_id}`}
                          </Typography>
                          {l.user && (
                            <Typography variant={"caption"} color={"text.secondary"} noWrap component={"div"}>
                              #{l.user_id} {l.user.email}
                            </Typography>
                          )}
                        </Link>
                      ) : (
                        <Typography variant={"body2"} color={"text.secondary"}>
                          {t("event.anonymous")}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Tooltip title={l.user_agent}>
                        <Link
                          component={"button"}
                          type={"button"}
                          underline={"hover"}
                          color={"inherit"}
                          onClick={() => l.ip && apply({ ...filter, ip: l.ip })}
                        >
                          <Typography variant={"body2"} noWrap>
                            {l.ip || "-"}
                          </Typography>
                        </Link>
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <Tooltip title={l.target}>
                        <Typography variant={"body2"} noWrap>
                          {l.target || "-"}
                        </Typography>
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <Tooltip title={<Box sx={{ wordBreak: "break-all" }}>{contentText(l)}</Box>}>
                        <Typography variant={"caption"} color={"text.secondary"} noWrap component={"div"}>
                          {contentText(l) || "-"}
                        </Typography>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </TableContainer>
        {total > 0 && (
          <Box sx={{ mt: 1 }}>
            <TablePagination
              page={page}
              totalItems={total}
              rowsPerPage={pageSize}
              rowsPerPageOptions={[10, 25, 50, 100]}
              onRowsPerPageChange={(value) => {
                setPageSize(value);
                setPage(1);
              }}
              onChange={(_, value) => setPage(value)}
            />
          </Box>
        )}
      </Container>
    </PageContainer>
  );
};

export default AuditLogList;
