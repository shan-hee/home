import { CloseOne } from "@icon-park/react";
import { useMainStore } from "@/stores/main";
import TimeCapsule from "@/components/TimeCapsule";
import "@/views/Box/index.scss";

export default function Box() {
  const patch = useMainStore((state) => state.patch);
  return (
    <div className="box cards">
      <button type="button" className="close" aria-label="关闭拓展盒子" onClick={() => patch({ boxOpenState: false })}>
        <CloseOne theme="filled" size="28" fill="var(--close-icon-color)" aria-hidden="true" />
      </button>
      <div className="content"><TimeCapsule /></div>
    </div>
  );
}
