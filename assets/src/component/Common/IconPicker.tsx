// 空盒 Sora: pick an Iconify icon by browsing an icon set or searching every set.
// The icons come from the public Iconify API (api.iconify.design), the same source the
// <Icon> component already loads icon names from.
import { Icon } from "@iconify/react";
import { Search } from "@mui/icons-material";
import {
  alpha,
  Box,
  ButtonBase,
  CircularProgress,
  InputAdornment,
  Popover,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from "@mui/material";
import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SP } from "../../m3/ui/springs.ts";
import ResponsiveTabs from "./ResponsiveTabs.tsx";

const API = "https://api.iconify.design";
const PAGE = 180;

interface IconSet {
  prefix: string;
  name: string;
  total: number;
  license?: string;
}

let setsCache: IconSet[] | null = null;
const iconsCache = new Map<string, string[]>();

const loadSets = async (): Promise<IconSet[]> => {
  if (setsCache) return setsCache;
  const r = await fetch(`${API}/collections`);
  if (!r.ok) throw new Error(String(r.status));
  const data = (await r.json()) as Record<
    string,
    { name: string; total: number; hidden?: boolean; license?: { title?: string } }
  >;
  const list = Object.entries(data)
    .filter(([, v]) => !v.hidden)
    .map(([prefix, v]) => ({ prefix, name: v.name, total: v.total, license: v.license?.title }));
  // Google's Material sets first, then the rest by size.
  const rank = (s: IconSet) => (s.prefix.startsWith("material-symbols") ? 0 : s.prefix.startsWith("ic") ? 1 : 2);
  list.sort((a, b) => rank(a) - rank(b) || b.total - a.total);
  setsCache = list;
  return list;
};

const loadSetIcons = async (prefix: string): Promise<string[]> => {
  const hit = iconsCache.get(prefix);
  if (hit) return hit;
  const r = await fetch(`${API}/collection?prefix=${encodeURIComponent(prefix)}`);
  if (!r.ok) throw new Error(String(r.status));
  const d = (await r.json()) as { uncategorized?: string[]; categories?: Record<string, string[]> };
  const names = new Set<string>(d.uncategorized ?? []);
  Object.values(d.categories ?? {}).forEach((l) => l.forEach((n) => names.add(n)));
  const out = Array.from(names).map((n) => `${prefix}:${n}`);
  iconsCache.set(prefix, out);
  return out;
};

const searchIcons = async (q: string, signal: AbortSignal): Promise<string[]> => {
  const r = await fetch(`${API}/search?query=${encodeURIComponent(q)}&limit=360`, { signal });
  if (!r.ok) throw new Error(String(r.status));
  const d = (await r.json()) as { icons?: string[] };
  return d.icons ?? [];
};

export interface IconPickerProps {
  value?: string;
  onChange: (icon: string) => void;
  disabled?: boolean;
  size?: "small" | "medium";
}

// The trigger: shows the chosen icon, or the words 选择图标 when nothing is chosen yet.
const IconPicker = ({ value, onChange, disabled, size = "medium" }: IconPickerProps) => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const m = theme.m3;
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const h = size === "small" ? 40 : 48;
  return (
    <>
      <ButtonBase
        disabled={disabled}
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-label={value ? t("soraIcon.change", { icon: value }) : t("soraIcon.choose")}
        aria-haspopup="dialog"
        title={value || undefined}
        sx={{
          height: h,
          minWidth: h,
          px: value ? 0 : 2,
          gap: 1,
          borderRadius: `${h / 2}px`,
          bgcolor: m.secondaryContainer,
          color: m.onSecondaryContainer,
          typography: "body2",
          fontWeight: 600,
          whiteSpace: "nowrap",
          transition: "border-radius 350ms var(--m3-spring-fast-spatial), background-color 150ms",
          "&:hover": { bgcolor: alpha(m.onSecondaryContainer, 0.12) },
          // M3E press: the pill squeezes toward a rounded square while held.
          "&:active": { borderRadius: "12px" },
          // The icon element may be re-created while pressed; keep the press target on the button.
          "& svg": { pointerEvents: "none" },
          "&.Mui-focusVisible": { outline: `2px solid ${m.secondary}`, outlineOffset: 2 },
          "&.Mui-disabled": { opacity: 0.38 },
          "@media (prefers-reduced-motion: reduce)": { transition: "background-color 150ms" },
        }}
      >
        {value ? <Icon icon={value} width={22} height={22} /> : t("soraIcon.choose")}
      </ButtonBase>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{
          paper: {
            role: "dialog",
            "aria-label": t("soraIcon.choose"),
            sx: {
              mt: 1,
              width: "min(640px, calc(100vw - 32px))",
              height: "min(560px, calc(100dvh - 120px))",
              borderRadius: "28px",
              bgcolor: m.surfaceContainerHigh,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            },
          },
        }}
      >
        {anchor && (
          <PickerBody
            value={value}
            onPick={(icon) => {
              onChange(icon);
              setAnchor(null);
            }}
          />
        )}
      </Popover>
    </>
  );
};

