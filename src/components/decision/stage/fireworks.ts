import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Points, ShaderMaterial, Vector2 } from "three";
import { layoutLines, measurer, sampleText } from "./lettering";
import { disposeAll, seeded } from "./toon";

// Fireworks drawn flat on the sky: the group is scaled so one unit is one CSS
// px from the middle of the screen, which is how they line up above the
// letter. Every spark is a function of the clock alone, so there's nothing to
// simulate and the GPU does all of it.

const PARTY = ["#ffcf5e", "#ff8fc0", "#a78bfa", "#62c0f5", "#ffffff", "#ff9f6b"];

const FRAGMENT = /* glsl */ `
  varying vec3 vColor; varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = smoothstep(0.5, 0.18, d);
    float halo = pow(max(0.0, 1.0 - d), 2.2) * 0.55;
    vec3 c = mix(vColor, vec3(1.0), core * 0.22);
    gl_FragColor = vec4(c * (core + halo) * vAlpha, 1.0);
    #include <colorspace_fragment>
  }`;

const base = { transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, fragmentShader: FRAGMENT };

const LETTER_VERTEX = /* glsl */ `
  attribute vec2 aSpot; attribute vec2 aBurst; attribute float aStart; attribute vec4 aRand; attribute vec3 aColor;
  uniform float uClock, uSize, uDot, uDpr, uFloor; uniform vec2 uAt; uniform vec3 uColor;
  varying vec3 vColor; varying float vAlpha;
  void main() {
    float t = uClock - aStart;
    vec2 center = uAt + aBurst * uSize;
    vec2 spot = uAt + aSpot * uSize;
    vec2 p; float size = uDot; vAlpha = 0.0;

    // The rocket: a few of the sparks, strung out behind one another.
    float up = clamp((t - aRand.x * 0.16) / 0.55 + 1.0, 0.0, 1.0);
    vec2 launch = vec2(center.x + (aRand.y - 0.5) * 5.0, mix(uFloor, center.y, 1.0 - pow(1.0 - up, 2.0)));
    float tail = step(aRand.z, 0.14) * step(0.001, up) * step(t, 0.0);

    // The burst, then every spark finds its place in the letter.
    float open = 1.0 - exp(-max(t, 0.0) * 5.0);
    float a = aRand.x * 6.2831;
    vec2 flung = center + vec2(cos(a), sin(a)) * uSize * (0.35 + 0.75 * sqrt(aRand.y)) * open - vec2(0.0, uSize * 0.22 * t * t);
    float home = smoothstep(0.0, 1.0, (t - 0.42 - aRand.w * 0.3) / 0.75);
    p = mix(flung, spot, home);

    // Twinkle while it holds.
    float twinkle = 0.82 + 0.3 * sin(uClock * (3.0 + aRand.y * 5.0) + aRand.x * 40.0);
    // Then let go, a few at a time, and fall as embers.
    float fall = max(0.0, uClock - 10.5 - aRand.z * 2.0 - aRand.w * 0.6);
    p += vec2(sin(fall * 3.0 + aRand.x * 20.0) * 6.0 * fall, -26.0 * fall * fall - 10.0 * fall);
    float ember = 1.0 - smoothstep(0.2, 1.7, fall);

    if (t < 0.0) { p = launch; vAlpha = tail * (1.0 - aRand.x * 0.7); size *= 1.1; }
    else {
      vAlpha = mix(1.0, twinkle, home) * ember;
      size *= mix(1.5 - open * 0.3, 0.9 + 0.35 * step(0.93, aRand.y) * twinkle, home) * mix(0.6, 1.0, ember);
    }
    vColor = mix(aColor, mix(uColor, vec3(1.0, 0.45, 0.12), smoothstep(0.0, 1.0, fall)), t < 0.0 ? 0.6 : home);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
    gl_PointSize = size * uDpr * step(0.002, vAlpha);
  }`;

const SHELL_VERTEX = /* glsl */ `
  attribute vec2 aAt; attribute float aStart; attribute vec4 aRand; attribute vec3 aColor;
  uniform float uClock, uDpr, uReach; uniform vec2 uHalf;
  varying vec3 vColor; varying float vAlpha;
  void main() {
    float t = uClock - aStart;
    vec2 center = aAt * uHalf;
    float a = aRand.x * 6.2831;
    float rise = clamp((t - aRand.z * 0.18) / 0.6 + 1.0, 0.0, 1.0);
    vec2 up = vec2(center.x, mix(-uHalf.y, center.y, 1.0 - pow(1.0 - rise, 2.0)));
    float r = uReach * (0.25 + 0.75 * sqrt(aRand.y)) * (1.0 - exp(-max(t, 0.0) * 3.2));
    vec2 p = t < 0.0 ? up : center + vec2(cos(a), sin(a)) * r - vec2(0.0, uReach * 0.22 * t * t);
    float life = 1.0 - smoothstep(0.5, 1.7, t + aRand.w * 0.5);
    vAlpha = t < 0.0 ? step(aRand.y, 0.2) * step(0.001, rise) * 0.6 : life * (0.7 + 0.3 * sin(uClock * 22.0 + aRand.x * 30.0)) * 0.95;
    vColor = aColor;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
    gl_PointSize = (5.5 + aRand.w * 6.0) * uDpr * (0.5 + 0.5 * life) * step(0.002, vAlpha);
  }`;

const FIRST = 0.65;

