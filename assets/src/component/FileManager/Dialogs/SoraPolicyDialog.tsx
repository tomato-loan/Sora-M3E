// 空盒 Sora: storage policy dialog — choose the policy for uploads / a folder, and migrate files (转移存储策略).
import { Alert, Box, Button, DialogContent, Divider, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { useSnackbar } from "notistack";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FileResponse, FileType, StoragePolicy } from "../../../api/explorer.ts";
import { getFileInfo } from "../../../api/api.ts";
import { createSoraRelocate, getSoraPolicies, setSoraFolderPolicy, SoraPolicyCaps } from "../../../api/sora_c.ts";
import { setPolicyOptionCache } from "../../../redux/globalStateSlice.ts";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks.ts";
import { refreshFileList } from "../../../redux/thunks/filemanager.ts";
import SessionManager from "../../../session";
import { getFileLinkedUri } from "../../../util";
import { ViewTaskAction } from "../../Common/Snackbar/snackbar.tsx";
import DraggableDialog from "../../Dialogs/DraggableDialog.tsx";

let soraCapsCache: { uid: string; caps: SoraPolicyCaps } | undefined;
let soraCapsLoading: Promise<SoraPolicyCaps> | undefined;

const currentUid = () => SessionManager.currentLoginOrNull()?.user?.id ?? "";

export const useSoraPolicyCaps = (): SoraPolicyCaps | undefined => {
  const dispatch = useAppDispatch();
  const uid = currentUid();
  const [caps, setCaps] = useState<SoraPolicyCaps | undefined>(
    soraCapsCache && soraCapsCache.uid == uid ? soraCapsCache.caps : undefined,
  );
  useEffect(() => {
    if (!uid) {
      return;
    }
    if (soraCapsCache && soraCapsCache.uid == uid) {
      setCaps(soraCapsCache.caps);
      return;
    }
    if (!soraCapsLoading) {
      soraCapsLoading = dispatch(getSoraPolicies());
    }
    soraCapsLoading
      .then((res) => {
        soraCapsCache = { uid, caps: res };
        dispatch(setPolicyOptionCache(res.all_policies ?? res.policies));
        setCaps(res);
      })
      .catch(() => undefined)
      .finally(() => {
        soraCapsLoading = undefined;
      });
  }, [uid]);
  return caps;
};

export const soraCanUsePolicyMenu = (caps?: SoraPolicyCaps) => !!caps && (caps.policies.length > 1 || caps.migrate);

export const soraIsMyFs = (f?: FileResponse) => {
  if (!f) return false;
  try {
    return new URL(getFileLinkedUri(f).replace("cloudreve://", "http://")).hostname == "my";
  } catch (e) {
    return false;
  }
};

export interface SoraPolicyDialogDetail {
  targets: FileResponse[];
  // true when opened for the folder currently being browsed (enables "use for this upload")
  isCurrentFolder?: boolean;
}

export const SoraPolicyDialogEvent = "sora-policy-dialog";
export const SoraUploadPolicyEvent = "sora-upload-policy";

export const openSoraPolicyDialog = (detail: SoraPolicyDialogDetail) => {
  window.dispatchEvent(new CustomEvent(SoraPolicyDialogEvent, { detail }));
};

const PolicyMenuItems = (policies: StoragePolicy[], t: (k: string) => string) =>
  policies.map((p) => (
    <MenuItem key={p.id} value={p.id}>
      <Box>
        <Typography variant="body2" fontWeight={600}>
          {p.name}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {t("dashboard:policy." + p.type)}
        </Typography>
      </Box>
    </MenuItem>
  ));