type Mode = "sets" | "search";

const PickerBody = ({ value, onPick }: { value?: string; onPick: (icon: string) => void }) => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const m = theme.m3;
  const [mode, setMode] = useState<Mode>("sets");
  const [sets, setSets] = useState<IconSet[] | null>(null);
  const [setsError, setSetsError] = useState(false);
  const [setQuery, setSetQuery] = useState("");
  const [current, setCurrent] = useState<string>(() =>
    value?.includes(":") ? value.split(":")[0] : "material-symbols",
  );
  const [icons, setIcons] = useState<string[] | null>(null);
  const [iconsError, setIconsError] = useState(false);
  const [iconQuery, setIconQuery] = useState("");
  const [globalQuery, setGlobalQuery] = useState("");
  const [found, setFound] = useState<string[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const narrow = useMemo(() => window.innerWidth < 560, []);

  const retrySets = useCallback(() => {
    setSetsError(false);
    setSets(null);
    loadSets()
      .then(setSets)
      .catch(() => setSetsError(true));
  }, []);
  useEffect(retrySets, [retrySets]);

  const openSet = useCallback((prefix: string) => {
    setCurrent(prefix);
    setIcons(null);
    setIconsError(false);
    setLimit(PAGE);
    loadSetIcons(prefix)
      .then((l) => setIcons(l))
      .catch(() => setIconsError(true));
  }, []);
  useEffect(() => openSet(current), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Global search waits for typing to pause; an older request never overwrites a newer one.
  useEffect(() => {
    const q = globalQuery.trim();
    if (mode !== "search" || q.length === 0) {
      setFound(null);
      setSearching(false);
      return;
    }
    const ctl = new AbortController();
    setSearching(true);
    setSearchError(false);
    const id = window.setTimeout(() => {
      searchIcons(q, ctl.signal)
        .then((l) => {
          setFound(l);
          setLimit(PAGE);
        })
        .catch((e) => {
          if (!ctl.signal.aborted) setSearchError(true);
          void e;
        })
        .finally(() => {
          if (!ctl.signal.aborted) setSearching(false);
        });
    }, 300);
    return () => {
      ctl.abort();
      window.clearTimeout(id);
    };
  }, [globalQuery, mode]);

  const visibleSets = useMemo(() => {
    const q = setQuery.trim().toLowerCase();
    if (!sets) return [];
    return q ? sets.filter((s) => s.name.toLowerCase().includes(q) || s.prefix.includes(q)) : sets;
  }, [sets, setQuery]);

  const setIconsFiltered = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    if (!icons) return null;
    return q ? icons.filter((n) => n.split(":")[1].includes(q)) : icons;
  }, [icons, iconQuery]);

  const grid = mode === "sets" ? setIconsFiltered : found;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", minHeight: 0, flexGrow: 1, p: 2, gap: 1.5 }}>
      <Box sx={{ flexShrink: 0 }}>
        <ResponsiveTabs
          value={mode}
          onChange={(_e, v) => setMode(v)}
          tabs={[
            { label: t("soraIcon.sets"), value: "sets" as Mode },
            { label: t("soraIcon.searchAll"), value: "search" as Mode },
          ]}
        />
      </Box>
      {mode === "sets" ? (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: narrow ? "minmax(0,1fr)" : "200px minmax(0,1fr)",
            gridTemplateRows: narrow ? "auto minmax(0,1fr)" : "minmax(0,1fr)",
            gap: 1.5,
            minHeight: 0,
            flexGrow: 1,
          }}
        >
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1, minHeight: 0 }}>
            <SearchField value={setQuery} onChange={setSetQuery} label={t("soraIcon.findSet")} />
            <Box
              role="listbox"
              aria-label={t("soraIcon.sets")}
              sx={{
                display: "flex",
                flexDirection: narrow ? "row" : "column",
                gap: "2px",
                overflow: "auto",
                minHeight: 0,
                maxHeight: narrow ? 92 : undefined,
                pb: narrow ? 0.5 : 0,
                scrollbarWidth: "thin",
              }}
            >
              {setsError && <ErrorLine text={t("soraIcon.loadFailed")} onRetry={retrySets} />}
              {!sets && !setsError && <Spinner />}
              {sets && visibleSets.length === 0 && <EmptyLine text={t("soraIcon.noSet")} />}
              {visibleSets.map((s, i) => (
                <SetTile
                  key={s.prefix}
                  set={s}
                  selected={s.prefix === current}
                  first={i === 0}
                  last={i === visibleSets.length - 1}
                  row={narrow}
                  onClick={() => openSet(s.prefix)}
                />
              ))}
            </Box>
          </Box>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1, minHeight: 0 }}>
            <SearchField value={iconQuery} onChange={setIconQuery} label={t("soraIcon.findIcon")} />
            {iconsError ? (
              <ErrorLine text={t("soraIcon.loadFailed")} onRetry={() => openSet(current)} />
            ) : (
              <IconGrid
                icons={grid}
                value={value}
                limit={limit}
                onMore={() => setLimit((l) => l + PAGE)}
                onPick={onPick}
              />
            )}
          </Box>
        </Box>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1, minHeight: 0, flexGrow: 1 }}>
          <SearchField value={globalQuery} onChange={setGlobalQuery} label={t("soraIcon.findIcon")} autoFocus />
          {searchError ? (
            <ErrorLine text={t("soraIcon.loadFailed")} onRetry={() => setGlobalQuery((q) => q + " ")} />
          ) : globalQuery.trim() === "" ? (
            <EmptyLine text={t("soraIcon.typeToSearch")} />
          ) : searching && !found ? (
            <Spinner />
          ) : (
            <IconGrid
              icons={found}
              value={value}
              limit={limit}
              onMore={() => setLimit((l) => l + PAGE)}
              onPick={onPick}
            />
          )}
        </Box>
      )}
      <Typography variant="caption" sx={{ color: m.onSurfaceVariant, textAlign: "right" }}>
        {t("soraIcon.source")}
      </Typography>
    </Box>
  );
};

