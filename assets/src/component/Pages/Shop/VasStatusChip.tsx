// 空盒 Sora: order status chip (pending / paid / failed / cancelled).
import { useTranslation } from "react-i18next";
import { SquareChip } from "../../Common/StyledComponents.tsx";

export const VasStatusChip = ({ status }: { status: number }) => {
  const { t } = useTranslation("application");
  const color = status == 1 ? "success" : status == 2 ? "error" : status == 0 ? "warning" : "default";
  return <SquareChip size={"small"} variant={"outlined"} color={color} label={t(`soraVas.status_${status}`)} />;
};