const SoraPolicyDialog = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { enqueueSnackbar } = useSnackbar();
  const caps = useSoraPolicyCaps();
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<SoraPolicyDialogDetail>({ targets: [] });
  const [folderSel, setFolderSel] = useState("");
  const [relocSel, setRelocSel] = useState("");
  const [loading, setLoading] = useState(false);
  const listPolicy = useAppSelector((state) => state.fileManager[0].list?.storage_policy);
  const purePath = useAppSelector((state) => state.fileManager[0].pure_path);

  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<SoraPolicyDialogDetail>).detail;
      setDetail(d);
      setOpen(true);
    };
    window.addEventListener(SoraPolicyDialogEvent, h);
    return () => window.removeEventListener(SoraPolicyDialogEvent, h);
  }, []);

  const folder = useMemo(
    () => (detail.targets.length == 1 && detail.targets[0].type == FileType.folder ? detail.targets[0] : undefined),
    [detail],
  );
  const relocOptions = caps?.all_policies ?? caps?.policies ?? [];

  useEffect(() => {
    if (!open || !caps) return;
    const cur =
      detail.isCurrentFolder && listPolicy
        ? listPolicy.id
        : (folder as any)?.extended_info?.storage_policy?.id ?? caps.policies[0]?.id ?? "";
    setFolderSel(caps.policies.find((p) => p.id == cur) ? cur : caps.policies[0]?.id ?? "");
    setRelocSel(relocOptions[0]?.id ?? "");
    // load the folder's own storage policy (extended info) when not browsing it
    if (folder && !detail.isCurrentFolder) {
      dispatch(getFileInfo({ uri: getFileLinkedUri(folder), extended: true }, true))
        .then((f) => {
          const id = (f as any)?.extended_info?.storage_policy?.id;
          if (id && caps.policies.find((p) => p.id == id)) setFolderSel(id);
        })
        .catch(() => undefined);
    }
  }, [open, caps, folder]);

  const onClose = useCallback(() => setOpen(false), []);

  const onSetFolder = useCallback(() => {
    if (!folder || !folderSel) return;
    setLoading(true);
    dispatch(setSoraFolderPolicy(getFileLinkedUri(folder), folderSel))
      .then(() => {
        enqueueSnackbar(t("application:fileManager.soraFolderPolicySet"), { variant: "success" });
        dispatch(refreshFileList(0));
        setOpen(false);
      })
      .finally(() => setLoading(false));
  }, [folder, folderSel]);

  const onUseForUpload = useCallback(() => {
    const p = caps?.policies.find((p) => p.id == folderSel);
    if (!p) return;
    window.dispatchEvent(new CustomEvent(SoraUploadPolicyEvent, { detail: { policy: p, path: purePath } }));
    enqueueSnackbar(t("application:fileManager.soraUploadPolicyUsed", { name: p.name }), { variant: "success" });
    setOpen(false);
  }, [caps, folderSel, purePath]);

  const onRelocate = useCallback(() => {
    if (!relocSel || detail.targets.length == 0) return;
    setLoading(true);
    dispatch(
      createSoraRelocate(
        detail.targets.map((f) => getFileLinkedUri(f)),
        relocSel,
      ),
    )
      .then(() => {
        enqueueSnackbar({ message: t("modals.taskCreated"), variant: "success", action: ViewTaskAction() });
        setOpen(false);
      })
      .finally(() => setLoading(false));
  }, [relocSel, detail]);

  const canFolder = !!folder && (caps?.policies.length ?? 0) > 1;

  return (
    <DraggableDialog
      title={t("application:fileManager.storagePolicy")}
      dialogProps={{ open, onClose, fullWidth: true, maxWidth: "xs" }}
    >
      <DialogContent>
        {!caps && <Typography variant="body2">...</Typography>}
        {caps && (
          <Stack spacing={2}>
            {canFolder && (
              <Stack spacing={1.5}>
                <Typography variant="subtitle2">{t("application:fileManager.soraFolderPolicy")}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {t("application:fileManager.soraFolderPolicyDes")}
                </Typography>
                <TextField
                  select
                  size="small"
                  fullWidth
                  value={folderSel}
                  onChange={(e) => setFolderSel(e.target.value)}
                  data-testid="sora-folder-policy"
                >
                  {PolicyMenuItems(caps.policies, t)}
                </TextField>
                <Stack direction="row" spacing={1} justifyContent="flex-end">
                  {detail.isCurrentFolder && (
                    <Button variant="outlined" disabled={loading} onClick={onUseForUpload}>
                      {t("application:fileManager.soraUseForUpload")}
                    </Button>
                  )}
                  <Button variant="contained" disabled={loading} onClick={onSetFolder}>
                    {t("application:fileManager.soraSetFolderPolicy")}
                  </Button>
                </Stack>
              </Stack>
            )}
            {canFolder && caps.migrate && <Divider />}
            {caps.migrate && detail.targets.length > 0 && (
              <Stack spacing={1.5}>
                <Typography variant="subtitle2">{t("application:fileManager.relocation")}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {t("application:fileManager.soraRelocateDes", { num: detail.targets.length })}
                </Typography>
                <TextField
                  select
                  size="small"
                  fullWidth
                  value={relocSel}
                  onChange={(e) => setRelocSel(e.target.value)}
                  data-testid="sora-relocate-policy"
                >
                  {PolicyMenuItems(relocOptions, t)}
                </TextField>
                <Stack direction="row" justifyContent="flex-end">
                  <Button variant="contained" color="primary" disabled={loading} onClick={onRelocate}>
                    {t("application:fileManager.soraStartRelocate")}
                  </Button>
                </Stack>
              </Stack>
            )}
            {!canFolder && !caps.migrate && (
              <Alert severity="info">{t("application:fileManager.soraNoPolicyOption")}</Alert>
            )}
          </Stack>
        )}
      </DialogContent>
    </DraggableDialog>
  );
};

export default SoraPolicyDialog;
