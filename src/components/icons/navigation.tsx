import { motion } from "motion/react";
import { SvgFrame } from "@/components/icons/core";
import type { AnimatedIconProps } from "@/components/icons/context";

const SPRING = { type: "spring" as const, stiffness: 320, damping: 20 };

export function SearchIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g
          style={{ transformOrigin: "19px 19px" }}
          animate={active ? { rotate: [0, 14, -9, 4, 0] } : { rotate: 0 }}
          transition={{ duration: 0.65, ease: "easeInOut" }}
        >
          <circle cx="11" cy="11" r="7.5" />
          <path d="m20.5 20.5-4.1-4.1" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function RefreshIcon({ spin = false, ...props }: AnimatedIconProps & { spin?: boolean }) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g
          style={{ transformOrigin: "12px 12px" }}
          animate={spin ? { rotate: 360 } : active ? { rotate: 52 } : { rotate: 0 }}
          transition={spin
            ? { duration: 0.85, ease: "linear", repeat: Infinity }
            : { type: "spring", stiffness: 200, damping: 18 }}
        >
          <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
          <path d="M21 3v5h-5" />
          <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
          <path d="M8 16H3v5" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function CopyIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.rect
            width="13"
            height="13"
            x="9"
            y="9"
            rx="2"
            ry="2"
            animate={active ? { x: -1.8, y: -1.8 } : { x: 0, y: 0 }}
            transition={{ duration: 0.26, ease: "easeInOut" }}
          />
          <motion.path
            d="M4 15c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h9c1.1 0 2 .9 2 2"
            animate={active ? { x: 1.8, y: 1.8 } : { x: 0, y: 0 }}
            transition={{ duration: 0.26, ease: "easeInOut" }}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function CheckIcon({ drawOnMount = false, ...props }: AnimatedIconProps & { drawOnMount?: boolean }) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.path
          d="M4.5 12.5 9.5 17.5 19.5 6.5"
          initial={drawOnMount ? { pathLength: 0, opacity: 0.4 } : { pathLength: 1, opacity: 1 }}
          animate={drawOnMount
            ? { pathLength: 1, opacity: 1 }
            : active
              ? { pathLength: [0.15, 1] }
              : { pathLength: 1 }}
          transition={{ duration: 0.36, ease: "easeOut" }}
        />
      )}
    </SvgFrame>
  );
}

export function XIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.line
            x1="6"
            y1="18"
            x2="18"
            y2="6"
            style={{ transformOrigin: "12px 12px" }}
            animate={active ? { rotate: 90 } : { rotate: 0 }}
            transition={{ duration: 0.34, ease: "easeInOut" }}
          />
          <motion.line
            x1="6"
            y1="6"
            x2="18"
            y2="18"
            style={{ transformOrigin: "12px 12px" }}
            animate={active ? { rotate: 90 } : { rotate: 0 }}
            transition={{ duration: 0.34, ease: "easeInOut", delay: 0.08 }}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function PlusIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g
          style={{ transformOrigin: "12px 12px" }}
          animate={active ? { rotate: 90 } : { rotate: 0 }}
          transition={SPRING}
        >
          <path d="M5 12h14" />
          <path d="M12 5v14" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function LinkIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.path
            d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"
            animate={active ? { x: 1.2, y: -1.2 } : { x: 0, y: 0 }}
            transition={SPRING}
          />
          <motion.path
            d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"
            animate={active ? { x: -1.2, y: 1.2 } : { x: 0, y: 0 }}
            transition={SPRING}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function LockIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.path
            d="M7 11V7a5 5 0 0 1 10 0v4"
            animate={active ? { y: -1.6 } : { y: 0 }}
            transition={SPRING}
          />
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
        </>
      )}
    </SvgFrame>
  );
}

export function UnlockIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.path
            d="M7 11V7a5 5 0 0 1 9.9-1"
            style={{ transformOrigin: "7px 11px" }}
            animate={active ? { rotate: -10, y: -1 } : { rotate: 0, y: 0 }}
            transition={SPRING}
          />
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
        </>
      )}
    </SvgFrame>
  );
}

export function SettingsIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g
          style={{ transformOrigin: "12px 12px" }}
          animate={active ? { rotate: 60 } : { rotate: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 18 }}
        >
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function TrashIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.g
            style={{ transformOrigin: "18px 6px" }}
            animate={active ? { rotate: 16, y: -1.4 } : { rotate: 0, y: 0 }}
            transition={SPRING}
          >
            <path d="M3 6h18" />
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
          </motion.g>
          <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
          <line x1="10" x2="10" y1="11" y2="17" />
          <line x1="14" x2="14" y1="11" y2="17" />
        </>
      )}
    </SvgFrame>
  );
}

