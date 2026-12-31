import { Calendar, CloseOne, HourglassFull, Notes } from "@icon-park/react";
import { useState } from "react";
import Countdowns from "@/components/Countdowns";
import OwnerNotes from "@/components/OwnerNotes";
import TimeCapsule from "@/components/TimeCapsule";
import { useAuthStore } from "@/stores/auth";
import { useMainStore } from "@/stores/main";
import { usePrivateContentStore } from "@/stores/privateContent";
import { useSiteContentStore } from "@/stores/siteContent";
import "@/views/Box/index.scss";

type BoxTab = "capsule" | "countdowns" | "notes";

export default function Box() {
  const patch = useMainStore((state) => state.patch);
  const authenticated = useAuthStore((state) => state.status === "authenticated" || state.status === "offline-owner");
  const countdownCount = useSiteContentStore((state) => state.snapshot.sections.countdowns.length);
  const pendingTodoCount = usePrivateContentStore((state) => state.sections.ownerNotes.todos.filter((item) => !item.done).length);
  const [selectedTab, setSelectedTab] = useState<BoxTab>("capsule");
  const activeTab: BoxTab = selectedTab === "notes" && !authenticated ? "capsule" : selectedTab;

  return (
    <div className="box cards">
      <div className="box-topbar">
        <div className="box-tabs" role="tablist" aria-label="拓展盒子功能切换">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "capsule"}
            className={activeTab === "capsule" ? "is-active" : undefined}
            onClick={() => setSelectedTab("capsule")}
          >
            <HourglassFull theme="outline" size={15} />
            <span>时光胶囊</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "countdowns"}
            className={activeTab === "countdowns" ? "is-active" : undefined}
            onClick={() => setSelectedTab("countdowns")}
          >
            <Calendar theme="outline" size={15} />
            <span>倒数日</span>
            {countdownCount > 0 && <em className="tab-badge">{countdownCount}</em>}
          </button>
          {authenticated && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "notes"}
              className={activeTab === "notes" ? "is-active" : undefined}
              onClick={() => setSelectedTab("notes")}
            >
              <Notes theme="outline" size={15} />
              <span>便签待办</span>
              {pendingTodoCount > 0 && <em className="tab-badge">{pendingTodoCount}</em>}
            </button>
          )}
        </div>
        <button type="button" className="close" aria-label="关闭拓展盒子" onClick={() => patch({ boxOpenState: false })}>
          <CloseOne theme="filled" size="26" fill="var(--close-icon-color)" aria-hidden="true" />
        </button>
      </div>
      <div className="content">
        {activeTab === "capsule" && <TimeCapsule />}
        {activeTab === "countdowns" && <Countdowns />}
        {activeTab === "notes" && authenticated && <OwnerNotes />}
      </div>
    </div>
  );
}
