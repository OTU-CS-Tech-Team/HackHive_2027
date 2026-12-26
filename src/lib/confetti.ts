// A one-off confetti shower on a full-screen canvas that cleans itself up.
// Pieces pour in from above the top edge for a few seconds and flutter down:
// ribbons that flip as they fall, dots, and little honeycomb hexagons.
// Small on purpose (no library). Does nothing for prefers-reduced-motion.

const COLORS = ["#f5b83d", "#f59e0b", "#fcd34d", "#b0aee3", "#8b5cf6", "#22c55e", "#ec4899", "#38bdf8", "#ffffff"];
const OPENING_BURST = 220; // dropped right away, so the screen fills at once
const POUR_MS = 3800; // keeps adding pieces for this long
const POUR_PER_SECOND = 110;
const DURATION_MS = 8000; // everything fades out by here
const FADE_MS = 1400;
const MAX_FALL = 4.2; // px per frame: terminal velocity, so it drifts instead of dropping

type Shape = "ribbon" | "dot" | "hex";
type Piece = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  shape: Shape;
  angle: number;
  spin: number;
  tilt: number; // the 3D flip: drawn height is scaled by cos(tilt)
  tiltSpeed: number;
  sway: number;
  swaySpeed: number;
};

function makePiece(width: number, startY: number): Piece {
  const roll = Math.random();
  const shape: Shape = roll < 0.62 ? "ribbon" : roll < 0.84 ? "dot" : "hex";
  return {
    x: Math.random() * width,
    y: startY,
    vx: (Math.random() - 0.5) * 3,
    vy: 1 + Math.random() * 3,
    size: shape === "dot" ? 4 + Math.random() * 4 : 7 + Math.random() * 7,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    shape,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.2,
    tilt: Math.random() * Math.PI * 2,
    tiltSpeed: 0.05 + Math.random() * 0.12,
    sway: Math.random() * Math.PI * 2,
    swaySpeed: 0.02 + Math.random() * 0.05,
  };
}

function hexagon(context: CanvasRenderingContext2D, radius: number) {
  context.beginPath();
  for (let side = 0; side < 6; side++) {
    const angle = (Math.PI / 3) * side + Math.PI / 6;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (side === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fill();
}

export function burstConfetti() {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "9999" });
  document.body.appendChild(canvas);
  const context = canvas.getContext("2d");
  if (!context) {
    canvas.remove();
    return;
  }

  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);

  // The opening burst starts spread out above the screen so it arrives as a sheet, not a line.
  const pieces: Piece[] = Array.from({ length: OPENING_BURST }, () => makePiece(width, -20 - Math.random() * height * 0.6));

  const start = performance.now();
  let last = start;
  let owed = 0;
  const frame = (time: number) => {
    const elapsed = time - start;
    const step = Math.min((time - last) / 16.67, 3);
    owed += elapsed < POUR_MS ? (POUR_PER_SECOND * (time - last)) / 1000 : 0;
    last = time;
    for (; owed >= 1; owed--) pieces.push(makePiece(width, -20));

    context.clearRect(0, 0, width, height);
    context.globalAlpha = Math.max(0, Math.min(1, (DURATION_MS - elapsed) / FADE_MS));
    for (let i = pieces.length - 1; i >= 0; i--) {
      const piece = pieces[i];
      piece.vy = Math.min(piece.vy + 0.06 * step, MAX_FALL);
      piece.vx *= 0.985;
      piece.sway += piece.swaySpeed * step;
      piece.tilt += piece.tiltSpeed * step;
      piece.angle += piece.spin * step;
      piece.x += (piece.vx + Math.sin(piece.sway) * 1.2) * step;
      piece.y += piece.vy * step;
      if (piece.y > height + 30) {
        pieces.splice(i, 1);
        continue;
      }

      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.angle);
      context.fillStyle = piece.color;
      const flip = Math.cos(piece.tilt);
      if (piece.shape === "ribbon") {
        context.scale(1, flip);
        context.fillRect(-piece.size / 2, -piece.size / 5, piece.size, piece.size / 2.5);
      } else if (piece.shape === "dot") {
        context.beginPath();
        context.arc(0, 0, piece.size / 2, 0, Math.PI * 2);
        context.fill();
      } else {
        context.scale(1, 0.4 + 0.6 * Math.abs(flip));
        hexagon(context, piece.size / 2);
      }
      context.restore();
    }

    if (elapsed < DURATION_MS && (pieces.length || elapsed < POUR_MS)) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
