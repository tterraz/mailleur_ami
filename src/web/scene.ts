// Tricot en volume peint par WebGL : la surface des mailles d'abord (fond sombre de pres, mailles dessinees de loin), puis le fil,
// en rubans tournes vers l'oeil et ombres comme des cylindres. Le tampon de profondeur dit seul qui passe devant.

import type { Volume } from '../render/index.ts';
import { THICKNESS } from '../render/index.ts';

/** Vue : rotation (matrice 3 x 3 par lignes), pixels par largeur de maille, decalage du centre en pixels. */
export interface Camera {
  turn: readonly number[];
  scale: number;
  x: number;
  y: number;
}

/** Distance de l'oeil au centre, en rayons du tricot. */
export const EYE = 5;

/** Place sur la toile (pixels, depuis son centre, y vers le haut) et eloignement (grandit vers l'oeil). */
export function project(c: Camera, radius: number, x: number, y: number, z: number): [number, number, number] {
  const t = c.turn as [number, number, number, number, number, number, number, number, number];
  const near = t[6] * x + t[7] * y + t[8] * z;
  const s = c.scale / (1 - near / (EYE * radius));
  return [(t[0] * x + t[1] * y + t[2] * z) * s + c.x, (t[3] * x + t[4] * y + t[5] * z) * s + c.y, near];
}

const COMMON = `#version 300 es
precision highp float;
uniform mat3 turn; uniform float scale, radius; uniform vec2 shift, half_;
vec4 place(vec3 p) {
  float w = 1. - p.z / (${EYE}. * radius);
  return vec4((p.xy * scale + shift * w) / half_, -p.z / radius * .5 * w, w);
}`;

