import type { KeyboardEvent } from "react";
import Hitokoto from "@/components/Hitokoto";
import { AnimateIcon, FeatherEditIcon } from "@/components/icons";
import { useMainStore } from "@/stores/main";
import { useSiteContentStore } from "@/stores/siteContent";
import { toast } from "@/ui/toast";
import "@/components/Message.scss";

const splitDisplayTitle = (value: string, isDomain: boolean): [string, string] => {
  const normalized = value.trim();
  if (!normalized) return ["Home", ""];
  if (!isDomain) return [normalized, ""];
  const hostname = normalized.replace(/^(https?:\/\/)/, "").split("/")[0]?.split(":")[0] || "ajjj.de";
  const parts = hostname.split(".").filter(Boolean);
  return [parts[0] || "Home", parts.slice(1).join(".")];
};

interface Props { onOpenOwnerPanel: () => void }

export default function Message({ onOpenOwnerPanel }: Props) {
  const msgNameShow = useSiteContentStore((state) => state.snapshot.sections.preferences.messageNameShow);
  const innerWidth = useMainStore((state) => state.innerWidth);
  const boxOpenState = useMainStore((state) => state.boxOpenState);
  const patch = useMainStore((state) => state.patch);
  const profile = useSiteContentStore((state) => state.snapshot.sections.profile);
  const useMainName = msgNameShow && Boolean(profile.mainName.trim());
  const [titleMain, titleSuffix] = splitDisplayTitle(
    useMainName ? profile.mainName : profile.siteUrl,
    !useMainName,
  );
  const changeBox = () => {
    if ((innerWidth ?? 0) >= 721) patch({ boxOpenState: !boxOpenState });
    else toast.info("当前显示分辨率不足以打开拓展盒子啦qwq");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      changeBox();
    }
  };
  return (
    <div className="message">
      <div className="logo">
        <img className="logo-img" src={profile.mainLogo} alt="logo" width={120} height={120} />
        <div className="name">
          <span className="site-address text-truncate-ellipsis">
            <span className="bg">{titleMain}</span>
            {titleSuffix && <span className="sm">.{titleSuffix}</span>}
          </span>
          <AnimateIcon asChild>
            <button type="button" className="owner-entry" aria-label="打开所有者设置" title="编辑站点" onClick={onOpenOwnerPanel}>
              <FeatherEditIcon className="owner-entry-icon" size={34} />
            </button>
          </AnimateIcon>
        </div>
      </div>
      <div className="description" role="button" tabIndex={0} title="切换拓展盒子" onClick={changeBox} onKeyDown={onKeyDown}>
        <Hitokoto />
      </div>
    </div>
  );
}
