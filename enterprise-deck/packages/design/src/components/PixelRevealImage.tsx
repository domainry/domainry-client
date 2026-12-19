import React, { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '../utils';

export interface GrainientConfig {
  /** Primary color for light mode (hex). Default '#afffd0' */
  color1?: string;
  /** Secondary color for light mode (hex). Default '#EFEFF1' */
  color2?: string;
  /** Tertiary color for light mode (hex). Default '#acf2ff' */
  color3?: string;
  /** Primary color for dark mode (hex). Default '#1b422b' */
  darkColor1?: string;
  /** Secondary color for dark mode (hex). Default '#2D2E2F' */
  darkColor2?: string;
  /** Tertiary color for dark mode (hex). Default '#0c3749' */
  darkColor3?: string;
  /** Animation speed multiplier. Default 0.4 */
  timeSpeed?: number;
  /** Warp distortion amplitude. Default 37 */
  warpAmplitude?: number;
}

export interface PixelRevealImageProps {
  /** Image source URL. */
  src: string;
  /** Whether the image is still loading. When true, shows the grainient loading animation. */
  loading?: boolean;
  /** Alt text for the image. */
  alt?: string;
  /** Whether to play the mosaic reveal transition. Default true. */
  reveal?: boolean;
  /** Extra class names applied to the outer wrapper. */
  className?: string;
  /** Grainient loader configuration. */
  grainient?: GrainientConfig;
}

const BLOCK_SIZE = 40;

// Reveal: continuous transition duration in ms
const REVEAL_DURATION = 600;

function drawMosaic(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cw: number,
  ch: number,
  pixelSize: number,
) {
  if (pixelSize <= 1) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, 0, 0, cw, ch);
    return;
  }
  const sw = Math.max(1, Math.ceil(cw / pixelSize));
  const sh = Math.max(1, Math.ceil(ch / pixelSize));
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, 0, 0, sw, sh);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(ctx.canvas, 0, 0, sw, sh, 0, 0, cw, ch);
}

type Phase = 'loading' | 'revealing' | 'done';

// ---------------------------------------------------------------------------
// Grainient WebGL shader (no external deps)
// ---------------------------------------------------------------------------

const GRAINIENT_VERTEX = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const GRAINIENT_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 iResolution;
uniform float iTime;
uniform float uTimeSpeed;
uniform float uWarpAmplitude;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
out vec4 fragColor;

