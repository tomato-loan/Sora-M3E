import EmptyState from "../../m3/ui/EmptyState.tsx";

export interface NothingProps {
  primary: string;
  secondary?: string;
  top?: number;
  size?: number;
}

// Empty state: morphing shape cluster over short copy.
export default function Nothing({ primary, secondary, size = 1 }: NothingProps) {
  let h = 0;
  for (let i = 0; i < primary.length; i++) h = (h + primary.charCodeAt(i)) | 0;
  return (
    <EmptyState
      title={primary}
      description={secondary}
      variant={h % 3}
      size={Math.round(170 * Math.max(0.6, size))}
      sx={{ py: size < 0.7 ? 3 : 6 }}
    />
  );
}
