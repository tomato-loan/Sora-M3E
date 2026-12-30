import { Box, Typography } from "@mui/material";
import PageTitle from "../../router/PageTitle.tsx";
import ExpressiveHeader from "../../m3/ui/ExpressiveHeader.tsx";

export const PageTabQuery = "tab";

export interface PageHeaderProps {
  title: string;
  loading?: boolean;
  onRefresh?: () => void;
  skipChangingDocumentTitle?: boolean;
  secondaryAction?: React.ReactNode;
  // 空盒 Sora: pin the header colour when the page body is designed to match it.
  tone?: "primary" | "tertiary" | "secondary";
}

// Every page header is the M3 Expressive color-block header.
const PageHeader = ({
  title,
  secondaryAction,
  onRefresh,
  loading,
  skipChangingDocumentTitle,
  tone,
}: PageHeaderProps) => {
  return (
    <>
      {!skipChangingDocumentTitle && <PageTitle title={title} />}
      {skipChangingDocumentTitle ? (
        // A second header on the same page is a plain section title, not another colour block.
        <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", mb: 2, mt: 1 }}>
          <Typography component="h2" sx={{ fontSize: "1.375rem", fontWeight: 700, flexGrow: 1 }}>
            {title}
          </Typography>
          {secondaryAction}
        </Box>
      ) : (
        <ExpressiveHeader
          title={title}
          onRefresh={onRefresh}
          loading={loading}
          secondaryAction={secondaryAction}
          tone={tone}
        />
      )}
    </>
  );
};

export default PageHeader;
