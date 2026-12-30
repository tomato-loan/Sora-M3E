import { useForkRef } from "@mui/material";
import { TransitionProps } from "@mui/material/transitions";
import { cloneElement, CSSProperties, forwardRef, ReactElement, useRef } from "react";
import { Transition, TransitionStatus } from "react-transition-group";
import { prefersReducedMotion, spring, SpringName } from "./motion.ts";

// Spring-driven replacements for MUI's Grow, used by Dialog (pop), Menu and Popover (grow).
// Spatial properties (scale, translate) ride M3 spatial springs and may overshoot a little;
// opacity rides effects springs, which never overshoot.

interface Variant {
  closed: string;
  enterSpatial: SpringName;
  enterEffects: SpringName;
  exitMs: number;
}

const variants: Record<"pop" | "grow" | "sheet", Variant> = {
  sheet: {
    closed: "translateY(100%)",
    enterSpatial: "defaultSpatial",
    enterEffects: "fastEffects",
    exitMs: 200,
  },
  pop: {
    closed: "translateY(16px) scale(0.92)",
    enterSpatial: "defaultSpatial",
    enterEffects: "defaultEffects",
    exitMs: 150,
  },
  grow: {
    closed: "scale(0.86, 0.7)",
    enterSpatial: "defaultSpatial",
    enterEffects: "fastEffects",
    exitMs: 120,
  },
};

type Props = TransitionProps & { children: ReactElement<any, any> };

const reflow = (node: HTMLElement | null) => node && node.scrollTop;

const make = (kind: "pop" | "grow" | "sheet") =>
  forwardRef(function SpringTransition(props: Props, ref: React.Ref<unknown>) {
    const {
      in: inProp,
      children,
      onEnter,
      onEntering,
      onEntered,
      onExit,
      onExiting,
      onExited,
      appear = true,
      style,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      timeout: _timeout,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      easing: _easing,
      addEndListener,
      ...other
    } = props as any;
    const nodeRef = useRef<HTMLElement>(null);
    const handleRef = useForkRef(nodeRef, (children as any).ref, ref);
    const v = variants[kind];
    const reduced = prefersReducedMotion();
    const sp = spring(v.enterSpatial);
    const ef = spring(v.enterEffects);
    const enterMs = reduced ? 1 : Math.max(sp.duration, ef.duration);
    const exitMs = reduced ? 1 : v.exitMs;

    const normalize = (cb?: (node: HTMLElement, appearing?: boolean) => void) => (maybeAppearing?: boolean) => {
      if (cb) {
        const node = nodeRef.current as HTMLElement;
        if (maybeAppearing === undefined) cb(node);
        else cb(node, maybeAppearing);
      }
    };

    const stateStyle = (state: TransitionStatus): CSSProperties => {
      if (state === "entering" || state === "entered") {
        return {
          opacity: 1,
          transform: "none",
          transition: reduced
            ? undefined
            : `transform ${sp.duration}ms ${sp.easing}, opacity ${ef.duration}ms ${ef.easing}`,
        };
      }
      return {
        opacity: kind === "sheet" ? 1 : 0,
        transform: reduced ? "none" : v.closed,
        transition: state === "exiting" && !reduced ? `transform ${exitMs}ms cubic-bezier(0.3, 0, 0.8, 0.15), opacity ${exitMs}ms linear` : undefined,
        visibility: state === "exited" && !inProp ? "hidden" : undefined,
      };
    };

    return (
      <Transition
        appear={appear}
        in={inProp}
        nodeRef={nodeRef}
        onEnter={normalize((node, appearing) => {
          reflow(node);
          onEnter && onEnter(node, appearing);
        })}
        onEntering={normalize(onEntering)}
        onEntered={normalize(onEntered)}
        onExit={normalize(onExit)}
        onExiting={normalize(onExiting)}
        onExited={normalize(onExited)}
        addEndListener={(next: () => void) => addEndListener && addEndListener(nodeRef.current, next)}
        timeout={{ enter: enterMs, exit: exitMs }}
        {...other}
      >
        {(state: TransitionStatus, childProps: any) =>
          cloneElement(children, {
            style: {
              ...stateStyle(state),
              ...style,
              ...children.props.style,
            },
            ref: handleRef,
            ...childProps,
          })
        }
      </Transition>
    );
  });

export const SpringPopTransition = make("pop");
export const SpringGrowTransition = make("grow");
export const SpringSheetTransition = make("sheet");
