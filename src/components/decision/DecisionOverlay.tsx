"use client";

import { Component, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { gsap } from "gsap";
import { detectQuality } from "@/components/landing/meadow/quality";
import { LetterContent, type Decision } from "./letters";
import { createTimeline, newShow, type Show } from "./show";
import { Scene } from "./stage/Scene";
import type { Anchors, LetterBox } from "./stage/world";
import styles from "./overlay.module.css";

// The opening, over the whole page: snow, a sleigh, a present to unwrap, and
// the letter, which then turns into the decision card underneath. DecisionCard
// loads this on demand and never without WebGL or under reduced motion.
//
// The 3D scene draws everything up to the letter; the letter and the controls
// are ordinary HTML in a modal <dialog>, which traps focus and makes the page
// behind it inert.

type Phase = "arriving" | "waiting" | "unwrapping" | "letter" | "leaving";

export type DecisionOverlayProps = {
  decision: Decision;
  firstName: string | null;
  /** The decision card on the page, which the letter turns into. */
  card: RefObject<HTMLElement | null>;
  /** They've unwrapped it, or skipped: the card can show the decision. */
  onOpened: () => void;
  /** The overlay is done and can be unmounted. */
  onClose: () => void;
};

class SceneBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFail();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Stops the page scrolling behind the dialog, without its scrollbar's width shifting things. */
function lockScroll() {
  const root = document.documentElement;
  const { overflow, paddingRight } = root.style;
  const bar = window.innerWidth - root.clientWidth;
  root.style.overflow = "hidden";
  if (bar > 0) root.style.paddingRight = `${bar}px`;
  return () => {
    root.style.overflow = overflow;
    root.style.paddingRight = paddingRight;
  };
}

export default function DecisionOverlay({ decision, firstName, card, onOpened, onClose }: DecisionOverlayProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const letter = useRef<HTMLDivElement>(null);
  const unwrapButton = useRef<HTMLButtonElement>(null);
  const show = useRef<Show>(newShow());
  const anchors = useRef<Anchors | null>(null);
  const letterBox = useRef<LetterBox>({ aspect: 1, top: 200 });
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const leaving = useRef(false);
  const [phase, setPhase] = useState<Phase>("arriving");
  // Stays true while it leaves, unlike the phase.
  const [letterOut, setLetterOut] = useState(false);
  const [ready, setReady] = useState(false);
  const [spot, setSpot] = useState<CSSProperties>({});
  const [low] = useState(() => detectQuality() === "low");
  const headingId = useId();
  const accepted = decision === "accepted";

  // The latest callbacks, for the effects and the timeline.
  const calls = useRef({ onOpened, onClose });
  useLayoutEffect(() => {
    calls.current = { onOpened, onClose };
  });

  /** Fades away, straight to the decision card. */
  const skip = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    timeline.current?.pause();
    calls.current.onOpened();
    setPhase("leaving");
    gsap.to(dialog.current, { opacity: 0, duration: 0.3, ease: "power1.out", onComplete: () => calls.current.onClose() });
  }, []);

  /** Something broke, or the GPU gave up: no ceremony, just the card. */
  const fail = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    calls.current.onOpened();
    calls.current.onClose();
  }, []);

  const start = useCallback(() => setReady(true), []);
  const track = useCallback((at: Anchors) => {
    anchors.current = at;
  }, []);

  // Closing by any route leaves the page as it was.
  useEffect(() => {
    const element = dialog.current!;
    const unlock = lockScroll();
    if (!element.open) element.showModal();
    element.focus();
    return () => {
      unlock();
      element.close();
    };
  }, []);

  // The letter's place, for the scene to shape its paper and write above.
  useLayoutEffect(() => {
    const measure = () => {
      const { offsetWidth: w, offsetTop: top } = letter.current!;
      if (w) letterBox.current = { aspect: w < 500 ? 0.72 : 1.35, top };
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(letter.current!);
    observer.observe(dialog.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = letter.current!;
    // Grows the letter from the paper in the scene to its own size.
    const draw = () => {
      if (leaving.current) return;
      const t = show.current.letter;
      const from = anchors.current?.paper;
      if (t >= 1 || !from) {
        element.style.transform = "";
        return;
      }
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = element;
      // Starts as the paper's shape, whatever the letter's length.
      const scale = `${lerp(from.width / offsetWidth, 1, t)}, ${lerp(from.height / offsetHeight, 1, t)}`;
      const x = lerp(from.x - (offsetLeft + offsetWidth / 2), 0, t);
      const y = lerp(from.y - (offsetTop + offsetHeight / 2), 0, t) - Math.sin(t * Math.PI) * 18;
      element.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    };
    const tl = createTimeline(show.current, {
      decision,
      onWait: () => setPhase("waiting"),
      onLetter: () => {
        setPhase("letter");
        setLetterOut(true);
      },
      onUpdate: draw,
    });
    timeline.current = tl;
    return () => {
      tl.kill();
      timeline.current = null;
    };
  }, [decision]);

  useEffect(() => {
    if (ready && !leaving.current) timeline.current?.play();
  }, [ready]);

  // If the scene never gets going, don't leave them looking at an empty sky.
  useEffect(() => {
    if (ready) return;
    const id = setTimeout(fail, 8000);
    return () => clearTimeout(id);
  }, [ready, fail]);

  // Lay the button over the present, and keep it there.
  useEffect(() => {
    if (phase !== "waiting") return;
    const place = () =>
      requestAnimationFrame(() => {
        const gift = anchors.current?.gift;
        if (gift) setSpot({ left: gift.x - gift.width / 2, top: gift.y - gift.height / 2, width: gift.width, height: gift.height });
      });
    // A frame late, so the scene has already moved to the new size.
    const later = () => requestAnimationFrame(place);
    place();
    unwrapButton.current?.focus({ preventScroll: true });
    window.addEventListener("resize", later);
    return () => window.removeEventListener("resize", later);
  }, [phase]);

  useEffect(() => {
    if (phase === "letter") letter.current?.focus({ preventScroll: true });
  }, [phase]);

  function unwrap() {
    if (phase !== "waiting") return;
    setPhase("unwrapping");
    // The button is about to go; keep the focus in the dialog.
    dialog.current?.focus();
    onOpened();
    timeline.current?.play();
  }

  /** Turns the letter into the card on the page. */
  function finish() {
    const target = card.current;
    if (leaving.current) return;
    if (!target || show.current.letter < 1) return skip();
    leaving.current = true;
    setPhase("leaving");
    const element = letter.current!;
    const words = element.firstElementChild as HTMLElement;
    const from = element.getBoundingClientRect();
    target.scrollIntoView({ block: "start", behavior: "instant" });
    const to = target.getBoundingClientRect();

    // Out of the flow, so it can take the card's exact box.
    Object.assign(element.style, { position: "fixed", margin: "0", maxWidth: "none", maxHeight: "none", left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    gsap
      .timeline({ onComplete: () => calls.current.onClose() })
      .to(element.lastElementChild, { opacity: 0, duration: 0.2 }, 0)
      .to(words, { scrollTop: 0, duration: 0.3 }, 0)
      // Back to the card's type size, in step with the box.
      .to(element, { "--zoom": 1, duration: 0.75, ease: "power3.inOut" }, 0)
      .to(backdrop.current, { opacity: 0, duration: 0.65, ease: "power1.inOut" }, 0.1)
      .to(element, { left: to.left, top: to.top, width: to.width, height: to.height, boxShadow: "0 1px 3px rgb(0 0 0 / 0.1)", duration: 0.75, ease: "power3.inOut" }, 0)
      .to(element, { opacity: 0, duration: 0.25, ease: "none" }, 0.75);
  }

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-label="Your HackHive decision"
      className={styles.overlay}
      onCancel={(event) => {
        event.preventDefault();
        if (phase === "letter") finish();
        else skip();
      }}
      // A browser may close it without asking on a second Escape.
      onClose={() => {
        if (!leaving.current && !dialog.current?.open) skip();
      }}
    >
      <div ref={backdrop} className="absolute inset-0" aria-hidden>
        <div className={styles.night} />
        <div className={styles.canvas} data-ready={ready || undefined}>
          <SceneBoundary onFail={fail}>
            <Scene
              show={show}
              onAnchors={track}
              letterBox={letterBox}
              fireworks={accepted && letterOut}
              name={firstName}
              low={low}
              onReady={start}
              onLost={fail}
            />
          </SceneBoundary>
        </div>
      </div>

      <p role="status" className="sr-only">
        {phase === "arriving" && "Snow is falling. A sleigh is bringing you a present."}
        {phase === "unwrapping" && "The present is opening."}
      </p>

      {phase === "waiting" && (
        <button ref={unwrapButton} type="button" onClick={unwrap} className={styles.unwrap} style={spot}>
          <span className={styles.prompt}>Click to unwrap</span>
        </button>
      )}

      <div className={styles.place} data-accepted={accepted || undefined}>
        <div ref={letter} className={styles.letter} data-out={letterOut || undefined} role="document" tabIndex={-1} aria-labelledby={headingId}>
          <div className={styles.words}>
            <LetterContent decision={decision} firstName={firstName} headingId={headingId} />
          </div>
          <div className={styles.foot}>
            <button
              type="button"
              onClick={finish}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-neutral-900 px-6 py-2 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 sm:w-auto"
            >
              Continue
            </button>
          </div>
        </div>
      </div>

      {!letterOut && phase !== "leaving" && (
        <button type="button" onClick={skip} className={styles.skip}>
          Skip
        </button>
      )}
    </dialog>
  );
}
