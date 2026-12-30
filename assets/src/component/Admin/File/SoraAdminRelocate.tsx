// 空盒 Sora: admin triggers storage policy relocation for selected files.
import { Button, DialogContent, MenuItem, TextField, Typography } from "@mui/material";
import { useSnackbar } from "notistack";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getStoragePolicyList } from "../../../api/api";
import { StoragePolicy } from "../../../api/dashboard";
import { createSoraAdminRelocate } from "../../../api/sora_c";
import { useAppDispatch } from "../../../redux/hooks";
import DraggableDialog from "../../Dialogs/DraggableDialog";

const SoraAdminRelocate = ({ ids, onDone }: { ids: number[]; onDone: () => void }) => {
  const { t } = useTranslation("dashboard");
  const dispatch = useAppDispatch();
  const { enqueueSnackbar } = useSnackbar();
  const [open, setOpen] = useState(false);
  const [policies, setPolicies] = useState<StoragePolicy[]>([]);
  const [sel, setSel] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!open) return;
    dispatch(getStoragePolicyList({ page: 1, page_size: 1000, order_by: "id", order_direction: "asc" })).then((res) => {
      setPolicies(res.policies);
      if (res.policies.length) setSel(res.policies[0].id);
    });
  }, [open]);
  const onAccept = () => {
    if (!sel) return;
    setLoading(true);
    dispatch(createSoraAdminRelocate(ids, sel))
      .then(() => {
        enqueueSnackbar(t("file.soraRelocateCreated"), { variant: "success" });
        setOpen(false);
        onDone();
      })
      .finally(() => setLoading(false));
  };
  return (
    <>
      <Button variant="contained" onClick={() => setOpen(true)}>
        {t("file.soraRelocate")}
      </Button>
      <DraggableDialog
        title={t("file.soraRelocate")}
        showActions
        showCancel
        loading={loading}
        onAccept={onAccept}
        dialogProps={{ open, onClose: () => setOpen(false), fullWidth: true, maxWidth: "xs" }}
      >
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {t("file.soraRelocateDes", { num: ids.length })}
          </Typography>
          <TextField select fullWidth size="small" value={sel} onChange={(e) => setSel(Number(e.target.value))}>
            {policies.map((p) => (
              <MenuItem key={p.id} value={p.id}>
                {p.name}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
      </DraggableDialog>
    </>
  );
};

export default SoraAdminRelocate;
