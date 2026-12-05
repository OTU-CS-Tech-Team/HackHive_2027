import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Generative chill background music, built live with the Web Audio API (no audio files).
 * A slow D-dorian chord loop (Dm9 - Bbmaj7 - Gm - Am7) with a soft evolving pad,
 * a sparse random pluck melody over the current chord, and a dark echo for space.
 *
 * Browsers block audio until a user gesture, so call start()/toggle() from a click.
 */

const BAR = 8; // seconds per chord
const LOOKAHEAD = 2; // seconds scheduled ahead of the clock

// MIDI notes per chord
const CHORDS: number[][] = [
  [50, 57, 60, 64, 69], // Dm9:    D3 A3 C4 E4 A4
  [46, 53, 57, 62, 65], // Bbmaj7: Bb2 F3 A3 D4 F4
  [43, 50, 55, 58, 62], // Gm:     G2 D3 G3 Bb3 D4
  [45, 52, 57, 60, 64], // Am7:    A2 E3 A3 C4 E4
];

const mtof = (m: number): number => 440 * 2 ** ((m - 69) / 12);
const level = (v: number): number => Math.max(0.0001, Math.min(1, v) * 0.35);

type Engine = {
  stop: () => void;
  setVolume: (v: number) => void;
};

function startEngine(ac: AudioContext, volume: number): Engine {
  // ---- graph ----
  const master = ac.createGain();
  master.gain.value = 0.0001;
  master.connect(ac.destination);

  const padFilter = ac.createBiquadFilter();
  padFilter.type = "lowpass";
  padFilter.frequency.value = 1100;
  padFilter.Q.value = 0.4;
  padFilter.connect(master);

  // slow filter sweep so the pad breathes
  const lfo = ac.createOscillator();
  const lfoDepth = ac.createGain();
  lfo.frequency.value = 0.06;
  lfoDepth.gain.value = 350;
  lfo.connect(lfoDepth).connect(padFilter.frequency);
  lfo.start();

  // dark feedback echo
  const delay = ac.createDelay(2);
  delay.delayTime.value = 0.42;
  const delayTone = ac.createBiquadFilter();
  delayTone.type = "lowpass";
  delayTone.frequency.value = 1800;
  const feedback = ac.createGain();
  feedback.gain.value = 0.38;
  const wet = ac.createGain();
  wet.gain.value = 0.45;
  delay.connect(delayTone);
  delayTone.connect(feedback);
  feedback.connect(delay);
  delayTone.connect(wet);
  wet.connect(master);

  const padSend = ac.createGain();
  padSend.gain.value = 0.25;
  padFilter.connect(padSend);
  padSend.connect(delay);

  const pluckBus = ac.createGain();
  pluckBus.connect(master);
  pluckBus.connect(delay);

  // ---- voices ----
  const schedulePad = (chord: number[], t: number): void => {
    const attack = 2.5;
    const end = t + BAR + 2.5; // overlap into the next chord
    chord.forEach((midi, i) => {
      for (const detune of [-6, 6]) {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = i === 0 ? "triangle" : "sine"; // warmer root
        osc.frequency.value = mtof(midi);
        osc.detune.value = detune;
        const peak = i === 0 ? 0.03 : 0.018;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peak, t + attack);
        gain.gain.setValueAtTime(peak, t + BAR - 0.5);
        gain.gain.linearRampToValueAtTime(0.0001, end);
        osc.connect(gain).connect(padFilter);
        osc.start(t);
        osc.stop(end + 0.1);
      }
    });
  };

  const schedulePluck = (chord: number[], t: number): void => {
    const pick = chord[1 + Math.floor(Math.random() * (chord.length - 1))];
    const midi = pick + (Math.random() < 0.6 ? 12 : 24);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "triangle";
    osc.frequency.value = mtof(midi);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.09, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    osc.connect(gain);
    if (typeof ac.createStereoPanner === "function") {
      const pan = ac.createStereoPanner();
      pan.pan.value = (Math.random() - 0.5) * 1.0;
      gain.connect(pan).connect(pluckBus);
    } else {
      gain.connect(pluckBus);
    }
    osc.start(t);
    osc.stop(t + 1.9);
  };

  // ---- lookahead scheduler ----
  const startTime = ac.currentTime + 0.1;
  let nextChord = startTime;
  let chordIdx = 0;
  let nextPluck = startTime + 2.5;

  const tick = (): void => {
    const horizon = ac.currentTime + LOOKAHEAD;
    while (nextChord < horizon) {
      schedulePad(CHORDS[chordIdx % CHORDS.length], nextChord);
      chordIdx += 1;
      nextChord += BAR;
    }
    while (nextPluck < horizon) {
      const idx = Math.floor((nextPluck - startTime) / BAR) % CHORDS.length;
      if (Math.random() < 0.8) schedulePluck(CHORDS[idx], nextPluck);
      nextPluck += 0.6 + Math.random() * 1.6;
    }
  };
  tick();
  const timer = window.setInterval(tick, 500);

  // fade in
  master.gain.setValueAtTime(0.0001, ac.currentTime);
  master.gain.linearRampToValueAtTime(level(volume), ac.currentTime + 3);

  return {
    setVolume: (v: number): void => {
      const now = ac.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.linearRampToValueAtTime(level(v), now + 0.3);
    },
    stop: (): void => {
      window.clearInterval(timer);
      const now = ac.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.linearRampToValueAtTime(0.0001, now + 1);
      window.setTimeout(() => {
        try {
          lfo.stop();
        } catch {
          // already stopped
        }
        master.disconnect();
        padFilter.disconnect();
        pluckBus.disconnect();
        delay.disconnect();
        wet.disconnect();
      }, 1300);
    },
  };
}

/**
 * @param getAudio  returns your shared AudioContext (e.g. the getAudio helper next to ding/buzzer)
 * @param volume    0..1
 */
export function useChillMusic(getAudio: () => AudioContext | null, volume = 0.5) {
  const [playing, setPlaying] = useState(false);
  const engineRef = useRef<Engine | null>(null);

  const start = useCallback((): void => {
    if (engineRef.current) return;
    try {
      const ac = getAudio();
      if (!ac) return;
      engineRef.current = startEngine(ac, volume);
      setPlaying(true);
    } catch {
      // audio blocked or unavailable: the page still works silently
    }
  }, [getAudio, volume]);

  const stop = useCallback((): void => {
    engineRef.current?.stop();
    engineRef.current = null;
    setPlaying(false);
  }, []);

  const toggle = useCallback((): void => {
    if (engineRef.current) stop();
    else start();
  }, [start, stop]);

  useEffect(() => {
    engineRef.current?.setVolume(volume);
  }, [volume]);

  // stop music when the component unmounts
  useEffect(
    () => () => {
      engineRef.current?.stop();
      engineRef.current = null;
    },
    [],
  );

  return { playing, start, stop, toggle };
}