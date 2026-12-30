// 空盒 Sora: "user" custom property, value is a user hash ID.
import { Box, IconButton, Link, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { User } from "../../../../api/user.ts";
import UserSearchInput from "../../../Admin/File/UserSearchInput.tsx";
import UserAvatar from "../../../Common/User/UserAvatar.tsx";
import Dismiss from "../../../Icons/Dismiss.tsx";
import Edit from "../../../Icons/Edit.tsx";
import { PropsContentProps } from "./CustomPropsItem.tsx";

const UserPropsContent = ({ prop, onChange, loading, readOnly, fullSize }: PropsContentProps) => {
  const { t } = useTranslation();
  const [isEditing, setIsEditing] = useState(false);
  const [nick, setNick] = useState("");
  const value = prop.value;

  useEffect(() => {
    setNick("");
  }, [value]);

  if (isEditing && !readOnly) {
    return (
      <Box sx={{ width: "100%" }} onClick={(e) => e.stopPropagation()}>
        <UserSearchInput
          label={t("application:fileManager.searchUserToSet")}
          onUserSelected={(u: User) => {
            setIsEditing(false);
            if (u.id !== value) {
              onChange(u.id);
            }
          }}
        />
        <Link component={"button"} variant="caption" onClick={() => setIsEditing(false)}>
          {t("application:fileManager.cancelEdit")}
        </Link>
      </Box>
    );
  }

  if (!value) {
    if (readOnly) {
      return null;
    }
    return (
      <Typography variant="body2" color="text.secondary" sx={{ cursor: "pointer" }} onClick={() => setIsEditing(true)}>
        {t("application:fileManager.clickToEdit")}
      </Typography>
    );
  }

  const size = fullSize ? 24 : 20;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, width: "100%", minWidth: 0 }}>
      <UserAvatar
        uid={value}
        enablePopover
        overwriteTextSize
        sx={{ width: size, height: size }}
        onUserLoaded={(u: User) => setNick(u.nickname)}
      />
      <Typography variant="body2" color="text.primary" noWrap sx={{ flexGrow: 1, minWidth: 0 }}>
        {nick || value}
      </Typography>
      {!readOnly && (
        <>
          <IconButton
            size="small"
            disabled={loading}
            sx={{ padding: fullSize ? undefined : 0 }}
            onClick={(e) => {
              e.stopPropagation();
              setIsEditing(true);
            }}
          >
            <Edit fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            disabled={loading}
            sx={{ padding: fullSize ? undefined : 0 }}
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
            }}
          >
            <Dismiss fontSize="small" />
          </IconButton>
        </>
      )}
    </Box>
  );
};

export default UserPropsContent;
