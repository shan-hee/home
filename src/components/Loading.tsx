import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMainStore } from "@/stores/main";
import { useSiteContentStore } from "@/stores/siteContent";
import "@/components/Loading.scss";

export default function Loading() {
  const loaded = useMainStore((state) => state.imgLoadStatus);
  const siteName = useSiteContentStore((state) => state.snapshot.sections.profile.siteName);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!loaded) return;
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 950;
    const timer = window.setTimeout(() => setDismissed(true), delay);
    return () => window.clearTimeout(timer);
  }, [loaded]);

  if (dismissed || typeof document === "undefined") return null;

  return createPortal(
    <div id="loader-wrapper" className={loaded ? "loaded" : undefined} aria-hidden={loaded || undefined}>
      <div className="loader">
        <div className="loader-circle" />
        <div className="loader-text">
          <span className="name">{siteName}</span>
          <span className="tip">Loading...</span>
        </div>
      </div>
      <div className="loader-section section-left" />
      <div className="loader-section section-right" />
    </div>,
    document.body,
  );
}
