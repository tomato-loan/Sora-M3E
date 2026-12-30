import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Box, Button, Typography } from "@mui/material";
import { MorphShape } from "../../m3/ui/Shape.tsx";

// 404: oversized number over a slowly morphing shape, one line of copy, one way out.
const NoMatch = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        pt: 3,
        pb: 1,
        animation: "m3-rise 700ms var(--m3-spring-default-spatial) both",
      }}
    >
      <Box sx={{ position: "relative", width: 200, height: 200, display: "grid", placeItems: "center" }}>
        <MorphShape
          shapes={["cookie9", "pentagon", "clover4", "softBurst", "pill"]}
          size={200}
          color="var(--m3-primary-container, #CDE5FF)"
          interval={2200}
          spin={24}
          sx={{ position: "absolute", inset: 0 }}
        />
        <Typography
          sx={{
            position: "relative",
            fontSize: "5.5rem",
            fontWeight: 800,
            lineHeight: 1,
            letterSpacing: "-0.04em",
            color: "primary.main",
          }}
        >
          404
        </Typography>
      </Box>
      <Typography sx={{ mt: 3, fontSize: "1.5rem", fontWeight: 700 }}>{t("common:pageNotFound")}</Typography>
      <Button
        sx={{ mt: 4, height: 56, borderRadius: "28px", fontSize: "1rem", fontWeight: 600 }}
        onClick={() => navigate("/")}
        fullWidth
        variant="contained"
        color="primary"
      >
        {t("application:navbar.backToHomepage")}
      </Button>
    </Box>
  );
};

export default NoMatch;
