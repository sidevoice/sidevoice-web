/** A shortcut as key caps, one per key: `⇧⌘M` and `Ctrl+Shift+M` alike become separate caps; words (Space, Press keys)
 *  stay one. A screen reader hears the combination as written (aria-label). `how` is what the key does when it is a single
 *  key (hold, tap, double press), written small after the caps. */
export function Keys({ combo, state, how }: { combo: string; state?: string; how?: string }) {
  return <kbd className="shortcut-keys" data-state={state} aria-label={how ? `${combo} (${how})` : combo}>
    {capsOf(combo).map((key, index) => <kbd key={index} className="shortcut-key" aria-hidden>{key}</kbd>)}
    {how && <span className="shortcut-how" aria-hidden>{how}</span>}
  </kbd>;
}

/** The caps a combination is drawn as. */
export function capsOf(combo: string): string[] {
  return combo.includes("+") && combo !== "+" ? combo.split("+").filter(Boolean)
    : /^[⌘⌥⇧⌃]+./u.test(combo) ? [...combo.match(/^[⌘⌥⇧⌃]+/u)![0]].concat(combo.replace(/^[⌘⌥⇧⌃]+/u, "")) : [combo];
}
