import { motion } from "motion/react";
import { SvgFrame } from "@/components/icons/core";
import type { AnimatedIconProps } from "@/components/icons/context";

const SPRING = { type: "spring" as const, stiffness: 320, damping: 22 };

const SUN_RAYS = [
  "M12 2v2",
  "m19.07 4.93-1.41 1.41",
  "M20 12h2",
  "m17.66 17.66 1.41 1.41",
  "M12 20v2",
  "m6.34 17.66-1.41 1.41",
  "M2 12h2",
  "m4.93 4.93 1.41 1.41",
];

export function SunIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <circle cx="12" cy="12" r="4" />
          {SUN_RAYS.map((d, index) => (
            <motion.path
              key={d}
              d={d}
              animate={active ? { opacity: [0.25, 1] } : { opacity: 1 }}
              transition={{ duration: 0.28, delay: active ? index * 0.038 : 0 }}
            />
          ))}
        </>
      )}
    </SvgFrame>
  );
}

export function MoonIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.path
          d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"
          style={{ originX: 0.5, originY: 0.5 }}
          animate={active ? { rotate: [0, -12, 8, -3, 0] } : { rotate: 0 }}
          transition={{ duration: 0.65, ease: "easeInOut" }}
        />
      )}
    </SvgFrame>
  );
}

export function MonitorIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <rect width="20" height="14" x="2" y="3" rx="2" />
          <motion.path
            d="M8 21h8"
            style={{ originX: 0.5, originY: 0.5 }}
            animate={active ? { scaleX: [1, 0.78, 1] } : { scaleX: 1 }}
            transition={{ duration: 0.38 }}
          />
          <motion.path
            d="M12 17v4"
            animate={active ? { y: [0, 0.7, 0] } : { y: 0 }}
            transition={{ duration: 0.38 }}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function ClockIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <circle cx="12" cy="12" r="9.5" />
          {/* 分针：底端在 (12,12)，以 fill-box 底部中心 (0.5, 1) 绕表心精确旋转 */}
          <motion.line
            x1="12"
            y1="12"
            x2="12"
            y2="6.5"
            style={{ originX: 0.5, originY: 1 }}
            animate={active ? { rotate: 360 } : { rotate: 0 }}
            transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
          />
          {/* 时针：左端在 (12,12)，以 fill-box 左侧中心 (0, 0.5) 绕表心精确旋转 */}
          <motion.line
            x1="12"
            y1="12"
            x2="16"
            y2="12"
            style={{ originX: 0, originY: 0.5 }}
            animate={active ? { rotate: 45 } : { rotate: 0 }}
            transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function PinIcon({ pinned = false, ...props }: AnimatedIconProps & { pinned?: boolean }) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g
          style={{ originX: 0.5, originY: 0.5 }}
          animate={pinned
            ? { rotate: 0, y: active ? 1.2 : 0 }
            : { rotate: 35, y: active ? 1.2 : 0 }}
          transition={SPRING}
        >
          <path d="M12 17v5" />
          <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function ImageIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
          <motion.circle
            cx="9"
            cy="9"
            r="1.8"
            animate={active ? { y: -1, x: 0.5 } : { y: 0, x: 0 }}
            transition={SPRING}
          />
          <motion.path
            d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"
            animate={active ? { x: -1.1 } : { x: 0 }}
            transition={SPRING}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function SparklesIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.path
            d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"
            style={{ originX: 0.5, originY: 0.5 }}
            animate={active ? { rotate: [0, 8, -5, 0] } : { rotate: 0 }}
            transition={{ duration: 0.55, ease: "easeInOut" }}
          />
          <motion.path
            d="M20 3v4M22 5h-4"
            style={{ originX: 0.5, originY: 0.5 }}
            animate={active ? { opacity: [0.3, 1, 0.4, 1], rotate: [0, 45, 0] } : { opacity: 1, rotate: 0 }}
            transition={{ duration: 0.52 }}
          />
          <motion.path
            d="M4 17v2M5 18H3"
            style={{ originX: 0.5, originY: 0.5 }}
            animate={active ? { opacity: [0.3, 1, 0.4, 1] } : { opacity: 1 }}
            transition={{ duration: 0.52, delay: 0.1 }}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function SnowflakeIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g
          style={{ originX: 0.5, originY: 0.5 }}
          animate={active ? { rotate: 60 } : { rotate: 0 }}
          transition={{ type: "spring", stiffness: 180, damping: 18 }}
        >
          <line x1="2" x2="22" y1="12" y2="12" />
          <line x1="12" x2="12" y1="2" y2="22" />
          <path d="m20 16-4-4 4-4" />
          <path d="m4 8 4 4-4 4" />
          <path d="m16 4-4 4-4-4" />
          <path d="m8 20 4-4 4 4" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function FireflyIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.path
            d="M11 11.5C8.2 8.2 4.8 8.3 4.2 10.6c-.6 2.1 2.2 3.8 6.4 3.2"
            style={{ originX: 1, originY: 0.55 }}
            animate={active ? { rotate: [0, -14, 10, -8, 0] } : { rotate: 0 }}
            transition={{ duration: 0.52, ease: "easeInOut" }}
          />
          <motion.path
            d="M13 11.5c2.8-3.3 6.2-3.2 6.8-.9.6 2.1-2.2 3.8-6.4 3.2"
            style={{ originX: 0, originY: 0.55 }}
            animate={active ? { rotate: [0, 14, -10, 8, 0] } : { rotate: 0 }}
            transition={{ duration: 0.52, ease: "easeInOut" }}
          />
          <path d="M12 6.5v10" />
          <path d="m10 4.5 2 2 2-2" />
          <motion.circle
            cx="12"
            cy="18.2"
            r="2"
            style={{ originX: 0.5, originY: 0.5 }}
            animate={active ? { opacity: [0.4, 1, 0.45, 1] } : { opacity: 0.95 }}
            transition={{ duration: 0.6 }}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function LanternIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <path d="M9 3h6" />
          <motion.g
            style={{ originX: 0.5, originY: 0 }}
            animate={active ? { rotate: [0, 8, -6, 3, 0] } : { rotate: 0 }}
            transition={{ duration: 0.62, ease: "easeInOut" }}
          >
            <path d="M12 3v2" />
            <rect width="12" height="11" x="6" y="5.5" rx="5.5" />
            <path d="M12 5.5v11" />
            <path d="M9 16.5h6" />
            <path d="M12 16.5v4.5" />
          </motion.g>
        </>
      )}
    </SvgFrame>
  );
}

