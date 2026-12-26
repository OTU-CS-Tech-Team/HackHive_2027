// A one-off confetti burst on a full-screen canvas that cleans itself up.
// Small on purpose (no library). Does nothing for prefers-reduced-motion.

const COLORS = ["#f5b83d", "#f59e0b", "#b0aee3", "#22c55e", "#ec4899", "#38bdf8", "#ffffff"];
const DURATION_MS = 3200;
const PIECES = 160;

type Piece = { x: number; y: number; vx: number; vy: number; size: number; color: string; angle: number; spin: number; wobble: number };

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

  // Two cannons from the bottom corners, aimed up and in.
  const pieces: Piece[] = Array.from({ length: PIECES }, (_, i) => {
    const left = i % 2 === 0;
    const angle = (left ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.7;
    const speed = 11 + Math.random() * 9;
    return {
      x: left ? 0 : width,
      y: height,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 6 + Math.random() * 6,
      color: COLORS[i % COLORS.length],
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      wobble: Math.random() * Math.PI * 2,
    };
  });

  const start = performance.now();
  let last = start;
  const frame = (time: number) => {
    const elapsed = time - start;
    const step = Math.min((time - last) / 16.67, 3);
    last = time;
    context.clearRect(0, 0, width, height);
    context.globalAlpha = Math.max(0, 1 - Math.max(0, elapsed - DURATION_MS * 0.7) / (DURATION_MS * 0.3));
    for (const piece of pieces) {
      piece.vy += 0.32 * step;
      piece.vx *= 0.99;
      piece.vy *= 0.99;
      piece.wobble += 0.1 * step;
      piece.x += (piece.vx + Math.sin(piece.wobble)) * step;
      piece.y += piece.vy * step;
      piece.angle += piece.spin * step;
      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.angle);
      context.fillStyle = piece.color;
      context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      context.restore();
    }
    if (elapsed < DURATION_MS) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
