import { cloneElement, isValidElement, useState } from "react";
import type { FocusEvent, MouseEvent, PointerEvent, ReactElement, ReactNode } from "react";
import { AnimateIconContext, useIconActive, type AnimatedIconProps } from "@/components/icons/context";

type InteractiveElementProps = {
  onMouseEnter?: (event: MouseEvent<HTMLElement>) => void;
  onMouseLeave?: (event: MouseEvent<HTMLElement>) => void;
  onFocus?: (event: FocusEvent<HTMLElement>) => void;
  onBlur?: (event: FocusEvent<HTMLElement>) => void;
  onPointerDown?: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp?: (event: PointerEvent<HTMLElement>) => void;
};

interface AnimateIconProps {
  children: ReactNode;
  asChild?: boolean;
  animate?: boolean;
  animateOnHover?: boolean;
  animateOnTap?: boolean;
  className?: string;
}

export function AnimateIcon({
  children,
  asChild = false,
  animate,
  animateOnHover = true,
  animateOnTap = false,
  className,
}: AnimateIconProps) {
  const [hovered, setHovered] = useState(false);
  const [tapped, setTapped] = useState(false);
  const active = animate !== undefined ? animate : (hovered || tapped);

  const handlers: InteractiveElementProps = {
    ...(animateOnHover ? {
      onMouseEnter: () => setHovered(true),
      onMouseLeave: () => { setHovered(false); setTapped(false); },
      onFocus: () => setHovered(true),
      onBlur: () => { setHovered(false); setTapped(false); },
    } : {}),
    ...(animateOnTap ? {
      onPointerDown: () => setTapped(true),
      onPointerUp: () => setTapped(false),
    } : {}),
  };

  if (asChild && isValidElement<InteractiveElementProps>(children)) {
    const child = children as ReactElement<InteractiveElementProps>;
    const mergedProps: InteractiveElementProps = {
      onMouseEnter: (event) => { child.props.onMouseEnter?.(event); handlers.onMouseEnter?.(event); },
      onMouseLeave: (event) => { child.props.onMouseLeave?.(event); handlers.onMouseLeave?.(event); },
      onFocus: (event) => { child.props.onFocus?.(event); handlers.onFocus?.(event); },
      onBlur: (event) => { child.props.onBlur?.(event); handlers.onBlur?.(event); },
      onPointerDown: (event) => { child.props.onPointerDown?.(event); handlers.onPointerDown?.(event); },
      onPointerUp: (event) => { child.props.onPointerUp?.(event); handlers.onPointerUp?.(event); },
    };
    return (
      <AnimateIconContext.Provider value={{ active }}>
        {cloneElement(child, mergedProps)}
      </AnimateIconContext.Provider>
    );
  }

  return (
    <AnimateIconContext.Provider value={{ active }}>
      <span
        className={className}
        style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}
        {...handlers}
      >
        {children}
      </span>
    </AnimateIconContext.Provider>
  );
}

interface SvgFrameProps extends AnimatedIconProps {
  children: (active: boolean) => ReactNode;
}

export function SvgFrame({
  size = 20,
  strokeWidth = 1.9,
  animate,
  animateOnHover = false,
  className,
  style,
  viewBox = "0 0 24 24",
  children,
  onMouseEnter,
  onMouseLeave,
  ...rest
}: SvgFrameProps) {
  const [localHover, setLocalHover] = useState(false);
  const active = useIconActive(animateOnHover ? localHover : false, animate);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className ? `anim-icon ${className}` : "anim-icon"}
      style={{ display: "block", flexShrink: 0, overflow: "visible", ...style }}
      onMouseEnter={(event) => {
        if (animateOnHover) setLocalHover(true);
        onMouseEnter?.(event);
      }}
      onMouseLeave={(event) => {
        if (animateOnHover) setLocalHover(false);
        onMouseLeave?.(event);
      }}
      {...rest}
    >
      {children(active)}
    </svg>
  );
}
