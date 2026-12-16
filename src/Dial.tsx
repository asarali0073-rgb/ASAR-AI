import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, PanResponder, PixelRatio, Platform, View } from 'react-native';
import { GLView, ExpoWebGLRenderingContext } from 'expo-gl';
import { useIsFocused } from '@react-navigation/native';
import { C } from './theme';
import { T } from './ui';
import { useReducedMotion } from './motion';

/**
 * The day as a brass instrument, drawn in real 3D by a fragment shader.
 * The outer plate is a 24-hour dial: noon at the far edge, midnight nearest you, morning on the left.
 * Classes glow on the plate and the bead sits at the current time.
 */
const MAX_ARCS = 12;
const hours = (t: string) => { const [h, m] = t.split(':').map(Number); return h + m / 60; };

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
const frag = (aa: number) => `
precision highp float;
uniform vec2 uRes; uniform float uT; uniform float uIntro; uniform float uNow; uniform vec2 uLean; uniform vec2 uArcs[${MAX_ARCS}];
const float TAU = 6.2831853;
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float band(vec3 p, float R, vec2 half_){ vec2 d = abs(vec2(length(p.xz) - R, p.y)) - half_; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.012; }
vec3 plate(vec3 p){ p.xz = rot(uLean.x - (1.0 - uIntro) * 2.4) * p.xz; return p; }
vec3 ringA(vec3 p){ p.yz = rot(1.15 + uT * 0.22 + (1.0 - uIntro) * 3.0) * p.yz; p.xy = rot(0.35) * p.xy; return p; }
vec3 ringB(vec3 p){ p.xy = rot(1.0 - uT * 0.17 - (1.0 - uIntro) * 3.0) * p.xy; p.yz = rot(0.5) * p.yz; return p; }
vec3 beadAt(){ float a = (uNow - 12.0) / 24.0 * TAU; return vec3(sin(a) * 1.02, 0.085, -cos(a) * 1.02); }
vec2 scene(vec3 p){
  vec2 r = vec2(band(plate(p), 1.02, vec2(0.135, 0.018)), 1.0);
  float a = band(ringA(p), 0.74, vec2(0.010, 0.045)); if (a < r.x) r = vec2(a, 2.0);
  float b = band(ringB(p), 0.58, vec2(0.010, 0.038)); if (b < r.x) r = vec2(b, 2.0);
  float c = length(p) - 0.27; if (c < r.x) r = vec2(c, 3.0);
  float d = length(plate(p) - beadAt()) - 0.075 * uIntro; if (d < r.x) r = vec2(d, 4.0);
  return r;
}
vec3 normalAt(vec3 p){ vec2 e = vec2(0.0015, -0.0015);
  return normalize(e.xyy * scene(p + e.xyy).x + e.yyx * scene(p + e.yyx).x + e.yxy * scene(p + e.yxy).x + e.xxx * scene(p + e.xxx).x); }
float studio(vec3 d){
  float top = smoothstep(0.15, 0.95, d.y) * 0.75;
  float key = smoothstep(0.80, 0.97, dot(d, normalize(vec3(-0.65, 0.7, 0.45)))) * 2.2;
  float strip = smoothstep(0.90, 0.99, dot(d, normalize(vec3(0.9, 0.25, 0.2)))) * 1.1;
  return 0.10 + top + key + strip + 0.18 * smoothstep(-0.2, -1.0, d.y);
}
vec3 shade(vec2 frag_){
  vec2 uv = (2.0 * frag_ - uRes) / min(uRes.x, uRes.y);
  float pitch = 0.86 + uLean.y; vec3 f = -vec3(0.0, sin(pitch), cos(pitch)); vec3 ro = -f * 5.0;
  vec3 r = vec3(1.0, 0.0, 0.0); vec3 u = cross(r, f); vec3 rd = normalize(f * 3.72 + r * uv.x + u * uv.y);
  vec3 bg = vec3(0.0353, 0.0353, 0.0431);
  float glow = exp(-dot(uv, uv) * 3.2) * 0.05; vec3 col = bg + vec3(0.84, 0.62, 0.30) * glow * uIntro * smoothstep(1.0, 0.6, length(uv));
  float bb = dot(ro, rd); float disc = bb * bb - dot(ro, ro) + 1.5; if (disc < 0.0) return col;
  float t = -bb - sqrt(disc); float far = -bb + sqrt(disc); float m = 0.0;
  for (int i = 0; i < 56; i++){ vec2 h = scene(ro + rd * t); if (h.x < 0.0012) { m = h.y; break; } t += h.x * 0.95; if (t > far) break; }
  if (m < 0.5) return col;
  vec3 p = ro + rd * t; vec3 n = normalAt(p); vec3 ref = reflect(rd, n); float fres = pow(1.0 - max(dot(-rd, n), 0.0), 4.0);
  float env = studio(ref); float ao = clamp(scene(p + n * 0.14).x / 0.14, 0.25, 1.0); float dif = max(dot(n, normalize(vec3(-0.5, 0.9, 0.4))), 0.0);
  vec3 brass = vec3(0.84, 0.61, 0.29);
  if (m < 1.5) {
    vec3 q = plate(p); vec3 nq = n; float a = atan(q.x, -q.z); float h = a / TAU * 24.0 + 12.0; float rad = length(q.xz) - 1.02;
    vec3 dark = vec3(0.115, 0.092, 0.060) * (0.45 + dif) + brass * env * 0.12;
    float top = step(0.6, nq.y);
    float near = abs(fract(h + 0.5) - 0.5) / 24.0 * TAU * 1.02; float big = 1.0 - step(0.02, abs(fract(h / 6.0 + 0.5) - 0.5) * 6.0 - 0.03);
    float tick = (1.0 - smoothstep(0.004, 0.010, near)) * smoothstep(mix(0.085, 0.02, big), mix(0.09, 0.025, big), rad);
    float lit = 0.0;
    for (int i = 0; i < ${MAX_ARCS}; i++){ vec2 k = uArcs[i]; lit = max(lit, step(k.x, h) * step(h, k.y)); }
    lit *= step(h, uIntro * 24.0) * (1.0 - smoothstep(0.070, 0.078, abs(rad + 0.035)));
    vec3 c = dark + vec3(0.75, 0.58, 0.34) * tick * 0.55 * top;
    c = mix(c, vec3(1.0, 0.77, 0.40) * (0.72 + 0.35 * env), lit * top);
    float rim = 1.0 - top; c += brass * env * 0.55 * rim;
    return c * mix(ao, 1.0, lit) + brass * fres * 0.4;
  }
  if (m > 3.5) return vec3(1.0, 0.95, 0.83) * (0.62 + 0.4 * dif) + fres * 0.3;
  return brass * (env * 1.05 + dif * 0.16) * ao + vec3(1.0, 0.86, 0.6) * fres * 0.45 * env;
}
void main(){
  vec3 c = vec3(0.0);
  for (int x = 0; x < ${aa}; x++) for (int y = 0; y < ${aa}; y++)
    c += shade(gl_FragCoord.xy + (vec2(float(x), float(y)) + 0.5) / float(${aa}) - 0.5);
  gl_FragColor = vec4(min(c / float(${aa * aa}), 1.0), 1.0);
}`;

