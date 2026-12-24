"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { PolonskyPirateMapScene, type HuntTargets } from "@/lib/pirate-map-scene";
import { advanceCompassStep, COMPASS_SEQUENCE, type CompassLetter } from "@/lib/hunt-sequence";
import { claimHuntPoints } from "@/app/dashboard/hunt-actions";
import { RiddleScroll, type ScrollStage } from "./RiddleScroll";
import { useChillMusic } from "./useChillMusic";
import styles from "./PirateMapHunt.module.css";
// ---------------------------------------------------------------------------
// The three stages, in order. Progress lives only in React state, so it resets as soon as the
// player leaves the page (or reloads).
//   1. click the lavender square around the X
//   2. click all six green-tinted relics
//   3. click the compass letters in the order W, N, S, E
// ---------------------------------------------------------------------------
const STAGES: ScrollStage[] = [
  {
    title: "Where the trail ends",
    lines: [
      "If he had no shovel you'd see me from a mile away,",
      "Since he did, on the map I am here to stay. (1)",
    ],
  },
  {
    title: "Six odd relics",
    lines: [
      // {kind} shows that relic's picture and crosses it out when it is collected
      "Six relics that started fading from view:",
      "a {star}star, a {feather}feather, a {compass}compass true,",
      "a {coin}coin, a {lantern}lantern, a {bottle}bottle from sea.",
      "Gather them all and set them free. (6)",
    ],
  },
  {
    title: "New Direction",
    lines: [
      "From the window my mother beckons:",
      "'the Wheat is Now Shreded and its time to Eat, I suppose.'",
      "Order the ends found on the rose. (4)",
    ],
  },
];

type Award = "idle" | "pending" | "done" | "already" | "error";

const subscribeNoop = (): (() => void) => () => { };

// True while the page's content panels are hidden (the hide/show-panels button sets this attribute on <html>).
function subscribePanels(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-hide-panel"] });
  return () => observer.disconnect();
}
const panelsHiddenNow = (): boolean => document.documentElement.hasAttribute("data-hide-panel");

