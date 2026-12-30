import { useTheme } from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { adminGetShareQuiet } from "../../../api/sora.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import { DenseAutocomplete, DenseFilledTextField, SquareChip } from "../../Common/StyledComponents.tsx";

// 空盒 Sora: select shares by numeric ID.
export interface SharesInputProps {
  value?: number[];
  onChange?: (value: number[]) => void;
}

const SharesInput = ({ value, onChange }: SharesInputProps) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [names, setNames] = useState<Record<number, string | null>>({});
  const [input, setInput] = useState("");
  const selected = value ?? [];

  const load = (id: number) => {
    if (id in names) {
      return;
    }
    dispatch(adminGetShareQuiet(id))
      .then((s: any) => {
        setNames((p) => ({ ...p, [id]: s?.edges?.file?.name ?? s?.share_link ?? "" }));
      })
      .catch(() => {
        setNames((p) => ({ ...p, [id]: null }));
      });
  };

  useEffect(() => {
    selected.forEach((id) => load(id));
  }, [selected.join(",")]);

  const inputId = useMemo(() => {
    const n = parseInt(input.trim().replace(/^#/, ""));
    return Number.isFinite(n) && n > 0 && String(n) === input.trim().replace(/^#/, "") ? n : 0;
  }, [input]);

  useEffect(() => {
    if (!inputId) {
      return;
    }
    const timer = setTimeout(() => load(inputId), 300);
    return () => clearTimeout(timer);
  }, [inputId]);

  const options =
    inputId && names[inputId] !== undefined && names[inputId] !== null && !selected.includes(inputId) ? [inputId] : [];
  const label = (id: number) => (names[id] ? `#${id} ${names[id]}` : names[id] === null ? `#${id} ?` : `#${id}`);

  return (
    <DenseAutocomplete
      multiple
      options={options}
      value={selected}
      blurOnSelect
      filterOptions={(x: any) => x}
      inputValue={input}
      onInputChange={(_e: any, v: string) => setInput(v)}
      onChange={(_e: any, v: any) => {
        onChange && onChange((v as any[]).map((x) => Number(x)).filter((x) => x > 0));
        setInput("");
      }}
      getOptionLabel={(o: any) => label(o as number)}
      noOptionsText={t("dashboard:settings.shareIdNotFound")}
      renderTags={(tags: any[], getTagProps: any) =>
        tags.map((id: number, index: number) => {
          const { key, ...tagProps } = getTagProps({ index }) as any;
          return <SquareChip key={id} size={"small"} label={label(id)} {...tagProps} />;
        })
      }
      renderInput={(params: any) => (
        <DenseFilledTextField
          {...params}
          sx={{
            "& .MuiInputBase-root": {},
            "& .MuiInputBase-root.MuiOutlinedInput-root": {
              paddingTop: theme.spacing(0.6),
              paddingBottom: theme.spacing(0.6),
            },
            mt: 0,
          }}
          variant="outlined"
          margin="dense"
          placeholder={t("dashboard:settings.searchShare")}
          type="text"
          fullWidth
        />
      )}
    />
  );
};

export default SharesInput;
