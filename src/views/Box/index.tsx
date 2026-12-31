import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import Countdowns from "@/components/Countdowns";
import { AnimateIcon, CalendarIcon, HourglassIcon, NotebookIcon, XIcon } from "@/components/icons";
import { PANEL_CONTENT_VARIANTS, SPRING_SMOOTH, TAB_INDICATOR_TRANSITION } from "@/components/motion/presets";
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
    <motion.div
      className="box cards"
      initial={{ opacity: 0, x: 24, scale: 0.98 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 18, scale: 0.98 }}
      transition={SPRING_SMOOTH}
    >
      <div className="box-topbar">
        <div className="box-tabs" role="tablist" aria-label="拓展盒子功能切换">
          <AnimateIcon asChild>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "capsule"}
              className={activeTab === "capsule" ? "is-active" : undefined}
              onClick={() => setSelectedTab("capsule")}
            >
              {activeTab === "capsule" && <motion.span layoutId="box-active-tab" className="box-tab-indicator" transition={TAB_INDICATOR_TRANSITION} />}
              <span className="tab-inner"><HourglassIcon size={15} /><span>时光胶囊</span></span>
            </button>
          </AnimateIcon>
          <AnimateIcon asChild>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "countdowns"}
              className={activeTab === "countdowns" ? "is-active" : undefined}
              onClick={() => setSelectedTab("countdowns")}
            >
              {activeTab === "countdowns" && <motion.span layoutId="box-active-tab" className="box-tab-indicator" transition={TAB_INDICATOR_TRANSITION} />}
              <span className="tab-inner">
                <CalendarIcon size={15} />
                <span>倒数日</span>
                {countdownCount > 0 && <em className="tab-badge">{countdownCount}</em>}
              </span>
            </button>
          </AnimateIcon>
          {authenticated && (
            <AnimateIcon asChild>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "notes"}
                className={activeTab === "notes" ? "is-active" : undefined}
                onClick={() => setSelectedTab("notes")}
              >
                {activeTab === "notes" && <motion.span layoutId="box-active-tab" className="box-tab-indicator" transition={TAB_INDICATOR_TRANSITION} />}
                <span className="tab-inner">
                  <NotebookIcon size={15} />
                  <span>便签待办</span>
                  {pendingTodoCount > 0 && <em className="tab-badge">{pendingTodoCount}</em>}
                </span>
              </button>
            </AnimateIcon>
          )}
        </div>
        <AnimateIcon asChild>
          <button type="button" className="close" aria-label="关闭拓展盒子" onClick={() => patch({ boxOpenState: false })}>
            <XIcon size={19} />
          </button>
        </AnimateIcon>
      </div>
      <div className="content">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            variants={PANEL_CONTENT_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            {activeTab === "capsule" && <TimeCapsule />}
            {activeTab === "countdowns" && <Countdowns />}
            {activeTab === "notes" && authenticated && <OwnerNotes />}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