export function PirateMapHunt({
  seed = 0,
  easterEggs = 30,
  hintAfterMs = 60_000, // how long stage 2 runs before the relics start to glimmer
  active = true,
}: {
  seed?: number;
  easterEggs?: number;
  hintAfterMs?: number;
  /** When false, keep the scene warm but hide UI and pause the rAF loop. */
  active?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<PolonskyPirateMapScene | null>(null);
  const audioRef = useRef<AudioContext | null>(null);

  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const panelsHidden = useSyncExternalStore(subscribePanels, panelsHiddenNow, () => false);

  const [targets, setTargets] = useState<HuntTargets | null>(null);
  const [relicIcons, setRelicIcons] = useState<Record<string, string>>({}); // kind -> picture, taken from the map itself
  const [cleared, setCleared] = useState(0); // stages finished: 0..3
  const [collected, setCollected] = useState<number[]>([]); // relic ids picked up in stage 2
  const [compassStep, setCompassStep] = useState(0); // letters clicked correctly so far in stage 3
  const [award, setAward] = useState<Award>("idle");
  const [, startTransition] = useTransition();

  // ---- the canvas scene ----

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!mounted || !canvas) return;
    const scene = new PolonskyPirateMapScene(canvas, seed, easterEggs);
    sceneRef.current = scene;
    // re-measure the click targets (and re-grab the relic pictures) whenever the layout changes
    scene.onLayout = () => {
      setTargets(scene.getHuntTargets());
      setRelicIcons(scene.getRelicIcons());
    };
    // Always build the static layer on mount so a late chunk load (user already left
    // Hunt) cannot draw before resize/build, and so resume is just starting the loop.
    scene.resize();
    if (active) scene.start();
    return () => {
      scene.onLayout = undefined;
      scene.stop();
      sceneRef.current = null;
    };
    // `active` is handled below so toggling tabs does not rebuild the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once per seed/easterEggs
  }, [mounted, seed, easterEggs]);

  // Pause the backdrop while another dashboard tab is showing, without tearing it down.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (active) scene.start();
    else scene.stop();
  }, [active]);

  // Stage 2 hint: if the player is still hunting after `hintAfterMs`, the relics left on the map start
  // giving off glimmering particles. The timer starts when stage 2 starts and is cancelled (and the
  // glimmer switched off) as soon as stage 2 ends or the player leaves the page.
  useEffect(() => {
    if (cleared !== 1) return;
    const timer = window.setTimeout(() => sceneRef.current?.setRelicHint(true), hintAfterMs);
    return () => {
      window.clearTimeout(timer);
      sceneRef.current?.setRelicHint(false);
    };
  }, [cleared, hintAfterMs]);

  // hide relics on the canvas as they are collected
  useEffect(() => {
    sceneRef.current?.setCollectedRelics(collected);
  }, [collected, targets]);

  const getAudio = useCallback((): AudioContext | null => {
    const AudioCtor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    const ac = audioRef.current ?? new AudioCtor();
    audioRef.current = ac;
    if (ac.state === "suspended") void ac.resume();
    return ac;
  }, []);
  const { playing, toggle, stop: stopMusic } = useChillMusic(getAudio, 0.5);

  useEffect(() => {
    if (!active) stopMusic();
  }, [active, stopMusic]);

  // Compass chime: a softer, woodier "ping" than the bell. The pitch climbs with each
  // correct letter (G4 -> B4 -> D5 -> G5), so progress is audible.
  const compassChime = useCallback(
    (order: number): void => {
      try {
        if (!playing) return;
        const ac = getAudio();
        if (!ac) return;
        const now = ac.currentTime;
        const notes = [392, 493.9, 587.3, 784];
        const base = notes[Math.min(order, notes.length - 1)];
        const voices: Array<[OscillatorType, number, number]> = [
          ["triangle", base, 0.1],
          ["sine", base * 2, 0.025],
        ];
        for (const [type, freq, peak] of voices) {
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = type;
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
          osc.connect(gain).connect(ac.destination);
          osc.start(now);
          osc.stop(now + 0.55);
        }
      } catch {
        // audio unavailable: stay silent
      }
    },
    [getAudio, playing],
  );

  // Negative buzzer: two detuned sawtooths through a low-pass filter, "bzzt-bzzt".
  const buzzer = useCallback((): void => {
    try {
      if (!playing) return;
      const ac = getAudio();
      if (!ac) return;
      const now = ac.currentTime;
      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 600;
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      // two pulses
      gain.gain.linearRampToValueAtTime(0.055, now + 0.015);
      gain.gain.setValueAtTime(0.035, now + 0.15);
      gain.gain.linearRampToValueAtTime(0.0001, now + 0.18);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.24);
      gain.gain.setValueAtTime(0.035, now + 0.3);
      gain.gain.linearRampToValueAtTime(0.0001, now + 0.45);
      filter.connect(gain).connect(ac.destination);
      for (const freq of [110, 117]) {
        const osc = ac.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = freq;
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + 0.5);
      }
    } catch {
      // audio unavailable: stay silent
    }
  }, [getAudio, playing]);
  // ---- the "ding" (Web Audio, so no sound file is needed) ----
  const ding = useCallback((): void => {
    try {
      if (!playing) return;
      const ac = getAudio();
      if (!ac) return;
      audioRef.current = ac;
      if (ac.state === "suspended") void ac.resume();
      const now = ac.currentTime;
      // a soft bell: a mellow fundamental with two quieter overtones
      const partials: Array<[number, number]> = [
        [880, 0.09],
        [1320, 0.025],
        [1760, 0.01],
      ];
      for (const [freq, peak] of partials) {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(peak, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
        osc.connect(gain).connect(ac.destination);
        osc.start(now);
        osc.stop(now + 1.3);
      }
    } catch {
      // audio blocked or unavailable: the hunt still works silently
    }
  }, [playing]);
  useEffect(() => {
    return () => {
      void audioRef.current?.close();
      audioRef.current = null;
    };
  }, []);

  // ---- stage logic ----
  const finishStage = (n: number): void => {
    setCleared(n);
    ding();
  };

  const claim = (): void => {
    setAward("pending");
    startTransition(async () => {
      try {
        const result = await claimHuntPoints();
        setAward(result.ok ? (result.awarded > 0 ? "done" : "already") : "error");
      } catch {
        setAward("error");
      }
    });
  };

  const onX = (): void => {
    if (cleared !== 0) return; // stage 1 only
    finishStage(1);
  };

  const onRelic = (id: number): void => {
    if (cleared !== 1 || collected.includes(id)) return; // stage 2 only
    const next = [...collected, id];
    setCollected(next);
    if (targets && next.length >= targets.relics.length) finishStage(2);
  };

  const onLetter = (letter: CompassLetter): void => {
    if (cleared !== 2) return; // stage 3 only
    const next = advanceCompassStep(compassStep, letter);
    if (next === 0) buzzer();
    else compassChime(compassStep);
    setCompassStep(next);
    if (next === COMPASS_SEQUENCE.length) {
      finishStage(3);
      claim();
    }
  };

  const footer =
    cleared < 3
      ? cleared === 0
        ? "Three riddles. Solve them in order."
        : "Well done. On to the next."
      : award === "done"
        ? "The hoard is yours: You Win 100 pts!"
        : award === "already"
          ? "Ye already claimed this hoard."
          : award === "error"
            ? "The treasure got lost at sea. Reload to try again."
            : "Counting yer coins...";

  if (!mounted) return null;

  // which kinds of relic have been picked up (for crossing them out on the scroll)
  const kindById = new Map((targets?.relics ?? []).map((relic) => [relic.id, relic.kind as string]));
  const collectedKinds = collected.map((id) => kindById.get(id)).filter((kind): kind is string => kind !== undefined);

  // relic counter: appears when stage 2 starts and ticks up with every relic that is clicked
  const relicTotal = targets?.relics.length ?? 6;
  const showCounter = active && (cleared === 1 || cleared === 2);
  return (
    <>
      {/* The scene canvas, portaled into <body> so no layout wrapper can clip or cover it.
          Stays mounted across dashboard tab switches so returning to Hunt is instant. */}
      {createPortal(
        <canvas
          ref={canvasRef}
          data-polonsky-backdrop=""
          aria-hidden
          style={{
            position: "fixed",
            inset: 0,
            width: "100%",
            height: "100%",
            zIndex: -1,
            pointerEvents: "none",
            visibility: active ? "visible" : "hidden",
          }}
        />,
        document.body,
      )}

      {active && (
        <>
          <button type="button" className={styles.soundToggle} onClick={toggle} aria-pressed={playing}>
            {playing ? "🔊 Music on" : "🔇 Music off"}
          </button>

          {/* Invisible click targets. Each exists only during its own stage, so nothing can be done out of order. */}
          {targets && (
            <div className={styles.layer} data-enabled={panelsHidden ? "" : undefined}>
              {cleared === 0 && (
                <button
                  type="button"
                  className={`${styles.hit} ${styles.rect}`}
                  style={{ left: targets.lavender.x, top: targets.lavender.y, width: targets.lavender.w, height: targets.lavender.h }}
                  onClick={onX}
                  tabIndex={-1}
                  aria-label="Marked spot"
                />
              )}

              {cleared === 1 &&
                targets.relics
                  .filter((relic) => !collected.includes(relic.id))
                  .map((relic) => (
                    <button
                      key={relic.id}
                      type="button"
                      className={styles.hit}
                      style={{ left: relic.x - relic.r, top: relic.y - relic.r, width: relic.r * 2, height: relic.r * 2 }}
                      onClick={() => onRelic(relic.id)}
                      tabIndex={-1}
                      aria-label="Odd relic"
                    />
                  ))}

              {cleared === 2 &&
                targets.compass.map((letter) => (
                  <button
                    key={letter.letter}
                    type="button"
                    className={styles.hit}
                    style={{ left: letter.x - letter.r, top: letter.y - letter.r, width: letter.r * 2, height: letter.r * 2 }}
                    onClick={() => onLetter(letter.letter)}
                    tabIndex={-1}
                    aria-label={`Compass point ${letter.letter}`}
                  />
                ))}
            </div>
          )}

          {showCounter && (
            <div className={styles.counter} role="status" aria-live="polite">
              <span className={styles.counterLabel}>Relics</span>
              {/* keyed on the count so the number pops each time it changes */}
              <span key={collected.length} className={styles.counterNum}>
                {collected.length}/{relicTotal}
              </span>
            </div>
          )}

          <RiddleScroll
            stages={STAGES}
            completed={cleared}
            footer={footer}
            collectedKinds={collectedKinds}
            relicIcons={relicIcons}
          />
        </>
      )}
    </>
  );
}
