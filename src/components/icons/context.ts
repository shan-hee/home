import { createContext, useContext } from "react";
import type { SVGProps } from "react";

export interface AnimateIconContextValue {
  active: boolean;
}

export const AnimateIconContext = createContext<AnimateIconContextValue | null>(null);

export const useIconActive = (localActive: boolean, controlled?: boolean): boolean => {
  const context = useContext(AnimateIconContext);
  if (controlled !== undefined) return controlled;
  return Boolean(context?.active || localActive);
};

export interface AnimatedIconProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  size?: number | string;
  strokeWidth?: number;
  animate?: boolean;
  animateOnHover?: boolean;
}
