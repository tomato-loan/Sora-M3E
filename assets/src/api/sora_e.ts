// 空盒 Sora: 增值服务 (VAS) API — shop, orders, points, redeem codes.
import { AppError, defaultOpts, send, ThunkResponse } from "./request.ts";
import { SoraUserBrief } from "./sora.ts";

export interface VasProduct {
  id: string;
  type: "storage" | "group";
  name: string;
  des?: string[];
  chip?: string;
  highlight?: boolean;
  price: number;
  points?: number;
  size?: number;
  days: number;
  group_id?: number;
  disabled?: boolean;
}

export interface VasConfig {
  enabled: boolean;
  shop_nav: boolean;
  currency_code: string;
  currency_symbol: string;
  currency_unit: number;
  points_name: string;
  points_price: number;
  checkin_points: number;
  products: VasProduct[];
  methods: { id: string }[];
  provider_name?: string;
  // 空盒 Sora batch F
  share_anon_purchase?: boolean;
  share_commission?: number; // 空盒 Sora batch G
}

export interface VasOrder {
  id: number;
  trade_no: string;
  kind: "storage" | "group" | "points";
  product_id: string;
  name: string;
  qty: number;
  method: string;
  currency: string;
  unit_price: number;
  amount: number;
  status: number;
  created_at: number;
  paid_at?: number;
  provider_trade_no?: string;
  error?: string;
  user_id?: number;
  user?: SoraUserBrief;
}

export interface VasPack {
  id: number;
  name: string;
  size: number;
  created_at: number;
  expires_at: number;
}

export interface VasSubscription {
  group_id: number;
  prev_group_id: number;
  group_name: string;
  prev_group_name: string;
  expires_at: number;
}

export interface VasPointsLog {
  id: number;
  delta: number;
  balance: number;
  reason: string;
  ref: string;
  created_at: number;
}

export interface VasMe {
  points: number;
  packs: VasPack[];
  pack_total: number;
  subscription?: VasSubscription | null;
  logs?: VasPointsLog[];
}

export interface VasCreateOrderResponse {
  order: VasOrder;
  pay_url?: string;
  qrcode?: string;
}

export interface VasRedeemCode {
  id: number;
  code: string;
  kind: string;
  product_id: string;
  name: string;
  qty: number;
  max_uses: number;
  used: number;
  note: string;
  created_at: number;
  expires_at: number;
}

export interface VasCodePreview {
  kind: string;
  name: string;
  qty: number;
  product: VasProduct;
  used_up: boolean;
  expired: boolean;
}

export const VasOrderStatus = { pending: 0, paid: 1, failed: 2, cancelled: 3 };

const quiet = () => ({ ...defaultOpts, bypassSnackbar: () => true });

export function getVasConfig(): ThunkResponse<VasConfig> {
  return async (dispatch) =>
    dispatch(send<VasConfig>("/sora/vas/config", { method: "GET" }, { ...quiet(), noCredential: true }));
}

export function getVasMe(): ThunkResponse<VasMe> {
  return async (dispatch) => dispatch(send<VasMe>("/sora/vas/me", { method: "GET" }));
}

export function getVasPointsLog(
  page: number,
  pageSize: number,
): ThunkResponse<{ logs: VasPointsLog[]; total: number; points: number }> {
  return async (dispatch) =>
    dispatch(send("/sora/vas/points", { method: "GET", params: { page, page_size: pageSize } }));
}

export function getVasOrders(page: number, pageSize: number): ThunkResponse<{ orders: VasOrder[]; total: number }> {
  return async (dispatch) =>
    dispatch(send("/sora/vas/orders", { method: "GET", params: { page, page_size: pageSize } }));
}

export function createVasOrder(product_id: string, qty: number, method: string): ThunkResponse<VasCreateOrderResponse> {
  return async (dispatch) =>
    dispatch(send<VasCreateOrderResponse>("/sora/vas/order", { method: "POST", data: { product_id, qty, method } }));
}

export function getVasOrder(tradeNo: string): ThunkResponse<VasOrder> {
  return async (dispatch) =>
    dispatch(send<VasOrder>(`/sora/vas/order/${encodeURIComponent(tradeNo)}`, { method: "GET" }, quiet()));
}

export function cancelVasOrder(tradeNo: string): ThunkResponse<VasOrder> {
  return async (dispatch) =>
    dispatch(send<VasOrder>(`/sora/vas/order/${encodeURIComponent(tradeNo)}/cancel`, { method: "POST" }));
}

