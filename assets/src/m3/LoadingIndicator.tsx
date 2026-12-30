import { Box, BoxProps, keyframes } from "@mui/material";

// M3 Expressive loading indicator: a shape that keeps morphing through the shape library
// (cookie, pentagon, sunny, four-leaf, oval) while it turns. Shapes are drawn as polar
// polygons with the same point count, so clip-path can interpolate between them.
import { LOADING_SEQUENCE, shapePolygon } from "./shapes.ts";

const shapes = LOADING_SEQUENCE.map((n) => shapePolygon(n));

const morph = keyframes`
  0.0% { clip-path: ${shapes[0]}; }
  14.29% { clip-path: ${shapes[1]}; }
  28.57% { clip-path: ${shapes[2]}; }
  42.86% { clip-path: ${shapes[3]}; }
  57.14% { clip-path: ${shapes[4]}; }
  71.43% { clip-path: ${shapes[5]}; }
  85.71% { clip-path: ${shapes[6]}; }
  100.0% { clip-path: ${shapes[0]}; }
`;

const spin = keyframes`
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
`;

export interface LoadingIndicatorProps extends BoxProps {
  size?: number;
  contained?: boolean;
}

const LoadingIndicator = ({ size = 48, contained, sx, ...rest }: LoadingIndicatorProps) => (
  <Box
    role="progressbar"
    aria-busy="true"
    sx={{
      width: size,
      height: size,
      borderRadius: "50%",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      bgcolor: contained ? (t) => t.m3.primaryContainer : "transparent",
      ...sx,
    }}
    {...rest}
  >
    <Box
      sx={{
        width: size * (contained ? 0.66 : 0.79),
        height: size * (contained ? 0.66 : 0.79),
        bgcolor: (t) => (contained ? t.m3.onPrimaryContainer : t.palette.primary.main),
        animation: `${morph} 4.9s cubic-bezier(0.38, 1.21, 0.22, 1) infinite, ${spin} 1.4s linear infinite`,
        clipPath: shapes[0],
        "@media (prefers-reduced-motion: reduce)": {
          animation: "none",
        },
      }}
    />
  </Box>
);

export const shapePolygons = shapes;

export default LoadingIndicator;
