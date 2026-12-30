// 空盒 Sora: storage policy selection, relocation (迁移存储策略) and node selection.
import { StoragePolicy } from "./explorer.ts";
import { defaultOpts, send, ThunkResponse } from "./request.ts";
import { TaskResponse } from "./workflow.ts";

export interface SoraPolicyCaps {
  policies: StoragePolicy[];
  migrate: boolean;
  select_node: boolean;
  all_policies?: StoragePolicy[];
}

export interface SoraNode {
  id: number;
  name: string;
}

export interface SoraNodeList {
  enabled: boolean;
  nodes: SoraNode[];
}

export function getSoraPolicies(): ThunkResponse<SoraPolicyCaps> {
  return async (dispatch) =>
    dispatch(send<SoraPolicyCaps>("/sora/policies", { method: "GET" }, { ...defaultOpts, bypassSnackbar: () => true }));
}

export function setSoraFolderPolicy(uri: string, policyId: string): ThunkResponse<void> {
  return async (dispatch) =>
    dispatch(
      send<void>("/sora/policy/folder", { method: "PUT", data: { uri, policy_id: policyId } }, { ...defaultOpts }),
    );
}

export function createSoraRelocate(src: string[], dstPolicyId: string): ThunkResponse<TaskResponse> {
  return async (dispatch) =>
    dispatch(
      send<TaskResponse>(
        "/sora/relocate",
        { method: "POST", data: { src, dst_policy_id: dstPolicyId } },
        { ...defaultOpts },
      ),
    );
}

export function createSoraAdminRelocate(fileIds: number[], dstPolicyId: number): ThunkResponse<TaskResponse> {
  return async (dispatch) =>
    dispatch(
      send<TaskResponse>(
        "/admin/sora/relocate",
        { method: "POST", data: { file_ids: fileIds, dst_policy_id: String(dstPolicyId) } },
        { ...defaultOpts },
      ),
    );
}

export function getSoraNodes(capability: number): ThunkResponse<SoraNodeList> {
  return async (dispatch) =>
    dispatch(
      send<SoraNodeList>(
        "/sora/nodes",
        { method: "GET", params: { capability } },
        { ...defaultOpts, bypassSnackbar: () => true },
      ),
    );
}