mat2 Rot(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
vec2 hash(vec2 p) {
  p = vec2(dot(p, vec2(2127.1, 81.17)), dot(p, vec2(1269.5, 283.37)));
  return fract(sin(p) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  float n = mix(
    mix(dot(-1.0 + 2.0 * hash(i), f),
        dot(-1.0 + 2.0 * hash(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
    mix(dot(-1.0 + 2.0 * hash(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)),
        dot(-1.0 + 2.0 * hash(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x),
    u.y);
  return 0.5 + 0.5 * n;
}

void main() {
  float t = iTime * uTimeSpeed;
  vec2 uv = gl_FragCoord.xy / iResolution.xy;
  float ratio = iResolution.x / iResolution.y;
  vec2 tuv = uv - 0.5;
  tuv /= 0.9;

  float degree = noise(vec2(t * 0.1, tuv.x * tuv.y) * 2.0);
  tuv.y *= 1.0 / ratio;
  tuv *= Rot(radians((degree - 0.5) * 500.0 + 180.0));
  tuv.y *= ratio;

  float frequency = 5.0;
  float amplitude = uWarpAmplitude;
  float warpTime = t * 2.0;
  tuv.x += sin(tuv.y * frequency + warpTime) / amplitude;
  tuv.y += sin(tuv.x * (frequency * 1.5) + warpTime) / (amplitude * 0.5);

  vec3 layer1 = mix(uColor3, uColor2, smoothstep(-0.3, 0.2, tuv.x));
  vec3 layer2 = mix(uColor2, uColor1, smoothstep(-0.3, 0.2, tuv.x));
  vec3 col = mix(layer1, layer2, smoothstep(0.5, -0.3, tuv.y));

  col = (col - 0.5) * 1.5 + 0.5;
  col = clamp(col, 0.0, 1.0);

  fragColor = vec4(col, 1.0);
}
`;

function hexToRgb(hex: string): [number, number, number] {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return [1, 1, 1];
  return [
    parseInt(result[1], 16) / 255,
    parseInt(result[2], 16) / 255,
    parseInt(result[3], 16) / 255,
  ];
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, GRAINIENT_VERTEX);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, GRAINIENT_FRAGMENT);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function detectIsDark(): boolean {
  const html = document.documentElement;
  if (html.classList.contains('dark')) return true;
  if (html.classList.contains('light')) return false;
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

// CSS shimmer fallback when WebGL2 is unavailable
const ShimmerFallback: React.FC = () => (
  <div
    className='absolute inset-0 h-full w-full animate-pulse bg-gradient-to-br from-default-200 via-default-100 to-default-200 dark:from-default-100 dark:via-default-50 dark:to-default-100'
    aria-hidden
  />
);

const GrainientLoader: React.FC<{
  config: GrainientConfig;
}> = ({ config }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<{
    gl: WebGL2RenderingContext;
    program: WebGLProgram;
    uniforms: Record<string, WebGLUniformLocation | null>;
  } | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const [webglFailed, setWebglFailed] = useState(false);

  const {
    color1: lightColor1 = '#afffd0',
    color2: lightColor2 = '#EFEFF1',
    color3: lightColor3 = '#acf2ff',
    darkColor1 = '#1b422b',
    darkColor2 = '#2D2E2F',
    darkColor3 = '#0c3749',
    timeSpeed = 0.6,
    warpAmplitude = 37,
  } = config;

  // Detect dark mode — class-based takes priority, then matchMedia fallback
  const [isDark, setIsDark] = useState(() =>
    typeof window !== 'undefined' ? detectIsDark() : false,
  );

  useEffect(() => {
    const update = () => setIsDark(detectIsDark());

    // Watch class-based changes (Tailwind 'dark' / 'light')
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    // Fallback: watch system preference only when no class-based mode is set
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const mqHandler = () => update();
    mq.addEventListener('change', mqHandler);

    return () => {
      mo.disconnect();
      mq.removeEventListener('change', mqHandler);
    };
  }, []);

  const color1 = isDark ? darkColor1 : lightColor1;
  const color2 = isDark ? darkColor2 : lightColor2;
  const color3 = isDark ? darkColor3 : lightColor3;

  // Initialize WebGL once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });
    if (!gl) {
      setWebglFailed(true);
      return;
    }

    const program = createProgram(gl);
    if (!program) {
      setWebglFailed(true);
      return;
    }

    // Full-screen triangle
    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const getUniform = (name: string) => gl.getUniformLocation(program, name);
    const uniforms: Record<string, WebGLUniformLocation | null> = {
      iResolution: getUniform('iResolution'),
      iTime: getUniform('iTime'),
      uTimeSpeed: getUniform('uTimeSpeed'),
      uWarpAmplitude: getUniform('uWarpAmplitude'),
      uColor1: getUniform('uColor1'),
      uColor2: getUniform('uColor2'),
      uColor3: getUniform('uColor3'),
    };

    glRef.current = { gl, program, uniforms };

    return () => {
      gl.deleteProgram(program);
      gl.deleteBuffer(positionBuffer);
      glRef.current = null;
    };
  }, []);

  // ResizeObserver to sync canvas size instead of per-frame getBoundingClientRect
  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;

    const syncSize = () => {
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (sizeRef.current.w !== w || sizeRef.current.h !== h) {
        sizeRef.current = { w, h };
        canvas.width = w;
        canvas.height = h;
      }
    };

    const ro = new ResizeObserver(syncSize);
    ro.observe(parent);
    syncSize();

    return () => ro.disconnect();
  }, []);

  // Animation loop + sync props
  useEffect(() => {
    const ctx = glRef.current;
    const canvas = canvasRef.current;
    if (!ctx || !canvas) return;

    const { gl, program, uniforms } = ctx;
    let raf = 0;
    let running = true;
    const t0 = performance.now();

    // Pre-compute color conversion outside the frame loop
    const c1 = hexToRgb(color1);
    const c2 = hexToRgb(color2);
    const c3 = hexToRgb(color3);

    const loop = (now: number) => {
      if (!running) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      // biome-ignore lint/correctness/useHookAtTopLevel: gl.useProgram is WebGL API, not a React hook
      gl.useProgram(program);

      gl.uniform2f(uniforms.iResolution, canvas.width, canvas.height);
      gl.uniform1f(uniforms.iTime, (now - t0) * 0.001);
      gl.uniform1f(uniforms.uTimeSpeed, timeSpeed);
      gl.uniform1f(uniforms.uWarpAmplitude, warpAmplitude);

      gl.uniform3f(uniforms.uColor1, c1[0], c1[1], c1[2]);
      gl.uniform3f(uniforms.uColor2, c2[0], c2[1], c2[2]);
      gl.uniform3f(uniforms.uColor3, c3[0], c3[1], c3[2]);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
    };
  }, [color1, color2, color3, timeSpeed, warpAmplitude]);

  if (webglFailed) {
    return <ShimmerFallback />;
  }

  return (
    <canvas
      ref={canvasRef}
      className='absolute inset-0 h-full w-full'
      style={{ display: 'block' }}
      aria-hidden
    />
  );
};

/**
 * PixelRevealImage — three phases:
 * 1. Loading: grainient gradient animation (WebGL).
 * 2. Revealing: image shown as mosaic, blocks get finer step by step.
 * 3. Done: clean image, canvas removed.
 */
export const PixelRevealImage: React.FC<PixelRevealImageProps> = ({
  src,
  loading = false,
  alt = '',
  reveal = true,
  className,
  grainient = {},
}) => {
  const revealCanvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef(0);
  const imgElRef = useRef<HTMLImageElement>(null);
  const sizeRef = useRef({ cw: 0, ch: 0 });

  const [aspectRatio, setAspectRatio] = useState<string | undefined>(undefined);
  const [imgReady, setImgReady] = useState(false);
  const [phase, setPhase] = useState<Phase>('loading');

  // Derive phase
  useEffect(() => {
    if (loading || !imgReady) {
      setPhase('loading');
    } else {
      setPhase((prev) => (prev === 'loading' ? (reveal ? 'revealing' : 'done') : prev));
    }
  }, [loading, imgReady, reveal]);

  // Reset when src changes
  useEffect(() => {
    setImgReady(false);
    setPhase('loading');
  }, [src]);

  // Preload image to get intrinsic dimensions
  useEffect(() => {
    if (!src) return;
    const img = new Image();
    img.onload = () => {
      setAspectRatio(`${img.naturalWidth} / ${img.naturalHeight}`);
    };
    img.src = src;
    return () => {
      img.onload = null;
    };
  }, [src]);

  // Sync reveal canvas resolution
  const syncRevealSize = useCallback(() => {
    const canvas = revealCanvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const { width: cw, height: ch } = container.getBoundingClientRect();
    const w = Math.round(cw);
    const h = Math.round(ch);
    if (canvas.width === w && canvas.height === h) return;

    canvas.width = w;
    canvas.height = h;
    sizeRef.current = { cw: w, ch: h };
  }, []);

  // ResizeObserver for reveal canvas
  useEffect(() => {
    if (phase !== 'revealing' || !containerRef.current) return;
    const ro = new ResizeObserver(() => syncRevealSize());
    ro.observe(containerRef.current);
    syncRevealSize();
    return () => ro.disconnect();
  }, [phase, syncRevealSize]);

  // Reveal animation: continuous mosaic from coarse to clear
  useEffect(() => {
    if (phase !== 'revealing') return;

    const ctx = revealCanvasRef.current?.getContext('2d');
    const img = imgElRef.current;
    if (!ctx || !img) {
      setPhase('done');
      return;
    }

    const { cw, ch } = sizeRef.current;
    const startTime = performance.now();
    let running = true;

    const tick = (now: number) => {
      if (!running) return;
      const progress = Math.min((now - startTime) / REVEAL_DURATION, 1);
      // ease-out: fast start, smooth end
      const eased = 1 - (1 - progress) ** 2;
      const pixelSize = Math.max(1, Math.round(BLOCK_SIZE * (1 - eased)));

      ctx.clearRect(0, 0, cw, ch);
      drawMosaic(ctx, img, cw, ch, pixelSize);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setPhase('done');
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      running = false;
      cancelAnimationFrame(rafRef.current);
    };
  }, [phase]);

  const containerStyle: React.CSSProperties = aspectRatio
    ? { width: '100%', aspectRatio }
    : { width: '100%', height: '100%' };

  const showOverlay = phase !== 'done';

  return (
    <div
      ref={containerRef}
      className={cn('relative overflow-hidden', className)}
      style={containerStyle}
    >
      <img
        ref={imgElRef}
        src={src}
        alt={alt}
        className={cn('block h-full w-full object-cover', showOverlay && 'opacity-0')}
        draggable={false}
        onLoad={() => setImgReady(true)}
      />
      {phase === 'loading' && <GrainientLoader config={grainient} />}
      {phase === 'revealing' && (
        <canvas
          ref={revealCanvasRef}
          className="absolute inset-0 h-full w-full"
          aria-hidden
        />
      )}
    </div>
  );
};

PixelRevealImage.displayName = 'PixelRevealImage';
