// 空盒 Sora: compose in-site mail (admin).
import {
  Autocomplete,
  Box,
  Button,
  debounce,
  DialogContent,
  FormControlLabel,
  Radio,
  RadioGroup,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { adminSearchUsers, adminSendMail, SoraUserBrief } from "../../../api/sora.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import { DenseFilledTextField, SquareChip } from "../../Common/StyledComponents.tsx";
import DraggableDialog from "../../Dialogs/DraggableDialog.tsx";
import SettingForm from "../../Pages/Setting/SettingForm.tsx";
import { NoMarginHelperText } from "../Settings/Settings.tsx";

export interface ComposeMailDialogProps {
  open: boolean;
  onClose: () => void;
  onSent: () => void;
}

const userLabel = (u: SoraUserBrief) => (u.nick ? `${u.nick} <${u.email}>` : u.email || `#${u.id}`);

const ComposeMailDialog = ({ open, onClose, onSent }: ComposeMailDialogProps) => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const formRef = useRef<HTMLFormElement>(null);
  const [target, setTarget] = useState<"users" | "all">("users");
  const [recipients, setRecipients] = useState<SoraUserBrief[]>([]);
  const [options, setOptions] = useState<SoraUserBrief[]>([]);
  const [keyword, setKeyword] = useState("");
  const [searching, setSearching] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [recipientError, setRecipientError] = useState(false);
  const [selectingAll, setSelectingAll] = useState(false);

  const selectAll = () => {
    setSelectingAll(true);
    dispatch(adminSearchUsers("", true))
      .then((res) => {
        setRecipients(res);
        setRecipientError(false);
      })
      .catch(() => {})
      .finally(() => setSelectingAll(false));
  };

  useEffect(() => {
    if (open) {
      setTarget("users");
      setRecipients([]);
      setSubject("");
      setBody("");
      setKeyword("");
      setRecipientError(false);
    }
  }, [open]);

  const search = useMemo(
    () =>
      debounce((kw: string) => {
        setSearching(true);
        dispatch(adminSearchUsers(kw))
          .then((res) => setOptions(res))
          .catch(() => setOptions([]))
          .finally(() => setSearching(false));
      }, 300),
    [dispatch],
  );

  useEffect(() => {
    if (open && target === "users") {
      search(keyword.trim());
    }
  }, [keyword, open, target]);

  const submit = () => {
    if (target === "users" && recipients.length === 0) {
      setRecipientError(true);
      return;
    }
    if (!formRef.current?.checkValidity()) {
      formRef.current?.reportValidity();
      return;
    }
    setLoading(true);
    dispatch(
      adminSendMail({
        subject: subject.trim(),
        body,
        broadcast: target === "all",
        user_ids: target === "all" ? [] : recipients.map((u) => u.id),
      }),
    )
      .then(() => {
        onSent();
        onClose();
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  return (
    <DraggableDialog
      title={t("sora.compose")}
      showActions
      showCancel
      okText={t("sora.send")}
      onAccept={submit}
      loading={loading}
      dialogProps={{ open, onClose, fullWidth: true, maxWidth: "sm" }}
    >
      <DialogContent>
        <form ref={formRef} onSubmit={(e) => e.preventDefault()}>
          <Stack spacing={2}>
            <SettingForm title={t("sora.recipients")} lgWidth={12}>
              <RadioGroup
                row
                value={target}
                onChange={(e) => {
                  setTarget(e.target.value as "users" | "all");
                  setRecipientError(false);
                }}
              >
                <FormControlLabel
                  value="users"
                  control={<Radio size={"small"} />}
                  label={<Typography variant={"body2"}>{t("sora.specificUsers")}</Typography>}
                />
                <FormControlLabel
                  value="all"
                  control={<Radio size={"small"} />}
                  label={<Typography variant={"body2"}>{t("sora.allUsers")}</Typography>}
                />
              </RadioGroup>
              {target === "users" ? (
                <Box sx={{ mt: 0.5 }}>
                  <Autocomplete<SoraUserBrief, true>
                    multiple
                    limitTags={12}
                    size={"small"}
                    options={options}
                    value={recipients}
                    loading={searching}
                    filterOptions={(x) => x}
                    getOptionLabel={userLabel}
                    isOptionEqualToValue={(a, b) => a.id === b.id}
                    onChange={(_e, v) => {
                      setRecipients(v);
                      setRecipientError(false);
                    }}
                    onInputChange={(_e, v, reason) => {
                      if (reason !== "reset") {
                        setKeyword(v);
                      }
                    }}
                    noOptionsText={t("sora.noUserFound")}
                    loadingText={t("sora.searching")}
                    renderOption={(props, u) => {
                      const { key, ...rest } = props as any;
                      return (
                        <li key={u.id} {...rest}>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant={"body2"} noWrap>
                              {u.nick || u.email}
                            </Typography>
                            <Typography variant={"caption"} color={"text.secondary"} noWrap component={"div"}>
                              {u.email}
                            </Typography>
                          </Box>
                        </li>
                      );
                    }}
                    renderTags={(value, getTagProps) =>
                      value.map((u, index) => {
                        const { key, ...tagProps } = getTagProps({ index }) as any;
                        return <SquareChip key={u.id} size={"small"} label={u.nick || u.email} {...tagProps} />;
                      })
                    }
                    renderInput={(params) => (
                      <DenseFilledTextField
                        {...params}
                        error={recipientError}
                        placeholder={recipients.length === 0 ? t("sora.searchUserPlaceholder") : undefined}
                        sx={{
                          "& .MuiInputBase-root.MuiOutlinedInput-root": {
                            paddingTop: theme.spacing(0.6),
                            paddingBottom: theme.spacing(0.6),
                          },
                        }}
                      />
                    )}
                  />
                  <Stack direction={"row"} spacing={1} alignItems={"center"} sx={{ mt: 0.5 }}>
                    <NoMarginHelperText error={recipientError} sx={{ flexGrow: 1 }}>
                      {recipientError
                        ? t("sora.pickRecipient")
                        : recipients.length > 0
                          ? t("sora.selectedCount", { num: recipients.length })
                          : t("sora.recipientsDes")}
                    </NoMarginHelperText>
                    <Button size={"small"} onClick={selectAll} disabled={selectingAll}>
                      {t("sora.selectAllUsers")}
                    </Button>
                    {recipients.length > 0 && (
                      <Button size={"small"} color={"inherit"} onClick={() => setRecipients([])}>
                        {t("sora.clearRecipients")}
                      </Button>
                    )}
                  </Stack>
                </Box>
              ) : (
                <NoMarginHelperText>{t("sora.allUsersDes")}</NoMarginHelperText>
              )}
            </SettingForm>
            <SettingForm title={t("sora.subject")} lgWidth={12}>
              <DenseFilledTextField
                fullWidth
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                inputProps={{ maxLength: 120 }}
              />
            </SettingForm>
            <SettingForm title={t("sora.body")} lgWidth={12}>
              <DenseFilledTextField
                fullWidth
                required
                multiline
                minRows={6}
                maxRows={16}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                inputProps={{ maxLength: 10000 }}
              />
              <NoMarginHelperText>{t("sora.bodyDes")}</NoMarginHelperText>
            </SettingForm>
          </Stack>
        </form>
      </DialogContent>
    </DraggableDialog>
  );
};

export default ComposeMailDialog;