const SearchField = ({
  value,
  onChange,
  label,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  autoFocus?: boolean;
}) => (
  <TextField
    size="small"
    fullWidth
    value={value}
    autoFocus={autoFocus}
    onChange={(e) => onChange(e.target.value)}
    placeholder={label}
    inputProps={{ "aria-label": label, type: "search", enterKeyHint: "search" }}
    InputProps={{
      startAdornment: (
        <InputAdornment position="start">
          <Search fontSize="small" />
        </InputAdornment>
      ),
    }}
  />
);

const SetTile = ({
  set,
  selected,
  first,
  last,
  row,
  onClick,
}: {
  set: IconSet;
  selected: boolean;
  first: boolean;
  last: boolean;
  row: boolean;
  onClick: () => void;
}) => {
  const theme = useTheme();
  const m = theme.m3;
  const { t } = useTranslation("dashboard");
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Bring the chosen set into view inside its own list only, never scrolling the popover itself.
    const el = ref.current;
    if (!selected || !el) return;
    let box = el.parentElement;
    while (box && box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth) box = box.parentElement;
    if (!box) return;
    const a = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (row) box.scrollLeft += a.left - b.left - (box.clientWidth - a.width) / 2;
    else box.scrollTop += a.top - b.top - (box.clientHeight - a.height) / 2;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const outer = 16;
  const inner = 4;
  const radius = selected
    ? `${outer}px`
    : row
      ? `${first ? outer : inner}px ${last ? outer : inner}px ${last ? outer : inner}px ${first ? outer : inner}px`
      : `${first ? outer : inner}px ${first ? outer : inner}px ${last ? outer : inner}px ${last ? outer : inner}px`;
  return (
    <ButtonBase
      ref={ref}
      role="option"
      aria-selected={selected}
      onClick={onClick}
      sx={{
        flexShrink: 0,
        width: row ? 168 : "auto",
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        textAlign: "left",
        px: 1.5,
        py: 1,
        borderRadius: radius,
        bgcolor: selected ? m.primaryContainer : m.surfaceContainerLowest,
        color: selected ? m.onPrimaryContainer : m.onSurface,
        transition: "border-radius 350ms var(--m3-spring-fast-spatial), background-color 150ms",
        "&:hover": { bgcolor: selected ? m.primaryContainer : alpha(m.onSurface, 0.06) },
        "&.Mui-focusVisible": { outline: `2px solid ${m.secondary}`, outlineOffset: -2 },
      }}
    >
      <Typography variant="body2" fontWeight={600} sx={{ wordBreak: "break-word" }}>
        {set.name}
      </Typography>
      <Typography variant="caption" sx={{ opacity: 0.8, wordBreak: "break-word" }}>
        {set.license
          ? t("soraIcon.setMeta", { license: set.license, count: set.total })
          : t("soraIcon.setCount", { count: set.total })}
      </Typography>
    </ButtonBase>
  );
};

