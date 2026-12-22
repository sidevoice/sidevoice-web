import { useRef } from "react";
import { scrollFade } from "../lib/scroll-fade";
import { CopyButton, type CopyProps } from "./CopyButton";

/* A command for a terminal or a config file's lines, to copy as it is: monospace; it wraps, and scrolls once it is tall.
 * Its copy button (CopyButton) sits at its top right, as tall as one line, so a command of one line is centred on it and
 * one of several lines starts beside it. A tap or a click on a one-line snippet's text selects all of it, too; in a
 * snippet of several lines the person may select any part of it (a line, a value), as in any text.
 *
 * Its text ends in a fade where more of it is out of sight. The button is faint until the pointer is over the snippet or the keyboard is in it, then solid. */
export function Snippet(props: CopyProps) {
  const text = useRef<HTMLElement>(null);
  return (
    <div className="ui-copy ui-snippet">
      <pre className="ui-snippet-text" ref={scrollFade} data-lines={props.text.includes("\n") ? "many" : undefined}><code ref={text}>{props.text}</code></pre>
      <CopyButton {...props} target={text} />
    </div>
  );
}
