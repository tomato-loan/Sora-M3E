// 空盒 Sora: admin abuse report (举报) page.
import {
  Box,
  Container,
  IconButton,
  Link,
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
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { adminAbuseAction, adminDeleteAbuse, adminListAbuse, SoraAbuseReport } from "../../../api/sora.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import { confirmOperation } from "../../../redux/thunks/dialog.ts";
import { formatLocalTime } from "../../../util/datetime.ts";
import {
  NoWrapTableCell,
  SecondaryButton,
  SquareChip,
  StyledTableContainerPaper,
} from "../../Common/StyledComponents.tsx";
import ArrowSync from "../../Icons/ArrowSync.tsx";
import Checkmark from "../../Icons/Checkmark.tsx";
import Delete from "../../Icons/Delete.tsx";
import Dismiss from "../../Icons/Dismiss.tsx";
import LinkDismiss from "../../Icons/LinkDismiss.tsx";
import PersonLock from "../../Icons/PersonLock.tsx";
import ResponsiveTabs from "../../Common/ResponsiveTabs.tsx";
import PageContainer from "../../Pages/PageContainer.tsx";
import PageHeader from "../../Pages/PageHeader.tsx";
import TablePagination from "../Common/TablePagination.tsx";

const brief = (u?: { nick: string; email: string; id: number }) => (u ? u.nick || u.email || `#${u.id}` : "");

const AbuseReportList = () => {
  const { t } = useTranslation("dashboard");
  const { t: ta } = useTranslation("application");
  const dispatch = useAppDispatch();
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState<SoraAbuseReport[]>([]);
  const [total, setTotal] = useState(0);
  const [pending, setPending] = useState(0);
  const [status, setStatus] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [busy, setBusy] = useState<number | undefined>();
  const reasons = ta("vas.reportReasonOptions", { returnObjects: true }) as string[];

  const fetchReports = useCallback(() => {
    setLoading(true);
    dispatch(adminListAbuse(status, page, pageSize))
      .then((res) => {
        setReports(res.reports);
        setTotal(res.total);
        setPending(res.pending);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [dispatch, status, page, pageSize]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const act = (r: SoraAbuseReport, action: string, confirm?: string) => {
    const go = () => {
      setBusy(r.id);
      return dispatch(action === "delete" ? adminDeleteAbuse([r.id]) : adminAbuseAction(r.id, action))
        .then(() => fetchReports())
        .catch(() => {})
        .finally(() => setBusy(undefined));
    };
    if (confirm) {
      dispatch(confirmOperation(confirm))
        .then(go)
        .catch(() => {});
    } else {
      go();
    }
  };

  const statusChip = (r: SoraAbuseReport) => {
    if (r.status === 1)
      return (
        <SquareChip size={"small"} color={"success"} variant={"outlined"} label={t("abuseReport.statusHandled")} />
      );
    if (r.status === 2)
      return <SquareChip size={"small"} variant={"outlined"} label={t("abuseReport.statusDismissed")} />;
    return <SquareChip size={"small"} color={"warning"} variant={"outlined"} label={t("abuseReport.statusPending")} />;
  };

  const iconBtn = (title: string, icon: React.ReactNode, onClick: () => void, disabled?: boolean) => (
    <Tooltip title={title}>
      <span>
        <IconButton size={"small"} disabled={disabled || busy !== undefined} onClick={onClick}>
          {icon}
        </IconButton>
      </span>
    </Tooltip>
  );

  return (
    <PageContainer>
      <Container maxWidth="xl">
        <PageHeader title={t("nav.abuseReport")} />
        <Stack direction="row" spacing={1} sx={{ mb: 1, alignItems: "center", flexWrap: "wrap" }}>
          <Box sx={{ minWidth: 0, maxWidth: "100%" }}>
            <ResponsiveTabs
              value={status}
              onChange={(_, v) => {
                setStatus(v);
                setPage(1);
              }}
              tabs={[
                { value: 0, label: `${t("abuseReport.statusPending")}${pending ? ` (${pending})` : ""}` },
                { value: 1, label: t("abuseReport.statusHandled") },
                { value: 2, label: t("abuseReport.statusDismissed") },
                { value: -1, label: t("abuseReport.all") },
              ]}
            />
          </Box>
          <Box sx={{ flexGrow: 1 }} />
          <SecondaryButton onClick={fetchReports} disabled={loading} variant={"contained"} startIcon={<ArrowSync />}>
            {t("node.refresh")}
          </SecondaryButton>
        </Stack>
        <TableContainer component={StyledTableContainerPaper}>
          <Table size="small" sx={{ width: "100%", tableLayout: "fixed", minWidth: 1100 }}>
            <TableHead>
              <TableRow>
                <NoWrapTableCell width={60}>{t("group.#")}</NoWrapTableCell>
                <NoWrapTableCell width={230}>{t("vas.reportedContent")}</NoWrapTableCell>
                <NoWrapTableCell width={90}>{t("vas.reason")}</NoWrapTableCell>
                <NoWrapTableCell>{t("vas.description")}</NoWrapTableCell>
                <NoWrapTableCell width={170}>{t("abuseReport.reporter")}</NoWrapTableCell>
                <NoWrapTableCell width={160}>{t("vas.reportTime")}</NoWrapTableCell>
                <NoWrapTableCell width={90}>{t("vas.status")}</NoWrapTableCell>
                <NoWrapTableCell width={190} align={"right"}>
                  {t("vas.actions")}
                </NoWrapTableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading &&
                Array.from(Array(3)).map((_, i) => (
                  <TableRow key={`l-${i}`}>
                    {Array.from(Array(8)).map((__, j) => (
                      <TableCell key={j}>
                        <Skeleton variant={"text"} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              {!loading && reports.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} sx={{ py: 6, textAlign: "center", borderBottom: "none" }}>
                    <Typography component={"div"} sx={{ position: "sticky", left: 16, width: "min(100%, calc(100vw - 64px))", textAlign: "center" }} variant={"body2"} color={"text.secondary"}>
                      {t("abuseReport.noReports")}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {!loading &&
                reports.map((r) => (
                  <TableRow key={r.id} hover sx={{ "&:last-child td, &:last-child th": { border: 0 } }}>
                    <TableCell>{r.id}</TableCell>
                    <TableCell>
                      {r.share ? (
                        <>
                          <Link href={r.share.url} target={"_blank"} underline={"hover"} sx={{ display: "block" }}>
                            <Typography variant={"body2"} noWrap>
                              {r.share.file_name || `#${r.share.id}`}
                            </Typography>
                          </Link>
                          <Typography variant={"caption"} color={"text.secondary"} noWrap component={"div"}>
                            {brief(r.share.owner) || `#${r.share_owner_id}`}
                            {r.share.owner_status && r.share.owner_status !== "active"
                              ? `（${t("abuseReport.banned")}）`
                              : ""}
                          </Typography>
                        </>
                      ) : (
                        <Typography variant={"body2"} color={"text.secondary"}>
                          {t("abuseReport.deletedShare")} #{r.share_id}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant={"body2"}>
                        {(Array.isArray(reasons) && reasons[r.reason]) || r.reason}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Tooltip title={<Box sx={{ whiteSpace: "pre-wrap" }}>{r.description}</Box>}>
                        <Typography variant={"body2"} color={"text.secondary"} noWrap>
                          {r.description || "-"}
                        </Typography>
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <Typography variant={"body2"} noWrap>
                        {r.reporter ? brief(r.reporter) : t("event.anonymous")}
                      </Typography>
                      <Typography variant={"caption"} color={"text.secondary"} noWrap component={"div"}>
                        {r.reporter_ip}
                      </Typography>
                    </TableCell>
                    <NoWrapTableCell>
                      <Typography variant={"body2"} color={"text.secondary"}>
                        {formatLocalTime(r.created_at)}
                      </Typography>
                    </NoWrapTableCell>
                    <TableCell>
                      <Tooltip
                        title={
                          r.status !== 0 && r.handler
                            ? `${brief(r.handler)}${r.handle_note ? "：" + r.handle_note : ""}`
                            : ""
                        }
                      >
                        <span>{statusChip(r)}</span>
                      </Tooltip>
                    </TableCell>
                    <TableCell align={"right"}>
                      {r.status === 0 &&
                        iconBtn(t("vas.markAsResolved"), <Checkmark fontSize={"small"} />, () => act(r, "handled"))}
                      {r.status === 0 &&
                        iconBtn(t("abuseReport.dismiss"), <Dismiss fontSize={"small"} />, () => act(r, "dismiss"))}
                      {r.status !== 0 &&
                        iconBtn(t("abuseReport.reopen"), <ArrowSync fontSize={"small"} />, () => act(r, "pending"))}
                      {iconBtn(
                        t("vas.deleteShare"),
                        <LinkDismiss fontSize={"small"} />,
                        () => act(r, "delete_share", t("abuseReport.confirmDeleteShare")),
                        !r.share,
                      )}
                      {iconBtn(
                        t("abuseReport.banSharer"),
                        <PersonLock fontSize={"small"} />,
                        () =>
                          act(
                            r,
                            "ban_user",
                            t("abuseReport.confirmBanSharer", {
                              name: brief(r.share?.owner) || `#${r.share_owner_id}`,
                            }),
                          ),
                        r.share_owner_id <= 0 || r.share?.owner_status === "manual_banned",
                      )}
                      {iconBtn(t("sora.delete"), <Delete fontSize={"small"} />, () =>
                        act(r, "delete", t("abuseReport.confirmDelete")),
                      )}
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

export default AbuseReportList;
