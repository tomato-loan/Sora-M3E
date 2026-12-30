import { LoadingButton } from "@mui/lab";
import {
  alpha,
  Autocomplete,
  Box,
  Button,
  ButtonProps,
  Checkbox,
  Chip,
  FormControlLabel,
  FormControlLabelProps,
  ListItemText,
  ListItemTextProps,
  Paper,
  Select,
  styled,
  Tab,
  TableCell,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";

export const DefaultButton = styled(({ variant, ...rest }: ButtonProps) => <Button variant={variant} {...rest} />)(
  ({ variant, theme }) => ({
    color: theme.palette.text.primary,
    minHeight: theme.spacing(4),
    "& .MuiButton-startIcon": {
      marginLeft: 0,
    },
    border: variant == "outlined" ? `1px solid ${theme.palette.divider}` : "none",
  }),
);

// Tables sit on a tonal surface with a large corner instead of the community frontend's
// hairline-bordered paper, so list pages match the rest of the app.
// Tables are M3 Expressive segmented lists (theme MuiTableContainer / MuiTableCell): the paper
// is just the tonal container the row segments sit on.
export const StyledTableContainerPaper = styled(Paper)(({ theme }) => ({
  boxShadow: "none",
  border: "none",
  borderRadius: 28,
  backgroundColor: theme.m3.surfaceContainerLow,
  "--m3-gap-bg": theme.m3.surfaceContainerLowest,
}));

export const NoWrapTypography = styled(Typography)({
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  overflow: "hidden",
});

export const BadgeText = styled(NoWrapTypography)({
  marginLeft: "8px",
});

export const FilledTextField = styled(TextField)(() => ({
  "& .Mui-disabled:before": {
    border: "none",
  },
}));

export const DenseFilledTextField = styled(FilledTextField)(({ theme }) => ({
  "& .MuiOutlinedInput-input": {
    paddingTop: theme.spacing(1.2),
    paddingBottom: theme.spacing(1.2),
    fontSize: theme.typography.body2.fontSize,
  },
  "& .MuiInputBase-root.MuiOutlinedInput-root": {
    paddingTop: 0,
    paddingBottom: 0,
    fontSize: theme.typography.body2.fontSize,
  },
  "& .MuiInputLabel-root": {
    fontSize: theme.typography.body2.fontSize,
    // no class .Mui-focused
    "&:not(.Mui-focused):not(.MuiInputLabel-shrink)": {
      transform: "translate(14px, 10px) scale(1)",
    },
  },
}));

export const NoLabelFilledTextField = styled(FilledTextField)<{ fullSize?: boolean; multiline?: boolean }>(
  ({ theme, fullSize, multiline }) => ({
    "& .MuiInputBase-root": {
      transition: theme.transitions.create(["box-shadow", "border-radius", "background-color"], {
        duration: theme.transitions.duration.short,
        easing: theme.transitions.easing.easeInOut,
      }),
      ...(fullSize
        ? {}
        : {
            backgroundColor: "initial",
            borderRadius: 0,
          }),
      paddingTop: 0,
      paddingBottom: 0,
      "&.Mui-focused": {
        ...(fullSize
          ? {}
          : {
              boxShadow: `inset 0 0 0 1px ${theme.palette.primary.light}`,
              borderRadius: theme.spacing(0.5),
            }),
      },
      "&.Mui-focused, &:hover": {
        ...(fullSize
          ? {}
          : {
              backgroundColor: "initial",
            }),
      },
      "&.Mui-disabled": {
        ...(fullSize
          ? {}
          : {
              backgroundColor: "initial",
            }),
        borderBottomStyle: "none",
        "&::before": {
          borderBottomStyle: "none !important",
        },
      },
    },
    "& .MuiInputBase-root.MuiFilledInput-root": {
      ...(fullSize
        ? {}
        : {
            padding: "0!important",
            paddingLeft: 0,
            paddingRight: 0,
          }),
    },
    "& .MuiFilledInput-input": {
      ...(fullSize
        ? {
            paddingTop: theme.spacing(1),
            paddingBottom: theme.spacing(1),
          }
        : {
            padding: "0!important",
          }),
      ...(!multiline && !fullSize
        ? {
            height: "23px",
          }
        : {}),

      fontSize: theme.typography.body2.fontSize,
      "&.Mui-disabled": {
        ...(fullSize
          ? {}
          : {
              backgroundColor: "initial",
            }),
        borderBottomStyle: "none",
        "&::before": {
          borderBottomStyle: "none !important",
        },
      },
    },
  }),
);

export const DenseAutocomplete = styled(Autocomplete)(({ theme }) => ({
  "& .MuiOutlinedInput-root": {
    paddingTop: "6px",
    paddingBottom: "6px",
    fontSize: theme.typography.body2.fontSize,
  },
  "& .MuiInputLabel-root": {
    fontSize: theme.typography.body2.fontSize,
    // no class .Mui-focused
    "&:not(.Mui-focused):not(.MuiInputLabel-shrink)": {
      transform: "translate(14px, 12px) scale(1)",
    },
  },
  "& .MuiOutlinedInput-root .MuiAutocomplete-input": {
    padding: "5.5px 4px 5.5px 5px",
  },
}));

export const NoWrapTableCell = styled(TableCell)({
  whiteSpace: "nowrap",
});

export const StyledCheckbox = styled(Checkbox)(({ theme }) => ({
  width: 16,
  height: 16,
}));

// M3 tonal button (secondary container). Replaces the grey "action.hover" pill inherited
// from the community frontend so secondary actions share the app's colour roles.
const tonal = ({ theme }: { theme: any }) => ({
  color: theme.m3.onSecondaryContainer,
  backgroundColor: theme.m3.secondaryContainer,
  boxShadow: "none",
  "&:hover": {
    backgroundColor: alpha(theme.m3.secondaryContainer, 0.82),
    boxShadow: "none",
  },
  "&.Mui-disabled": {
    color: alpha(theme.m3.onSurface, 0.38),
    backgroundColor: alpha(theme.m3.onSurface, 0.12),
  },
});

export const SecondaryButton = styled(Button)(tonal);

export const SecondaryLoadingButton = styled(LoadingButton)(tonal);

export const NoWrapBox = styled(Box)({
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  overflow: "hidden",
});

export const DenseSelect = styled(Select)(({ theme }) => ({
  minHeight: "39px",
  "& .MuiOutlinedInput-input": {
    display: "flex",
    alignItems: "center",
    paddingTop: "6px",
    paddingBottom: "6px",
  },
  "& .MuiFilledInput-input": {
    paddingTop: "4px",
    paddingBottom: "4px",
  },
  "& .MuiListItemIcon-root": {
    minWidth: 36,
  },
}));

// M3 Expressive tab group: a tonal pill track with a sliding pill indicator.
export const StyledTab = styled(Tab)(({ theme }) => ({
  padding: "8px 18px",
  overflow: "hidden",
  minHeight: 44,
  minWidth: 0,
  borderRadius: 22,
  zIndex: 1,
  transition: "color 200ms, border-radius 380ms var(--m3-spring-fast-spatial)",
  "&.MuiTab-root>.MuiTab-iconWrapper": {
    height: 20,
    width: 20,
    marginRight: 6,
    marginBottom: 0,
  },
  "&.MuiTab-root": {
    flexDirection: "row",
  },
  "&:hover:not(.Mui-selected)": { color: theme.palette.text.primary, backgroundColor: theme.palette.action.hover },
  "&:active": { borderRadius: 14 },
  // Phones: labels only, tighter padding, so three or four tabs fit without clipping.
  [theme.breakpoints.down("sm")]: {
    padding: "8px 12px",
    "&.MuiTab-root>.MuiTab-iconWrapper": { display: "none" },
  },
}));

export const StyledTabs = styled(Tabs)(({ theme }) => ({
  minHeight: 52,
  padding: 4,
  borderRadius: 999,
  backgroundColor: theme.m3.surfaceContainerHigh,
  display: "inline-flex",
  maxWidth: "100%",
  "& .MuiTabs-flexContainer": {
    gap: 4,
  },
  "& .MuiTabs-scroller": {
    scrollbarWidth: "none",
    "&::-webkit-scrollbar": { display: "none" },
  },
  // Phones: when the row is wider than the screen, fade the trailing edge so it reads as scrollable.
  [theme.breakpoints.down("sm")]: {
    display: "flex",
    "& .MuiTabs-flexContainer": { gap: 2 },
    "& .MuiTabs-scroller:has(> .MuiTabs-flexContainer > :nth-child(5))": {
      maskImage: "linear-gradient(90deg, #000 82%, transparent)",
    },
  },
}));

export const NoWrapCell = styled(TableCell)({
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  overflow: "hidden",
});

export const SquareChip = styled(Chip)(() => ({
  borderRadius: 8,
}));

export const SmallFormControlLabel = styled((props: FormControlLabelProps) => (
  <FormControlLabel
    {...props}
    slotProps={{
      typography: {
        variant: "body2",
      },
    }}
  />
))(() => ({}));

export const StyledListItemText = styled((props: ListItemTextProps) => (
  <ListItemText
    {...props}
    slotProps={{
      primary: {
        variant: "subtitle2",
        color: "textPrimary",
      },

      secondary: {
        variant: "body2",
      },
    }}
  />
))(() => ({}));
