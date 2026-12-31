import { lazy, Suspense } from "react";
import DynamicIcon from "@/components/DynamicIcon";
import { useAuthStore } from "@/stores/auth";
import { useSiteContentStore } from "@/stores/siteContent";
import type { SocialLinkConfig } from "@/typings/siteContent";
import "@/components/SocialLinks.scss";

const SocialLinksSortable = lazy(() => import("@/components/SocialLinksSortable"));

function StaticSocialLinks({ links }: { links: SocialLinkConfig[] }) {
  return (
    <div className="link">
      {links.map((item, index) => (
        <div key={`${index}-${item.url}`} className="social-item">
          <a href={item.url} aria-label={item.name} title={item.name}>
            <DynamicIcon className="icon" code={item.icon} size={24} />
          </a>
        </div>
      ))}
    </div>
  );
}

export default function SocialLinks() {
  const links = useSiteContentStore((state) => state.snapshot.sections.socialLinks);
  const authenticated = useAuthStore((state) => state.status === "authenticated" || state.status === "offline-owner");

  return (
    <div className={`social${authenticated ? " is-managing" : ""}`}>
      {authenticated
        ? <Suspense fallback={<StaticSocialLinks links={links} />}><SocialLinksSortable links={links} /></Suspense>
        : <StaticSocialLinks links={links} />}
    </div>
  );
}
