import { Box } from "@mui/material";
import SearchBar from "./SearchBar.tsx";

// Selection actions moved to the floating selection toolbar; the bar keeps search.
const NavBarMainActions = () => {
  return (
    <Box sx={{ height: "100%", display: "flex", alignItems: "center" }}>
      <SearchBar />
    </Box>
  );
};

export default NavBarMainActions;
