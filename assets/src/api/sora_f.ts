// 空盒 Sora batch F: paid shares (付费分享 / 匿名购买), SSO avatar, admin user bindings.
import { send, ThunkResponse } from "./request.ts";
import { SoraSSOBinding } from "./sora_d.ts";
import { VasOrder } from "./sora_e.ts";

// Anonymous purchase tickets, sent as X-Cr-Purchase-Ticket (see request.ts).
export const SORA_TICKETS_KEY = "sora_share_tickets";

export function soraTickets(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(SORA_TICKETS_KEY) ?? "{}");
    return v && typeof v == "object" ? v : {};
  } catch (e) {
    return {};
  }
}

export function soraSaveTicket(shareId: string, ticket: string) {
  const t = soraTickets();
  t[shareId] = ticket;
  const keys = Object.keys(t);
  // keep the newest 50
  keys.slice(0, Math.max(0, keys.length - 50)).forEach((k) => delete t[k]);
  localStorage.setItem(SORA_TICKETS_KEY, JSON.stringify(t));
}

export const SORA_PENDING_SHARE_ORDER = "sora_pending_share_order";

export interface SoraSharePurchaseResponse {
  purchased?: boolean;
  order?: VasOrder;
  ticket?: string;
  pay_url?: string;
  qrcode?: string;
}

export interface SoraShareOrderStatus {
  trade_no: string;
  status: number;
  name: string;
  amount: number;
  currency: string;
}

export function purchaseSoraShare(
  id: string,
  method: string,
  password?: string,
  returnPath?: string,
): ThunkResponse<SoraSharePurchaseResponse> {
  return async (dispatch) =>
    dispatch(
      send(`/sora/share/${id}/purchase`, {
        method: "POST",
        data: { method, password: password ?? "", return_path: returnPath ?? "" },
      }),
    );
}

export function getSoraShareOrder(tradeNo: string, ticket?: string): ThunkResponse<SoraShareOrderStatus> {
  return async (dispatch) =>
    dispatch(
      send(
        `/sora/share/order/${tradeNo}`,
        { method: "GET", params: ticket ? { ticket } : undefined },
        { errorSnackbarMsg: (e) => e.message, noCredential: false, bypassSnackbar: () => true },
      ),
    );
}

export function soraUseSSOAvatar(provider: string): ThunkResponse<void> {
  return async (dispatch) => dispatch(send(`/sora/sso/avatar/${provider}`, { method: "POST" }));
}

export interface SoraAdminUserSSO {
  bindings: SoraSSOBinding[];
  has_password: boolean;
  over_quota_since: number;
  frozen_at: number;
}

export function adminSoraUserSSO(uid: number): ThunkResponse<SoraAdminUserSSO> {
  return async (dispatch) => dispatch(send(`/admin/sora/user/${uid}/sso`, { method: "GET" }));
}

export function adminSoraUserSSOUnbind(uid: number, provider: string): ThunkResponse<void> {
  return async (dispatch) => dispatch(send(`/admin/sora/user/${uid}/sso/${provider}`, { method: "DELETE" }));
}
