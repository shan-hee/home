interface Firefly {
  x: number;
  y: number;
  opacity: number;
  speedX: number;
  speedY: number;
  radius: number;
  phase: number;
}

let animationFrameId: number | null = null;
let canvas: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;
let glowSprite: HTMLCanvasElement | null = null;
let viewportWidth = 0;
let viewportHeight = 0;
let lastFrameTime = 0;
const fireflies: Firefly[] = [];

const getGlowSprite = () => {
  if (glowSprite) return glowSprite;
  const size = 32;
  const sprite = document.createElement("canvas");
  sprite.width = size;
  sprite.height = size;
  const spriteContext = sprite.getContext("2d");
  if (spriteContext) {
    const center = size / 2;
    const gradient = spriteContext.createRadialGradient(center, center, 0, center, center, center);
    gradient.addColorStop(0, "rgba(255, 248, 160, 1)");
    gradient.addColorStop(0.28, "rgba(255, 243, 107, 0.85)");
    gradient.addColorStop(1, "rgba(255, 243, 107, 0)");
    spriteContext.fillStyle = gradient;
    spriteContext.fillRect(0, 0, size, size);
  }
  glowSprite = sprite;
  return sprite;
};

const resizeCanvas = () => {
  if (!canvas || !context) return;
  viewportWidth = window.innerWidth;
  viewportHeight = window.innerHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(viewportWidth * ratio);
  canvas.height = Math.round(viewportHeight * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
};

const createFireflies = () => {
  const count = window.matchMedia("(max-width: 720px)").matches ? 24 : 48;
  fireflies.length = 0;
  for (let index = 0; index < count; index++) {
    fireflies.push({
      x: Math.random() * viewportWidth,
      y: Math.random() * viewportHeight,
      opacity: Math.random() * 0.6 + 0.2,
      speedX: (Math.random() * 0.7 - 0.35) * 60,
      speedY: (Math.random() * 0.7 - 0.35) * 60,
      radius: Math.random() * 1.7 + 0.8,
      phase: Math.random() * Math.PI * 2,
    });
  }
};

const render = (timestamp: number) => {
  if (!context) return;
  const deltaSeconds = lastFrameTime === 0
    ? 1 / 60
    : Math.min((timestamp - lastFrameTime) / 1000, 0.05);
  lastFrameTime = timestamp;

  const sprite = getGlowSprite();
  context.clearRect(0, 0, viewportWidth, viewportHeight);
  for (const firefly of fireflies) {
    firefly.x += firefly.speedX * deltaSeconds;
    firefly.y += firefly.speedY * deltaSeconds;
    firefly.phase += 1.5 * deltaSeconds;
    if (firefly.x > viewportWidth) firefly.x = 0;
    if (firefly.x < 0) firefly.x = viewportWidth;
    if (firefly.y > viewportHeight) firefly.y = 0;
    if (firefly.y < 0) firefly.y = viewportHeight;
    const drawRadius = firefly.radius * 4.5;
    context.globalAlpha = firefly.opacity * (0.65 + Math.sin(firefly.phase) * 0.35);
    context.drawImage(sprite, firefly.x - drawRadius, firefly.y - drawRadius, drawRadius * 2, drawRadius * 2);
  }
  context.globalAlpha = 1;
  animationFrameId = requestAnimationFrame(render);
};

const initFirefly = () => {
  if (canvas) return;
  canvas = document.createElement("canvas");
  canvas.id = "fireflyCanvas";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: "0",
  });
  document.body.appendChild(canvas);
  context = canvas.getContext("2d");
  if (!context) {
    canvas.remove();
    canvas = null;
    return;
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  createFireflies();
  lastFrameTime = 0;
  animationFrameId = requestAnimationFrame(render);
};

const closeFirefly = () => {
  if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
  animationFrameId = null;
  window.removeEventListener("resize", resizeCanvas);
  canvas?.remove();
  canvas = null;
  context = null;
  lastFrameTime = 0;
  fireflies.length = 0;
};

export { initFirefly, closeFirefly };
