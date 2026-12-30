// 空盒 Sora: allowed nodes for a group (empty = all nodes).
import { Box, ListItemText, SelectChangeEvent } from "@mui/material";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getNodeList } from "../../../../api/api";
import { Node } from "../../../../api/dashboard";
import { useAppDispatch } from "../../../../redux/hooks";
import { DenseSelect, SquareChip } from "../../../Common/StyledComponents";
import { SquareMenuItem } from "../../../FileManager/ContextMenu/ContextMenu";

export interface MultipleNodeSelectionInputProps {
  value: number[];
  onChange: (v: number[]) => void;
}

const MultipleNodeSelectionInput = ({ value, onChange }: MultipleNodeSelectionInputProps) => {
  const { t } = useTranslation("dashboard");
  const dispatch = useAppDispatch();
  const [nodes, setNodes] = useState<Node[]>([]);
  useEffect(() => {
    dispatch(getNodeList({ page: 1, page_size: 1000, order_by: "id", order_direction: "asc" })).then((res) =>
      setNodes(res.nodes ?? []),
    );
  }, []);

  return (
    <DenseSelect
      multiple
      displayEmpty
      value={value}
      onChange={(e: SelectChangeEvent<unknown>) => onChange(e.target.value as number[])}
      sx={{
        minHeight: 39,
      }}
      MenuProps={{
        PaperProps: { sx: { maxWidth: 230 } },
        MenuListProps: {
          sx: {
            "& .MuiMenuItem-root": {
              whiteSpace: "normal",
            },
          },
        },
      }}
      renderValue={(selected: unknown) => {
        const ids = selected as number[];
        if (!ids.length) {
          return (
            <ListItemText
              primary={<em>{t("group.allNodes")}</em>}
              slotProps={{
                primary: { color: "textSecondary", variant: "body2" },
              }}
            />
          );
        }
        return (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
            {ids.map((id) => (
              <SquareChip
                size="small"
                key={id}
                label={nodes.find((n) => n.id == id)?.name ?? t("group.deletedNode", { id })}
              />
            ))}
          </Box>
        );
      }}
    >
      {nodes.map((n) => (
        <SquareMenuItem key={n.id} value={n.id}>
          <ListItemText primary={n.name} slotProps={{ primary: { variant: "body2" } }} />
        </SquareMenuItem>
      ))}
    </DenseSelect>
  );
};

export default MultipleNodeSelectionInput;
