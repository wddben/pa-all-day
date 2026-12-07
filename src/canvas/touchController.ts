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
  onCrosshairChange: (next: CrosshairState) => void;
  onResetFollow: () => void;
  onHoverPoint?: (x: number, y: number) => boolean;
  onTapPoint?: (x: number, y: number, isTouch: boolean) => void;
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
  let touchStartX = 0;
  let touchStartY = 0;
  let touchMoved = false;
  let singleTapTimer = 0;

  const clampSpacing = (v: number) => Math.max(MIN_BAR_SPACING, Math.min(MAX_BAR_SPACING, v));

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
    if (e.button !== 0) return;
    isDragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragStartPan = cb.getPanOffset();
  };

  const onMouseMove = (e: MouseEvent) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (isDragging) {
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (Math.hypot(dx, dy) >= 5) {
        dragMoved = true;
        canvas.style.cursor = 'grabbing';
      }
      if (dragMoved) {
        const deltaBars = dx / Math.max(4, cb.getBarSpacing());
        cb.setPanOffset(Math.max(0, dragStartPan + deltaBars));
        cb.onCrosshairChange({ active: false, x: 0, y: 0 });
      }
    } else if (x >= 0 && y >= 0 && x <= rect.width && y <= rect.height) {
      cb.onCrosshairChange({ active: true, x, y });
      const over = cb.onHoverPoint ? cb.onHoverPoint(x, y) : false;
      canvas.style.cursor = over ? 'pointer' : 'crosshair';
    }
  };

  const onMouseUp = (e: MouseEvent) => {
    if (!isDragging) return;
    const wasClick = !dragMoved;
    isDragging = false;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (wasClick && x >= 0 && y >= 0 && x <= rect.width && y <= rect.height) {
      cb.onTapPoint?.(x, y, false);
    } else if (dragMoved && cb.getPanOffset() < 0.35) {
      cb.setPanOffset(0);
    }
    const over = cb.onHoverPoint ? cb.onHoverPoint(x, y) : false;
    canvas.style.cursor = over ? 'pointer' : 'crosshair';
  };

  const onMouseLeave = () => {
    isDragging = false;
    canvas.style.cursor = 'crosshair';
    cb.onCrosshairChange({ active: false, x: 0, y: 0 });
  };

  const onDblClick = () => cb.onResetFollow();

  const touchDist = (t1: Touch, t2: Touch) => Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      window.clearTimeout(singleTapTimer);
      isDragging = false;
      isPinching = true;
      touchMoved = true;
      pinchStartDist = Math.max(10, touchDist(e.touches[0], e.touches[1]));
      pinchStartSpacing = cb.getBarSpacing();
      cb.onCrosshairChange({ active: false, x: 0, y: 0 });
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapTime < 280) {
        window.clearTimeout(singleTapTimer);
        cb.onResetFollow();
        lastTapTime = 0;
        isDragging = false;
        touchMoved = true;
        return;
      }
      lastTapTime = now;
      isPinching = false;
      isDragging = true;
      touchMoved = false;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      dragStartX = touchStartX;
      dragStartPan = cb.getPanOffset();
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    if (isPinching && e.touches.length === 2) {
      e.preventDefault();
      const curDist = touchDist(e.touches[0], e.touches[1]);
      cb.setBarSpacing(clampSpacing(pinchStartSpacing * (curDist / Math.max(10, pinchStartDist))));
    } else if (isDragging && e.touches.length === 1) {
      const dx = e.touches[0].clientX - dragStartX;
      const dy = e.touches[0].clientY - touchStartY;
      if (Math.hypot(dx, dy) >= 8) {
        touchMoved = true;
      }
      if (touchMoved) {
        e.preventDefault();
        const deltaBars = dx / Math.max(4, cb.getBarSpacing());
        cb.setPanOffset(Math.max(0, dragStartPan + deltaBars));
      }
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    if (isPinching && e.touches.length < 2) {
      isPinching = false;
      return;
    }
    if (isDragging && e.touches.length === 0) {
      isDragging = false;
      if (!touchMoved) {
        const rect = canvas.getBoundingClientRect();
        const x = touchStartX - rect.left;
        const y = touchStartY - rect.top;
        singleTapTimer = window.setTimeout(() => {
          cb.onTapPoint?.(x, y, true);
        }, 180);
      } else if (cb.getPanOffset() < 0.35) {
        cb.setPanOffset(0);
      }
    }
  };

  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('mouseleave', onMouseLeave);
  canvas.addEventListener('dblclick', onDblClick);
  canvas.addEventListener('touchstart', onTouchStart, { passive: false });
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });
  canvas.addEventListener('touchend', onTouchEnd);

  return () => {
    window.clearTimeout(singleTapTimer);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
    canvas.removeEventListener('mouseleave', onMouseLeave);
    canvas.removeEventListener('dblclick', onDblClick);
    canvas.removeEventListener('touchstart', onTouchStart);
    canvas.removeEventListener('touchmove', onTouchMove);
    canvas.removeEventListener('touchend', onTouchEnd);
  };
}