const SURFACE_VERTEX = `${COMMON}
layout(location=0) in vec3 corner; layout(location=1) in vec3 normal; layout(location=2) in vec4 color; layout(location=3) in vec3 cell;
uniform float inset;
out vec3 n; out vec4 tint; out vec2 uv; flat out float purl;
void main() {
  vec3 p = turn * corner; n = turn * normal;
  // Fond : du cote qu'on ne voit pas
  p -= n * sign(dot(n, vec3(0., 0., ${EYE}. * radius) - p)) * inset;
  tint = color; uv = cell.xy; purl = cell.z;
  gl_Position = place(p);
}`;
const SURFACE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 n; in vec4 tint; in vec2 uv; flat in float purl; out vec4 color;
uniform float far, fine;
void main() {
  vec3 m = normalize(n); bool back = m.z < 0.; if (back) m = -m;
  float light = .42 + .62 * max(0., dot(m, normalize(vec3(-.35, .5, .8))));
  if (far < .5) { if (tint.a > .5) discard; color = vec4(tint.rgb * .36 * light, 1.); return; }
  // Maille en V, ou bosses de l'envers
  float s = abs(uv.x - .5) * 2.;
  bool bumps = (purl > .5) != back;
  float d = bumps ? abs(fract(uv.y + .3 * s * s) - .5) * 2. : abs(fract(uv.y - s * .75) - .5) * 1.1 + .5 * smoothstep(.75, 1., s);
  float groove = mix(.92, 1.2 - .5 * d, fine);
  if (bumps) groove *= .9;
  color = vec4(tint.rgb * light * groove, 1.);
}`;

const YARN_VERTEX = `${COMMON}
layout(location=0) in vec2 side; layout(location=1) in vec4 a; layout(location=2) in vec4 b; layout(location=3) in vec4 c; layout(location=4) in vec4 d;
layout(location=5) in vec4 color; layout(location=6) in vec3 normal;
uniform float thick;
out vec3 n; out vec3 across; out vec3 tint; out float t; out float lit;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); n = across = tint = vec3(0.); t = lit = 0.;
  if (b.w < 0. && c.w < 0.) return;
  vec4 e = side.x < .5 ? b : c;
  vec3 along = turn * (side.x < .5 ? c.xyz - a.xyz : d.xyz - b.xyz);
  if (dot(along, along) < 1e-12) along = turn * (c.xyz - b.xyz);
  vec3 p = turn * e.xyz;
  vec3 o = cross(along, vec3(0., 0., ${EYE}. * radius) - p);
  o /= max(1e-6, length(o));
  across = o; n = turn * normal; tint = color.rgb; t = side.y;
  lit = e.w < 0. ? (side.x < .5 ? c.w : b.w) : e.w;
  if (n.z < 0.) lit = 1. - lit; // vu de l'envers, le relief s'inverse
  gl_Position = place(p + o * side.y * thick * .5);
}`;
const YARN_FRAGMENT = `#version 300 es
precision highp float;
in vec3 n; in vec3 across; in vec3 tint; in float t; in float lit; out vec4 color;
void main() {
  vec3 m = normalize(n); if (m.z < 0.) m = -m;
  float form = .58 + .55 * max(0., dot(m, normalize(vec3(-.35, .5, .8))));
  vec3 round_ = across * t + vec3(0., 0., 1.) * sqrt(max(0., 1. - t * t));
  float side = .72 + .4 * dot(round_, normalize(vec3(-.35, .5, .8)));
  float edge = 1. - .55 * smoothstep(.72, 1., abs(t));
  color = vec4(tint * form * side * edge * mix(.55, 1.12, lit), 1.);
}`;

type Rgb = readonly [number, number, number];

export class Scene {
  private readonly gl: WebGL2RenderingContext;
  private readonly surface: WebGLProgram;
  private readonly yarn: WebGLProgram;
  private readonly places = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private readonly buffers: WebGLBuffer[] = [];
  private volume: Volume | undefined;
  private surfaceArray: WebGLVertexArrayObject | null = null;
  private yarnArray: WebGLVertexArrayObject | null = null;
  private surfaceColor: WebGLBuffer | null = null;
  private yarnColor: WebGLBuffer | null = null;
  private segments = 0;

  /** Undefined si le navigateur ne sait pas faire de volume. */
  static on(canvas: HTMLCanvasElement): Scene | undefined {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    return gl ? new Scene(gl) : undefined;
  }

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.surface = this.program(SURFACE_VERTEX, SURFACE_FRAGMENT);
    this.yarn = this.program(YARN_VERTEX, YARN_FRAGMENT);
    gl.enable(gl.DEPTH_TEST);
  }

  /** Rend la carte graphique : une page n'a droit qu'a quelques toiles en volume. */
  release(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private program(vertex: string, fragment: string): WebGLProgram {
    const { gl } = this;
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type) as WebGLShader;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getAttachedShaders(p)?.map((s) => gl.getShaderInfoLog(s)).join('\n') || 'WebGL');
    }
    return p;
  }

  private buffer(data: AllowSharedBufferSource, usage: number): WebGLBuffer {
    const { gl } = this;
    const b = gl.createBuffer();
    this.buffers.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return b;
  }

  /** Change de tricot ; les couleurs suivent par `paint`. */
  load(v: Volume): void {
    const { gl } = this;
    for (const b of this.buffers.splice(0)) gl.deleteBuffer(b);
    gl.deleteVertexArray(this.surfaceArray);
    gl.deleteVertexArray(this.yarnArray);
    this.volume = v;
    const attribute = (at: number, size: number, type: number, normalized: boolean, stride: number, offset: number, each = 0): void => {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, type, normalized, stride, offset);
      gl.vertexAttribDivisor(at, each);
    };

    const n = v.patches.length;
    this.surfaceArray = gl.createVertexArray();
    gl.bindVertexArray(this.surfaceArray);
    this.buffer(v.corners, gl.STATIC_DRAW);
    attribute(0, 3, gl.FLOAT, false, 0, 0);
    const [normal, cell, index] = [new Float32Array(12 * n), new Float32Array(12 * n), new Uint32Array(6 * n)];
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 4; k++) {
        normal.set(v.normal.subarray(3 * i, 3 * i + 3), 12 * i + 3 * k);
        cell.set([k & 1, k >> 1, v.patches[i]?.purl ? 1 : 0], 12 * i + 3 * k);
      }
      index.set([0, 1, 2, 2, 1, 3].map((k) => 4 * i + k), 6 * i);
    }
    this.buffer(normal, gl.STATIC_DRAW);
    attribute(1, 3, gl.FLOAT, false, 0, 0);
    this.buffer(cell, gl.STATIC_DRAW);
    attribute(3, 3, gl.FLOAT, false, 0, 0);
    this.surfaceColor = this.buffer(new Uint8Array(16 * n), gl.DYNAMIC_DRAW);
    attribute(2, 4, gl.UNSIGNED_BYTE, true, 0, 0);
    const elements = gl.createBuffer();
    this.buffers.push(elements);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);

    this.yarnArray = gl.createVertexArray();
    gl.bindVertexArray(this.yarnArray);
    this.buffer(Float32Array.from([0, -1, 1, -1, 0, 1, 1, 1]), gl.STATIC_DRAW);
    attribute(0, 2, gl.FLOAT, false, 0, 0);
    this.segments = Math.max(0, v.tubes.patch.length - 3);
    this.buffer(v.tubes.at, gl.STATIC_DRAW);
    for (let k = 0; k < 4; k++) attribute(1 + k, 4, gl.FLOAT, false, 16, 16 * k, 1);
    this.buffer(v.tubes.normal, gl.STATIC_DRAW);
    attribute(6, 3, gl.FLOAT, false, 12, 12, 1);
    this.yarnColor = this.buffer(new Uint8Array(4 * v.tubes.patch.length), gl.DYNAMIC_DRAW);
    attribute(5, 4, gl.UNSIGNED_BYTE, true, 4, 4, 1);
    gl.bindVertexArray(null);
  }

  /** Couleur de chaque maille, de 0 a 255. */
  paint(color: (patch: number) => Rgb): void {
    const { gl, volume: v } = this;
    if (!v) return;
    const own = v.patches.map((_, i) => color(i));
    const surface = new Uint8Array(16 * own.length);
    own.forEach((c, i) => {
      for (let k = 0; k < 4; k++) surface.set([...c, v.patches[i]?.open ? 255 : 0], 16 * i + 4 * k);
    });
    const yarn = new Uint8Array(4 * v.tubes.patch.length);
    v.tubes.patch.forEach((p, i) => yarn.set(own[p] as Rgb, 4 * i));
    for (const [b, data] of [[this.surfaceColor, surface], [this.yarnColor, yarn]] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    }
  }

  private set(p: WebGLProgram, name: string): WebGLUniformLocation | null {
    let known = this.places.get(p);
    if (!known) this.places.set(p, (known = new Map()));
    if (!known.has(name)) known.set(name, this.gl.getUniformLocation(p, name));
    return known.get(name) ?? null;
  }

  /** Peint la vue ; `ratio` : pixels de l'ecran par pixel de la page ; `yarn` : fil dessine, sinon surface seule ;
   * `paper` : fond blanc. */
  draw(c: Camera, ratio: number, yarn: boolean, paper = false): void {
    const { gl, volume: v } = this;
    const { width, height } = gl.canvas;
    gl.viewport(0, 0, width, height);
    const back = paper ? 1 : 0;
    gl.clearColor(back, back, back, back);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!v) return;
    const use = (p: WebGLProgram): void => {
      gl.useProgram(p);
      gl.uniformMatrix3fv(this.set(p, 'turn'), true, c.turn);
      gl.uniform1f(this.set(p, 'scale'), c.scale * ratio);
      gl.uniform1f(this.set(p, 'radius'), v.radius);
      gl.uniform2f(this.set(p, 'shift'), c.x * ratio, c.y * ratio);
      gl.uniform2f(this.set(p, 'half_'), width / 2, height / 2);
    };
    use(this.surface);
    gl.uniform1f(this.set(this.surface, 'inset'), yarn ? 0.24 : 0);
    gl.uniform1f(this.set(this.surface, 'far'), yarn ? 0 : 1);
    gl.uniform1f(this.set(this.surface, 'fine'), Math.min(1, Math.max(0, (c.scale * ratio - 2) / 4)));
    gl.bindVertexArray(this.surfaceArray);
    gl.drawElements(gl.TRIANGLES, 6 * v.patches.length, gl.UNSIGNED_INT, 0);
    if (yarn) {
      use(this.yarn);
      gl.uniform1f(this.set(this.yarn, 'thick'), THICKNESS * 1.15);
      gl.bindVertexArray(this.yarnArray);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.segments);
    }
    gl.bindVertexArray(null);
  }
}
