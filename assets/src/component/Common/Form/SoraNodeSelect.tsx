// 空盒 Sora: let users pick the processing node of a task (允许选择节点).
import { FormControl, InputLabel, MenuItem, Select } from "@mui/material";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getSoraNodes, SoraNode } from "../../../api/sora_c.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";

export interface SoraNodeSelectProps {
  capability: number;
  value: number;
  onChange: (v: number) => void;
}

const SoraNodeSelect = ({ capability, value, onChange }: SoraNodeSelectProps) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [nodes, setNodes] = useState<SoraNode[] | undefined>();
  useEffect(() => {
    dispatch(getSoraNodes(capability))
      .then((r) => setNodes(r.enabled ? r.nodes : undefined))
      .catch(() => setNodes(undefined));
  }, [capability]);
  if (!nodes) {
    return null;
  }
  return (
    <FormControl fullWidth>
      <InputLabel id="sora-node-select">{t("application:modals.processNode")}</InputLabel>
      <Select
        labelId="sora-node-select"
        label={t("application:modals.processNode")}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        <MenuItem value={0}>{t("application:modals.remoteDownloadNodeAuto")}</MenuItem>
        {nodes.map((n) => (
          <MenuItem key={n.id} value={n.id}>
            {n.name}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
};

export default SoraNodeSelect;
