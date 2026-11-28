import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

/**
 * Coordinates desktop Lenis smooth inertia scroll with GSAP ScrollTrigger
 * and drives the top razor-thin vermilion scroll-progress laser rail.
 */
export function SmoothScrollController() {
  const { pathname } = useLocation();
  const railRef = useRef<HTMLDivElement | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const updateRail = () => {
      const rail = railRef.current;
      if (!rail) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      rail.style.transform = `scaleX(${progress})`;
    };

    window.addEventListener('scroll', updateRail, { passive: true });
    window.addEventListener('resize', updateRail, { passive: true });
    updateRail();

    const mm = gsap.matchMedia();
    let activeTicker: ((time: number) => void) | null = null;

    mm.add('(min-width: 1024px) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
      const lenis = new Lenis({
        duration: 1.05,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        touchMultiplier: 1.4,
      });
      lenisRef.current = lenis;

      lenis.on('scroll', () => {
        ScrollTrigger.update();
        updateRail();
      });

      activeTicker = (time: number) => {
        lenis.raf(time * 1000);
      };
      gsap.ticker.add(activeTicker);
      gsap.ticker.lagSmoothing(0);

      return () => {
        if (activeTicker) {
          gsap.ticker.remove(activeTicker);
          activeTicker = null;
        }
        lenis.destroy();
        lenisRef.current = null;
      };
    });

    return () => {
      mm.revert();
      window.removeEventListener('scroll', updateRail);
      window.removeEventListener('resize', updateRail);
    };
  }, []);

  useEffect(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo(0, 0);
    }
    ScrollTrigger.refresh();
  }, [pathname]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] bg-transparent"
    >
      <div
        ref={railRef}
        className="h-full w-full origin-left bg-[var(--accent)]"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}
