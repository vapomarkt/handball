"use client";

import { useEffect } from "react";
import { ensureExternalLinkAttributes } from "@/lib/external-links";

/**
 * Globaler Laufzeit-Guard im RootLayout:
 * Stellt sicher, dass jeder externe HTTP(S)-Link in der App vor der Navigation
 * `target="_blank"` und `rel="noopener noreferrer"` erhält – auch bei künftigen
 * oder dynamisch gerenderten Anker-Elementen.
 */
export function ExternalLinkGuard() {
  useEffect(() => {
    const handlePointerOrClick = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      ensureExternalLinkAttributes(anchor, window.location.origin);
    };

    document.addEventListener("click", handlePointerOrClick, true);
    document.addEventListener("auxclick", handlePointerOrClick, true);
    return () => {
      document.removeEventListener("click", handlePointerOrClick, true);
      document.removeEventListener("auxclick", handlePointerOrClick, true);
    };
  }, []);

  return null;
}
