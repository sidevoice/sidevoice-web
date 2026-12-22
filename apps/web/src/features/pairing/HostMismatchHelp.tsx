import { Link, Snippet, Text } from "@sidevoice/ui/primitives";
import { ExternalLinkIcon } from "@sidevoice/ui/icons";
import { translator } from "../../i18n/translator";
import { NGINX_HOST_DIRECTIVE, REVERSE_PROXY_DOCS_URL } from "./reverse-proxy";

/** What to do when a machine answers under another name than the address used (a reverse proxy that does not pass the original
 *  Host on): the nginx line to copy, as it is, and where the machine's own page explains the rest. It goes under the sentence that
 *  says what happened (`pairing.hostMismatch`), wherever that is said: the pairing screen's alert, and the
 *  room's notice for a machine already paired (JoinNotice). */
export function HostMismatchHelp() {
  const t = translator();
  return (
    <>
      <Text tone="default">{t("pairing.hostMismatchFix")}</Text>
      <Snippet text={NGINX_HOST_DIRECTIVE} label={t("pairing.hostMismatchCopy")} />
      <Link href={REVERSE_PROXY_DOCS_URL} external>{t("pairing.hostMismatchDocs")}<ExternalLinkIcon size={14} /></Link>
    </>
  );
}
