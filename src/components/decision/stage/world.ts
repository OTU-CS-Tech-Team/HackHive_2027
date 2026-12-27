import { AmbientLight, DirectionalLight, Group, PointLight, Vector3, type PerspectiveCamera } from "three";
import type { Show } from "../show";
import { frameFor } from "./frame";
import { createFireworks } from "./fireworks";
import { createGift } from "./gift";
import { createTeam } from "./sleigh";
import { clamp01, createKit, disposeAll, mix } from "./toon";
import { createWinter } from "./winter";

/** Where things are on screen, in CSS px, for the overlay's HTML to line up with. */
export type Anchors = {
  /** The waiting present. */
  gift: { x: number; y: number; width: number; height: number };
  /** The paper coming out of the box. */
  paper: { x: number; y: number; width: number; height: number };
};

/**
 * What the overlay tells the scene about the letter. `top` is in CSS px.
 * `aspect` shapes the paper in the box, and must not depend on the decision:
 * a longer letter would give it away early.
 */
export type LetterBox = { aspect: number; top: number };

export type View = { width: number; height: number; dpr: number };

const [point, above, look] = [new Vector3(), new Vector3(), new Vector3()];

/** Everything in the scene, drawn from a Show. */
export function createWorld(low: boolean) {
  const root = new Group();
  const kit = createKit();
  const winter = createWinter(kit, low);
  const gift = createGift(kit);
  const team = createTeam(kit, low);
  const fireworks = createFireworks(low);
  const key = new DirectionalLight("#fff0d2", 2.5);
  key.position.set(4, 6, 5);
  const inside = new PointLight("#ffd9a0", 0, 9, 1.4);
  inside.position.set(0, 2.1, 0.4);
  root.add(new AmbientLight("#b9c9f5", 1.15), key, inside, winter.root, gift.root, team.root, fireworks.root);

  let view: View = { width: 1, height: 1, dpr: 1 };
  let frame = frameFor(1);

  return {
    root,
    resize(next: View) {
      view = next;
      frame = frameFor(view.width / view.height);
      const px = (view.height * view.dpr) / (2 * Math.tan((frame.fov * Math.PI) / 360));
      winter.resize(px);
      team.dust.uniforms.uPx.value = px;
      team.route(frame.halfWidthAt(-5));
    },
    /** Spells CONGRATS and the name in the sky, between `top` and `bottom`. */
    write(name: string | null, family: string, top: number, bottom: number) {
      fireworks.write(name, family, { ...view, top, bottom });
    },
    /** Poses it all, and says where things are until the letter is out. `aspect`: the paper's width over its height. */
    draw(s: Show, time: number, cam: PerspectiveCamera, aspect: number): Anchors | null {
      team.update(s, time);

      // Aboard the sleigh, then falling toward us, then on the ground.
      const box = gift.root;
      box.visible = s.sleigh > 0;
      if (s.drop === 0) {
        box.position.copy(team.seat);
        box.scale.setScalar(0.42);
        box.rotation.y = 0.5;
      } else {
        const t = s.drop;
        box.position.set(team.release.x * (1 - t), mix(team.release.y, 0, t * t) + s.hop, team.release.z * (1 - t));
        box.scale.setScalar(mix(0.42, 1, clamp01(t * 1.15)));
        box.rotation.y = mix(0.5, -0.32, t) + Math.sin(t * Math.PI) * 0.7;
      }
      // Squares up to face us as the letter comes out.
      box.rotation.y += 0.32 * s.lid * (s.drop === 1 ? 1 : 0);
      gift.update(s, time, aspect);
      winter.update(s, time, box.position.y);
      inside.intensity = s.glow * 6;

      const shake = s.shake * s.shake * 0.11;
      cam.fov = frame.fov;
      cam.position.set(Math.sin(time * 71) * shake, frame.eye[1] + Math.cos(time * 83) * shake, frame.eye[2]);
      look.set(0, frame.look + s.look * frame.lift, 0);
      cam.lookAt(look);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();

      // The fireworks' px-for-px sheet, held in front of the camera.
      const sheet = fireworks.root;
      const depth = 10;
      sheet.position.copy(cam.position).add(point.set(0, 0, -depth).applyQuaternion(cam.quaternion));
      sheet.quaternion.copy(cam.quaternion);
      sheet.scale.setScalar((2 * depth * Math.tan((frame.fov * Math.PI) / 360)) / view.height);
      fireworks.update(s.fireworks);

      if (s.letter > 0) return null;
      const toPx = (v: Vector3) => {
        v.project(cam);
        return v.set(((v.x + 1) / 2) * view.width, ((1 - v.y) / 2) * view.height, 0);
      };
      const half = gift.paper.children[1].scale.y / 2;
      gift.root.updateMatrixWorld();
      gift.paper.getWorldPosition(point);
      above.copy(point).setY(point.y + half);
      point.y -= half;
      toPx(above);
      toPx(point);
      const paper = { x: (point.x + above.x) / 2, y: (point.y + above.y) / 2, width: (point.y - above.y) * aspect, height: point.y - above.y };
      const top = toPx(above.set(0, 2.45, 0)).y;
      const bottom = toPx(point.set(0, -0.15, 1)).y;
      const right = toPx(point.set(1.45, 0.7, 0.9)).x;
      return { paper, gift: { x: view.width / 2, y: (top + bottom) / 2, width: (right - view.width / 2) * 2, height: bottom - top } };
    },
    dispose: () => disposeAll(root),
  };
}
