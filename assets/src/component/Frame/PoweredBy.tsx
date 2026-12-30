import { Box, BoxProps, useTheme } from "@mui/material";
import LogoIcon from "./assets/logo.svg";
import LogoIconDark from "./assets/logo_light.svg";

export interface PoweredByProps extends BoxProps {
  // Admin-defined footer HTML (custom_html.headless_footer). It sits on the same line as
  // "Powered by Cloudreve" and inherits that line's type instead of its own inline styles.
  footerHtml?: string;
}

// One footer line shared by the sign-in frame and the home page:
// [site footer]   Powered by [Cloudreve]
// Items wrap as whole units on narrow screens; spacing separates them, no dot glyphs.
const PoweredBy = ({ footerHtml, sx, ...rest }: PoweredByProps) => {
  const theme = useTheme();
  return (
    <Box
      component="footer"
      {...rest}
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        columnGap: 2,
        rowGap: 0.5,
        py: 2,
        // Same face as the original "Powered by" label: body2, medium weight, disabled tone.
        typography: "body2",
        fontWeight: 500,
        lineHeight: "24px",
        color: theme.palette.action.disabled,
        ...sx,
      }}
    >
      {footerHtml && (
        <Box
          sx={{
            "&, & *": {
              font: "inherit !important",
              color: "inherit !important",
              opacity: "1 !important",
              margin: "0 !important",
              textAlign: "center",
            },
          }}
          dangerouslySetInnerHTML={{ __html: footerHtml }}
        />
      )}
      <Box
        component="a"
        href="https://cloudreve.org"
        target="_blank"
        rel="noopener"
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: 1,
          minHeight: 48,
          color: "inherit",
          textDecoration: "none",
          "& img": {
            filter: "grayscale(100%)",
            opacity: 0.4,
            transition: "filter 200ms, opacity 200ms",
          },
          "&:hover img, &:focus-visible img": {
            filter: "grayscale(0%)",
            opacity: 1,
          },
        }}
      >
        <span>Powered by</span>
        <Box
          component="img"
          alt="Cloudreve"
          sx={{ height: 18, display: "block" }}
          src={theme.palette.mode === "dark" ? LogoIconDark : LogoIcon}
        />
      </Box>
    </Box>
  );
};

export default PoweredBy;
