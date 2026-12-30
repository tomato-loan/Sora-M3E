import { useCallback, useEffect, useRef, useState } from "react";

// Press and press-and-hold for M3 Expressive surfaces. `pressed` is true while a pointer is down;
// `held` turns true once the press outlasts `holdMs` (a long press), with a short haptic tick
// where the device supports it. A long press swallows the click that would follow it.
export const usePress = (holdMs = 420) => {
  const [pressed, setPressed] = useState(false);
  const [held, setHeld] = useState(false);
  const timer = useRef<number>();
  const longFired = useRef(false);

  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = undefined;
  };
  useEffect(() => clear, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      longFired.current = false;
      setPressed(true);
      clear();
      timer.current = window.setTimeout(() => {
        longFired.current = true;
        setHeld(true);
        navigator.vibrate?.(8);
      }, holdMs);
    },
    [holdMs],
  );
  const end = useCallback(() => {
    clear();
    setPressed(false);
    setHeld(false);
  }, []);
  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if (longFired.current) {
      e.preventDefault();
      e.stopPropagation();
      longFired.current = false;
    }
  }, []);
  // Touch browsers open a context menu on a long press; the hold is ours here.
  const onContextMenu = useCallback((e: React.MouseEvent) => {
    if (longFired.current || timer.current) e.preventDefault();
  }, []);

  return {
    pressed,
    held,
    handlers: {
      onPointerDown,
      onPointerUp: end,
      onPointerLeave: end,
      onPointerCancel: end,
      onClickCapture,
      onContextMenu,
    },
  };
};
