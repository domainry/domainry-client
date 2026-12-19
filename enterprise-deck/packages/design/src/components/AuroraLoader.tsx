import React, { useEffect, useRef, useState } from 'react';
import { cn } from '../utils';

export interface AuroraLoaderProps {
  /** Extra classes for the outer wrapper (sizing / radius). */
  className?: string;
  /** Noise amplitude of the aurora ribbons. Default 0.38. */
  amplitude?: number;
  /** Edge softness of the aurora alpha. Default 0.5. */
  blend?: number;
}

const VERT = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}`;

// Fragment shader adapted from reactbits.dev Aurora (OGL) and ported to raw
// WebGL2 so the design package stays dependency-free.
const FRAG = `#version 300 es
precision highp float;

uniform float uTime;
uniform float uAmplitude;
uniform vec3 uColorStops[3];
uniform vec2 uResolution;
uniform float uBlend;
uniform float uColorScale;
uniform float uAlphaScale;
uniform float uFlatColor;
uniform float uAlphaGamma;
uniform vec3 uBgColor;

out vec4 fragColor;

vec3 permute(vec3 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

float snoise(vec2 v){
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

struct ColorStop {
  vec3 color;
  float position;
};

#define COLOR_RAMP(colors, factor, finalColor) {              \\
  int index = 0;                                              \\
  for (int i = 0; i < 2; i++) {                               \\
     ColorStop currentColor = colors[i];                      \\
     bool isInBetween = currentColor.position <= factor;      \\
     index = int(mix(float(index), float(i), float(isInBetween))); \\
  }                                                           \\
  ColorStop currentColor = colors[index];                    \\
  ColorStop nextColor = colors[index + 1];                   \\
  float range = nextColor.position - currentColor.position;   \\
  float lerpFactor = (factor - currentColor.position) / range;\\
  finalColor = mix(currentColor.color, nextColor.color, lerpFactor); \\
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  uv.y = 1.0 - uv.y;

  ColorStop colors[3];
  colors[0] = ColorStop(uColorStops[0], 0.0);
  colors[1] = ColorStop(uColorStops[1], 0.5);
  colors[2] = ColorStop(uColorStops[2], 1.0);

  vec3 rampColor;
  COLOR_RAMP(colors, uv.x, rampColor);

  float height = snoise(vec2(uv.x * 2.0 + uTime * 0.1, uTime * 0.25)) * 0.5 * uAmplitude;
  height = exp(height);
  height = (uv.y * 0.72 - height + 0.85);
  float intensity = max(1.2 * height, 0.0);

  float midPoint = 0.04;
  float auroraAlpha = smoothstep(midPoint - uBlend * 0.5, midPoint + uBlend * 0.5, intensity);
  auroraAlpha = pow(auroraAlpha, uAlphaGamma);

  vec3 auroraColor = mix(intensity * rampColor * uColorScale, rampColor, uFlatColor);

  auroraAlpha *= uAlphaScale;
  vec3 outColor = mix(uBgColor, auroraColor, clamp(auroraAlpha, 0.0, 1.0));
  fragColor = vec4(outColor, 1.0);
}`;

const COLOR_STOPS_DARK = ['#333351', '#2e5040', '#223845'];
const COLOR_STOPS_LIGHT = ['#e8e0ff', '#d8ecdc', '#b8d7ff'];

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function isDark(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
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

/**
 * Animated aurora background rendered via raw WebGL2. Used as the loading
 * placeholder for {@link SafeImg}. The canvas fills its wrapper, reacts to the
 * `dark` class on <html>, pauses while the tab is hidden, and degrades to a
 * static fallback when WebGL2 is unavailable.
 */
export const AuroraLoader: React.FC<AuroraLoaderProps> = ({
  className,
  amplitude = 0.38,
  blend = 0.5,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = canvas?.parentElement;
    if (!canvas || !container) return;

    const glCtx = canvas.getContext('webgl2', { alpha: false, antialias: true });
    if (!glCtx) {
      setSupported(false);
      return;
    }
    const gl: WebGL2RenderingContext = glCtx;

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERT);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    if (!vert || !frag || !program) {
      setSupported(false);
      return;
    }
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setSupported(false);
      return;
    }
    // biome-ignore lint/correctness/useHookAtTopLevel: gl.useProgram is a WebGL API, not a React hook
    gl.useProgram(program);

    // Fullscreen triangle covering clip space.
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const positionLoc = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);

    const u = {
      time: gl.getUniformLocation(program, 'uTime'),
      amplitude: gl.getUniformLocation(program, 'uAmplitude'),
      colorStops: gl.getUniformLocation(program, 'uColorStops'),
      resolution: gl.getUniformLocation(program, 'uResolution'),
      blend: gl.getUniformLocation(program, 'uBlend'),
      colorScale: gl.getUniformLocation(program, 'uColorScale'),
      alphaScale: gl.getUniformLocation(program, 'uAlphaScale'),
      flatColor: gl.getUniformLocation(program, 'uFlatColor'),
      alphaGamma: gl.getUniformLocation(program, 'uAlphaGamma'),
      bgColor: gl.getUniformLocation(program, 'uBgColor'),
    };

    function applyTheme() {
      const dark = isDark();
      const stops = (dark ? COLOR_STOPS_DARK : COLOR_STOPS_LIGHT).flatMap(hexToRgb);
      gl.uniform3fv(u.colorStops, new Float32Array(stops));
      gl.uniform1f(u.colorScale, dark ? 1.0 : 2.6);
      gl.uniform1f(u.alphaScale, dark ? 1.0 : 0.85);
      gl.uniform1f(u.flatColor, dark ? 0.0 : 1.0);
      gl.uniform1f(u.alphaGamma, dark ? 1.0 : 1.8);
      if (dark) gl.uniform3f(u.bgColor, 0.043, 0.043, 0.071);
      else gl.uniform3f(u.bgColor, 0.961, 0.961, 0.961);
    }

    gl.uniform1f(u.amplitude, amplitude);
    gl.uniform1f(u.blend, blend);
    applyTheme();

    function resize() {
      if (!container) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u.resolution, canvas.width, canvas.height);
    }

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    let rafId: number | null = null;
    function render(t: number) {
      rafId = requestAnimationFrame(render);
      gl.uniform1f(u.time, t * 0.001 * 0.9);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function start() {
      if (rafId === null) rafId = requestAnimationFrame(render);
    }
    function stop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function onVisibility() {
      if (document.hidden) stop();
      else start();
    }
    document.addEventListener('visibilitychange', onVisibility);

    const themeObserver = new MutationObserver(applyTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    start();

    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      themeObserver.disconnect();
      ro.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      // Proactively free the GL context so galleries with many concurrent
      // loaders don't exhaust the browser's WebGL context budget.
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [amplitude, blend]);

  return (
    <div className={cn('relative overflow-hidden', className)}>
      <canvas
        ref={canvasRef}
        className={cn('absolute inset-0 block h-full w-full', !supported && 'hidden')}
      />
      {!supported && (
        <div className='absolute inset-0 bg-black-clear-6-v2 animate-pulse' />
      )}
    </div>
  );
};

AuroraLoader.displayName = 'AuroraLoader';
