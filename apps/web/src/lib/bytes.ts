/* A size in bytes as people read it, in the interface's language: megabytes, or gigabytes from 1 GB on, decimal (1 MB is
 * 10⁶ bytes, as storage and downloads are sold), one decimal under 10 ("4.6 GB", "466 MB"). The one way the app says
 * how big something is, and how much of it has arrived. Nothing is "0.3 MB": below one megabyte it is 1 MB, and nothing
 * at all is 0 MB. The language is the page's (<html lang>), the browser's own until it is set. */
export function formatBytes(bytes: number, language = globalThis.document?.documentElement.lang || undefined): string {
  const format = (value: number, unit: string) => value.toLocaleString(language, { maximumFractionDigits: value < 10 ? 1 : 0 }) + " " + unit;
  if (!(bytes > 0)) return format(0, "MB");
  return bytes >= 1e9 ? format(bytes / 1e9, "GB") : format(Math.max(1, bytes / 1e6), "MB");
}
