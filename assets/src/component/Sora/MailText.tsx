// 空盒 Sora: plain-text mail body. Keeps line breaks and turns URLs into links.
// Everything is rendered as React text nodes, so no HTML from the mail is ever injected.
import { Link, Typography, TypographyProps } from "@mui/material";
import { Fragment, useMemo } from "react";

const urlPattern = /(https?:\/\/[^\s<>"'，。；：！？、）】》]+)/g;
const trailing = /[.,;:!?)\]}]+$/;

export const MailText = ({ text, sx, ...rest }: { text: string } & TypographyProps) => {
  const parts = useMemo(() => {
    const out: { text: string; url?: string }[] = [];
    let last = 0;
    for (const m of text.matchAll(urlPattern)) {
      const idx = m.index ?? 0;
      let url = m[0];
      const tail = url.match(trailing)?.[0] ?? "";
      if (tail) {
        url = url.slice(0, url.length - tail.length);
      }
      if (idx > last) {
        out.push({ text: text.slice(last, idx) });
      }
      out.push({ text: url, url });
      last = idx + url.length;
    }
    if (last < text.length) {
      out.push({ text: text.slice(last) });
    }
    return out;
  }, [text]);

  return (
    <Typography
      variant={"body2"}
      component={"div"}
      sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word", overflowWrap: "anywhere", ...(sx as object) }}
      {...rest}
    >
      {parts.map((p, i) =>
        p.url ? (
          <Link key={i} href={p.url} target={"_blank"} rel={"noopener noreferrer"} underline={"hover"}>
            {p.text}
          </Link>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </Typography>
  );
};

export default MailText;
