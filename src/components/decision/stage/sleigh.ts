import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CapsuleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Points,
  QuadraticBezierCurve3,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type Object3D,
} from "three";
import type { Show } from "../show";
import { DROP_AT } from "../show";
import { along, CREAM, HONEY, INK, SKY, TAU, paint, prop, seeded, smooth, type Kit } from "./toon";
import { pointsMaterial } from "./points";

// A sleigh pulled by three bees side by side, each on its own rope. It flies
// left to right, so everything here is built facing +x.

// Where each bee flies: how far ahead of the sleigh, how high, and how far
// across toward us. We see them from the side, so the far one flies higher and
// the near one lower, or they'd hide each other. `hitch` is where its rope is
// tied across the sleigh's front.
const TEAM = [
  { ahead: 2.75, up: 0.95, across: -0.75, hitch: -0.4 },
  { ahead: 3.45, up: 0.32, across: 0, hitch: 0 },
  { ahead: 3.4, up: -0.32, across: 0.75, hitch: 0.4 },
];
const HITCH = new Vector3(0.98, 0.42, 0);

function sleighShape() {
  const s = new Shape();
  s.moveTo(-0.95, 0.95).quadraticCurveTo(-1.12, 0.3, -0.75, 0.05).lineTo(0.62, 0.05).quadraticCurveTo(0.98, 0.08, 1.02, 0.62);
  s.quadraticCurveTo(0.8, 0.44, 0.5, 0.46).quadraticCurveTo(0.05, 0.42, -0.25, 0.5).quadraticCurveTo(-0.62, 0.62, -0.7, 1.02).quadraticCurveTo(-0.82, 1.1, -0.95, 0.95);
  return s;
}

function createSleigh(kit: Kit) {
  const side = (z: number) =>
    new ExtrudeGeometry(sleighShape(), { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 12 }).translate(0, 0, z);
  const runner = (z: number) =>
    new TubeGeometry(
      new CatmullRomCurve3([[-1.15, -0.18], [-0.4, -0.22], [0.7, -0.22], [1.15, -0.05], [1.22, 0.22], [1.05, 0.28]].map(([x, y]) => new Vector3(x, y, z))),
      32, 0.045, 8,
    );
  const strut = (x: number, z: number) => along(new CylinderGeometry(0.03, 0.03, 0.28, 8), new Vector3(x, 0.08, z), new Vector3(x, -0.22, z));
  return prop(kit, [
    paint(side(0.36), SKY),
    paint(side(-0.44), SKY),
    paint(new BoxGeometry(1.4, 0.08, 0.8).translate(-0.06, 0.1, 0), INK),
    paint(new BoxGeometry(0.08, 0.75, 0.76).rotateZ(0.12).translate(-0.86, 0.55, 0), "#3c9bd4"),
    paint(new BoxGeometry(0.08, 0.42, 0.76).rotateZ(-0.35).translate(0.8, 0.3, 0), "#3c9bd4"),
    ...[0.42, -0.42].flatMap((z) => [paint(runner(z), HONEY), paint(strut(-0.55, z), HONEY), paint(strut(0.5, z), HONEY)]),
  ]);
}

function wing() {
  const s = new Shape().moveTo(0, 0).bezierCurveTo(-0.1, 0.35, -0.55, 0.62, -0.62, 0.35).bezierCurveTo(-0.66, 0.12, -0.3, -0.02, 0, 0);
  return new ShapeGeometry(s, 12);
}

function createBee(kit: Kit) {
  const bee = new Group();
  const eye = (z: number) => new CapsuleGeometry(0.03, 0.07, 4, 10).translate(0.605, 0.09, z);
  const antenna = (z: number) =>
    new TubeGeometry(new QuadraticBezierCurve3(new Vector3(0.38, 0.3, z), new Vector3(0.46, 0.5, z * 1.4), new Vector3(0.62, 0.52, z * 1.8)), 10, 0.02, 6);
  const tip = (z: number) => new CylinderGeometry(0.06, 0.06, 0.05, 6).rotateX(Math.PI / 2).translate(0.64, 0.53, z * 1.8);
  // A stripe is a slice of a slightly fatter body.
  const stripe = (from: number, to: number) => new SphereGeometry(1, 24, 4, 0, TAU, from, to - from).rotateZ(-Math.PI / 2).scale(0.455, 0.325, 0.325).translate(-0.12, 0, 0);
  bee.add(
    prop(kit, [
      paint(new SphereGeometry(1, 24, 18).scale(0.45, 0.32, 0.32).translate(-0.12, 0, 0), HONEY),
      paint(stripe(1.25, 1.62), INK),
      paint(stripe(1.98, 2.36), INK),
      paint(new SphereGeometry(0.27, 24, 18).translate(0.36, 0.08, 0), HONEY),
      // The harness its rope is tied to.
      paint(new TorusGeometry(0.29, 0.04, 8, 28).rotateY(Math.PI / 2).translate(0.09, 0.02, 0), "#d8433f"),
      // The avatar bee's dark visor and lit eyes.
      paint(new SphereGeometry(0.2, 20, 14).scale(0.55, 0.85, 1.1).translate(0.52, 0.09, 0), "#16161b"),
      paint(eye(0.075), CREAM),
      paint(eye(-0.075), CREAM),
      paint(antenna(0.09), INK),
      paint(antenna(-0.09), INK),
      paint(tip(0.09), HONEY),
      paint(tip(-0.09), HONEY),
    ]),
  );
  const glass = new MeshBasicMaterial({ color: "#d8f1ff", transparent: true, opacity: 0.8, side: DoubleSide, depthWrite: false });
  const geo = wing();
  const wings = [0.1, -0.1].map((z) => {
    const w = new Mesh(geo, glass);
    w.position.set(-0.02, 0.26, z);
    bee.add(w);
    return w;
  });
  return { bee, wings };
}

