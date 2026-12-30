import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  type Vector3,
} from "three";
import type { Show } from "../show";
import { TAU, paint, prop, seeded, type Kit } from "./toon";
import { pointsMaterial } from "./points";

// The night the present lands in: sky, stars, hills, pines, and the
// falling snow.

const SNOW_BOX = { x: 26, y: 13, z: 20 };

function createSky() {
  return new Mesh(
    new SphereGeometry(60, 24, 16),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          float h = normalize(vDir).y;
          vec3 low = vec3(0.060, 0.115, 0.29), mid = vec3(0.017, 0.040, 0.135), top = vec3(0.005, 0.012, 0.055);
          vec3 c = mix(low, mid, smoothstep(0.0, 0.2, h));
          gl_FragColor = vec4(mix(c, top, smoothstep(0.15, 0.6, h)), 1.0);
          #include <colorspace_fragment>
          // A touch of noise, or a dark gradient shows bands.
          gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 200.0;
        }`,
    }),
  );
}

function createGround() {
  const ground = new Mesh(
    new CircleGeometry(40, 64).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      uniforms: { uGift: { value: new Vector2() }, uGlow: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uGift; uniform float uGlow; varying vec2 vP;
        void main() {
          float d = length(vP * vec2(1.0, 1.15));
          vec3 c = mix(vec3(0.090, 0.165, 0.40), vec3(0.040, 0.080, 0.23), smoothstep(3.0, 20.0, d));
          // Warm light from the present, fading out across the snow around it.
          float s = length(vP - uGift);
          c = mix(c, vec3(1.0, 0.60, 0.15), uGlow * exp(-s * s / 4.5));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 200.0;
        }`,
    }),
  );
  return ground;
}

const PINE_SIDES = 9;

/**
 * Snow lying on a cone `r` wide and `h` tall, centred at `y`: a thick shell
 * from `from` to `to` of the way down its slope, with scalloped edges.
 */
function snowOn(r: number, h: number, y: number, from: number, to: number, wave: number) {
  const geo = new CylinderGeometry(1, 1, 1, PINE_SIDES * 6, 3, true);
  const at = geo.attributes.position;
  const thick = 0.045;
  for (let i = 0; i < at.count; i++) {
    const turn = Math.atan2(at.getX(i), at.getZ(i));
    const row = Math.round((0.5 - at.getY(i)) * 3);
    // The cone has flat sides, so follow them.
    const side = TAU / PINE_SIDES;
    const flat = Math.cos(side / 2) / Math.cos((((turn % side) + side) % side) - side / 2);
    const top = from && from + wave * Math.abs(Math.sin(turn * 3.5 + 1));
    const bottom = to - wave * Math.abs(Math.sin(turn * 4.5));
    // Out of the slope, along it, and back in.
    const down = [top, top + 0.05, bottom - 0.02, bottom][row];
    const out = row === 1 || row === 2 ? thick : -0.01;
    const radius = Math.max(0, r * down * flat + out);
    at.setXYZ(i, Math.sin(turn) * radius, y + h / 2 - h * down + (row === 0 && !from ? thick * 2 : out), Math.cos(turn) * radius);
  }
  geo.computeVertexNormals();
  return paint(geo, "#d3e0f8");
}

function pine(x: number, z: number, scale: number, turn: number) {
  const pieces = [paint(new CylinderGeometry(0.12, 0.16, 0.5, 8).translate(0, 0.25, 0), "#4a3540")];
  [[0.95, 1.15, 0.95], [0.75, 1, 1.6], [0.52, 0.85, 2.2]].forEach(([r, h, y], tier) => {
    pieces.push(paint(new ConeGeometry(r, h, PINE_SIDES).translate(0, y, 0), "#17474f"));
    // Snow lies where it can land: on the branch ends, clear of the tier
    // above, and over the tip.
    pieces.push(snowOn(r, h, y, 0.76, 1.02, 0.07));
    if (tier === 2) pieces.push(snowOn(r, h, y, 0, 0.5, 0.14));
  });
  return pieces.map((geo) => geo.rotateY(turn).scale(scale, scale, scale).translate(x, 0, z));
}

function createPlaces(kit: Kit) {
  const group = new Group();
  const hill = (x: number, z: number, r: number, h: number, color: string) => paint(new SphereGeometry(1, 32, 12, 0, TAU, 0, Math.PI / 2).scale(r, h, r * 0.5).translate(x, -0.1, z), color);
  group.add(
    prop(kit, [
      hill(-13, -21, 13, 4.2, "#1d3068"),
      hill(9, -24, 16, 5, "#192a5c"),
      hill(1, -17, 9, 1.7, "#263c7b"),
      hill(17, -16, 9, 2.6, "#263c7b"),
    ]),
    prop(kit, [
      ...pine(-4.3, -5.5, 1.25, 0.2),
      ...pine(-6.4, -7.5, 1.6, 0.9),
      ...pine(-2.5, -9.5, 1.15, 0.5),
      ...pine(-9.5, -9, 1.5, 0.1),
      ...pine(3.6, -7, 1.1, 0.7),
      ...pine(5.6, -5.8, 1.45, 0.3),
      ...pine(8.2, -8.2, 1.75, 1.1),
      ...pine(11, -10, 1.4, 0.4),
      ...pine(1.4, -12, 1.05, 0.6),
    ]),
  );
  return group;
}

function createStars(low: boolean) {
  const random = seeded(31);
  const count = low ? 160 : 320;
  const at = new Float32Array(count * 3);
  const size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const turn = (random() - 0.5) * 2.6;
    const h = 0.1 + random() * 0.75;
    const flat = Math.sqrt(1 - h * h);
    at.set([Math.sin(turn) * flat * 55, h * 55, -Math.cos(turn) * flat * 55], i * 3);
    size[i] = 0.1 + random() ** 3 * 0.28;
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(at, 3));
  geo.setAttribute("aSize", new BufferAttribute(size, 1));
  return new Points(geo, pointsMaterial("#cfe0ff", { blending: AdditiveBlending }));
}

