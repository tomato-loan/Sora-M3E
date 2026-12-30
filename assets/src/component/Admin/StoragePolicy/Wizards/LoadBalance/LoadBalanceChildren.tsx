// 空盒 Sora: editor for load balance child policies + weights.
import { Button, IconButton, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getStoragePolicyList } from "../../../../../api/api";
import { StoragePolicy } from "../../../../../api/dashboard";
import { PolicyType } from "../../../../../api/explorer";
import { useAppDispatch } from "../../../../../redux/hooks";
import Dismiss from "../../../../Icons/Dismiss";

export interface LBChild {
  policy_id: number;
  weight: number;
}

export interface LoadBalanceChildrenProps {
  value: LBChild[];
  selfId?: number;
  onChange: (v: LBChild[]) => void;
}

const LoadBalanceChildren = ({ value, selfId, onChange }: LoadBalanceChildrenProps) => {
  const { t } = useTranslation("dashboard");
  const dispatch = useAppDispatch();
  const [policies, setPolicies] = useState<StoragePolicy[]>([]);
  useEffect(() => {
    dispatch(getStoragePolicyList({ page: 1, page_size: 1000, order_by: "id", order_direction: "asc" })).then((res) =>
      setPolicies(res.policies.filter((p) => p.type != PolicyType.load_balance && p.id != selfId)),
    );
  }, [selfId]);
  const update = (i: number, c: Partial<LBChild>) => onChange(value.map((v, j) => (j == i ? { ...v, ...c } : v)));
  return (
    <Stack spacing={1.5}>
      {value.map((c, i) => (
        <Stack key={i} direction="row" spacing={1} alignItems="center">
          <TextField
            select
            size="small"
            fullWidth
            required
            label={t("policy.childPolicy")}
            value={policies.find((p) => p.id == c.policy_id) ? c.policy_id : ""}
            onChange={(e) => update(i, { policy_id: Number(e.target.value) })}
          >
            {policies.map((p) => (
              <MenuItem key={p.id} value={p.id} disabled={value.some((v, j) => j != i && v.policy_id == p.id)}>
                {p.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            type="number"
            label={t("policy.weight")}
            sx={{ width: 110 }}
            slotProps={{ htmlInput: { min: 1 } }}
            value={c.weight}
            onChange={(e) => update(i, { weight: Math.max(1, parseInt(e.target.value) || 1) })}
          />
          <IconButton size="small" onClick={() => onChange(value.filter((_, j) => j != i))}>
            <Dismiss fontSize="small" />
          </IconButton>
        </Stack>
      ))}
      {value.length == 0 && (
        <Typography variant="body2" color="text.secondary">
          {t("policy.childPolicyDes")}
        </Typography>
      )}
      <div>
        <Button
          size="small"
          variant="outlined"
          disabled={policies.length == 0 || value.length >= policies.length}
          onClick={() => {
            const next = policies.find((p) => !value.some((v) => v.policy_id == p.id));
            if (next) onChange([...value, { policy_id: next.id, weight: 1 }]);
          }}
        >
          {t("policy.soraAddChildPolicy")}
        </Button>
      </div>
    </Stack>
  );
};

export default LoadBalanceChildren;