export function createTeam(kit: Kit, low: boolean) {
  const root = new Group();
  const sleigh = createSleigh(kit);
  root.add(sleigh);
  const bees = TEAM.map(() => createBee(kit));
  bees.forEach(({ bee }) => root.add(bee));

  const ropes = bees.map(() => {
    const rope = new Mesh(new CylinderGeometry(0.03, 0.03, 1, 8), new MeshBasicMaterial({ color: "#ffe3a0" }));
    // Its ink line, thickened only sideways: the rope is stretched to length.
    rope.add(new Mesh(new CylinderGeometry(0.05, 0.05, 1, 8), kit.ink));
    root.add(rope);
    return rope;
  });

  // Gold dust shaken off behind.
  const DUST = low ? 70 : 150;
  const random = seeded(7);
  const seeds = Array.from({ length: DUST }, () => [random(), random() - 0.5, random() - 0.5, random()]);
  const dustGeo = new BufferGeometry();
  const at = new BufferAttribute(new Float32Array(DUST * 3), 3);
  const size = new BufferAttribute(new Float32Array(DUST), 1);
  dustGeo.setAttribute("position", at);
  dustGeo.setAttribute("aSize", size);
  const dustMaterial = pointsMaterial("#ffd97a", { blending: AdditiveBlending });
  const dust = new Points(dustGeo, dustMaterial);
  dust.frustumCulled = false;
  root.add(dust);

  let curve = new CatmullRomCurve3([new Vector3(), new Vector3(1, 0, 0)]);
  let length = 1;
  const release = new Vector3();
  const [a, dir] = [new Vector3(), new Vector3()];

  // Places something on the path, nose along it, and says where its harness is.
  const place = (object: Object3D, t: number, lift: number) => {
    const u = Math.min(1, Math.max(0, t));
    curve.getPointAt(u, object.position);
    curve.getTangentAt(u, dir);
    object.position.y += lift;
    object.rotation.set(0, -Math.atan2(dir.z, dir.x) * 0.55, Math.atan2(dir.y, Math.hypot(dir.x, dir.z)) * 0.8, "YZX");
  };

  return {
    root,
    dust: dustMaterial,
    /** The present's place aboard, in the scene. */
    seat: new Vector3(),
    release,
    /** `reach`: half the width in view where the sleigh passes, so it crosses any screen in the same time. */
    route(reach: number) {
      const x = Math.max(reach, 3);
      curve = new CatmullRomCurve3([
        new Vector3(-x * 1.9 - 2, 8.6, -17),
        new Vector3(-x * 0.95, 4.7, -10),
        new Vector3(0, 2.75, -5),
        new Vector3(x * 0.95, 3.5, -4),
        new Vector3(x * 1.6 + 2, 6.8, -4.5),
        new Vector3(x * 2 + 5, 11, -6),
      ]);
      length = curve.getLength();
      curve.getPointAt(DROP_AT, release);
      release.y += 0.42;
    },
    update(show: Show, time: number) {
      root.visible = show.sleigh > 0 && show.sleigh < 1;
      if (!root.visible) return;
      place(sleigh, show.sleigh, Math.sin(time * 3) * 0.05);
      this.seat.copy(sleigh.position);
      this.seat.y += 0.42;

      bees.forEach(({ bee, wings }, i) => {
        const { ahead, up, across, hitch } = TEAM[i];
        place(bee, show.sleigh + ahead / length, up + Math.sin(time * 5 - i * 1.3) * 0.07);
        bee.position.add(dir.set(0, 0, across).applyQuaternion(sleigh.quaternion));
        wings.forEach((w, j) => (w.rotation.x = (j ? -1 : 1) * (0.55 + Math.sin(time * 46 + i) * 0.6)));
        // Taut from the sleigh's front to the harness.
        a.copy(HITCH).setZ(hitch).applyQuaternion(sleigh.quaternion).add(sleigh.position);
        dir.copy(bee.position).sub(a);
        const rope = ropes[i];
        rope.position.copy(a).addScaledVector(dir, 0.5);
        rope.scale.y = Math.max(0.001, dir.length());
        rope.quaternion.setFromUnitVectors(UP, dir.normalize());
      });

      seeds.forEach(([age, x, z, r], i) => {
        const life = (age + time * 0.8) % 1;
        const t = show.sleigh - (0.4 + life * 4.5) / length;
        if (t <= 0) return size.setX(i, 0);
        curve.getPointAt(t, a);
        at.setXYZ(i, a.x + x * (0.4 + life), a.y - 0.1 - life * life * 1.1 + z * 0.5, a.z + z * 0.9);
        size.setX(i, (0.05 + r * 0.1) * (1 - life) * smooth(0, 0.1, life) * (0.6 + 0.4 * Math.sin(time * 20 + i)));
      });
      at.needsUpdate = size.needsUpdate = true;
    },
  };
}

const UP = new Vector3(0, 1, 0);
