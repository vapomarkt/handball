import * as React from "react";
import { mergeExternalRel } from "@/lib/external-links";

export type ExternalAnchorProps = Omit<
  React.AnchorHTMLAttributes<HTMLAnchorElement>,
  "target"
>;

/**
 * Einheitliches UI-Primitive für externe Links in ThrowOff.
 * Öffnet externe Ziele garantiert in einem neuen Tab (`target="_blank"`)
 * mit sicherem `rel="noopener noreferrer"`.
 */
export const ExternalAnchor = React.forwardRef<
  HTMLAnchorElement,
  ExternalAnchorProps
>(({ rel, ...props }, ref) => (
  <a
    ref={ref}
    target="_blank"
    rel={mergeExternalRel(rel)}
    {...props}
  />
));

ExternalAnchor.displayName = "ExternalAnchor";
