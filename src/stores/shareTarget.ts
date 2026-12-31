import { create } from "zustand";

export interface SharedSitePayload {
  name: string;
  link: string;
}

const extractSharedSite = (): SharedSitePayload | null => {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  const rawTitle = (url.searchParams.get("share_title") || "").trim();
  const rawText = (url.searchParams.get("share_text") || "").trim();
  const rawUrl = (url.searchParams.get("share_url") || "").trim();
  if (!rawTitle && !rawText && !rawUrl) return null;

  url.searchParams.delete("share_title");
  url.searchParams.delete("share_text");
  url.searchParams.delete("share_url");
  const cleanSearch = url.searchParams.toString();
  const cleanUrl = `${url.pathname}${cleanSearch ? `?${cleanSearch}` : ""}${url.hash}`;
  window.history.replaceState(window.history.state, "", cleanUrl);

  const matchFromText = rawText.match(/https?:\/\/[^\s]+/i)?.[0] || "";
  const candidate = rawUrl || matchFromText;
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    const strippedText = rawText.replace(matchFromText, "").trim();
    const name = (rawTitle || strippedText || parsed.hostname.replace(/^www\./i, "")).slice(0, 80);
    return { name, link: parsed.toString() };
  } catch {
    return null;
  }
};

interface ShareTargetStore {
  pending: SharedSitePayload | null;
  captureFromLocation: () => SharedSitePayload | null;
  clear: () => void;
}

export const useShareTargetStore = create<ShareTargetStore>((set) => ({
  pending: null,
  captureFromLocation: () => {
    const extracted = extractSharedSite();
    if (extracted) set({ pending: extracted });
    return extracted;
  },
  clear: () => set({ pending: null }),
}));
