// 空盒 Sora: admin page for in-site mail.
import {
  Box,
  Button,
  Container,
  DialogContent,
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
import { adminDeleteMail, adminListMails, SoraAdminMail } from "../../../api/sora.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import { confirmOperation } from "../../../redux/thunks/dialog.ts";
import { formatLocalTime } from "../../../util/datetime.ts";
import {
  NoWrapTableCell,
  SecondaryButton,
  SquareChip,
  StyledTableContainerPaper,
} from "../../Common/StyledComponents.tsx";
import DraggableDialog from "../../Dialogs/DraggableDialog.tsx";
import Add from "../../Icons/Add.tsx";
import ArrowSync from "../../Icons/ArrowSync.tsx";
import Delete from "../../Icons/Delete.tsx";
import PageContainer from "../../Pages/PageContainer.tsx";
import PageHeader from "../../Pages/PageHeader.tsx";
import MailText from "../../Sora/MailText.tsx";
import TablePagination from "../Common/TablePagination.tsx";
import ComposeMailDialog from "./ComposeMailDialog.tsx";

const recipientName = (u: { nick: string; email: string; id: number }) => u.nick || u.email || `#${u.id}`;

const MailAdmin = () => {
  const { t } = useTranslation("dashboard");
  const dispatch = useAppDispatch();
  const [loading, setLoading] = useState(true);
  const [mails, setMails] = useState<SoraAdminMail[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [composeOpen, setComposeOpen] = useState(false);
  const [viewing, setViewing] = useState<SoraAdminMail | undefined>();
  const [deleting, setDeleting] = useState<number | undefined>();

  const fetchMails = useCallback(() => {
    setLoading(true);
    dispatch(adminListMails(page, pageSize))
      .then((res) => {
        setMails(res.mails);
        setTotal(res.total);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [dispatch, page, pageSize]);

  useEffect(() => {
    fetchMails();
  }, [fetchMails]);

  const onDelete = (m: SoraAdminMail) => {
    dispatch(confirmOperation(t("sora.confirmDelete", { subject: m.subject })))
      .then(() => {
        setDeleting(m.id);
        return dispatch(adminDeleteMail(m.id)).then(() => {
          if (mails.length === 1 && page > 1) {
            setPage(page - 1);
          } else {
            fetchMails();
          }
        });
      })
      .catch(() => {})
      .finally(() => setDeleting(undefined));
  };

  const recipientsCell = (m: SoraAdminMail) => {
    if (m.is_broadcast) {
      return <SquareChip size={"small"} color={"primary"} variant={"outlined"} label={t("sora.allUsers")} />;
    }
    const names = m.recipients.map(recipientName);
    const shown = names.slice(0, 2).join("、");
    const full = names.join("、");
    return (
      <Tooltip title={names.length > 2 ? full : ""}>
        <Typography variant={"body2"} noWrap>
          {names.length > 2 ? t("sora.andMore", { names: shown, num: names.length }) : shown}
        </Typography>
      </Tooltip>
    );
  };

  return (
    <PageContainer>
      <ComposeMailDialog
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        onSent={() => (page === 1 ? fetchMails() : setPage(1))}
      />
      {viewing && (
        <DraggableDialog
          title={viewing.subject}
          showActions
          hideOk
          showCancel
          cancelText={t("sora.close")}
          dialogProps={{ open: !!viewing, onClose: () => setViewing(undefined), fullWidth: true, maxWidth: "sm" }}
        >
          <DialogContent sx={{ pt: 0 }}>
            <Typography variant={"caption"} color={"text.secondary"} component={"div"} sx={{ mb: 2 }}>
              {viewing.sender ? `${recipientName(viewing.sender)}  ` : ""}
              {formatLocalTime(viewing.created_at)}
            </Typography>
            <MailText text={viewing.body} />
          </DialogContent>
        </DraggableDialog>
      )}
      <Container maxWidth="xl">
        <PageHeader title={t("sora.mail")} />
        <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
          <Button onClick={() => setComposeOpen(true)} variant={"contained"} startIcon={<Add />}>
            {t("sora.compose")}
          </Button>
          <SecondaryButton onClick={fetchMails} disabled={loading} variant={"contained"} startIcon={<ArrowSync />}>
            {t("node.refresh")}
          </SecondaryButton>
        </Stack>
        <TableContainer component={StyledTableContainerPaper}>
          <Table size="small" sx={{ width: "100%", tableLayout: "fixed", minWidth: 720 }}>
            <TableHead>
              <TableRow>
                <NoWrapTableCell width={60}>{t("group.#")}</NoWrapTableCell>
                <NoWrapTableCell>{t("sora.subject")}</NoWrapTableCell>
                <NoWrapTableCell width={200}>{t("sora.recipients")}</NoWrapTableCell>
                <NoWrapTableCell width={80}>{t("sora.readCount")}</NoWrapTableCell>
                <NoWrapTableCell width={180}>{t("sora.sentAt")}</NoWrapTableCell>
                <NoWrapTableCell width={60}></NoWrapTableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading &&
                Array.from(Array(Math.max(1, Math.min(mails.length || 3, 10)))).map((_, i) => (
                  <TableRow key={`l-${i}`}>
                    {Array.from(Array(6)).map((__, j) => (
                      <TableCell key={j}>
                        <Skeleton variant={"text"} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              {!loading && mails.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} sx={{ py: 6, textAlign: "center", borderBottom: "none" }}>
                    <Typography component={"div"} sx={{ position: "sticky", left: 16, width: "min(100%, calc(100vw - 64px))", textAlign: "center" }} variant={"body2"} color={"text.secondary"}>
                      {t("sora.noSentMail")}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {!loading &&
                mails.map((m) => (
                  <TableRow key={m.id} hover sx={{ "&:last-child td, &:last-child th": { border: 0 } }}>
                    <TableCell>{m.id}</TableCell>
                    <TableCell>
                      <Link
                        component={"button"}
                        type={"button"}
                        underline={"hover"}
                        color={"inherit"}
                        onClick={() => setViewing(m)}
                        sx={{ display: "block", maxWidth: "100%", textAlign: "left" }}
                      >
                        <Typography variant={"body2"} noWrap>
                          {m.subject}
                        </Typography>
                      </Link>
                      <Typography variant={"caption"} color={"text.secondary"} noWrap component={"div"}>
                        {m.body.replace(/\s+/g, " ")}
                      </Typography>
                    </TableCell>
                    <TableCell>{recipientsCell(m)}</TableCell>
                    <TableCell>
                      <Typography variant={"body2"} color={"text.secondary"}>
                        {m.read_count}
                      </Typography>
                    </TableCell>
                    <NoWrapTableCell>
                      <Typography variant={"body2"} color={"text.secondary"}>
                        {formatLocalTime(m.created_at)}
                      </Typography>
                    </NoWrapTableCell>
                    <TableCell align={"right"}>
                      <Tooltip title={t("sora.delete")}>
                        <span>
                          <IconButton size={"small"} disabled={deleting === m.id} onClick={() => onDelete(m)}>
                            <Delete fontSize={"small"} />
                          </IconButton>
                        </span>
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

export default MailAdmin;