export function PencilIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <path d="M12 20h9" />
          <motion.path
            d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"
            style={{ transformOrigin: "5px 19px" }}
            animate={active ? { rotate: [0, -10, 6, -3, 0] } : { rotate: 0 }}
            transition={{ duration: 0.55, ease: "easeInOut" }}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function DownloadIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.g
            animate={active ? { y: 2.2 } : { y: 0 }}
            transition={SPRING}
          >
            <path d="M12 15V3" />
            <path d="m7 10 5 5 5-5" />
          </motion.g>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        </>
      )}
    </SvgFrame>
  );
}

export function UploadIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.g
            animate={active ? { y: -2.2 } : { y: 0 }}
            transition={SPRING}
          >
            <path d="M12 3v12" />
            <path d="m17 8-5-5-5 5" />
          </motion.g>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        </>
      )}
    </SvgFrame>
  );
}

export function ArrowRightIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g animate={active ? { x: 2.4 } : { x: 0 }} transition={SPRING}>
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function ArrowLeftIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g animate={active ? { x: -2.4 } : { x: 0 }} transition={SPRING}>
          <path d="m12 19-7-7 7-7" />
          <path d="M19 12H5" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function ArrowUpIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g animate={active ? { y: -2.2 } : { y: 0 }} transition={SPRING}>
          <path d="m5 12 7-7 7 7" />
          <path d="M12 19V5" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function ArrowDownIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g animate={active ? { y: 2.2 } : { y: 0 }} transition={SPRING}>
          <path d="M12 5v14" />
          <path d="m19 12-7 7-7-7" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function ArrowUpToLineIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <path d="M5 4h14" />
          <motion.g animate={active ? { y: -2 } : { y: 0 }} transition={SPRING}>
            <path d="m18 14-6-6-6 6" />
            <path d="M12 8v12" />
          </motion.g>
        </>
      )}
    </SvgFrame>
  );
}

export function LogOutIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <motion.g animate={active ? { x: 2.2 } : { x: 0 }} transition={SPRING}>
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" x2="9" y1="12" y2="12" />
          </motion.g>
        </>
      )}
    </SvgFrame>
  );
}

export function MenuIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <line x1="4" x2="20" y1="6" y2="6" />
          <motion.line
            x1="4"
            x2="20"
            y1="12"
            y2="12"
            style={{ transformOrigin: "12px 12px" }}
            animate={active ? { scaleX: 0.72 } : { scaleX: 1 }}
            transition={SPRING}
          />
          <line x1="4" x2="20" y1="18" y2="18" />
        </>
      )}
    </SvgFrame>
  );
}

export function FeatherEditIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame viewBox="0 0 48 48" stroke="none" {...props}>
      {(active) => (
        <>
          <motion.path
            fill="currentColor"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M38.9 6.4c-7.7.8-14.4 3.7-19.2 8.5-5.1 5.1-7.7 11.8-8.1 20.5l-3.4 3.4a1.7 1.7 0 0 0 2.4 2.4l3.4-3.4c8.7-.4 15.4-3 20.5-8.1 4.8-4.8 7.7-11.5 8.5-19.2.3-2.6-1.5-4.4-4.1-4.1ZM17.1 33.2c.7-6.6 2.8-11.5 6.5-15.2 3.6-3.6 8.4-5.9 14.2-7-1.1 5.9-3.4 10.6-7 14.2-3.7 3.7-8.6 5.8-15.2 6.5l8.8-8.8a1.7 1.7 0 1 0-2.4-2.4l-4.9 4.9v7.8Z"
            style={{ transformOrigin: "10px 40px" }}
            animate={active ? { rotate: [0, -8, 6, -3, 0] } : { rotate: 0 }}
            transition={{ duration: 0.65, ease: "easeInOut" }}
          />
          <motion.path
            fill="currentColor"
            d="m11.1 8.2.8 2.3 2.3.8-2.3.8-.8 2.3-.8-2.3-2.3-.8 2.3-.8.8-2.3Z"
            style={{ transformOrigin: "11.1px 11.3px" }}
            animate={active ? { scale: [1, 1.35, 0.85, 1], opacity: [0.85, 1, 0.7, 1] } : { scale: 1, opacity: 0.85 }}
            transition={{ duration: 0.55, ease: "easeInOut" }}
          />
          <motion.path
            fill="currentColor"
            d="m18.3 4.1.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5.5-1.5Z"
            style={{ transformOrigin: "18.3px 6.1px" }}
            animate={active ? { scale: [1, 1.4, 0.85, 1], opacity: [0.75, 1, 0.65, 1] } : { scale: 1, opacity: 0.75 }}
            transition={{ duration: 0.55, ease: "easeInOut", delay: 0.12 }}
          />
        </>
      )}
    </SvgFrame>
  );
}