const IconGrid = ({
  icons,
  value,
  limit,
  onMore,
  onPick,
}: {
  icons: string[] | null;
  value?: string;
  limit: number;
  onMore: () => void;
  onPick: (icon: string) => void;
}) => {
  const theme = useTheme();
  const m = theme.m3;
  const { t } = useTranslation("dashboard");
  const sentinel = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const more = !!icons && icons.length > limit;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && onMore(), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [more, onMore, limit]);
  if (!icons) return <Spinner />;
  if (icons.length === 0) return <EmptyLine text={t("soraIcon.noIcon")} />;
  return (
    <Box
      sx={{
        overflow: "auto",
        minHeight: 0,
        flexGrow: 1,
        borderRadius: "16px",
        bgcolor: m.surfaceContainerLowest,
        p: 1,
        scrollbarWidth: "thin",
      }}
    >
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(44px, 1fr))", gap: 0.5 }}>
        {icons.slice(0, limit).map((name) => {
          const on = name === value;
          return (
            <Tooltip key={name} title={name} disableInteractive enterDelay={500}>
              <ButtonBase
                aria-label={name}
                aria-pressed={on}
                onClick={() => onPick(name)}
                sx={{
                  height: 44,
                  borderRadius: on ? "14px" : "22px",
                  bgcolor: on ? m.primary : "transparent",
                  color: on ? m.onPrimary : m.onSurface,
                  transition: "border-radius 350ms var(--m3-spring-fast-spatial), background-color 150ms",
                  "&:hover": { bgcolor: on ? m.primary : alpha(m.onSurface, 0.08), borderRadius: "14px" },
                  "&:active": { borderRadius: "10px" },
                  "& svg, & span": { pointerEvents: "none" },
                  "&.Mui-focusVisible": { outline: `2px solid ${m.secondary}`, outlineOffset: -2 },
                }}
              >
                <motion.span
                  style={{ display: "flex" }}
                  initial={false}
                  animate={{ scale: on && !reduce ? 1.12 : 1 }}
                  transition={SP.fastSpatial}
                >
                  <Icon icon={name} width={24} height={24} />
                </motion.span>
              </ButtonBase>
            </Tooltip>
          );
        })}
      </Box>
      {more && <Box ref={sentinel} sx={{ height: 24 }} />}
    </Box>
  );
};

const Spinner = () => (
  <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", py: 4, flexGrow: 1 }}>
    <CircularProgress size={28} />
  </Box>
);

const EmptyLine = ({ text }: { text: string }) => {
  const theme = useTheme();
  return (
    <Typography variant="body2" sx={{ color: theme.m3.onSurfaceVariant, textAlign: "center", py: 4, px: 2 }}>
      {text}
    </Typography>
  );
};

const ErrorLine = ({ text, onRetry }: { text: string; onRetry: () => void }) => {
  const theme = useTheme();
  const { t } = useTranslation("dashboard");
  return (
    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, py: 3 }}>
      <Typography variant="body2" sx={{ color: theme.m3.error, textAlign: "center" }}>
        {text}
      </Typography>
      <ButtonBase
        onClick={onRetry}
        sx={{
          height: 40,
          px: 2.5,
          borderRadius: "20px",
          bgcolor: theme.m3.secondaryContainer,
          color: theme.m3.onSecondaryContainer,
          typography: "body2",
          fontWeight: 600,
        }}
      >
        {t("soraIcon.retry")}
      </ButtonBase>
    </Box>
  );
};

export default IconPicker;
