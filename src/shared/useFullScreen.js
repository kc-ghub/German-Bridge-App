import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

const canUseDom = Platform.OS === 'web' && typeof document !== 'undefined';

function currentFullscreenElement() {
  if (!canUseDom) return null;
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

// Shared web fullscreen toggle. The layout expands even when the browser
// rejects the native Fullscreen API (iOS Safari, embedded webviews), so the
// on-screen Exit Full Screen pill always has something to restore.
export default function useFullScreen() {
  const [isFullScreen, setIsFullScreen] = useState(false);

  useEffect(() => {
    if (!canUseDom) return undefined;
    const onChange = () => setIsFullScreen(Boolean(currentFullscreenElement()));
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  const exitFullScreen = useCallback(async () => {
    setIsFullScreen(false);
    if (!canUseDom) return;

    try {
      if (document.exitFullscreen && currentFullscreenElement()) {
        await document.exitFullscreen();
      }
    } catch {
      // Keep the collapsed layout state even if the browser refuses.
    }

    try {
      if (currentFullscreenElement() && document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } catch {
      // Older WebKit fallback failed; the layout is already collapsed.
    }
  }, []);

  const toggleFullScreen = useCallback(async () => {
    if (isFullScreen) {
      await exitFullScreen();
      return;
    }

    setIsFullScreen(true);
    if (!canUseDom) return;

    try {
      const element = document.documentElement;
      if (!element) return;
      if (element.requestFullscreen) {
        await element.requestFullscreen();
      } else if (element.webkitRequestFullscreen) {
        element.webkitRequestFullscreen();
      }
    } catch {
      // Fullscreen API restricted: keep the expanded layout state.
    }
  }, [isFullScreen, exitFullScreen]);

  return { isFullScreen, toggleFullScreen, exitFullScreen };
}