function spots(count: number) {
  const geo = new BufferGeometry();
  // Unused, but three counts the points by it.
  geo.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
  return geo;
}

function createShells(low: boolean) {
  const random = seeded(99);
  const shells = low ? 12 : 20;
  const each = low ? 60 : 110;
  const total = shells * each;
  const [at, start, rand, color] = [new Float32Array(total * 2), new Float32Array(total), new Float32Array(total * 4), new Float32Array(total * 3)];
  for (let s = 0; s < shells; s++) {
    // Left and right by turns, mostly clear of the words in the middle.
    const x = (s % 2 ? 1 : -1) * (0.35 + random() * 0.55);
    const y = 0.12 + random() * 0.7;
    const when = s < 3 ? FIRST + s * 0.22 : FIRST + 1.2 + ((s - 3) / (shells - 3)) * 9 + random() * 0.4;
    const tint = new Color(PARTY[s % PARTY.length]);
    for (let i = s * each; i < (s + 1) * each; i++) {
      at.set([x, y], i * 2);
      start[i] = when;
      rand.set([random(), random(), random(), random()], i * 4);
      color.set([tint.r, tint.g, tint.b], i * 3);
    }
  }
  const geo = spots(total);
  geo.setAttribute("aAt", new BufferAttribute(at, 2));
  geo.setAttribute("aStart", new BufferAttribute(start, 1));
  geo.setAttribute("aRand", new BufferAttribute(rand, 4));
  geo.setAttribute("aColor", new BufferAttribute(color, 3));
  const points = new Points(
    geo,
    new ShaderMaterial({ ...base, vertexShader: SHELL_VERTEX, uniforms: { uClock: { value: 0 }, uDpr: { value: 1 }, uReach: { value: 140 }, uHalf: { value: new Vector2(1, 1) } } }),
  );
  points.frustumCulled = false;
  points.renderOrder = 3;
  return points;
}

export type FireworksView = { width: number; height: number; dpr: number; /** The sky above the letter, px from the top of the screen. */ top: number; bottom: number };

export function createFireworks(low: boolean) {
  const root = new Group();
  root.visible = false;
  const shells = createShells(low);
  const words = new Group();
  root.add(shells, words);

  return {
    root,
    /** Sets the words in the sky above the letter. Called again on resize. */
    write(name: string | null, family: string, view: FireworksView) {
      disposeAll(words);
      words.clear();
      const area = { width: view.width, height: view.bottom - view.top };
      const lines = layoutLines(name, area, measurer(family));
      let from = FIRST;
      lines.forEach((line, n) => {
        const random = seeded(50 + n);
        const letters = Array.from(line.text).length;
        const bursts = n === 0 ? 8 : Math.min(4, Math.max(1, Math.round(letters / 2.5)));
        const budget = n === 0 ? (low ? 1300 : 2400) : Math.min(low ? 1000 : 1700, letters * (low ? 130 : 210));
        const { at, burst, centers } = sampleText(line.text, family, budget, bursts, random);
        const total = at.length / 2;
        if (!total) return;

        const [center, start, rand, color] = [new Float32Array(total * 2), new Float32Array(total), new Float32Array(total * 4), new Float32Array(total * 3)];
        const stagger = n === 0 ? 0.14 : 0.2;
        const tints = centers.map((_, i) => new Color(PARTY[(i + n * 2) % PARTY.length]));
        for (let i = 0; i < total; i++) {
          const b = burst[i];
          center.set([centers[b], (b % 2 ? 0.12 : -0.08)], i * 2);
          start[i] = from + b * stagger;
          rand.set([random(), random(), random(), random()], i * 4);
          color.set([tints[b].r, tints[b].g, tints[b].b], i * 3);
        }
        from += bursts * stagger + 0.25;

        const geo = spots(total);
        geo.setAttribute("aSpot", new BufferAttribute(at, 2));
        geo.setAttribute("aBurst", new BufferAttribute(center, 2));
        geo.setAttribute("aStart", new BufferAttribute(start, 1));
        geo.setAttribute("aRand", new BufferAttribute(rand, 4));
        geo.setAttribute("aColor", new BufferAttribute(color, 3));
        const y = view.height / 2 - (view.top + line.y);
        // Dots sized to their spacing, which shrinks with the text.
        const spacing = line.size * Math.sqrt((0.3 * letters) / total);
        const points = new Points(
          geo,
          new ShaderMaterial({
            ...base,
            vertexShader: LETTER_VERTEX,
            uniforms: {
              uClock: shellUniforms(shells).uClock,
              uDpr: { value: view.dpr },
              uSize: { value: line.size },
              uDot: { value: Math.max(1.8, spacing * 1.75) },
              uFloor: { value: -view.height / 2 },
              uAt: { value: new Vector2(0, y) },
              uColor: { value: new Color(n === 0 ? "#ffc53d" : "#d9f0ff") },
            },
          }),
        );
        points.frustumCulled = false;
        points.renderOrder = 4;
        words.add(points);
      });

      const u = shellUniforms(shells);
      u.uDpr.value = view.dpr;
      u.uHalf.value.set(view.width / 2, view.height / 2);
      u.uReach.value = Math.min(190, Math.max(90, Math.min(view.width, view.height) * 0.2));
    },
    update(clock: number) {
      root.visible = clock > 0;
      shellUniforms(shells).uClock.value = clock;
    },
  };
}

const shellUniforms = (points: Points) => (points.material as ShaderMaterial).uniforms;

