import { gsap } from "gsap";
import type { Decision } from "./letters";

// The whole animation as one GSAP timeline over a plain object. The 3D stage
// and the overlay's HTML both just draw whatever the object says, so skipping,
// pausing and seeking all come free, and the tests can run it without a page.

export type Show = {
  /** Snowfall, 0 none to 1 full. */
  snow: number;
  /** How far along its path the sleigh is, 0 to 1. */
  sleigh: number;
  /** The present's fall: 0 still aboard, 1 on the ground. */
  drop: number;
  /** Bounces after landing, in scene units off the ground. */
  hop: number;
  /** Squash and stretch: 0 at rest, above 0 flatter, below 0 taller. */
  squash: number;
  /** The puff of snow it throws up, 0 to 1. */
  puff: number;
  /** Camera shake left. */
  shake: number;
  /** 1 while the present waits to be unwrapped, and wiggles. */
  waiting: number;
  bow: number;
  ribbon: number;
  lid: number;
  glow: number;
  /** The paper coming up out of the box. */
  paper: number;
  /** The letter growing from that paper to full size. */
  letter: number;
  /** The camera looking up from the box to the sky. */
  look: number;
  /** Seconds into the fireworks. Stays 0 unless they got in. */
  fireworks: number;
};

export const newShow = (): Show => ({
  snow: 0,
  sleigh: 0,
  drop: 0,
  hop: 0,
  squash: 0,
  puff: 0,
  shake: 0,
  waiting: 0,
  bow: 0,
  ribbon: 0,
  lid: 0,
  glow: 0,
  paper: 0,
  letter: 0,
  look: 0,
  fireworks: 0,
});

// Seconds from the start.
const SLEIGH_IN = 0.5;
const SLEIGH_TIME = 3.8;
const DROP = 2.35;
const LAND = 3.15;
/** The present is waiting to be unwrapped, and the timeline stops here. */
export const WAIT = 4.5;
/** The letter is out of the box. Up to here, every decision looks the same. */
export const LETTER = WAIT + 2.9;
export const LETTER_TIME = 1;
/** Seconds of fireworks: rockets, lettering, and the embers falling. */
export const FIREWORKS = 15;

/** Where on its path the sleigh lets go of the present. */
export const DROP_AT = (DROP - SLEIGH_IN) / SLEIGH_TIME;

export const TIMELINE_ID = "decision-reveal";

export function createTimeline(
  show: Show,
  { decision, onWait, onLetter, onUpdate }: { decision: Decision; onWait?: () => void; onLetter?: () => void; onUpdate?: () => void },
) {
  const tl = gsap.timeline({ id: TIMELINE_ID, paused: true, onUpdate });

  // Arrival.
  tl.to(show, { snow: 1, duration: 1.6, ease: "none" }, 0);
  tl.to(show, { sleigh: 1, duration: SLEIGH_TIME, ease: "none" }, SLEIGH_IN);
  tl.to(show, { drop: 1, duration: LAND - DROP, ease: "none" }, DROP);
  tl.to(show, { squash: -0.14, duration: 0.3, ease: "power1.in" }, LAND - 0.3);

  // Landing: flat, a hop, a smaller hop, still.
  tl.to(show, { puff: 1, duration: 1.3, ease: "none" }, LAND);
  tl.fromTo(show, { shake: 1 }, { shake: 0, duration: 0.5, ease: "power2.out", immediateRender: false }, LAND);
  tl.to(show, { squash: 0.3, duration: 0.08, ease: "power2.out" }, LAND);
  tl.to(show, { squash: -0.1, duration: 0.16, ease: "power1.inOut" }, LAND + 0.08);
  tl.to(show, { hop: 0.55, duration: 0.22, ease: "power2.out" }, LAND + 0.1);
  tl.to(show, { hop: 0, duration: 0.2, ease: "power2.in" }, LAND + 0.32);
  tl.to(show, { squash: 0.16, duration: 0.08, ease: "power2.out" }, LAND + 0.52);
  tl.to(show, { squash: 0, duration: 0.6, ease: "elastic.out(1.1, 0.4)" }, LAND + 0.6);
  tl.set(show, { waiting: 1 }, WAIT - 0.05);
  tl.addPause(WAIT, () => onWait?.());

  // Unwrapping.
  tl.set(show, { waiting: 0 }, WAIT + 0.01);
  tl.to(show, { squash: 0.1, duration: 0.12, ease: "power2.out" }, WAIT + 0.02);
  tl.to(show, { squash: 0, duration: 0.5, ease: "elastic.out(1.1, 0.4)" }, WAIT + 0.14);
  tl.to(show, { bow: 1, duration: 0.85, ease: "power2.inOut" }, WAIT + 0.1);
  tl.to(show, { ribbon: 1, duration: 0.65, ease: "power2.in" }, WAIT + 0.65);
  tl.to(show, { squash: 0.12, duration: 0.2, ease: "power2.inOut" }, WAIT + 1.1);
  tl.to(show, { squash: 0, duration: 0.6, ease: "elastic.out(1.2, 0.4)" }, WAIT + 1.3);
  tl.to(show, { lid: 1, duration: 1.15, ease: "none" }, WAIT + 1.3);
  tl.to(show, { glow: 1, duration: 0.7, ease: "power2.out" }, WAIT + 1.3);
  tl.to(show, { paper: 1, duration: 1, ease: "power2.out" }, LETTER - 1);

  // The letter. From here on it depends on the decision.
  tl.add(() => onLetter?.(), LETTER);
  tl.to(show, { letter: 1, duration: LETTER_TIME, ease: "power3.inOut" }, LETTER);
  tl.to(show, { look: 1, duration: 1.5, ease: "power2.inOut" }, LETTER);
  if (decision === "accepted") {
    tl.to(show, { fireworks: FIREWORKS, duration: FIREWORKS, ease: "none" }, LETTER + 0.35);
  } else {
    tl.to(show, { glow: 0.45, duration: 2.5, ease: "sine.inOut" }, LETTER + 0.4);
  }
  return tl;
}