function createSnow(low: boolean) {
  const random = seeded(4);
  const count = low ? 420 : 1000;
  const at = new Float32Array(count * 3);
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    at.set([(random() - 0.5) * SNOW_BOX.x, random() * SNOW_BOX.y, 7.5 - random() * SNOW_BOX.z], i * 3);
    rand.set([random(), random(), random(), random()], i * 4);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(at, 3));
  geo.setAttribute("aRand", new BufferAttribute(rand, 4));
  const snow = new Points(
    geo,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uPx: { value: 1000 }, uTime: { value: 0 }, uSnow: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 aRand; uniform float uPx, uTime, uSnow;
        varying float vHex; varying float vAlpha; varying float vTurn;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - uTime * (0.55 + aRand.x * 0.75), ${SNOW_BOX.y.toFixed(1)}) - 0.4;
          p.x += sin(uTime * (0.4 + aRand.y * 0.6) + aRand.z * 6.28) * 0.35;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          // One flake in fifteen is a little honeycomb.
          vHex = step(0.935, aRand.w);
          vTurn = aRand.z * 6.28 + uTime * (aRand.y - 0.5) * 1.6;
          gl_PointSize = min((0.05 + aRand.w * 0.05 + vHex * 0.07) * uPx / -mv.z, 34.0);
          // It thickens as it starts, and fades out rather than popping at the camera or the ground.
          vAlpha = smoothstep(0.0, 0.12, uSnow - aRand.y * 0.88) * smoothstep(1.2, 4.0, -mv.z) * smoothstep(-0.35, 0.3, p.y);
        }`,
      fragmentShader: /* glsl */ `
        varying float vHex; varying float vAlpha; varying float vTurn;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float dot_ = smoothstep(0.5, 0.3, length(p));
          float c = cos(vTurn), s = sin(vTurn);
          p = abs(mat2(c, -s, s, c) * p);
          float h = max(p.x * 0.866 + p.y * 0.5, p.y);
          float hex = smoothstep(0.42, 0.38, h) * smoothstep(0.24, 0.28, h);
          gl_FragColor = vec4(mix(vec3(0.92, 0.96, 1.0), vec3(1.0, 0.86, 0.5), vHex), mix(dot_ * 0.85, hex, vHex) * vAlpha);
          if (gl_FragColor.a < 0.01) discard;
        }`,
    }),
  );
  snow.frustumCulled = false;
  return snow;
}

// Snow thrown out by the landing: low and wide, then settling.
function createPuff(low: boolean) {
  const random = seeded(12);
  const count = low ? 46 : 90;
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) rand.set([random() * TAU, random(), random(), random()], i * 4);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute("aRand", new BufferAttribute(rand, 4));
  const puff = new Points(
    geo,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uPx: { value: 1000 }, uPuff: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 aRand; uniform float uPx, uPuff; varying float vShade;
        void main() {
          float t = clamp(uPuff * (1.0 + aRand.w * 0.35), 0.0, 1.0);
          float out_ = 1.0 - pow(1.0 - t, 3.0);
          float r = 0.95 + out_ * (0.5 + aRand.y * 1.5);
          vec3 p = vec3(cos(aRand.x) * r, 0.08 + (0.25 + aRand.z * 1.0) * sin(min(t * 1.25, 1.0) * 3.1416), sin(aRand.x) * r * 0.9);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (0.18 + aRand.w * 0.42) * (1.0 - t * t) * smoothstep(0.0, 0.06, t) * uPx / -mv.z;
          vShade = aRand.y;
        }`,
      fragmentShader: /* glsl */ `
        varying float vShade;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d > 0.5) discard;
          // Lit on top, one flat step of shade underneath.
          float shade = step(0.1 + 0.1 * vShade, length(p + vec2(0.1, 0.16)) - 0.28);
          gl_FragColor = vec4(mix(vec3(0.98, 0.98, 1.0), vec3(0.72, 0.81, 0.96), shade), smoothstep(0.5, 0.46, d));
        }`,
    }),
  );
  puff.frustumCulled = false;
  return puff;
}

export function createWinter(kit: Kit, low: boolean) {
  const root = new Group();
  const [sky, stars, ground, places, snow, puff] = [createSky(), createStars(low), createGround(), createPlaces(kit), createSnow(low), createPuff(low)];
  sky.renderOrder = -2;
  stars.renderOrder = -1;
  snow.renderOrder = 2;
  root.add(sky, stars, ground, places, snow, puff);
  const uniforms = (points: Points) => (points.material as ShaderMaterial).uniforms;

  return {
    root,
    resize(px: number) {
      for (const points of [stars, snow, puff]) uniforms(points).uPx.value = px;
    },
    /** `gift`: where the present is, for the light it throws on the snow. */
    update(show: Show, time: number, gift: Vector3) {
      uniforms(snow).uTime.value = time;
      uniforms(snow).uSnow.value = show.snow;
      uniforms(puff).uPuff.value = show.puff;
      puff.visible = show.puff > 0 && show.puff < 1;
      const g = (ground.material as ShaderMaterial).uniforms;
      g.uGift.value.set(gift.x, gift.z);
      // Comes up as the present lands, and brightens when it opens.
      const near = show.drop > 0 ? Math.max(0, 1 - gift.y / 4) ** 2 : 0;
      g.uGlow.value = near * (0.6 + 0.3 * show.glow);
    },
  };
}
