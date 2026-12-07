export interface CrosshairState {
  active: boolean;
  x: number;
  y: number;
}

export interface TouchControllerCallbacks {
  getBarSpacing: () => number;
  setBarSpacing: (next: number) => void;
  getPanOffset: () => number;
  setPanOffset: (next: number) => void;
  getCrosshair: () => CrosshairState;
  onCrosshairChange: (next: CrosshairState) => void;
  onResetFollow: () => void;
  onHoverPoint?: (x: number, y: number) => boolean;
  /** Returns true if a chart hotspot (e.g. event badge/FVG/trendline) handled the tap. */
  onTapPoint?: (x: number, y: number, isTouch: boolean) => boolean;
}

const MIN_BAR_SPACING = 5;
const MAX_BAR_SPACING = 28;

export function attachChartGestureController(
  canvas: HTMLCanvasElement,
  cb: TouchControllerCallbacks,
): () => void {
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragMoved = false;
  let dragStartPan = 0;

  let isPinching = false;
  let pinchStartDist = 0;
  let pinchStartSpacing = 11;
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchMoved = false;
  let touchScrubbingCrosshair = false;
  let longPressTimer = 0;
  let lastTouchTs = 0;

  const clampSpacing = (v: number) => Math.max(MIN_BAR_SPACING, Math.min(MAX_BAR_SPACING, v));
  const clearLongPress = () => {
    if (longPressTimer) {
      window.clearTimeout(longPressTimer);
      longPressTimer = 0;
    }
  };

  const toLocal = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top, w: rect.width, h: rect.height };
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey) {
      const deltaBars = e.deltaX / Math.max(4, cb.getBarSpacing());
      cb.setPanOffset(Math.max(0, cb.getPanOffset() - deltaBars));
      return;
    }
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    cb.setBarSpacing(clampSpacing(cb.getBarSpacing() * factor));
  };

  const onMouseDown = (e: MouseEvent) => {
    if (Date.now() - lastTouchTs < 600) return; // Ignore synthetic mouse events from touch
    if (e.button !== 0 || e.target !== canvas) return;
    isDragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragStartPan = cb.getPanOffset();
  };

  const onCanvasMouseMove = (e: MouseEvent) => {
    if (Date.now() - lastTouchTs < 600) return;
    if (isDragging || e.target !== canvas) return;
    const { x, y, w, h } = toLocal(e.clientX, e.clientY);
    if (x >= 0 && y >= 0 && x <= w && y <= h) {
      cb.onCrosshairChange({ active: true, x, y });
      const over = cb.onHoverPoint ? cb.onHoverPoint(x, y) : false;
      canvas.style.cursor = over ? 'pointer' : 'crosshair';
    }
  };

  const onWindowMouseMove = (e: MouseEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (Math.hypot(dx, dy) >= 5) {
      dragMoved = true;
      canvas.style.cursor = 'grabbing';
    }
    if (dragMoved) {
      const deltaBars = dx / Math.max(4, cb.getBarSpacing());
      cb.setPanOffset(Math.max(0, dragStartPan + deltaBars));
      if (cb.getCrosshair().active) {
        cb.onCrosshairChange({ active: false, x: 0, y: 0 });
      }
    }
  };

  const onMouseUp = (e: MouseEvent) => {
    if (!isDragging) return;
    const wasClick = !dragMoved;
    isDragging = false;
    const { x, y, w, h } = toLocal(e.clientX, e.clientY);
    if (wasClick && e.target === canvas && x >= 0 && y >= 0 && x <= w && y <= h) {
      cb.onTapPoint?.(x, y, false);
    } else if (dragMoved && cb.getPanOffset() < 0.35) {
      cb.setPanOffset(0);
    }
    const over = cb.onHoverPoint ? cb.onHoverPoint(x, y) : false;
    canvas.style.cursor = over ? 'pointer' : 'crosshair';
  };

  const onMouseLeave = () => {
    if (Date.now() - lastTouchTs < 600) return;
    if (!isDragging) {
      canvas.style.cursor = 'crosshair';
      cb.onCrosshairChange({ active: false, x: 0, y: 0 });
    }
  };

  const onDblClick = (e: MouseEvent) => {
    if (e.target !== canvas) return;
    cb.onResetFollow();
  };

  const touchDist = (t1: Touch, t2: Touch) => Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

  const onTouchStart = (e: TouchEvent) => {
    if (e.target !== canvas) return;
    lastTouchTs = Date.now();

    if (e.touches.length === 2) {
      e.preventDefault();
      clearLongPress();
      isDragging = false;
      touchScrubbingCrosshair = false;
      isPinching = true;
      touchMoved = true;
      pinchStartDist = Math.max(10, touchDist(e.touches[0], e.touches[1]));
      pinchStartSpacing = cb.getBarSpacing();
      cb.onCrosshairChange({ active: false, x: 0, y: 0 });
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      const now = Date.now();
      const distFromLastTap = Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY);
      if (now - lastTapTime < 280 && distFromLastTap < 28) {
        clearLongPress();
        cb.onResetFollow();
        cb.onCrosshairChange({ active: false, x: 0, y: 0 });
        lastTapTime = 0;
        isDragging = false;
        touchScrubbingCrosshair = false;
        touchMoved = true;
        return;
      }
      lastTapTime = now;
      lastTapX = t.clientX;
      lastTapY = t.clientY;

      isPinching = false;
      isDragging = true;
      touchMoved = false;
      touchScrubbingCrosshair = false;
      touchStartX = t.clientX;
      touchStartY = t.clientY;
      dragStartX = touchStartX;
      dragStartPan = cb.getPanOffset();

      // Long-press (~220ms) enters silky 120fps touch crosshair scrub mode!
      clearLongPress();
      longPressTimer = window.setTimeout(() => {
        if (!touchMoved && isDragging && !isPinching) {
          touchScrubbingCrosshair = true;
          const pt = toLocal(touchStartX, touchStartY);
          cb.onCrosshairChange({ active: true, x: pt.x, y: pt.y });
        }
      }, 220);
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    lastTouchTs = Date.now();
    if (isPinching && e.touches.length === 2) {
      e.preventDefault();
      const curDist = touchDist(e.touches[0], e.touches[1]);
      cb.setBarSpacing(clampSpacing(pinchStartSpacing * (curDist / Math.max(10, pinchStartDist))));
      return;
    }

    if (isDragging && e.touches.length === 1) {
      const t = e.touches[0];
      if (touchScrubbingCrosshair) {
        e.preventDefault();
        touchMoved = true;
        const pt = toLocal(t.clientX, t.clientY);
        cb.onCrosshairChange({ active: true, x: pt.x, y: pt.y });
        return;
      }

      const dx = t.clientX - dragStartX;
      const dy = t.clientY - touchStartY;
      if (Math.hypot(dx, dy) >= 8) {
        touchMoved = true;
        clearLongPress();
      }
      if (touchMoved) {
        e.preventDefault();
        if (cb.getCrosshair().active) {
          cb.onCrosshairChange({ active: false, x: 0, y: 0 });
        }
        const deltaBars = dx / Math.max(4, cb.getBarSpacing());
        cb.setPanOffset(Math.max(0, dragStartPan + deltaBars));
      }
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    lastTouchTs = Date.now();
    clearLongPress();

    if (isPinching && e.touches.length < 2) {
      isPinching = false;
      return;
    }

    if (isDragging && e.touches.length === 0) {
      isDragging = false;
      if (touchScrubbingCrosshair) {
        touchScrubbingCrosshair = false;
        return;
      }

      if (!touchMoved) {
        const pt = toLocal(touchStartX, touchStartY);
        if (pt.x >= 0 && pt.y >= 0 && pt.x <= pt.w && pt.y <= pt.h) {
          const hitHotspot = cb.onTapPoint ? cb.onTapPoint(pt.x, pt.y, true) : false;
          if (hitHotspot) {
            cb.onCrosshairChange({ active: false, x: 0, y: 0 });
          } else {
            // Instant tap-to-place crosshair (tap near existing crosshair again to dismiss!)
            const cur = cb.getCrosshair();
            if (cur.active && Math.hypot(cur.x - pt.x, cur.y - pt.y) < 18) {
              cb.onCrosshairChange({ active: false, x: 0, y: 0 });
            } else {
              cb.onCrosshairChange({ active: true, x: pt.x, y: pt.y });
            }
          }
        }
      } else if (cb.getPanOffset() < 0.35) {
        cb.setPanOffset(0);
      }
    }
  };

  const onTouchCancel = () => {
    clearLongPress();
    isDragging = false;
    isPinching = false;
    touchScrubbingCrosshair = false;
  };

  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mousemove', onCanvasMouseMove);
  window.addEventListener('mousemove', onWindowMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('mouseleave', onMouseLeave);
  canvas.addEventListener('dblclick', onDblClick);
  canvas.addEventListener('touchstart', onTouchStart, { passive: false });
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });
  canvas.addEventListener('touchend', onTouchEnd);
  canvas.addEventListener('touchcancel', onTouchCancel);

  return () => {
    clearLongPress();
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('mousedown', onMouseDown);
    canvas.removeEventListener('mousemove', onCanvasMouseMove);
    window.removeEventListener('mousemove', onWindowMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
    canvas.removeEventListener('mouseleave', onMouseLeave);
    canvas.removeEventListener('dblclick', onDblClick);
    canvas.removeEventListener('touchstart', onTouchStart);
    canvas.removeEventListener('touchmove', onTouchMove);
    canvas.removeEventListener('touchend', onTouchEnd);
    canvas.removeEventListener('touchcancel', onTouchCancel);
  };
}
