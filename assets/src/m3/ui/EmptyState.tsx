import { Box, BoxProps, Typography, useMediaQuery } from "@mui/material";
import { ReactNode } from "react";
import { ShapeCluster } from "./Shape.tsx";

export interface EmptyStateProps extends Omit<BoxProps, "title"> {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  variant?: number;
  size?: number;
}

// Empty state: a cluster of slowly morphing library shapes over short, plain copy.
const EmptyState = ({ title, description, action, variant = 0, size = 180, sx, ...rest }: EmptyStateProps) => {
  const compact = useMediaQuery("(max-width: 599.95px)");
  return (
  <Box
    sx={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      textAlign: "center",
      py: { xs: 4, sm: 6 },
      px: 2,
      gap: 1,
      animation: "m3-rise 700ms var(--m3-spring-default-spatial) both",
      ...sx,
    }}
    {...rest}
  >
    <ShapeCluster size={compact ? Math.round(size * 0.7) : size} variant={variant} sx={{ mb: 2 }} />
    <Typography sx={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25 }}>{title}</Typography>
    {description && (
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 320 }}>
        {description}
      </Typography>
    )}
    {action && <Box sx={{ mt: 2 }}>{action}</Box>}
  </Box>
  );
};

export default EmptyState;
