import { createPortal } from "react-dom";
import ProgressBar from "@/components/ProgressBar";
import { useMainStore } from "@/stores/main";
import { useSiteContentStore } from "@/stores/siteContent";
import "@/components/Footer.scss";

const mpsNumber = (value: string) => value.match(/\d+/)?.[0] || "";

export default function Footer({ className = "", hidden = false }: { className?: string; hidden?: boolean }) {
  const blur = useSiteContentStore((state) => state.snapshot.sections.preferences.footerBlur);
  const footerPlayer = useMainStore((state) => state.footerPlayerShow);
  const musicReady = useMainStore((state) => state.musicIsOk);
  const lyric = useMainStore((state) => state.playerLyric);
  const title = useMainStore((state) => state.playerTitle);
  const artist = useMainStore((state) => state.playerArtist);
  const queueOpen = useMainStore((state) => state.musicBoxOpenState);
  const playerFullscreen = useMainStore((state) => state.playerFullscreen);
  const profile = useSiteContentStore((state) => state.snapshot.sections.profile);
  const showPlayer = footerPlayer && musicReady;
  const raiseAboveQueue = queueOpen && !playerFullscreen;
  const author = profile.author.trim() || "shanhee";
  const icp = profile.icp.trim();
  const mps = profile.mps.trim();
  const mpsCode = mpsNumber(mps);

  return createPortal(
    <footer
      id="footer"
      className={`${blur ? "blur " : ""}${raiseAboveQueue ? "is-queue-open " : ""}${hidden ? "is-hidden " : ""}${className}`.trim()}
      aria-hidden={hidden || undefined}
      inert={hidden}
    >
      {!showPlayer ? (
        <div className="power">
          <span>&copy;&nbsp;{new Date().getFullYear()}&nbsp;&amp;&nbsp;by&nbsp;<a href={profile.repositoryUrl} target="_blank" rel="noopener noreferrer">{author}</a></span>
          {icp && <span>&nbsp;&amp;&nbsp;<a href="https://beian.miit.gov.cn" target="_blank" rel="noopener noreferrer">{icp}</a></span>}
          {mps && (
            <span>
              &nbsp;&amp;&nbsp;
              {mpsCode
                ? <a href={`https://beian.mps.gov.cn/#/query/webSearch?code=${encodeURIComponent(mpsCode)}`} target="_blank" rel="noopener noreferrer">{mps}</a>
                : mps}
            </span>
          )}
        </div>
      ) : (
        <div className="footer-player"><ProgressBar /><div className="lyric-line" aria-live="polite"><span className="lyric-text text-truncate-ellipsis">{lyric || `${title || "未知歌曲"} · ${artist || "未知歌手"}`}</span></div></div>
      )}
    </footer>,
    document.body,
  );
}
