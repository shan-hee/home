import { Link } from "@icon-park/react";
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from "react";
import type { WheelEvent } from "react";
import SiteLinkIcon from "@/components/SiteLinkIcon";
import { useAuthStore } from "@/stores/auth";
import { useSiteContentStore } from "@/stores/siteContent";
import type { SiteLinkConfig } from "@/typings/siteContent";
import "@/components/Links.scss";

const LinksSortableGrid = lazy(() => import("@/components/LinksSortableGrid"));

const PAGE_SIZE = 12;

const chunkLinks = (items: SiteLinkConfig[]) => {
  const result: SiteLinkConfig[][] = [];
  const count = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  for (let pageIndex = 0; pageIndex < count; pageIndex += 1) {
    result.push(items.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE));
  }
  return result;
};

function StaticLinksCarousel({ links }: { links: SiteLinkConfig[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const wheelLockRef = useRef(0);
  const [activePage, setActivePage] = useState(0);
  const pages = useMemo(() => chunkLinks(links), [links]);
  const clampedPage = Math.min(activePage, pages.length - 1);

  const goToPage = useCallback((nextPage: number) => {
    const track = trackRef.current;
    if (!track) return;
    const target = Math.max(0, Math.min(pages.length - 1, nextPage));
    const pageEl = track.children.item(target) as HTMLElement | null;
    if (pageEl) {
      track.scrollTo({ left: pageEl.offsetLeft, behavior: "smooth" });
      setActivePage(target);
    }
  }, [pages.length]);

  const handleScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track || pages.length <= 1) return;
    const step = track.clientWidth + 40;
    if (step <= 0) return;
    const next = Math.max(0, Math.min(pages.length - 1, Math.round(track.scrollLeft / step)));
    setActivePage(next);
  }, [pages.length]);

  const handleWheel = useCallback((event: WheelEvent<HTMLDivElement>) => {
    if (pages.length <= 1) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (Math.abs(delta) < 10) return;
    const now = Date.now();
    if (now - wheelLockRef.current < 260) return;
    const direction = delta > 0 ? 1 : -1;
    const next = clampedPage + direction;
    if (next < 0 || next >= pages.length) return;
    wheelLockRef.current = now;
    goToPage(next);
  }, [clampedPage, goToPage, pages.length]);

  return (
    <div className="links-carousel" onWheel={handleWheel}>
      <div ref={trackRef} className="links-track" onScroll={handleScroll}>
        {pages.map((page, pageIndex) => (
          <div key={`site-page-${pageIndex}`} className="links-page">
            <div className="link-all">
              {page.map((item, itemIndex) => (
                <div key={`${pageIndex}-${itemIndex}-${item.link}`} className="link-column">
                  <div className="item">
                    <a
                      className="site-icon cards"
                      href={item.link}
                      aria-label={item.name}
                      style={{ color: item.iconColor }}
                      title={item.name}
                    >
                      <SiteLinkIcon link={item} />
                    </a>
                    <span className="name text-truncate-ellipsis">{item.name}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {pages.length > 1 && (
        <div className="links-pagination" role="tablist" aria-label="网站列表分页">
          {pages.map((_, pageIndex) => (
            <button
              key={`dot-${pageIndex}`}
              type="button"
              role="tab"
              aria-selected={clampedPage === pageIndex}
              aria-label={`第 ${pageIndex + 1} 页`}
              className={clampedPage === pageIndex ? "is-active" : undefined}
              onClick={() => goToPage(pageIndex)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function Links() {
  const links = useSiteContentStore((state) => state.snapshot.sections.siteLinks);
  const authenticated = useAuthStore((state) => state.status === "authenticated" || state.status === "offline-owner");

  return (
    <div className={`links${authenticated ? " is-managing" : ""}`}>
      <div className="line"><Link className="iconl" size={20} /><span className="title text-truncate-ellipsis">网站列表</span></div>
      {authenticated
        ? <Suspense fallback={<StaticLinksCarousel links={links} />}><LinksSortableGrid links={links} /></Suspense>
        : <StaticLinksCarousel links={links} />}
    </div>
  );
}
