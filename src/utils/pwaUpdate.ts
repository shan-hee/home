import { registerSW } from "virtual:pwa-register";
import { useMainStore } from "@/stores/main";
import { confirmAction, toast } from "@/ui/toast";

export const setupPwaUpdate = () => {
  let refreshWhenPaused = false;

  if ("storage" in navigator && "persist" in navigator.storage) {
    void navigator.storage.persist().catch(() => false);
  }

  const updateSW = registerSW({
    onNeedRefresh: async () => {
      const state = useMainStore.getState();
      const activePlayback = state.playerStatus === "playing" || state.playerPlayIntent;
      const accepted = await confirmAction(
        activePlayback ? "新版本已准备好。确认后将在音乐暂停时刷新。" : "新版本已准备好，是否立即刷新？",
      );
      if (!accepted) return;
      if (activePlayback) {
        refreshWhenPaused = true;
        toast.info("新版本将在音乐暂停后应用");
        return;
      }
      await updateSW(true);
    },
    onOfflineReady: () => toast.success("离线资源已准备完成"),
    onRegisterError: (error) => console.error("Service Worker 注册失败：", error),
  });

  return useMainStore.subscribe(
    (state) => state.playerStatus,
    (status) => {
      if (!refreshWhenPaused) return;
      const state = useMainStore.getState();
      if (status === "playing" || status === "loading" || state.playerPlayIntent) return;
      refreshWhenPaused = false;
      void updateSW(true);
    },
  );
};
