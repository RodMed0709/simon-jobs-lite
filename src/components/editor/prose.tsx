import { Fragment } from "react";

/** The model sometimes answers with bold and lists. Anything else stays as text. */
export function Prose({ text }: { text: string }) {
  return text
    .split(/\n+/)
    .filter((line) => line.trim())
    .map((line, i) => (
      <p key={i}>
        {line
          .replace(/^\s*[-*]\s+/, "• ")
          .replace(/^#+\s+/, "")
          .split(/\*\*(.+?)\*\*/)
          .map((piece, j) => (j % 2 ? <strong key={j}>{piece}</strong> : <Fragment key={j}>{piece}</Fragment>))}
      </p>
    ));
}
