import { Box, BoxProps, keyframes } from "@mui/material";
import { useEffect, useState } from "react";
import { springTransition } from "../motion.ts";
import { shapePolygon, ShapeName } from "../shapes.ts";

export interface M3ShapeProps extends Omit<BoxProps, "color"> {
  shape: ShapeName;
  size?: number | string;
  color?: string;
  turn?: number;
  // Morph speed when `shape` changes.
  morph?: "fastSpatial" | "defaultSpatial" | "slowSpatial";
  spin?: number; // seconds per turn; 0 = still
}

const rotate = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

// A shape from the M3 Expressive shape library. Change `shape` and it morphs with a spring.
export const M3Shape = ({ shape, size = 96, color, turn = 0, morph = "defaultSpatial", spin = 0, sx, children, ...rest }: M3ShapeProps) => (
  <Box
    aria-hidden
    {...rest}
    sx={{
      width: size,
      height: size,
      flexShrink: 0,
      bgcolor: color ?? "primary.main",
      clipPath: shapePolygon(shape, turn),
      transition: springTransition(["clip-path"], morph) + ", " + springTransition(["background-color"], "slowEffects"),
      animation: spin ? `${rotate} ${spin}s linear infinite` : undefined,
      "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      ...sx,
    }}
  >
    {children}
  </Box>
);

// Cycles through shapes on a timer, morphing between them.
export const MorphShape = ({ shapes, interval = 2400, ...rest }: Omit<M3ShapeProps, "shape"> & { shapes: ShapeName[]; interval?: number }) => {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setI((v) => (v + 1) % shapes.length), interval);
    return () => window.clearInterval(id);
  }, [shapes.length, interval]);
  return <M3Shape shape={shapes[i]} morph="slowSpatial" {...rest} />;
};

const float = keyframes`
  0%, 100% { translate: 0 0; }
  50% { translate: 0 -10px; }
`;

// Decorative cluster of big shapes in container colors, for heroes and empty states.
export const ShapeCluster = ({ size = 220, variant = 0, sx, ...rest }: BoxProps & { size?: number; variant?: number }) => {
  const sets: [ShapeName[], ShapeName[], ShapeName[]][] = [
    [["cookie9", "flower", "softBurst"], ["pill", "oval", "arch"], ["clover4", "cookie4", "sunny"]],
    [["arch", "softSquare", "slanted"], ["sunny", "cookie12", "burst"], ["pill", "oval", "circle"]],
    [["clover8", "cookie7", "flower"], ["triangle", "pentagon", "gem"], ["cookie4", "clover4", "puffy"]],
  ];
  const [a, b, c] = sets[variant % sets.length];
  return (
    <Box aria-hidden sx={{ position: "relative", width: size, height: size, flexShrink: 0, ...sx }} {...rest}>
      <MorphShape
        shapes={a}
        interval={3100}
        size={size * 0.68}
        spin={28}
        color="var(--m3-primary-container)"
        sx={{ position: "absolute", left: 0, top: size * 0.04 }}
      />
      <MorphShape
        shapes={b}
        interval={3700}
        size={size * 0.46}
        color="var(--m3-tertiary-container)"
        sx={{
          position: "absolute",
          right: 0,
          bottom: size * 0.02,
          animation: `${float} 5.2s ease-in-out infinite`,
          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        }}
      />
      <MorphShape
        shapes={c}
        interval={2900}
        size={size * 0.3}
        spin={18}
        color="var(--m3-primary)"
        sx={{ position: "absolute", right: size * 0.1, top: 0 }}
      />
    </Box>
  );
};
