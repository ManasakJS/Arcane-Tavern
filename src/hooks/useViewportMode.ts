import { useEffect, useState } from 'react';

export interface ViewportMode {
  width: number;
  height: number;
  isTouch: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isPortrait: boolean;
  isCompactLandscape: boolean;
  isDesktop: boolean;
}

export function computeViewportMode(
  width: number,
  height: number,
  isTouch: boolean
): ViewportMode {
  const isPortrait = height > width;
  const isCompactLandscape = !isPortrait && height <= 520;
  const isMobile = width < 768 || (isTouch && Math.min(width, height) < 600);
  const isTablet = !isMobile && width < 1180;
  const isDesktop = width >= 1180 && height > 520;

  return {
    width,
    height,
    isTouch,
    isMobile,
    isTablet,
    isPortrait,
    isCompactLandscape,
    isDesktop,
  };
}

function detectTouchCapability(): boolean {
  if (typeof window === 'undefined') return false;
  const hasCoarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  const hasTouchPoints =
    typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;
  return hasCoarsePointer || hasTouchPoints;
}

export function readViewportMode(): ViewportMode {
  if (typeof window === 'undefined') {
    return computeViewportMode(1280, 800, false);
  }
  const width = window.innerWidth || 1280;
  const height = window.innerHeight || 800;
  return computeViewportMode(width, height, detectTouchCapability());
}

export function useViewportMode(): ViewportMode {
  const [viewport, setViewport] = useState<ViewportMode>(readViewportMode);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleChange = () => {
      setViewport(readViewportMode());
    };

    handleChange();
    window.addEventListener('resize', handleChange);
    window.addEventListener('orientationchange', handleChange);

    return () => {
      window.removeEventListener('resize', handleChange);
      window.removeEventListener('orientationchange', handleChange);
    };
  }, []);

  return viewport;
}
