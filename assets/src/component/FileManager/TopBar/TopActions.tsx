import { Button, ButtonGroup, styled, useMediaQuery, useTheme } from "@mui/material";
import { bindPopover } from "material-ui-popup-state";
import { bindMenu, bindTrigger, usePopupState } from "material-ui-popup-state/hooks";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { useAppSelector } from "../../../redux/hooks.ts";
import ArrowSort from "../../Icons/ArrowSort.tsx";
import TableSettingsOutlined from "../../Icons/TableSettings.tsx";
import SortMethodMenu from "./SortMethodMenu.tsx";
import ViewOptionPopover from "./ViewOptionPopover.tsx";

import MoreHorizontal from "../../Icons/MoreHorizontal.tsx";
import { FmIndexContext } from "../FmIndexContext.tsx";
import MoreActionMenu from "./MoreActionMenu.tsx";

// M3 Expressive connected button group: tonal segments, a 2dp gap, full outer corners,
// small inner corners that squeeze further while pressed.
export const ActionButton = styled(Button)(({ theme }) => ({
  border: "none !important",
  color: theme.palette.text.primary,
  backgroundColor: theme.m3.surfaceContainerHigh,
  minWidth: 44,
  "&:hover": { backgroundColor: theme.m3.surfaceContainerHighest },
}));

export const ActionButtonGroup = styled(ButtonGroup)(({ theme }) => ({
  gap: 2,
  height: "100%",
  borderRadius: 999,
  "& .MuiButtonGroup-grouped": {
    border: "none !important",
    borderRadius: 8,
    transition: "border-radius 380ms var(--m3-spring-fast-spatial), background-color 150ms",
    "&:active": { borderRadius: 4 },
  },
  // Real half-height, not 999: a spring from 999 overshoots past zero and flashes square corners.
  "& .MuiButtonGroup-firstButton, & .MuiButtonGroup-grouped:only-child": {
    borderTopLeftRadius: 20,
    borderBottomLeftRadius: 20,
    "&:active": { borderTopLeftRadius: 12, borderBottomLeftRadius: 12 },
  },
  "& .MuiButtonGroup-lastButton, & .MuiButtonGroup-grouped:only-child": {
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    "&:active": { borderTopRightRadius: 12, borderBottomRightRadius: 12 },
  },
}));

const TopActions = () => {
  const { t } = useTranslation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const fmIndex = useContext(FmIndexContext);
  const sortOptions = useAppSelector((state) => state.fileManager[fmIndex].list?.props.order_by_options);
  const isSingleFileView = useAppSelector((state) => state.fileManager[fmIndex].list?.single_file_view);
  const viewPopupState = usePopupState({
    variant: "popover",
    popupId: "viewOption",
  });
  const sortPopupState = usePopupState({
    variant: "popover",
    popupId: "sortOption",
  });
  const morePopupState = usePopupState({
    variant: "popover",
    popupId: "moreActions",
  });
  return (
    <>
      <ActionButtonGroup variant="outlined">
        <ActionButton
          disabled={isSingleFileView}
          {...bindTrigger(viewPopupState)}
          startIcon={!isMobile && <TableSettingsOutlined />}
        >
          {isMobile ? <TableSettingsOutlined fontSize={"small"} /> : t("application:fileManager.view")}
        </ActionButton>
        {(!(!sortOptions || isSingleFileView) || !isMobile) && (
          <ActionButton
            disabled={!sortOptions || isSingleFileView}
            startIcon={!isMobile && <ArrowSort />}
            {...bindTrigger(sortPopupState)}
          >
            {isMobile ? <ArrowSort fontSize={"small"} /> : t("application:fileManager.sortMethod")}
          </ActionButton>
        )}
        {isMobile && (
          <ActionButton {...bindTrigger(morePopupState)}>
            <MoreHorizontal fontSize={"small"} />
          </ActionButton>
        )}
      </ActionButtonGroup>
      {isMobile && <MoreActionMenu {...bindMenu(morePopupState)} />}
      <ViewOptionPopover {...bindPopover(viewPopupState)} />
      <SortMethodMenu {...bindMenu(sortPopupState)} />
    </>
  );
};

export default TopActions;