const canDraw = () => {
  if (Platform.OS !== 'web') return true;
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
};

export function Dial({ size, classes }: { size: number; classes: { start_time: string; end_time: string }[] }) {
  const [mode, setMode] = useState<'wait' | 'gl' | 'image'>('wait');
  useEffect(() => setMode(canDraw() ? 'gl' : 'image'), []);
  const reduced = useReducedMotion(); const focused = useIsFocused();
  const live = useRef({ classes, reduced, focused }); live.current = { classes, reduced, focused };
  const aim = useRef({ x: 0, y: 0 }); const frame = useRef(0); const stopped = useRef(false);
  useEffect(() => { stopped.current = false; return () => { stopped.current = true; cancelAnimationFrame(frame.current); }; }, []);

  // Dense phone screens draw at a lower resolution and scale up, to save battery.
  const k = Platform.OS === 'web' ? 1 : Math.min(1, 1.6 / PixelRatio.get());

  const start = (gl: ExpoWebGLRenderingContext) => {
    const compile = (kind: number, src: string) => {
      const sh = gl.createShader(kind)!; gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader failed'); return sh;
    };
    try {
      const prog = gl.createProgram()!; gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, frag(PixelRatio.get() * k < 1.25 ? 2 : 1))); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link failed');
      gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const u = (n: string) => gl.getUniformLocation(prog, n);
      const at = { res: u('uRes'), t: u('uT'), intro: u('uIntro'), now: u('uNow'), lean: u('uLean'), arcs: u('uArcs') };
      let t = 0, intro = 0, x = 0, y = 0, last = 0, still = '';
      const draw = (ms: number) => {
        if (stopped.current) return; frame.current = requestAnimationFrame(draw);
        const st = live.current; if (!st.focused || (ms - last < 30 && intro >= 1)) return;
        const dt = Math.min(0.12, (ms - last) / 1000); last = ms;
        const d = new Date(); const now = d.getHours() + d.getMinutes() / 60; const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
        if (st.reduced) {
          const key = `${now}${w}${h}${JSON.stringify(st.classes)}`; if (key === still) return; still = key; intro = 1; x = y = 0;
        } else { t += dt; intro = Math.min(1, intro + dt / 1.8); x += (aim.current.x - x) * Math.min(1, dt * 5); y += (aim.current.y - y) * Math.min(1, dt * 5); }
        const arcs = new Float32Array(MAX_ARCS * 2).fill(-1);
        st.classes.slice(0, MAX_ARCS).forEach((c, i) => { arcs[i * 2] = hours(c.start_time); arcs[i * 2 + 1] = hours(c.end_time); });
        gl.viewport(0, 0, w, h); gl.uniform2f(at.res, w, h); gl.uniform1f(at.t, t); gl.uniform1f(at.intro, 1 - Math.pow(1 - intro, 3));
        gl.uniform1f(at.now, now); gl.uniform2f(at.lean, x, y); gl.uniform2fv(at.arcs, arcs); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.endFrameEXP();
      };
      frame.current = requestAnimationFrame(draw);
    } catch (e) { console.warn('3D dial unavailable:', e); setMode('image'); }
  };

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy), // vertical drags still scroll
    onPanResponderMove: (_, g) => { aim.current = { x: g.dx / 130, y: Math.max(-0.35, Math.min(0.35, g.dy / 300)) }; },
    onPanResponderRelease: () => { aim.current = { x: 0, y: 0 }; }, onPanResponderTerminate: () => { aim.current = { x: 0, y: 0 }; },
  }), []);

  const label = `Day dial. ${classes.length ? `${classes.length} ${classes.length === 1 ? 'class' : 'classes'} marked: ${classes.map(c => `${c.start_time} to ${c.end_time}`).join(', ')}.` : 'No classes today.'}`;
  const mark = (text: string, style: object) => <T v="small" style={[{ position: 'absolute', fontSize: 13 }, style]}>{text}</T>;
  return (
    <View {...pan.panHandlers} accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size * 0.92, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      {mode === 'gl' && <GLView onContextCreate={start} style={{ position: 'absolute', width: size * k, height: size * k, transform: [{ scale: 1 / k }] }} />}
      {mode === 'image' && <Image source={require('../assets/mark.png')} style={{ width: size * 0.6, height: size * 0.6 }} />}
      {mode !== 'image' && <>{mark('noon', { top: '7%' })}{mark('midnight', { bottom: '-2%' })}{mark('06', { left: 0, top: '45%' })}{mark('18', { right: 0, top: '45%' })}</>}
    </View>
  );
}
export default Dial;
