import { lazy, Suspense, useEffect, useMemo } from "react";
import Func from "@/views/Func";
import Links from "@/components/Links";
import { useAuthStore } from "@/stores/auth";
import { useMainStore } from "@/stores/main";
import { useSiteContentStore } from "@/stores/siteContent";
import "@/views/Main/Right.scss";

const OwnerPanel = lazy(() => import("@/components/OwnerPanel"));

interface Props { boxOpen: boolean; ownerPanelOpen: boolean; onCloseOwnerPanel: () => void }

export default function MainRight({ boxOpen, ownerPanelOpen, onCloseOwnerPanel }: Props) {
  const mobileOpen = useMainStore((state) => state.mobileOpenState);
  const mobileFunc = useMainStore((state) => state.mobileFuncState);
  const patch = useMainStore((state) => state.patch);
  const authStatus = useAuthStore((state) => state.status);
  const checkSession = useAuthStore((state) => state.checkSession);
  const siteUrl = useSiteContentStore((state) => state.snapshot.sections.profile.siteUrl);
  useEffect(() => { if (ownerPanelOpen && authStatus === "checking") void checkSession(); }, [authStatus, checkSession, ownerPanelOpen]);
  const domain = useMemo(() => {
    const raw = (siteUrl || "ajjj.de").replace(/^(https?:\/\/)/, "").split("/")[0]!.split(":")[0]!;
    const parts = raw.split(".").filter(Boolean);
    return [parts[0] || "Home", parts.slice(1).join(".")] as const;
  }, [siteUrl]);
  return <div className={`right${mobileOpen ? "" : " is-hidden"}${boxOpen ? " is-box-hidden" : ""}`} aria-hidden={boxOpen || undefined}>
    <div className={`right-home${ownerPanelOpen ? " is-owner-panel-hidden" : ""}`} aria-hidden={ownerPanelOpen || undefined} inert={ownerPanelOpen}>
      <button type="button" className="logo text-truncate-ellipsis" onClick={() => patch({ mobileFuncState: !mobileFunc })}>
        <span className="bg">{domain[0]}</span>
        {domain[1] && <span className="sm">.{domain[1]}</span>}
      </button>
      <Func />
      <Links />
    </div>
    {ownerPanelOpen && <Suspense fallback={null}><OwnerPanel onClose={onCloseOwnerPanel} /></Suspense>}
  </div>;
}
