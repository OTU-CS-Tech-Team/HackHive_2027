import {
  AdditiveBlending,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Path,
  TextureLoader,
  BoxGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Show } from "../show";
import { CREAM, HONEY, HONEY_LIGHT, INK, mix, paint, prop, smooth, type Kit } from "./toon";

// The present, standing on y = 0. Everything it does is read off the Show.

export const BOX = { w: 1.8, h: 1.35 };
const LID = { w: 2, h: 0.34 };
const BAND = 0.34; // ribbon width
const RIBBON = "#16465f";
const RIBBON_LIGHT = "#1d5a78";

// One loop of the bow: a teardrop band lying on its side, its point at the knot.
function bowLoop() {
  const outer = new Shape().moveTo(0, 0).bezierCurveTo(0.25, 0.5, 0.85, 0.62, 0.86, 0.22).bezierCurveTo(0.86, -0.1, 0.4, -0.12, 0, 0);
  const hole = new Path().moveTo(0.2, 0.1).bezierCurveTo(0.36, 0.36, 0.72, 0.42, 0.72, 0.2).bezierCurveTo(0.72, 0.03, 0.42, 0.02, 0.2, 0.1);
  outer.holes.push(hole);
  return new ExtrudeGeometry(outer, { depth: 0.24, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -0.12);
}

function bowTail() {
  const s = new Shape().moveTo(0, 0.03).quadraticCurveTo(0.4, 0.12, 0.74, -0.06).lineTo(0.66, -0.14).lineTo(0.72, -0.24).quadraticCurveTo(0.36, -0.02, 0, -0.06);
  return new ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.1);
}

