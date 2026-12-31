import { createRoot } from "react-dom/client";
import BootstrapRoot from "@/BootstrapRoot";
import { useAuthStore } from "@/stores/auth";
import { useShareTargetStore } from "@/stores/shareTarget";
import { useSiteContentStore } from "@/stores/siteContent";
import { setupPwaUpdate } from "@/utils/pwaUpdate";
import "@/style/style.scss";

useShareTargetStore.getState().captureFromLocation();
const siteContent = useSiteContentStore.getState();
void useAuthStore.getState().initialize();
const root = document.getElementById("app");
if (!root) throw new Error("缺少应用挂载节点 #app");
root.style.display = "block";

createRoot(root).render(<BootstrapRoot />);
void siteContent.initialize();

setupPwaUpdate();
