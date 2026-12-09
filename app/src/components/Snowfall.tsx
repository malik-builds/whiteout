import {useEffect, useRef} from 'react';

type Props = {snowIn: number; gustMph: number; enabled: boolean};

const MAX_FLAKES = 260;

/**
 * Snow driven by the real data for the current hour: heavier when the snowfall rate
 * is high, slanting harder as the gusts rise. Off in power-out mode and for anyone
 * who prefers reduced motion.
 */
export function Snowfall({snowIn, gustMph, enabled}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({snowIn, gustMph});
  live.current = {snowIn, gustMph};

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !enabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const flakes = Array.from({length: MAX_FLAKES}, () => ({x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2, s: 0.4 + Math.random()}));
    const resize = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    const draw = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const {snowIn: rate, gustMph: gust} = live.current;
      const count = Math.round(Math.min(1, 0.08 + rate * 2.2 + Math.max(0, gust - 30) / 60) * MAX_FLAKES);
      const drift = Math.min(9, gust / 7);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(160, 178, 196, 0.55)';
      for (let i = 0; i < count; i++) {
        const f = flakes[i];
        f.y += (f.s * (1.2 + drift * 0.25)) / h * 2.2;
        f.x += (drift * f.s) / w * 0.9;
        if (f.y > 1) { f.y = -0.02; f.x = Math.random(); }
        if (f.x > 1) f.x -= 1;
        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [enabled]);

  return <canvas ref={ref} className="snow" aria-hidden="true" />;
}