export function createGift(kit: Kit) {
  const root = new Group();
  const body = new Group();
  root.add(body);
  body.add(prop(kit, [paint(new RoundedBoxGeometry(BOX.w, BOX.h, BOX.w, 3, 0.07).translate(0, BOX.h / 2, 0), HONEY)]));

  // The logo, a medal on the front. It stays put when the ribbon goes.
  const medal = prop(kit, [paint(new CylinderGeometry(0.5, 0.5, 0.05, 40).rotateX(Math.PI / 2), CREAM)]);
  medal.position.set(0, BOX.h / 2 - 0.05, BOX.w / 2 + 0.05);
  const logo = new TextureLoader().load("/decision/logo.webp");
  logo.colorSpace = SRGBColorSpace;
  logo.anisotropy = 8;
  const face = new Mesh(new CircleGeometry(0.47, 48), new MeshBasicMaterial({ map: logo, transparent: true }));
  face.position.z = 0.03;
  medal.add(face);
  body.add(medal);

  // Light filling the open box, seen once the lid is off.
  const light = new Mesh(new PlaneGeometry(BOX.w - 0.2, BOX.w - 0.2).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#fff3c4" }));
  light.position.y = BOX.h + 0.004;
  light.visible = false;
  body.add(light);

  // Ribbon down each side, sliding to the ground as it comes loose.
  const straps = [0, 1, 2, 3].map((side) => {
    const turn = new Group();
    turn.rotation.y = (side * Math.PI) / 2;
    const strap = prop(kit, [paint(new BoxGeometry(BAND, BOX.h, 0.03).translate(0, BOX.h / 2, 0), RIBBON)]);
    strap.position.z = BOX.w / 2 + 0.012;
    turn.add(strap);
    body.add(turn);
    return strap;
  });

  const lid = new Group();
  lid.add(prop(kit, [paint(new RoundedBoxGeometry(LID.w, LID.h, LID.w, 3, 0.07).translate(0, LID.h / 2, 0), HONEY_LIGHT)]));
  body.add(lid);

  // Ribbon over the lid: four arms from the knot out and down the edge.
  const arms = [0, 1, 2, 3].map((side) => {
    const turn = new Group();
    turn.rotation.y = (side * Math.PI) / 2;
    const arm = prop(kit, [
      paint(new BoxGeometry(BAND, 0.03, LID.w / 2).translate(0, LID.h + 0.012, LID.w / 4), RIBBON),
      paint(new BoxGeometry(BAND, LID.h + 0.02, 0.03).translate(0, LID.h / 2, LID.w / 2 + 0.012), RIBBON),
    ]);
    turn.add(arm);
    lid.add(turn);
    return arm;
  });

  const bow = new Group();
  bow.position.y = LID.h + 0.05;
  lid.add(bow);
  const sides = [1, -1].map((side) => {
    const half = new Group();
    // Turned, not mirrored: a mirrored copy would turn the ink line inside out.
    if (side < 0) half.rotation.y = Math.PI;
    const loop = prop(kit, [paint(bowLoop(), RIBBON_LIGHT)]);
    const tail = prop(kit, [paint(bowTail(), RIBBON)]);
    tail.rotation.y = -0.5;
    tail.position.z = 0.08;
    half.add(loop, tail);
    bow.add(half);
    return { loop, tail };
  });
  const knot = prop(kit, [paint(new SphereGeometry(0.15, 20, 14).scale(1, 0.95, 1.1).translate(0, 0.08, 0), RIBBON_LIGHT)]);
  bow.add(knot);

  // The glow: a soft shaft of light standing in the box.
  const beam = new Mesh(
    new CylinderGeometry(1.75, 0.8, 4.2, 40, 1, true).translate(0, 2.1, 0),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { uGlow: { value: 0 } },
      vertexShader: /* glsl */ `
        varying float vH; varying vec3 vN; varying vec3 vV;
        void main() {
          vH = position.y / 4.2;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uGlow; varying float vH; varying vec3 vN; varying vec3 vV;
        void main() {
          float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
          float a = edge * pow(1.0 - vH, 1.7) * 0.95 * uGlow;
          gl_FragColor = vec4(vec3(1.0, 0.72, 0.28) * a, a);
        }`,
    }),
  );
  beam.position.y = BOX.h;
  body.add(beam);

  // The letter while it's still in the scene. The overlay's HTML takes over
  // once it's clear of the box.
  const paper = new Group();
  const sheet = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: "#ffffff" }));
  const edge = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: INK }));
  edge.position.z = -0.01;
  paper.add(edge, sheet);
  body.add(paper);

  return {
    root,
    paper,
    /** `aspect` is the HTML letter's width over its height. */
    update(show: Show, time: number, aspect: number) {
      const sq = show.squash;
      body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);

      // Every couple of seconds, a quick shake that dies away.
      const beat = time % 2.2;
      const wiggle = show.waiting * (beat < 0.7 ? Math.sin(beat * 32) * (1 - beat / 0.7) ** 1.5 : 0);
      body.rotation.z = wiggle * 0.075;
      body.rotation.y = wiggle * 0.05;
      lid.position.set(0, BOX.h - 0.06 + Math.abs(wiggle) * 0.06, 0);

      // The loops let go one after the other and slip away through the knot.
      sides.forEach(({ loop, tail }, i) => {
        const t = smooth(i * 0.18, 0.72 + i * 0.18, show.bow);
        loop.scale.set(mix(1, 0.3, t), mix(1, 0.16, t), 1);
        loop.rotation.z = mix(0, -0.35, t);
        tail.scale.set(mix(1, 1.75, t), mix(1, 0.6, t), 1);
        tail.rotation.z = Math.sin(t * Math.PI) * 0.3;
      });
      knot.scale.setScalar(mix(1, 0.25, smooth(0.55, 1, show.bow)));
      const gone = smooth(0, 0.6, show.ribbon);
      bow.scale.setScalar(Math.max(0.001, 1 - gone));
      bow.visible = gone < 1;
      arms.forEach((arm) => {
        // Pulled outward, over the edge and down.
        const t = smooth(0, 0.7, show.ribbon);
        arm.scale.set(1, 1, 1);
        arm.position.y = -t * 0.02;
        arm.children.forEach((mesh) => mesh.scale.set(1 - t * 0.9, 1, 1));
        arm.visible = t < 0.98;
      });
      straps.forEach((strap) => {
        const t = smooth(0.25, 1, show.ribbon);
        strap.scale.y = Math.max(0.001, 1 - t);
        strap.position.z = BOX.w / 2 + 0.012 + t * 0.12;
        strap.visible = t < 0.99;
      });

      // The lid pops up, tips over and lands upside down in the snow.
      const l = show.lid;
      if (l > 0) {
        lid.position.set(l * l * 3, mix(BOX.h - 0.06, LID.h + 0.02, l * l) + Math.sin(l * Math.PI) * 1.9, -l * 1.5);
        lid.rotation.set(Math.sin(l * Math.PI) * -0.5, l * 0.6, -l * Math.PI);
      } else lid.rotation.set(0, 0, 0);

      light.visible = l > 0;
      (beam.material as ShaderMaterial).uniforms.uGlow.value = show.glow * (0.92 + 0.08 * Math.sin(time * 2.3));
      beam.visible = show.glow > 0;

      // Sized to match the letter, but always narrow enough to come out of the box.
      const w = Math.min(BOX.w - 0.4, 1.75 * aspect);
      const h = w / aspect;
      paper.visible = show.paper > 0 && show.letter === 0;
      paper.position.set(0, mix(BOX.h - h / 2 - 0.05, BOX.h + h / 2 + 0.35, show.paper), 0);
      paper.rotation.z = Math.sin(show.paper * Math.PI) * 0.05;
      sheet.scale.set(w, h, 1);
      edge.scale.set(w + 0.05, h + 0.05, 1);
    },
  };
}

export type Gift = ReturnType<typeof createGift>;
