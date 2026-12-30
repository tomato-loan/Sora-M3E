import { Box, CircularProgress, circularProgressClasses, CircularProgressProps } from "@mui/material";
import { forwardRef } from "react";
import LoadingIndicator from "../../m3/LoadingIndicator.tsx";

export interface FacebookCircularProgressProps extends CircularProgressProps {
  bgColor?: string;
  fgColor?: string;
}

const FacebookCircularProgress = forwardRef(({ sx, bgColor, fgColor, ...rest }: FacebookCircularProgressProps, ref) => {
  // Indeterminate spinners become the M3 Expressive morphing loading indicator.
  if (rest.variant !== "determinate") {
    const size = typeof rest.size === "number" ? rest.size : 40;
    return (
      <Box sx={{ position: "relative", display: "inline-flex", ...sx }} ref={ref}>
        <LoadingIndicator
          size={Math.round(size * 1.15)}
          sx={fgColor ? { "& > div": { bgcolor: `${fgColor} !important` } } : undefined}
        />
      </Box>
    );
  }
  return (
    <Box sx={{ position: "relative", ...sx }} ref={ref}>
      <CircularProgress
        variant="determinate"
        sx={{
          color: (theme) => bgColor ?? theme.m3.secondaryContainer,
        }}
        size={40}
        thickness={4}
        {...rest}
        value={100}
      />
      <CircularProgress
        sx={{
          color: (theme) => fgColor ?? theme.palette.primary.main,
          position: "absolute",
          left: 0,
          [`& .${circularProgressClasses.circle}`]: {
            strokeLinecap: "round",
          },
        }}
        size={40}
        thickness={4}
        {...rest}
      />
    </Box>
  );
});

export default FacebookCircularProgress;
