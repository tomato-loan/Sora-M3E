// 空盒 Sora: daily check-in and in-site mail.
import { defaultOpts, send, ThunkResponse } from "./request.ts";

export interface CheckinStatus {
  enabled: boolean;
  checked_in: boolean;
  today: string;
  today_bonus: number;
  total_bonus: number;
  streak: number;
  min_mb: number;
  max_mb: number;
  next_reset: number;
  today_points?: number; // 空盒 Sora: 增值服务 check-in points
}

export interface SoraMail {
  id: number;
  subject: string;
  body: string;
  sender_id: number;
  is_broadcast: boolean;
  created_at: string;
  read: boolean;
}

export interface SoraMailList {
  mails: SoraMail[];
  unread: number;
}

export interface SoraUserBrief {
  id: number;
  email: string;
  nick: string;
}

export interface SoraAdminMail extends SoraMail {
  recipient_ids: number[];
  read_count: number;
  sender?: SoraUserBrief;
  recipients: SoraUserBrief[];
}

export interface SoraSendMailRequest {
  subject: string;
  body: string;
  broadcast: boolean;
  user_ids: number[];
}

// 空盒 Sora: lazy to avoid import-cycle TDZ crash
const qo = () => ({ ...defaultOpts, bypassSnackbar: () => true });

export function getCheckinStatus(): ThunkResponse<CheckinStatus> {
  return async (dispatch) => dispatch(send<CheckinStatus>("/sora/checkin", { method: "GET" }, qo()));
}

export function sendCheckin(): ThunkResponse<CheckinStatus> {
  return async (dispatch) => dispatch(send<CheckinStatus>("/sora/checkin", { method: "POST" }, qo()));
}

export function getMyMails(): ThunkResponse<SoraMailList> {
  return async (dispatch) => dispatch(send<SoraMailList>("/sora/mail", { method: "GET" }, qo()));
}

export function markMailRead(id: number): ThunkResponse<{ unread: number }> {
  return async (dispatch) => dispatch(send<{ unread: number }>(`/sora/mail/${id}/read`, { method: "PUT" }, qo()));
}

export function markAllMailRead(): ThunkResponse<{ unread: number }> {
  return async (dispatch) => dispatch(send<{ unread: number }>("/sora/mail/read", { method: "PUT" }, defaultOpts));
}

export function adminListMails(
  page: number,
  pageSize: number,
): ThunkResponse<{ mails: SoraAdminMail[]; total: number }> {
  return async (dispatch) =>
    dispatch(
      send<{ mails: SoraAdminMail[]; total: number }>(
        "/admin/sora/mail",
        { method: "GET", params: { page, page_size: pageSize } },
        defaultOpts,
      ),
    );
}

export function adminSendMail(req: SoraSendMailRequest): ThunkResponse<{ id: number }> {
  return async (dispatch) =>
    dispatch(send<{ id: number }>("/admin/sora/mail", { method: "POST", data: req }, defaultOpts));
}

export function adminDeleteMail(id: number): ThunkResponse<void> {
  return async (dispatch) => dispatch(send<void>(`/admin/sora/mail/${id}`, { method: "DELETE" }, defaultOpts));
}

export function adminSearchUsers(keyword: string, all: boolean = false): ThunkResponse<SoraUserBrief[]> {
  return async (dispatch) =>
    dispatch(
      send<SoraUserBrief[]>("/admin/sora/users", { method: "GET", params: all ? { all: "1" } : { keyword } }, qo()),
    );
}

// 空盒 Sora: quiet admin share lookup (no error snackbar), used by SharesInput.
export function adminGetShareQuiet(id: number): ThunkResponse<any> {
  return async (dispatch) => dispatch(send<any>(`/admin/share/${id}`, { method: "GET" }, qo()));
}

// 空盒 Sora: audit log (事件) + abuse reports (举报).
export interface SoraAuditLog {
  id: number;
  type: number;
  user_id: number;
  ip: string;
  user_agent: string;
  target: string;
  content?: Record<string, any>;
  created_at: string;
  user?: SoraUserBrief;
}

export interface SoraAuditFilter {
  types?: string;
  user_id?: string;
  ip?: string;
  target?: string;
  from?: string;
  to?: string;
}

export function adminListAudit(
  page: number,
  pageSize: number,
  filter: SoraAuditFilter,
): ThunkResponse<{ logs: SoraAuditLog[]; total: number }> {
  const params: Record<string, any> = { page, page_size: pageSize };
  Object.entries(filter).forEach(([k, v]) => {
    if (v) params[k] = v;
  });
  return async (dispatch) =>
    dispatch(
      send<{ logs: SoraAuditLog[]; total: number }>("/admin/sora/audit", { method: "GET", params }, defaultOpts),
    );
}

export function adminCleanupAudit(before: string, types: number[]): ThunkResponse<number> {
  return async (dispatch) =>
    dispatch(send<number>("/admin/sora/audit/cleanup", { method: "POST", data: { before, types } }, defaultOpts));
}

export interface SoraReportShare {
  id: number;
  hash_id: string;
  url: string;
  file_name: string;
  is_folder: boolean;
  views: number;
  owner?: SoraUserBrief;
  owner_status?: string;
}

export interface SoraAbuseReport {
  id: number;
  share_id: number;
  share_owner_id: number;
  reporter_id: number;
  reporter_ip: string;
  reason: number;
  description: string;
  status: number;
  handled_by: number;
  handled_at: number;
  handle_note: string;
  created_at: string;
  share?: SoraReportShare;
  reporter?: SoraUserBrief;
  handler?: SoraUserBrief;
}

export function adminListAbuse(
  status: number,
  page: number,
  pageSize: number,
): ThunkResponse<{ reports: SoraAbuseReport[]; total: number; pending: number }> {
  return async (dispatch) =>
    dispatch(
      send<{ reports: SoraAbuseReport[]; total: number; pending: number }>(
        "/admin/sora/abuse",
        { method: "GET", params: { status, page, page_size: pageSize } },
        defaultOpts,
      ),
    );
}

export function adminAbuseAction(id: number, action: string): ThunkResponse<void> {
  return async (dispatch) =>
    dispatch(send<void>(`/admin/sora/abuse/${id}/action`, { method: "POST", data: { action } }, defaultOpts));
}

export function adminDeleteAbuse(ids: number[]): ThunkResponse<void> {
  return async (dispatch) =>
    dispatch(send<void>("/admin/sora/abuse/batch/delete", { method: "POST", data: { ids } }, defaultOpts));
}

export function reportShare(shareId: string, reason: number, description: string): ThunkResponse<void> {
  return async (dispatch) =>
    dispatch(send<void>(`/share/report/${shareId}`, { method: "POST", data: { reason, description } }, defaultOpts));
}