export function MeteorIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.path
            d="M20.5 3.5 11.5 12.5"
            animate={active ? { pathLength: [0.25, 1] } : { pathLength: 1 }}
            transition={{ duration: 0.42, ease: "easeOut" }}
          />
          <motion.path
            d="M15 3.5 10 8.5"
            animate={active ? { pathLength: [0.25, 1] } : { pathLength: 1 }}
            transition={{ duration: 0.38, delay: 0.06 }}
          />
          <motion.path
            d="M20.5 9 15.5 14"
            animate={active ? { pathLength: [0.25, 1] } : { pathLength: 1 }}
            transition={{ duration: 0.38, delay: 0.1 }}
          />
          <motion.path
            d="m7.5 11.8 1.2 3.1 3.1 1.2-3.1 1.2-1.2 3.1-1.2-3.1-3.1-1.2 3.1-1.2z"
            style={{ originX: 0.5, originY: 0.5 }}
            animate={active ? { rotate: [0, 20, 0] } : { rotate: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function PlayIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame strokeWidth={1.7} {...props}>
      {(active) => (
        <motion.path
          d="M7.5 5.4a.8.8 0 0 1 1.22-.68l10.2 6.6a.8.8 0 0 1 0 1.36l-10.2 6.6a.8.8 0 0 1-1.22-.68Z"
          fill="currentColor"
          animate={active ? { x: 1.2 } : { x: 0 }}
          transition={SPRING}
        />
      )}
    </SvgFrame>
  );
}