export function sendVasReturn(params: Record<string, string>): ThunkResponse<void> {
  return async (dispatch) => dispatch(send<void>("/sora/vas/return", { method: "POST", data: { params } }, quiet()));
}

export function previewVasCode(code: string): ThunkResponse<VasCodePreview> {
  return async (dispatch) =>
    dispatch(
      send<VasCodePreview>(
        `/sora/vas/redeem/${encodeURIComponent(code.trim())}`,
        { method: "GET" },
        {
          ...defaultOpts,
          bypassSnackbar: (e) => e instanceof AppError,
        },
      ),
    );
}

export function redeemVasCode(code: string): ThunkResponse<{ order: VasOrder }> {
  return async (dispatch) => dispatch(send("/sora/vas/redeem", { method: "POST", data: { code } }));
}

// ---------- admin ----------

export interface VasOrderFilter {
  status?: number;
  kind?: string;
  method?: string;
  keyword?: string;
  user_id?: string;
}

export function adminVasOrders(
  f: VasOrderFilter,
  page: number,
  pageSize: number,
): ThunkResponse<{ orders: VasOrder[]; total: number }> {
  return async (dispatch) =>
    dispatch(send("/admin/sora/vas/orders", { method: "GET", params: { ...f, page, page_size: pageSize } }));
}

export function adminVasOrderAction(id: number, action: string): ThunkResponse<VasOrder> {
  return async (dispatch) =>
    dispatch(send(`/admin/sora/vas/orders/${id}/action`, { method: "POST", data: { action } }));
}

export function adminVasDeleteOrders(ids: number[]): ThunkResponse<void> {
  return async (dispatch) => dispatch(send("/admin/sora/vas/orders/delete", { method: "POST", data: { ids } }));
}

export function adminVasCodes(
  keyword: string,
  status: number,
  page: number,
  pageSize: number,
): ThunkResponse<{ codes: VasRedeemCode[]; total: number }> {
  return async (dispatch) =>
    dispatch(send("/admin/sora/vas/codes", { method: "GET", params: { keyword, status, page, page_size: pageSize } }));
}

export interface VasGenCodesRequest {
  kind: string;
  product_id?: string;
  qty: number;
  count: number;
  max_uses: number;
  expires_days: number;
  note: string;
}

export function adminVasGenCodes(req: VasGenCodesRequest): ThunkResponse<{ codes: VasRedeemCode[] }> {
  return async (dispatch) => dispatch(send("/admin/sora/vas/codes", { method: "POST", data: req }));
}

export function adminVasDeleteCodes(ids: number[]): ThunkResponse<void> {
  return async (dispatch) => dispatch(send("/admin/sora/vas/codes/delete", { method: "POST", data: { ids } }));
}

export function adminVasUser(id: number): ThunkResponse<VasMe> {
  return async (dispatch) => dispatch(send<VasMe>(`/admin/sora/vas/user/${id}`, { method: "GET" }, quiet()));
}

export function adminVasAdjustPoints(id: number, delta: number, reason: string): ThunkResponse<{ points: number }> {
  return async (dispatch) =>
    dispatch(send(`/admin/sora/vas/user/${id}/points`, { method: "POST", data: { delta, reason } }));
}

export function adminVasEndSub(id: number): ThunkResponse<void> {
  return async (dispatch) => dispatch(send(`/admin/sora/vas/user/${id}/subscription`, { method: "DELETE" }));
}

export function adminVasDeletePack(id: number): ThunkResponse<void> {
  return async (dispatch) => dispatch(send(`/admin/sora/vas/pack/${id}`, { method: "DELETE" }));
}

// ---------- helpers ----------

export const formatVasMoney = (amount: number, unit: number) => {
  if (!unit || unit <= 1) return `${amount}`;
  const digits = `${unit - 1}`.length;
  const neg = amount < 0;
  const a = Math.abs(amount);
  return `${neg ? "-" : ""}${Math.floor(a / unit)}.${`${a % unit}`.padStart(digits, "0")}`;
};

export const vasPrice = (cfg: { currency_symbol: string; currency_unit: number }, amount: number) =>
  `${cfg.currency_symbol}${formatVasMoney(amount, cfg.currency_unit)}`;

export const vasOrderAmount = (cfg: VasConfig | undefined, o: VasOrder, pointsName?: string) => {
  if (o.currency == "POINTS") return `${o.amount} ${pointsName ?? cfg?.points_name ?? ""}`;
  if (!o.currency) return "-";
  return cfg ? vasPrice(cfg, o.amount) : `${o.amount}`;
};
