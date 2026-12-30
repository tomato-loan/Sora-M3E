import { Box, BoxProps, keyframes } from "@mui/material";

const flow = keyframes`
  from { transform: translateX(0); }
  to { transform: translateX(-20px); }
`;

export interface WavyProgressProps extends BoxProps {
  value: number; // 0..100
  color?: string;
  trackColor?: string;
  height?: number;
  wavy?: boolean;
}

// M3 Expressive linear progress: wavy active indicator, gap, flat track and a stop dot.
const WavyProgress = ({ value, color, trackColor, height = 10, wavy = true, sx, ...rest }: WavyProgressProps) => {
  const v = Math.max(0, Math.min(100, value));
  const amp = height * 0.3;
  const mid = height / 2;
  const d = `M0 ${mid} ` + Array.from({ length: 220 }, (_, i) => `q 5 ${i % 2 ? amp * 2 : -amp * 2} 10 0`).join(" ");
  return (
    <Box
      role="progressbar"
      aria-valuenow={Math.round(v)}
      sx={{ position: "relative", height, width: "100%", ...sx }}
      {...rest}
    >
      <Box
        sx={{
          position: "absolute",
          top: mid - 2,
          height: 4,
          right: 0,
          left: `calc(${v}% + 6px)`,
          borderRadius: 2,
          bgcolor: trackColor ?? "var(--m3-secondary-container)",
          transition: "left 700ms var(--m3-spring-default-spatial)",
        }}
      />
      <Box sx={{ position: "absolute", right: 0, top: mid - 2, width: 4, height: 4, borderRadius: 2, bgcolor: color ?? "primary.main" }} />
      <Box
        sx={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: `${v}%`,
          overflow: "hidden",
          color: color ?? "primary.main",
          transition: "width 700ms var(--m3-spring-default-spatial)",
        }}
      >
        {wavy && v > 3 ? (
          <Box
            component="svg"
            height={height}
            sx={{ display: "block", width: "calc(100% + 20px)", minWidth: 2200, animation: `${flow} 1.1s linear infinite`, "@media (prefers-reduced-motion: reduce)": { animation: "none" } }}
            preserveAspectRatio="none"
          >
            <path d={d} fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" style={{ color: "inherit" }} />
          </Box>
        ) : (
          <Box sx={{ position: "absolute", top: mid - 2, height: 4, left: 0, right: 0, borderRadius: 2, bgcolor: color ?? "primary.main" }} />
        )}
      </Box>
    </Box>
  );
};

export default WavyProgress;