export function PauseIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame strokeWidth={1.6} {...props}>
      {(active) => (
        <>
          <motion.rect
            x="6.5"
            y="5"
            width="3.6"
            height="14"
            rx="1.2"
            fill="currentColor"
            style={{ originX: 0.5, originY: 0.5 }}
            animate={active ? { scaleY: [1, 0.8, 1] } : { scaleY: 1 }}
            transition={{ duration: 0.38, ease: "easeInOut" }}
          />
          <motion.rect
            x="13.9"
            y="5"
            width="3.6"
            height="14"
            rx="1.2"
            fill="currentColor"
            style={{ originX: 0.5, originY: 0.5 }}
            animate={active ? { scaleY: [1, 0.8, 1] } : { scaleY: 1 }}
            transition={{ duration: 0.38, ease: "easeInOut", delay: 0.09 }}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function SkipBackIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame strokeWidth={1.8} {...props}>
      {(active) => (
        <>
          <line x1="6" x2="6" y1="5.5" y2="18.5" />
          <motion.path
            d="M17.8 18.2a.75.75 0 0 1-1.18.61l-7.8-5.9a.75.75 0 0 1 0-1.2l7.8-5.9a.75.75 0 0 1 1.18.61Z"
            fill="currentColor"
            animate={active ? { x: -1.4 } : { x: 0 }}
            transition={SPRING}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function SkipForwardIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame strokeWidth={1.8} {...props}>
      {(active) => (
        <>
          <motion.path
            d="M6.2 5.8a.75.75 0 0 1 1.18-.61l7.8 5.9a.75.75 0 0 1 0 1.2l-7.8 5.9a.75.75 0 0 1-1.18-.61Z"
            fill="currentColor"
            animate={active ? { x: 1.4 } : { x: 0 }}
            transition={SPRING}
          />
          <line x1="18" x2="18" y1="5.5" y2="18.5" />
        </>
      )}
    </SvgFrame>
  );
}

export function VolumeIcon({ level = "high", ...props }: AnimatedIconProps & { level?: "mute" | "low" | "high" }) {
  return (
    <SvgFrame strokeWidth={1.8} {...props}>
      {(active) => (
        <>
          <path d="M11 5.5 6.2 9.2H2.5v5.6h3.7L11 18.5V5.5Z" fill="currentColor" />
          {level === "mute" ? (
            <>
              <motion.line
                x1="21.5"
                x2="16"
                y1="9.2"
                y2="14.8"
                animate={active ? { pathLength: [0.2, 1] } : { pathLength: 1 }}
                transition={{ duration: 0.26 }}
              />
              <motion.line
                x1="16"
                x2="21.5"
                y1="9.2"
                y2="14.8"
                animate={active ? { pathLength: [0.2, 1] } : { pathLength: 1 }}
                transition={{ duration: 0.26, delay: 0.08 }}
              />
            </>
          ) : (
            <>
              <motion.path
                d="M15.4 8.6a4.8 4.8 0 0 1 0 6.8"
                animate={active ? { opacity: [0.35, 1], x: [0, 0.7, 0] } : { opacity: 1, x: 0 }}
                transition={{ duration: 0.34 }}
              />
              {level === "high" && (
                <motion.path
                  d="M18.8 5.4a9.2 9.2 0 0 1 0 13.2"
                  animate={active ? { opacity: [0.25, 1], x: [0, 1.1, 0] } : { opacity: 1, x: 0 }}
                  transition={{ duration: 0.34, delay: 0.08 }}
                />
              )}
            </>
          )}
        </>
      )}
    </SvgFrame>
  );
}

export function AudioLinesIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.line x1="4" x2="4" y1="9.5" y2="14.5" style={{ originX: 0.5, originY: 0.5 }} animate={active ? { scaleY: [1, 1.45, 0.75, 1] } : { scaleY: 1 }} transition={{ duration: 0.52 }} />
          <motion.line x1="9" x2="9" y1="5.5" y2="18.5" style={{ originX: 0.5, originY: 0.5 }} animate={active ? { scaleY: [1, 0.68, 1.12, 1] } : { scaleY: 1 }} transition={{ duration: 0.52, delay: 0.07 }} />
          <motion.line x1="15" x2="15" y1="7.5" y2="16.5" style={{ originX: 0.5, originY: 0.5 }} animate={active ? { scaleY: [1, 1.3, 0.75, 1] } : { scaleY: 1 }} transition={{ duration: 0.52, delay: 0.14 }} />
          <motion.line x1="20" x2="20" y1="10" y2="14" style={{ originX: 0.5, originY: 0.5 }} animate={active ? { scaleY: [1, 1.6, 0.82, 1] } : { scaleY: 1 }} transition={{ duration: 0.52, delay: 0.2 }} />
        </>
      )}
    </SvgFrame>
  );
}

