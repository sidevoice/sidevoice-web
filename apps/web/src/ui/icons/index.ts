/* `@sidevoice/ui/icons`: the icon set and the brand logos (foundations, kept off the component doors). */
export * from "./Icons";
// The icon-set decision (V2): the page's switch, and the candidates' table for the catalogue's boards.
export { ICON_LINES, ICON_LINE_ATTRIBUTE, ICON_SETS, ICON_SET_ATTRIBUTE, IconSetScope, ROOM_STROKE, applyIconSet, loadIconSet,
  type IconLine, type IconSet } from "./icon-sets";
export { CANDIDATES as ICON_SET_CANDIDATES, ICON_KEYS, type IconKey } from "./sets/map";
