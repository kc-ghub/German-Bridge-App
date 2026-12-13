// src/utils/fullscreen.js
// Defensive cross-platform web fullscreen & PWA detection utilities.

export function hasDom() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

export function isStandalonePWA() {
  if (!hasDom()) return false;
  try {
    const standaloneMedia = typeof window.matchMedia === 'function'
      ? Boolean(window.matchMedia('(display-mode: standalone)')?.matches)
      : false;
    const iosStandalone = window.navigator?.standalone === true;
    return standaloneMedia || iosStandalone;
  } catch {
    return false;
  }
}

export function isIOSDevice() {
  if (!hasDom()) return false;
  try {
    const nav = window.navigator || {};
    const ua = String(nav.userAgent || '');
    if (/iPad|iPhone|iPod/i.test(ua)) return true;
    // Modern iPadOS reports MacIntel with touch points
    if (nav.platform === 'MacIntel' && Number(nav.maxTouchPoints || 0) > 1) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isFullscreenSupported() {
  if (!hasDom()) return false;
  if (isIOSDevice()) return false;
  try {
    const el = document.documentElement;
    return Boolean(el && (typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function'));
  } catch {
    return false;
  }
}

export function isCurrentlyFullscreen() {
  if (!hasDom()) return false;
  try {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  } catch {
    return false;
  }
}

/**
 * Synchronously toggles browser fullscreen inside a user gesture handler.
 * Never awaits before calling requestFullscreen/exitFullscreen so Android Chrome allows it.
 */
export function toggleFullscreen() {
  if (!hasDom() || isIOSDevice()) return;
  try {
    if (isCurrentlyFullscreen()) {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exitFn === 'function') {
        const res = exitFn.call(document);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
      return;
    }

    const el = document.documentElement;
    const reqFn = el?.requestFullscreen || el?.webkitRequestFullscreen;
    if (typeof reqFn === 'function') {
      const res = reqFn.call(el);
      if (res && typeof res.catch === 'function') res.catch(() => {});
    }
  } catch {
    // Ignore rejected or blocked fullscreen requests
  }
}

export function subscribeFullscreenChange(listener) {
  if (!hasDom() || typeof listener !== 'function') return () => {};
  const handler = () => listener(isCurrentlyFullscreen());
  document.addEventListener('fullscreenchange', handler);
  document.addEventListener('webkitfullscreenchange', handler);
  return () => {
    document.removeEventListener('fullscreenchange', handler);
    document.removeEventListener('webkitfullscreenchange', handler);
  };
}