export function RepeatIcon({ single = false, ...props }: AnimatedIconProps & { single?: boolean }) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.g animate={active ? { x: 1.3 } : { x: 0 }} transition={SPRING}>
            <path d="m17 2 4 4-4 4" />
            <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
          </motion.g>
          <motion.g animate={active ? { x: -1.3 } : { x: 0 }} transition={SPRING}>
            <path d="m7 22-4-4 4-4" />
            <path d="M21 13v1a4 4 0 0 1-4 4H3" />
          </motion.g>
          {single && <path d="M11 10h1v4" />}
        </>
      )}
    </SvgFrame>
  );
}

export function ShuffleIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.g animate={active ? { x: 1.4 } : { x: 0 }} transition={SPRING}>
            <path d="m18 14 4 4-4 4" />
            <path d="m18 2 4 4-4 4" />
          </motion.g>
          <path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22" />
          <path d="M2 6h1.972a4 4 0 0 1 3.6 2.2" />
          <path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45" />
        </>
      )}
    </SvgFrame>
  );
}

export function MaximizeIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.path d="M8 3H5a2 2 0 0 0-2 2v3" animate={active ? { x: -1, y: -1 } : { x: 0, y: 0 }} transition={SPRING} />
          <motion.path d="M21 8V5a2 2 0 0 0-2-2h-3" animate={active ? { x: 1, y: -1 } : { x: 0, y: 0 }} transition={SPRING} />
          <motion.path d="M3 16v3a2 2 0 0 0 2 2h3" animate={active ? { x: -1, y: 1 } : { x: 0, y: 0 }} transition={SPRING} />
          <motion.path d="M16 21h3a2 2 0 0 0 2-2v-3" animate={active ? { x: 1, y: 1 } : { x: 0, y: 0 }} transition={SPRING} />
        </>
      )}
    </SvgFrame>
  );
}

export function MinimizeIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.path d="M8 3v3a2 2 0 0 1-2 2H3" animate={active ? { x: 1, y: 1 } : { x: 0, y: 0 }} transition={SPRING} />
          <motion.path d="M21 8h-3a2 2 0 0 1-2-2V3" animate={active ? { x: -1, y: 1 } : { x: 0, y: 0 }} transition={SPRING} />
          <motion.path d="M3 16h3a2 2 0 0 1 2 2v3" animate={active ? { x: 1, y: -1 } : { x: 0, y: 0 }} transition={SPRING} />
          <motion.path d="M16 21v-3a2 2 0 0 1 2-2h3" animate={active ? { x: -1, y: -1 } : { x: 0, y: 0 }} transition={SPRING} />
        </>
      )}
    </SvgFrame>
  );
}

export function LyricsIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          <motion.path d="M8 9h8" animate={active ? { pathLength: [0.3, 1] } : { pathLength: 1 }} transition={{ duration: 0.34 }} />
          <motion.path d="M8 13h5" animate={active ? { pathLength: [0.3, 1] } : { pathLength: 1 }} transition={{ duration: 0.34, delay: 0.08 }} />
        </>
      )}
    </SvgFrame>
  );
}

export function LocateIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <circle cx="12" cy="12" r="7" />
          <motion.circle
            cx="12"
            cy="12"
            r="2"
            style={{ originX: 0.5, originY: 0.5 }}
            animate={active ? { scale: [1, 1.3, 1] } : { scale: 1 }}
            transition={{ duration: 0.38 }}
          />
          <motion.line x1="12" x2="12" y1="2" y2="5" animate={active ? { y: 1.1 } : { y: 0 }} transition={SPRING} />
          <motion.line x1="12" x2="12" y1="19" y2="22" animate={active ? { y: -1.1 } : { y: 0 }} transition={SPRING} />
          <motion.line x1="2" x2="5" y1="12" y2="12" animate={active ? { x: 1.1 } : { x: 0 }} transition={SPRING} />
          <motion.line x1="19" x2="22" y1="12" y2="12" animate={active ? { x: -1.1 } : { x: 0 }} transition={SPRING} />
        </>
      )}
    </SvgFrame>
  );
}

