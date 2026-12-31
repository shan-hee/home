import App from "@/App";
import Loading from "@/components/Loading";
import { useSiteContentStore } from "@/stores/siteContent";
import ToastHost from "@/ui/ToastHost";

export default function BootstrapRoot() {
  const ready = useSiteContentStore((state) => state.ready);
  return <><Loading />{ready && <App />}<ToastHost /></>;
}
