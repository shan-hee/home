import { lazy, Suspense, useCallback, useMemo, useRef, useState } from "react";
import type { WheelEvent } from "react";
import { motion } from "motion/react";
import { AnimateIcon, LinkIcon, LockIcon } from "@/components/icons";
import { TAB_INDICATOR_TRANSITION } from "@/components/motion/presets";
import SiteLinkIcon from "@/components/SiteLinkIcon";
import { useAuthStore } from "@/stores/auth";
import { usePrivateContentStore } from "@/stores/privateContent";
import { useSiteContentStore } from "@/stores/siteContent";
import type { SiteLinkConfig } from "@/typings/siteContent";
import "@/components/Links.scss";

const LinksSortableGrid = lazy(() => import("@/components/LinksSortableGrid"));

const PAGE_SIZE = 12;
export const LINKS_TAB_ALL = "__all__";
export const LINKS_TAB_PRIVATE = "__private__";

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
                      title={item.category ? `${item.name} · ${item.category}` : item.name}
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
  const publicLinks = useSiteContentStore((state) => state.snapshot.sections.siteLinks);
  const privateLinks = usePrivateContentStore((state) => state.sections.privateLinks);
  const authenticated = useAuthStore((state) => state.status === "authenticated" || state.status === "offline-owner");
  const [selectedTab, setSelectedTab] = useState<string>(LINKS_TAB_ALL);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of publicLinks) {
      const cat = item.category?.trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        result.push(cat);
      }
    }
    return result;
  }, [publicLinks]);

  const activeTab = useMemo(() => {
    if (selectedTab === LINKS_TAB_PRIVATE) return authenticated ? LINKS_TAB_PRIVATE : LINKS_TAB_ALL;
    if (selectedTab === LINKS_TAB_ALL) return LINKS_TAB_ALL;
    return categories.includes(selectedTab) ? selectedTab : LINKS_TAB_ALL;
  }, [authenticated, categories, selectedTab]);

  const visibleStaticLinks = useMemo(() => {
    if (activeTab === LINKS_TAB_ALL) return publicLinks;
    return publicLinks.filter((item) => item.category?.trim() === activeTab);
  }, [activeTab, publicLinks]);

  const showTabs = categories.length > 0 || authenticated;

  return (
    <div className={`links${authenticated ? " is-managing" : ""}`}>
      <div className="line">
        <AnimateIcon asChild>
          <div className="line-title">
            <LinkIcon className="iconl" size={19} />
            <span className="title text-truncate-ellipsis">网站列表</span>
          </div>
        </AnimateIcon>
        {showTabs && (
          <div className="links-tabs" role="tablist" aria-label="网站分类筛选">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === LINKS_TAB_ALL}
              className={activeTab === LINKS_TAB_ALL ? "is-active" : undefined}
              onClick={() => setSelectedTab(LINKS_TAB_ALL)}
            >
              {activeTab === LINKS_TAB_ALL && (
                <motion.span layoutId="links-active-tab" className="tab-pill-indicator" transition={TAB_INDICATOR_TRANSITION} />
              )}
              <span className="tab-label">全部</span>
            </button>
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={activeTab === category}
                className={activeTab === category ? "is-active" : undefined}
                onClick={() => setSelectedTab(category)}
              >
                {activeTab === category && (
                  <motion.span layoutId="links-active-tab" className="tab-pill-indicator" transition={TAB_INDICATOR_TRANSITION} />
                )}
                <span className="tab-label">{category}</span>
              </button>
            ))}
            {authenticated && (
              <AnimateIcon asChild>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === LINKS_TAB_PRIVATE}
                  className={`private-tab${activeTab === LINKS_TAB_PRIVATE ? " is-active" : ""}`}
                  onClick={() => setSelectedTab(LINKS_TAB_PRIVATE)}
                >
                  {activeTab === LINKS_TAB_PRIVATE && (
                    <motion.span layoutId="links-active-tab" className="tab-pill-indicator" transition={TAB_INDICATOR_TRANSITION} />
                  )}
                  <span className="tab-label">
                    <LockIcon size={12} />
                    私密{privateLinks.length > 0 ? ` (${privateLinks.length})` : ""}
                  </span>
                </button>
              </AnimateIcon>
            )}
          </div>
        )}
      </div>
      {authenticated ? (
        <Suspense fallback={<StaticLinksCarousel key={activeTab} links={visibleStaticLinks} />}>
          <LinksSortableGrid
            publicLinks={publicLinks}
            privateLinks={privateLinks}
            categories={categories}
            activeTab={activeTab}
            onSwitchTab={setSelectedTab}
          />
        </Suspense>
      ) : (
        <StaticLinksCarousel key={activeTab} links={visibleStaticLinks} />
      )}
    </div>
  );
}
