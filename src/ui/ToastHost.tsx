import { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckIcon, InfoIcon, XIcon } from "@/components/icons";
import { POPOVER_TRANSITION } from "@/components/motion/presets";
import { toastStore } from "@/ui/toast";
import "@/ui/toast.scss";

export default function ToastHost() {
  const items = useSyncExternalStore(toastStore.subscribe, toastStore.getSnapshot, toastStore.getSnapshot);
  return (
    <div className="toast-host" role="region" aria-live="polite" aria-label="页面提示">
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <motion.div
            key={item.id}
            layout
            className={`toast-item is-${item.tone}`}
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={POPOVER_TRANSITION}
          >
            {item.tone === "success"
              ? <CheckIcon size={16} drawOnMount />
              : item.tone === "error"
                ? <XIcon size={16} animate />
                : <InfoIcon size={16} animate />}
            <span>{item.message}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
