/* What the pairing screen shows next to a machine that answered under another name than the address used (`host-mismatch`:
 * a reverse proxy in front of it that does not pass on the original Host). They are not words: the catalogues never hold
 * them, so no translation can change a line of configuration or the address of the page that explains it. */

/** The line nginx needs in the location that proxies to the machine; Caddy, Traefik and Nginx Proxy Manager already do it. */
export const NGINX_HOST_DIRECTIVE = "proxy_set_header Host $host;";

/** The machine's own explanation of running behind a reverse proxy (sidevoice-core's README). */
export const REVERSE_PROXY_DOCS_URL = "https://github.com/sidevoice/sidevoice-core#behind-a-reverse-proxy";
