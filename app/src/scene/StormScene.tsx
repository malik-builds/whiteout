import {useEffect, useRef, useState} from 'react';
import {VERTEX, FRAGMENT} from './stormShader.ts';

export type SceneParams = {
  snow: number; // 0..1
  wind: number; // -1..1
  whiteout: number; // 0..1
  power: number; // 0..1 (animated by this component when it changes)
  cold: number; // 0..1 inside
  chill: number; // 0..1 outside
  day: number; // 0..1
};

type Props = {params: SceneParams; className?: string};

const PHOTO = './scene/house.jpg';
const FROST = './scene/frost.jpg';
const EASE = 0.06; // how fast the scene follows new weather (per frame)

/**
 * A real photograph brought to life with WebGL. Parameters ease toward new values
 * so scrubbing the storm feels like weather changing, not a slideshow.
 * Falls back to the plain photo if WebGL2 is not available.
 */
export function StormScene({params, className}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef(params);
  const [failed, setFailed] = useState(false);
  target.current = params;

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const gl = el.getContext('webgl2', {antialias: false, premultipliedAlpha: false});
    if (!gl) {
      setFailed(true);
      return;
    }
    const program = buildProgram(gl);
    if (!program) {
      setFailed(true);
      return;
    }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(program);
    const u = (n: string) => gl.getUniformLocation(program, n);

    let photoSize: [number, number] = [2560, 1920];
    const loadTex = (src: string, unit: number, onSize?: (w: number, h: number) => void) => {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([8, 10, 14, 255]));
      const img = new Image();
      img.onload = () => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, unit === 1 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, unit === 1 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        onSize?.(img.naturalWidth, img.naturalHeight);
      };
      img.src = src;
    };
    loadTex(PHOTO, 0, (w, h) => { photoSize = [w, h]; });
    loadTex(FROST, 1);
    gl.uniform1i(u('uPhoto'), 0);
    gl.uniform1i(u('uFrost'), 1);

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cur = {...target.current};
    let raf = 0;
    const start = performance.now();
    const frame = (now: number) => {
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      const w = Math.round(el.clientWidth * dpr);
      const h = Math.round(el.clientHeight * dpr);
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      gl.viewport(0, 0, w, h);
      const t = target.current;
      for (const k of Object.keys(cur) as (keyof SceneParams)[]) cur[k] += (t[k] - cur[k]) * (k === 'power' ? 0.12 : EASE);
      // the lights stutter for a moment when the power fails
      const flicker = t.power < 0.5 && cur.power > 0.08 ? (Math.random() > 0.6 ? 1 : 0.15) : cur.power;
      gl.uniform2f(u('uRes'), w, h);
      gl.uniform2f(u('uPhotoSize'), photoSize[0], photoSize[1]);
      gl.uniform1f(u('uTime'), reduced ? 4.0 : (now - start) / 1000);
      gl.uniform1f(u('uSnow'), cur.snow);
      gl.uniform1f(u('uWind'), cur.wind);
      gl.uniform1f(u('uWhiteout'), cur.whiteout);
      gl.uniform1f(u('uPower'), flicker);
      gl.uniform1f(u('uCold'), cur.cold);
      gl.uniform1f(u('uChill'), cur.chill);
      gl.uniform1f(u('uDay'), cur.day);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (failed) return <img className={className} src={PHOTO} alt="" aria-hidden="true" style={{objectFit: 'cover'}} />;
  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}

function buildProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      sessionStorage.setItem('whiteout.shaderError', gl.getShaderInfoLog(s) ?? 'unknown');
      return null;
    }
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  if (!vs || !fs) return null;
  const p = gl.createProgram()!;
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
}