export function MusicNoteIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g
          style={{ originX: 0.45, originY: 0.82 }}
          animate={active ? { rotate: [0, -8, 6, -2, 0] } : { rotate: 0 }}
          transition={{ duration: 0.52, ease: "easeInOut" }}
        >
          <path d="M9 18V5l12-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="18" cy="16" r="3" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function HourglassIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g
          style={{ originX: 0.5, originY: 0.5 }}
          animate={active ? { rotate: [0, 14, -8, 3, 0] } : { rotate: 0 }}
          transition={{ duration: 0.6, ease: "easeInOut" }}
        >
          <path d="M5 22h14" />
          <path d="M5 2h14" />
          <path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" />
          <path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function CalendarIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.path d="M8 2v4" animate={active ? { y: -1 } : { y: 0 }} transition={SPRING} />
          <motion.path d="M16 2v4" animate={active ? { y: -1 } : { y: 0 }} transition={{ ...SPRING, delay: 0.05 }} />
          <rect width="18" height="18" x="3" y="4" rx="2" />
          <path d="M3 10h18" />
          <motion.circle
            cx="12"
            cy="15"
            r="1.3"
            fill="currentColor"
            stroke="none"
            style={{ originX: 0.5, originY: 0.5 }}
            animate={active ? { scale: [1, 1.35, 1] } : { scale: 1 }}
            transition={{ duration: 0.38 }}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function NotebookIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z" />
          <path d="M15 3v4a2 2 0 0 0 2 2h4" />
          <motion.path d="M8 13h8" animate={active ? { pathLength: [0.25, 1] } : { pathLength: 1 }} transition={{ duration: 0.3 }} />
          <motion.path d="M8 17h5" animate={active ? { pathLength: [0.25, 1] } : { pathLength: 1 }} transition={{ duration: 0.3, delay: 0.08 }} />
        </>
      )}
    </SvgFrame>
  );
}

export function BellIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g
          style={{ originX: 0.5, originY: 0.08 }}
          animate={active ? { rotate: [0, 12, -10, 6, -3, 0] } : { rotate: 0 }}
          transition={{ duration: 0.62, ease: "easeInOut" }}
        >
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function LaptopIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.path
            d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9"
            animate={active ? { y: -0.9 } : { y: 0 }}
            transition={SPRING}
          />
          <path d="M2 18h20" />
        </>
      )}
    </SvgFrame>
  );
}

export function IdCardIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <rect width="20" height="14" x="2" y="5" rx="2" />
          <circle cx="8" cy="11" r="1.8" />
          <path d="M5.5 16c.6-1.4 1.6-2 2.5-2s1.9.6 2.5 2" />
          <motion.path d="M14 10h4" animate={active ? { pathLength: [0.3, 1] } : { pathLength: 1 }} transition={{ duration: 0.3 }} />
          <motion.path d="M14 14h3" animate={active ? { pathLength: [0.3, 1] } : { pathLength: 1 }} transition={{ duration: 0.3, delay: 0.08 }} />
        </>
      )}
    </SvgFrame>
  );
}

export function InfoIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 16v-4" />
          <motion.path d="M12 8h.01" animate={active ? { y: [0, -1.4, 0] } : { y: 0 }} transition={{ duration: 0.38 }} />
        </>
      )}
    </SvgFrame>
  );
}

export function QuoteIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <motion.path
            d="M10 11H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6c0 2.667-1.333 4.333-4 5"
            animate={active ? { y: [0, -1.3, 0] } : { y: 0 }}
            transition={{ duration: 0.4 }}
          />
          <motion.path
            d="M19 11h-4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6c0 2.667-1.333 4.333-4 5"
            animate={active ? { y: [0, -1.3, 0] } : { y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 }}
          />
        </>
      )}
    </SvgFrame>
  );
}

export function MapPinIcon(props: AnimatedIconProps) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <motion.g animate={active ? { y: [0, -2.2, 0] } : { y: 0 }} transition={{ duration: 0.42, ease: "easeInOut" }}>
          <path d="M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 0 1 16 0Z" />
          <circle cx="12" cy="10" r="2.5" />
        </motion.g>
      )}
    </SvgFrame>
  );
}

export function CircleCheckIcon({ checked = false, ...props }: AnimatedIconProps & { checked?: boolean }) {
  return (
    <SvgFrame {...props}>
      {(active) => (
        <>
          <circle cx="12" cy="12" r="9.5" opacity={checked ? 1 : 0.62} />
          {checked && (
            <motion.path
              d="m8.2 12.2 2.5 2.5 5.1-5.4"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.28, ease: "easeOut" }}
            />
          )}
          {!checked && active && (
            <motion.circle
              cx="12"
              cy="12"
              r="3"
              fill="currentColor"
              stroke="none"
              style={{ originX: 0.5, originY: 0.5 }}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 0.45 }}
              transition={SPRING}
            />
          )}
        </>
      )}
    </SvgFrame>
  );
}
