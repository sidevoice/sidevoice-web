import { forwardRef, type AnchorHTMLAttributes } from "react";
import { cn } from "../lib/cn";
import { uiText } from "../text";
import { VisuallyHidden } from "./VisuallyHidden";

export type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "target"> & {
  href: string;
  /** Somewhere outside the app (a provider's key page, a download): it opens in a new tab or window — the browser's, or, in
   *  an app, wherever the app opens such a link — never in place of the page, and the page it opens is told nothing of this
   *  one (no opener, no referrer). Said to assistive technology after its words. */
  external?: boolean;
};

/* A real link (M1 §4 Link): it goes somewhere by its address, so it can be opened in another tab, copied, and is read out as a
 * link. An action on this page is a Button, `variant="link"` where it sits inside a sentence; a link here is the Button link
 * role's look on an <a>. Nothing in it opens the address by script: the page that hosts it does, as for any link (a browser
 * opens it, an app sends it to wherever it opens links). An arrow after its words (`ExternalLinkIcon`) is its caller's to
 * add. Look: styles/components.css. */
export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link({ href, external = false, rel, className, children, ...props }, ref) {
  return (
    <a ref={ref} href={href} target={external ? "_blank" : undefined} rel={external ? cn("noopener noreferrer", rel) : rel} {...props} className={cn("ui-link", className)}>
      {children}
      {external && <VisuallyHidden> {uiText("ui.newTab")}</VisuallyHidden>}
    </a>
  );
});
