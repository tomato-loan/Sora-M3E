// 空盒 Sora: third-party sign-in (第三方登录) API.
import { LoginResponse } from "./user.ts";
import { AppError, Code, defaultOpts, send, ThunkResponse } from "./request.ts";

export const SORA_SSO_TICKET_KEY = "sora_sso_ticket";

export interface SoraSSOProvider {
  id: string;
  name: string;
  icon?: string;
}

export interface SoraSSOBinding {
  provider: string;
  name: string;
  email?: string;
  avatar?: string;
  created_at: string;
}

export interface SoraSSOBindingsResponse {
  providers: SoraSSOProvider[];
  bindings: SoraSSOBinding[];
  has_password: boolean;
}

export interface SoraSSOCallbackResponse {
  status: "login" | "bound" | "unbound";
  login?: LoginResponse;
  ticket?: string;
  provider?: string;
  name?: string;
  email_exists?: boolean;
  redirect?: string;
}

export interface SoraOIDCDiscovery {
  issuer?: string;
  authorization_endpoint?: string;
  token_endpoint?: string;
  userinfo_endpoint?: string;
}

export function getSoraSSOProviders(): ThunkResponse<{ providers: SoraSSOProvider[] }> {
  return async (dispatch) =>
    dispatch(
      send<{ providers: SoraSSOProvider[] }>(
        "/session/sso/providers",
        { method: "GET" },
        { ...defaultOpts, noCredential: true, bypassSnackbar: () => true },
      ),
    );
}

export function startSoraSSO(
  provider: string,
  mode: "login" | "bind",
  redirect?: string,
): ThunkResponse<{ url: string }> {
  return async (dispatch) =>
    dispatch(
      send<{ url: string }>(
        `/session/sso/${provider}/start`,
        { method: "POST", data: { mode, redirect: redirect ?? "" } },
        { ...defaultOpts, noCredential: mode == "login" },
      ),
    );
}

export function sendSoraSSOCallback(
  provider: string,
  data: { code: string; state: string; error?: string; error_description?: string },
): ThunkResponse<SoraSSOCallbackResponse> {
  return async (dispatch) =>
    dispatch(
      send<SoraSSOCallbackResponse>(
        `/session/sso/${provider}/callback`,
        { method: "POST", data },
        { ...defaultOpts, bypassSnackbar: (e) => e instanceof AppError },
      ),
    );
}

export function getSoraSSOBindings(): ThunkResponse<SoraSSOBindingsResponse> {
  return async (dispatch) => dispatch(send<SoraSSOBindingsResponse>("/sora/sso/bindings", { method: "GET" }));
}

export function unbindSoraSSO(provider: string): ThunkResponse<void> {
  return async (dispatch) => dispatch(send<void>(`/sora/sso/bindings/${provider}`, { method: "DELETE" }));
}

export function bindSoraSSOTicket(ticket: string): ThunkResponse<{ provider: string }> {
  return async (dispatch) =>
    dispatch(send<{ provider: string }>("/sora/sso/ticket", { method: "POST", data: { ticket } }));
}

export function setSoraSSOPassword(password: string): ThunkResponse<void> {
  return async (dispatch) => dispatch(send<void>("/sora/sso/password", { method: "POST", data: { password } }));
}

export function soraOIDCDiscover(url: string): ThunkResponse<SoraOIDCDiscovery> {
  return async (dispatch) =>
    dispatch(send<SoraOIDCDiscovery>("/admin/sora/sso/discover", { method: "POST", data: { url } }));
}

export const isSoraContinue = (e: unknown) => e instanceof AppError && e.code == Code.Continue;
