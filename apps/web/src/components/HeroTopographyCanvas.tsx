import { useEffect, useRef } from 'react';

/**
 * Living 3D Projected Corridor Terrain, Luminous Freight Beams & Hub Radar Pulse Canvas.
 * Dynamically reacts to cursor depth, window.scrollY pitch, and Dark/Light theme transitions.
 * Throttles cleanly on mobile, pauses on hidden tabs, and renders crisp static frame under reduced motion.
 */
export function HeroTopographyCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isMobile = window.innerWidth < 768;

    const nodes = [
      { x: 0.12, y: 0.28, label: 'LASALGAON' },
      { x: 0.34, y: 0.18, label: 'INDORE' },
      { x: 0.52, y: 0.48, label: 'PUNE' },
      { x: 0.72, y: 0.24, label: 'GUNTUR' },
      { x: 0.88, y: 0.54, label: 'VASHI APMC' },
      { x: 0.37, y: 0.74, label: 'NASHIK' },
      { x: 0.66, y: 0.78, label: 'RATNAGIRI' },
    ];

    const routes: Array<{ from: number; to: number; bend: number; accent: boolean }> = [
      { from: 0, to: 5, bend: -32, accent: true },
      { from: 5, to: 2, bend: 26, accent: false },
      { from: 2, to: 4, bend: -38, accent: true },
      { from: 0, to: 4, bend: -58, accent: true },
      { from: 1, to: 3, bend: 24, accent: false },
      { from: 3, to: 4, bend: -22, accent: true },
      { from: 6, to: 4, bend: 34, accent: false },
    ];

    const motes = Array.from({ length: isMobile ? 10 : 28 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      speed: 0.0004 + (i % 5) * 0.00018,
      size: 1.5 + (i % 3) * 0.8,
      warm: i % 3 === 0,
    }));

    let rafId = 0;
    let width = 1280;
    let height = 700;
    let pointerX = 0;
    let pointerY = 0;
    let targetX = 0;
    let targetY = 0;
    let scrollPitch = 0;
    let isDark = !document.documentElement.classList.contains('light');

    const syncTheme = () => {
      isDark = !document.documentElement.classList.contains('light');
    };

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(320, Math.round(rect.width));
      height = Math.max(240, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reduceMotion || isMobile) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 28;
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 18;
    };

    const onScroll = () => {
      scrollPitch = Math.min(1, window.scrollY / 600);
    };

    syncSize();
    onScroll();
    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);
    const mo = new MutationObserver(syncTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    let tick = 0;
    const draw = () => {
      pointerX += (targetX - pointerX) * 0.08;
      pointerY += (targetY - pointerY) * 0.08;

      ctx.clearRect(0, 0, width, height);

      const terrainStroke = isDark ? 'rgba(245, 242, 235, 0.085)' : 'rgba(18, 16, 14, 0.09)';
      const meridianStroke = isDark ? 'rgba(255, 87, 46, 0.12)' : 'rgba(184, 46, 15, 0.12)';
      const routeBase = isDark ? 'rgba(245, 242, 235, 0.22)' : 'rgba(18, 16, 14, 0.20)';
      const routeAccent = isDark ? 'rgba(255, 87, 46, 0.42)' : 'rgba(184, 46, 15, 0.36)';
      const accentHex = isDark ? '#FF572E' : '#B82E0F';
      const signalHex = isDark ? '#F2B830' : '#8A5600';
      const labelColor = isDark ? 'rgba(245, 242, 235, 0.62)' : 'rgba(18, 16, 14, 0.62)';

      // 1. 3D Projected Perspective Terrain Mesh reacting to scroll & pointer
      const rows = isMobile ? 7 : 11;
      const cols = isMobile ? 12 : 22;
      const horizonY = height * (0.28 - scrollPitch * 0.08) + pointerY * 0.3;
      const vanishX = width * 0.5 + pointerX * 1.4;

      ctx.lineWidth = 1;
      for (let r = 0; r < rows; r++) {
        const depth = (r + 1) / rows;
        const perspY = horizonY + Math.pow(depth, 1.55) * (height * 0.78);
        const spread = 0.48 + depth * 0.92;

        ctx.strokeStyle = r % 3 === 0 ? meridianStroke : terrainStroke;
        ctx.beginPath();
        for (let c = 0; c <= cols; c++) {
          const u = c / cols - 0.5;
          const sx = vanishX + u * width * spread;
          const elevation =
            Math.sin(u * 8 + tick * 0.018 + r * 0.55) * (10 + depth * 12) +
            Math.cos(r * 0.9 - tick * 0.014) * 6;
          const sy = perspY + elevation * (1 - scrollPitch * 0.3);
          if (c === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      // 2. Curved Corridor Freight Beams + Multi-Step Tapered Comet Trails
      for (let i = 0; i < routes.length; i++) {
        const r = routes[i]!;
        const a = nodes[r.from]!;
        const b = nodes[r.to]!;
        const ax = a.x * width + pointerX * 0.55;
        const ay = a.y * height + pointerY * 0.45;
        const bx = b.x * width + pointerX * 0.55;
        const by = b.y * height + pointerY * 0.45;
        const cx = (ax + bx) * 0.5;
        const cy = (ay + by) * 0.5 + r.bend - scrollPitch * 24;

        ctx.strokeStyle = r.accent ? routeAccent : routeBase;
        ctx.lineWidth = r.accent ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(cx, cy, bx, by);
        ctx.stroke();

        if (!reduceMotion) {
          const headT = (tick * 0.0052 + i * 0.16) % 1;
          const tailSteps = isMobile ? 4 : 8;
          for (let s = tailSteps; s >= 0; s--) {
            const t = Math.max(0, headT - s * 0.016);
            const inv = 1 - t;
            const px = inv * inv * ax + 2 * inv * t * cx + t * t * bx;
            const py = inv * inv * ay + 2 * inv * t * cy + t * t * by;
            const fade = 1 - s / (tailSteps + 1);
            ctx.globalAlpha = fade;
            ctx.fillStyle = r.accent ? accentHex : signalHex;
            const sz = 2 + fade * 3.5;
            ctx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
          }
          ctx.globalAlpha = 1;
        }
      }

      // 3. Expanding APMC Node Radar Pulses & Crosshairs
      ctx.font = '600 10px "Azeret Mono", monospace';
      for (let n = 0; n < nodes.length; n++) {
        const node = nodes[n]!;
        const nx = node.x * width + pointerX * 0.55;
        const ny = node.y * height + pointerY * 0.45;
        const isPrimary = n % 2 === 0;
        const hex = isPrimary ? accentHex : signalHex;

        if (!reduceMotion && !isMobile) {
          const pulse = ((tick * 0.014 + n * 0.22) % 1);
          const half = 6 + pulse * 18;
          ctx.strokeStyle = hex;
          ctx.globalAlpha = (1 - pulse) * 0.55;
          ctx.lineWidth = 1.2;
          ctx.strokeRect(nx - half, ny - half, half * 2, half * 2);
          ctx.globalAlpha = 1;
        }

        ctx.strokeStyle = hex;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(nx - 6, ny);
        ctx.lineTo(nx + 6, ny);
        ctx.moveTo(nx, ny - 6);
        ctx.lineTo(nx, ny + 6);
        ctx.stroke();

        ctx.fillStyle = labelColor;
        ctx.fillText(node.label, nx + 10, ny + 3);
      }

      // 4. Ambient Floating Atmosphere Motes
      if (!reduceMotion) {
        for (const m of motes) {
          const mx = ((m.x + tick * m.speed * 0.4) % 1) * width;
          const my = ((m.y - tick * m.speed + 10) % 1) * height;
          ctx.globalAlpha = isDark ? 0.35 : 0.24;
          ctx.fillStyle = m.warm ? accentHex : signalHex;
          ctx.fillRect(mx, my, m.size, m.size);
        }
        ctx.globalAlpha = 1;
      }
    };

    const loop = () => {
      if (!document.hidden) {
        tick += 1;
        draw();
      }
      if (!reduceMotion) {
        rafId = requestAnimationFrame(loop);
      }
    };

    draw();
    if (!reduceMotion) {
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-95"
    />
  );
}
