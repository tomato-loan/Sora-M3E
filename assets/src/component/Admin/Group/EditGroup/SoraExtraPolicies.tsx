// 空盒 Sora: additional storage policies available to a group (multi select).
import { Box, FormControl, ListItemText, SelectChangeEvent } from "@mui/material";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getStoragePolicyList } from "../../../../api/api";
import { StoragePolicy } from "../../../../api/dashboard";
import { useAppDispatch } from "../../../../redux/hooks";
import { DenseSelect, SquareChip } from "../../../Common/StyledComponents";
import { SquareMenuItem } from "../../../FileManager/ContextMenu/ContextMenu";

export interface SoraExtraPoliciesProps {
  value: number[];
  exclude: number;
  onChange: (v: number[]) => void;
}

const SoraExtraPolicies = ({ value, exclude, onChange }: SoraExtraPoliciesProps) => {
  const { t } = useTranslation("dashboard");
  const dispatch = useAppDispatch();
  const [policies, setPolicies] = useState<StoragePolicy[]>([]);
  useEffect(() => {
    dispatch(getStoragePolicyList({ page: 1, page_size: 1000, order_by: "id", order_direction: "asc" })).then((res) =>
      setPolicies(res.policies),
    );
  }, []);
  return (
    <FormControl fullWidth>
      <DenseSelect
        multiple
        displayEmpty
        value={value.filter((v) => v != exclude)}
        onChange={(e: SelectChangeEvent<unknown>) => onChange((e.target.value as number[]).filter((v) => v != exclude))}
        sx={{ minHeight: 39 }}
        renderValue={(selected: unknown) => {
          const ids = selected as number[];
          if (!ids.length) {
            return (
              <ListItemText
                primary={<em>{t("group.soraNoExtraPolicies")}</em>}
                slotProps={{ primary: { color: "textSecondary", variant: "body2" } }}
              />
            );
          }
          return (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
              {ids.map((id) => (
                <SquareChip size="small" key={id} label={policies.find((p) => p.id == id)?.name ?? "#" + id} />
              ))}
            </Box>
          );
        }}
      >
        {policies
          .filter((p) => p.id != exclude)
          .map((p) => (
            <SquareMenuItem key={p.id} value={p.id}>
              <ListItemText
                primary={p.name}
                secondary={t(`policy.${p.type}`)}
                slotProps={{ primary: { variant: "body2" }, secondary: { variant: "caption" } }}
              />
            </SquareMenuItem>
          ))}
      </DenseSelect>
    </FormControl>
  );
};

export default SoraExtraPolicies;
