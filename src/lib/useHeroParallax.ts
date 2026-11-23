import { RefObject, useEffect } from 'react';

/**
 * Lightweight 40% scroll-speed vertical parallax for Viewer hero media.
 * Uses passive scroll/resize listeners + requestAnimationFrame, and turns off
 * whenever the visitor prefers reduced motion.
 */
export function useHeroParallax(
  heroRef: RefObject<HTMLElement | null>,
  mediaRef: RefObject<HTMLElement | null>,
  enabled = true
): void {
  useEffect(() => {
    const mediaEl = mediaRef.current;
    if (!mediaEl || !enabled || typeof window === 'undefined') {
      if (mediaEl) {
        mediaEl.style.transform = '';
      }
      return undefined;
    }

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    let rafId: number | null = null;
    let listening = false;

    const resetTransform = () => {
      if (mediaRef.current) {
        mediaRef.current.style.transform = 'translate3d(0, 0, 0)';
      }
    };

    const applyParallax = () => {
      rafId = null;
      const heroEl = heroRef.current;
      const targetEl = mediaRef.current;
      if (!heroEl || !targetEl) return;

      if (motionQuery?.matches) {
        targetEl.style.transform = 'translate3d(0, 0, 0)';
        return;
      }

      const rect = heroEl.getBoundingClientRect();
      const scrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
      const maxTravel = Math.max(0, rect.height * 0.45);
      const offset = Math.min(Math.max(0, scrollY * 0.4), maxTravel);

      targetEl.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;
    };

    const scheduleUpdate = () => {
      if (motionQuery?.matches) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        resetTransform();
        return;
      }
      if (rafId === null) {
        rafId = window.requestAnimationFrame(applyParallax);
      }
    };

    const startListeners = () => {
      if (listening) return;
      window.addEventListener('scroll', scheduleUpdate, { passive: true });
      window.addEventListener('resize', scheduleUpdate, { passive: true });
      listening = true;
    };

    const stopListeners = () => {
      if (!listening) return;
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      listening = false;
    };

    const handleMotionChange = () => {
      if (motionQuery?.matches) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        stopListeners();
        resetTransform();
      } else {
        startListeners();
        scheduleUpdate();
      }
    };

    if (motionQuery?.matches) {
      resetTransform();
    } else {
      startListeners();
      applyParallax();
    }

    if (motionQuery) {
      if (typeof motionQuery.addEventListener === 'function') {
        motionQuery.addEventListener('change', handleMotionChange);
      } else if (typeof motionQuery.addListener === 'function') {
        motionQuery.addListener(handleMotionChange);
      }
    }

    return () => {
      stopListeners();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      if (motionQuery) {
        if (typeof motionQuery.removeEventListener === 'function') {
          motionQuery.removeEventListener('change', handleMotionChange);
        } else if (typeof motionQuery.removeListener === 'function') {
          motionQuery.removeListener(handleMotionChange);
        }
      }
    };
  }, [heroRef, mediaRef, enabled]);
}
