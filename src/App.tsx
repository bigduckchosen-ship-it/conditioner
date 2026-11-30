import { useEffect, useRef, useState, useCallback } from "react";

// ============ TYPES ============
interface Tomato {
  x: number;
  y: number;
  radius: number;
  wobble: number;
  wobbleSpeed: number;
  isCursed: boolean;
  isGolden: boolean;
  pulsePhase: number;
  dripping: boolean;
}

interface ShadowEntity {
  x: number;
  y: number;
  size: number;
  speed: number;
  alpha: number;
  targetAlpha: number;
  phase: number;
  lifetime: number;
  age: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  decay: number;
  size: number;
  color: string;
}

interface WallEye {
  x: number;
  y: number;
  size: number;
  blinkTimer: number;
  blinkDuration: number;
  isBlinking: boolean;
  lifetime: number;
  age: number;
  pupilX: number;
  pupilY: number;
}

interface ChaseEntity {
  x: number;
  y: number;
  speed: number;
  size: number;
  active: boolean;
  trail: { x: number; y: number; alpha: number }[];
}

interface Mob {
  x: number;
  y: number;
  type: "crawler" | "screamer" | "phantom" | "blob";
  speed: number;
  size: number;
  health: number;
  maxHealth: number;
  phase: number;
  damage: number;
  attackCooldown: number;
}

interface Helper {
  x: number;
  y: number;
  type: "mini" | "turbo" | "shield" | "collector";
  targetX: number;
  targetY: number;
  collectedTomatoes: number;
  shieldActive: boolean;
  phase: number;
}

interface ACPlayer {
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  collectionRadius: number;
  shieldActive: boolean;
  shieldTimer: number;
}

interface ShopItem {
  id: string;
  name: string;
  description: string;
  cost: number;
  purchased: boolean;
  effect: () => void;
}

// ============ AUDIO HELPERS ============
let audioCtx: AudioContext | null = null;

function initAudio() {
  audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
}

function playCreepySound(freq = 80, duration = 0.5, type: OscillatorType = "sawtooth") {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.5, audioCtx.currentTime + duration);
  gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playCollectSound() {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(440, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.1);
  gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.2);
}

function playHorrorAmbient() {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(30 + Math.random() * 20, audioCtx.currentTime);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(200, audioCtx.currentTime);
  gain.gain.setValueAtTime(0.03, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 3);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 3);
}

function playJumpscareSound() {
  if (!audioCtx) return;
  const bufferSize = Math.floor(audioCtx.sampleRate * 0.5);
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
  }
  const source = audioCtx.createBufferSource();
  const gain = audioCtx.createGain();
  source.buffer = buffer;
  gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
  source.connect(gain);
  gain.connect(audioCtx.destination);
  source.start();
}

function playShopSound() {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(600, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(800, audioCtx.currentTime + 0.1);
  gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.3);
}

// ============ CONSTANTS ============
const WORLD_WIDTH = 4000;
const WORLD_HEIGHT = 4000;

const creepyMessages = [
  "ОНО БЛИЖЕ...",
  "ТЫ НЕ ОДИН",
  "ПОМИДОРЫ КРОВАВЫЕ",
  "КОНДИЦИОНЕР ЗНАЕТ",
  "СТЕНЫ ДЫШАТ",
  "НЕ ОБОРАЧИВАЙСЯ",
  "ОНО ГОЛОДНО",
  "ПОДВАЛ ЖДЁТ",
  "ТЫ УЖЕ МЁРТВ",
  "ПОМИДОРЫ КРИЧАТ",
  "ВЕНТИЛЯЦИЯ... ПОМОГИ...",
  "ФРЕОН КОНЧАЕТСЯ",
  "ФИЛЬТР ЗАБИТ КРОВЬЮ",
  "КОМПРЕССОР БЬЁТСЯ КАК СЕРДЦЕ",
  "ПОМОЩНИКИ СПАСУТ ТЕБЯ",
  "МАГАЗИН ОТКРЫТ...",
];

const deathMessages = [
  "Кондиционер замёрз навсегда...",
  "Помидоры впитали его хлад...",
  "Тьма поглотила последний поток воздуха...",
  "Фреон смешался с кровью...",
  "Компрессор остановился... как сердце...",
];

// ============ MAIN COMPONENT ============
export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<"start" | "playing" | "gameover" | "shop">("start");
  const [score, setScore] = useState(0);
  const [sanity, setSanity] = useState(100);
  const [level, setLevel] = useState(1);
  const [creepyMsg, setCreepyMsg] = useState("");
  const [showMsg, setShowMsg] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [deathMsg, setDeathMsg] = useState("");
  const [glitchActive, setGlitchActive] = useState(false);
  const [bloodDrips, setBloodDrips] = useState<{ id: number; left: number }[]>([]);
  const [shopOpen, setShopOpen] = useState(false);

  const gameDataRef = useRef({
    mouseX: 0,
    mouseY: 0,
    tomatoes: [] as Tomato[],
    shadows: [] as ShadowEntity[],
    particles: [] as Particle[],
    eyes: [] as WallEye[],
    chaseEntity: null as ChaseEntity | null,
    mobs: [] as Mob[],
    helpers: [] as Helper[],
    acPlayer: {
      x: WORLD_WIDTH / 2,
      y: WORLD_HEIGHT / 2,
      width: 60,
      height: 80,
      speed: 4,
      collectionRadius: 50,
      shieldActive: false,
      shieldTimer: 0,
    } as ACPlayer,
    camera: { x: 0, y: 0 },
    score: 0,
    sanity: 100,
    level: 1,
    frameCount: 0,
    lastAmbientTime: 0,
    darknessPulse: 0,
    running: false,
    animFrameId: 0,
    shopItems: [] as ShopItem[],
    upgrades: {
      speed: 0,
      collectionRadius: 0,
      shield: false,
      helpers: 0,
    },
  });

  const dripIdRef = useRef(0);

  const triggerGlitch = useCallback(() => {
    setGlitchActive(true);
    setTimeout(() => setGlitchActive(false), 100);
  }, []);

  const showCreepyMessage = useCallback(() => {
    const msg = creepyMessages[Math.floor(Math.random() * creepyMessages.length)];
    setCreepyMsg(msg);
    setShowMsg(true);
    setTimeout(() => setShowMsg(false), 2000);
  }, []);

  const createBloodDrip = useCallback(() => {
    const id = dripIdRef.current++;
    const left = Math.random() * 100;
    setBloodDrips((prev) => [...prev, { id, left }]);
    setTimeout(() => {
      setBloodDrips((prev) => prev.filter((d) => d.id !== id));
    }, 3000);
  }, []);

  const initShopItems = useCallback(() => {
    const data = gameDataRef.current;
    data.shopItems = [
      {
        id: "speed1",
        name: "Ускоренный вентилятор",
        description: "+20% скорости движения",
        cost: 50,
        purchased: false,
        effect: () => {
          data.acPlayer.speed *= 1.2;
          data.upgrades.speed++;
        },
      },
      {
        id: "radius1",
        name: "Расширенный поток",
        description: "+30% радиус сбора",
        cost: 75,
        purchased: false,
        effect: () => {
          data.acPlayer.collectionRadius *= 1.3;
          data.upgrades.collectionRadius++;
        },
      },
      {
        id: "shield",
        name: "Защитный слой",
        description: "Щит на 10 секунд",
        cost: 100,
        purchased: false,
        effect: () => {
          data.acPlayer.shieldActive = true;
          data.acPlayer.shieldTimer = 600;
          data.upgrades.shield = true;
        },
      },
      {
        id: "helper1",
        name: "Мини-кондиционер",
        description: "Помощник собирает помидоры",
        cost: 150,
        purchased: false,
        effect: () => {
          data.helpers.push({
            x: data.acPlayer.x + 50,
            y: data.acPlayer.y,
            type: "mini",
            targetX: data.acPlayer.x,
            targetY: data.acPlayer.y,
            collectedTomatoes: 0,
            shieldActive: false,
            phase: 0,
          });
          data.upgrades.helpers++;
        },
      },
      {
        id: "helper2",
        name: "Турбо-кондиционер",
        description: "Быстрый помощник",
        cost: 200,
        purchased: false,
        effect: () => {
          data.helpers.push({
            x: data.acPlayer.x - 50,
            y: data.acPlayer.y,
            type: "turbo",
            targetX: data.acPlayer.x,
            targetY: data.acPlayer.y,
            collectedTomatoes: 0,
            shieldActive: false,
            phase: 0,
          });
          data.upgrades.helpers++;
        },
      },
      {
        id: "helper3",
        name: "Щит-кондиционер",
        description: "Защищает от мобов",
        cost: 250,
        purchased: false,
        effect: () => {
          data.helpers.push({
            x: data.acPlayer.x,
            y: data.acPlayer.y + 50,
            type: "shield",
            targetX: data.acPlayer.x,
            targetY: data.acPlayer.y,
            collectedTomatoes: 0,
            shieldActive: true,
            phase: 0,
          });
          data.upgrades.helpers++;
        },
      },
    ];
  }, []);

  const startGame = useCallback(() => {
    initAudio();
    const data = gameDataRef.current;
    const canvas = canvasRef.current;
    if (!canvas) return;

    data.score = 0;
    data.sanity = 100;
    data.level = 1;
    data.tomatoes = [];
    data.shadows = [];
    data.particles = [];
    data.eyes = [];
    data.chaseEntity = null;
    data.mobs = [];
    data.helpers = [];
    data.frameCount = 0;
    data.lastAmbientTime = 0;
    data.darknessPulse = 0;
    data.acPlayer.x = WORLD_WIDTH / 2;
    data.acPlayer.y = WORLD_HEIGHT / 2;
    data.acPlayer.speed = 4;
    data.acPlayer.collectionRadius = 50;
    data.acPlayer.shieldActive = false;
    data.acPlayer.shieldTimer = 0;
    data.camera.x = data.acPlayer.x - canvas.width / 2;
    data.camera.y = data.acPlayer.y - canvas.height / 2;
    data.upgrades = { speed: 0, collectionRadius: 0, shield: false, helpers: 0 };
    data.running = true;

    initShopItems();

    // Spawn initial tomatoes across the world
    for (let i = 0; i < 30; i++) {
      data.tomatoes.push({
        x: Math.random() * WORLD_WIDTH,
        y: Math.random() * WORLD_HEIGHT,
        radius: 15 + Math.random() * 10,
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: 0.02 + Math.random() * 0.03,
        isCursed: Math.random() < 0.15,
        isGolden: Math.random() < 0.05,
        pulsePhase: Math.random() * Math.PI * 2,
        dripping: Math.random() < 0.5,
      });
    }

    setScore(0);
    setSanity(100);
    setLevel(1);
    setShopOpen(false);
    setGameState("playing");
    playHorrorAmbient();
  }, [initShopItems]);

  const gameOver = useCallback(() => {
    const data = gameDataRef.current;
    data.running = false;
    cancelAnimationFrame(data.animFrameId);
    playJumpscareSound();
    triggerGlitch();
    setFinalScore(data.score);
    setDeathMsg(deathMessages[Math.floor(Math.random() * deathMessages.length)]);
    setGameState("gameover");
  }, [triggerGlitch]);

  const openShop = useCallback(() => {
    setShopOpen(true);
    setGameState("shop");
  }, []);

  const closeShop = useCallback(() => {
    setShopOpen(false);
    setGameState("playing");
  }, []);

  const purchaseItem = useCallback((itemId: string) => {
    const data = gameDataRef.current;
    const item = data.shopItems.find((i) => i.id === itemId);
    if (!item || item.purchased || data.score < item.cost) return;

    data.score -= item.cost;
    item.purchased = true;
    item.effect();
    setScore(data.score);
    playShopSound();
  }, []);

  // ============ GAME LOOP ============
  useEffect(() => {
    if (gameState !== "playing") return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    const data = gameDataRef.current;

    function spawnBloodParticles(x: number, y: number) {
      for (let i = 0; i < 20; i++) {
        data.particles.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 4,
          vy: (Math.random() - 0.5) * 4,
          life: 1,
          decay: 0.02 + Math.random() * 0.03,
          size: 2 + Math.random() * 4,
          color: Math.random() < 0.5 ? "#8b0000" : "#ff0000",
        });
      }
    }

    function spawnMob() {
      const types: Mob["type"][] = ["crawler", "screamer", "phantom", "blob"];
      const type = types[Math.floor(Math.random() * types.length)];
      const angle = Math.random() * Math.PI * 2;
      const dist = 500 + Math.random() * 300;
      data.mobs.push({
        x: data.acPlayer.x + Math.cos(angle) * dist,
        y: data.acPlayer.y + Math.sin(angle) * dist,
        type,
        speed: type === "crawler" ? 1.5 : type === "screamer" ? 2 : type === "phantom" ? 1 : 0.8,
        size: type === "blob" ? 50 : 30,
        health: type === "blob" ? 5 : 3,
        maxHealth: type === "blob" ? 5 : 3,
        phase: Math.random() * Math.PI * 2,
        damage: type === "screamer" ? 15 : 10,
        attackCooldown: 0,
      });
    }

    function drawBackground() {
      // Dark floor with tiles
      ctx!.fillStyle = "#0d0d0d";
      ctx!.fillRect(0, 0, canvas!.width, canvas!.height);

      const tileSize = 80;
      const startX = Math.floor(data.camera.x / tileSize) * tileSize;
      const startY = Math.floor(data.camera.y / tileSize) * tileSize;

      for (let x = startX; x < data.camera.x + canvas!.width + tileSize; x += tileSize) {
        for (let y = startY; y < data.camera.y + canvas!.height + tileSize; y += tileSize) {
          const screenX = x - data.camera.x;
          const screenY = y - data.camera.y;
          const brightness = 8 + Math.sin(x * 0.01 + y * 0.01 + data.frameCount * 0.005) * 3;
          ctx!.fillStyle = `rgb(${brightness}, ${brightness * 0.8}, ${brightness * 0.8})`;
          ctx!.fillRect(screenX, screenY, tileSize - 2, tileSize - 2);
        }
      }

      // World boundaries
      ctx!.strokeStyle = "#4a0000";
      ctx!.lineWidth = 4;
      ctx!.strokeRect(-data.camera.x, -data.camera.y, WORLD_WIDTH, WORLD_HEIGHT);

      // Darkness around player
      data.darknessPulse += 0.01;
      const pulseAlpha = 0.3 + Math.sin(data.darknessPulse) * 0.1;
      const playerScreenX = data.acPlayer.x - data.camera.x;
      const playerScreenY = data.acPlayer.y - data.camera.y;
      const darkGrad = ctx!.createRadialGradient(
        playerScreenX,
        playerScreenY,
        150,
        playerScreenX,
        playerScreenY,
        500
      );
      darkGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
      darkGrad.addColorStop(1, `rgba(0, 0, 0, ${pulseAlpha})`);
      ctx!.fillStyle = darkGrad;
      ctx!.fillRect(0, 0, canvas!.width, canvas!.height);
    }

    function drawACPlayer() {
      const screenX = data.acPlayer.x - data.camera.x;
      const screenY = data.acPlayer.y - data.camera.y;

      ctx!.save();
      ctx!.translate(screenX, screenY);

      const w = data.acPlayer.width;
      const h = data.acPlayer.height;

      // Shield effect
      if (data.acPlayer.shieldActive) {
        ctx!.save();
        ctx!.globalAlpha = 0.3 + Math.sin(data.frameCount * 0.1) * 0.1;
        ctx!.strokeStyle = "#00aaff";
        ctx!.lineWidth = 3;
        ctx!.beginPath();
        ctx!.arc(0, 0, w * 0.8, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.restore();
      }

      // Shadow
      ctx!.fillStyle = "rgba(0, 0, 0, 0.4)";
      ctx!.fillRect(-w / 2 + 5, -h / 2 + 5, w, h);

      // Main body with gradient
      const bodyGrad = ctx!.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      bodyGrad.addColorStop(0, "#3a3a3a");
      bodyGrad.addColorStop(0.5, "#2a2a2a");
      bodyGrad.addColorStop(1, "#1a1a1a");
      ctx!.fillStyle = bodyGrad;
      ctx!.fillRect(-w / 2, -h / 2, w, h);

      // Border with glow
      ctx!.strokeStyle = "#444";
      ctx!.lineWidth = 2;
      ctx!.strokeRect(-w / 2, -h / 2, w, h);

      // Vents with blue glow
      for (let i = 0; i < 4; i++) {
        ctx!.fillStyle = "#111";
        ctx!.fillRect(-w / 2 + 8, -h / 2 + 10 + i * 12, w - 16, 6);
        ctx!.fillStyle = `rgba(0, 150, 255, ${0.2 + Math.sin(data.frameCount * 0.05 + i) * 0.1})`;
        ctx!.fillRect(-w / 2 + 8, -h / 2 + 10 + i * 12, w - 16, 6);
      }

      // LED display
      ctx!.fillStyle = "#001100";
      ctx!.fillRect(-w / 2 + 10, h / 2 - 25, w - 20, 15);
      ctx!.fillStyle = `rgba(0, 255, 0, ${0.5 + Math.sin(data.frameCount * 0.1) * 0.3})`;
      ctx!.font = "10px monospace";
      ctx!.fillText(`${data.sanity.toFixed(0)}°`, -w / 2 + 15, h / 2 - 14);

      // Creepy eyes
      const eyeY = -h / 2 + 35;
      ctx!.fillStyle = "#ff0000";
      ctx!.shadowColor = "#ff0000";
      ctx!.shadowBlur = 10 + Math.sin(data.frameCount * 0.1) * 5;
      ctx!.beginPath();
      ctx!.arc(-10, eyeY, 5, 0, Math.PI * 2);
      ctx!.arc(10, eyeY, 5, 0, Math.PI * 2);
      ctx!.fill();

      // Pupils
      const dx = data.mouseX - screenX;
      const dy = data.mouseY - screenY;
      const angle = Math.atan2(dy, dx);
      ctx!.fillStyle = "#440000";
      ctx!.shadowBlur = 0;
      ctx!.beginPath();
      ctx!.arc(-10 + Math.cos(angle) * 2, eyeY + Math.sin(angle) * 2, 2.5, 0, Math.PI * 2);
      ctx!.arc(10 + Math.cos(angle) * 2, eyeY + Math.sin(angle) * 2, 2.5, 0, Math.PI * 2);
      ctx!.fill();

      // Cold air particles
      if (data.frameCount % 3 === 0) {
        for (let i = 0; i < 2; i++) {
          data.particles.push({
            x: data.acPlayer.x + (Math.random() - 0.5) * w,
            y: data.acPlayer.y + h / 2,
            vx: (Math.random() - 0.5) * 2,
            vy: Math.random() * 2,
            life: 1,
            decay: 0.03,
            size: 2 + Math.random() * 2,
            color: "rgba(100, 150, 255, 0.3)",
          });
        }
      }

      ctx!.restore();
    }

    function drawHelper(helper: Helper) {
      const screenX = helper.x - data.camera.x;
      const screenY = helper.y - data.camera.y;

      ctx!.save();
      ctx!.translate(screenX, screenY);

      const size = helper.type === "turbo" ? 35 : 30;

      // Different colors for different helpers
      let color1 = "#2a2a2a";
      let color2 = "#1a1a1a";
      let glowColor = "rgba(0, 150, 255, 0.3)";

      if (helper.type === "turbo") {
        color1 = "#2a3a2a";
        color2 = "#1a2a1a";
        glowColor = "rgba(0, 255, 100, 0.3)";
      } else if (helper.type === "shield") {
        color1 = "#2a2a3a";
        color2 = "#1a1a2a";
        glowColor = "rgba(100, 100, 255, 0.3)";
      }

      // Body
      const bodyGrad = ctx!.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
      bodyGrad.addColorStop(0, color1);
      bodyGrad.addColorStop(1, color2);
      ctx!.fillStyle = bodyGrad;
      ctx!.fillRect(-size / 2, -size / 2, size, size);

      // Glow
      ctx!.strokeStyle = glowColor;
      ctx!.lineWidth = 2;
      ctx!.strokeRect(-size / 2, -size / 2, size, size);

      // Eyes
      ctx!.fillStyle = "#ff0000";
      ctx!.shadowColor = "#ff0000";
      ctx!.shadowBlur = 5;
      ctx!.beginPath();
      ctx!.arc(-5, -5, 3, 0, Math.PI * 2);
      ctx!.arc(5, -5, 3, 0, Math.PI * 2);
      ctx!.fill();

      ctx!.restore();
    }

    function drawMob(mob: Mob) {
      const screenX = mob.x - data.camera.x;
      const screenY = mob.y - data.camera.y;

      ctx!.save();
      ctx!.translate(screenX, screenY);

      mob.phase += 0.05;

      if (mob.type === "crawler") {
        // Spider-like creature
        ctx!.fillStyle = "#1a0000";
        ctx!.beginPath();
        ctx!.arc(0, 0, mob.size, 0, Math.PI * 2);
        ctx!.fill();

        // Legs
        ctx!.strokeStyle = "#2a0000";
        ctx!.lineWidth = 3;
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * Math.PI * 2 + mob.phase;
          ctx!.beginPath();
          ctx!.moveTo(0, 0);
          ctx!.lineTo(Math.cos(angle) * mob.size * 1.5, Math.sin(angle) * mob.size * 1.5);
          ctx!.stroke();
        }

        // Eyes
        ctx!.fillStyle = "#ff0000";
        ctx!.beginPath();
        ctx!.arc(-8, -5, 4, 0, Math.PI * 2);
        ctx!.arc(8, -5, 4, 0, Math.PI * 2);
        ctx!.fill();
      } else if (mob.type === "screamer") {
        // Ghostly figure
        ctx!.globalAlpha = 0.7 + Math.sin(mob.phase) * 0.2;
        ctx!.fillStyle = "#2a0000";
        ctx!.beginPath();
        ctx!.ellipse(0, 0, mob.size, mob.size * 1.5, 0, 0, Math.PI * 2);
        ctx!.fill();

        // Mouth
        ctx!.fillStyle = "#000";
        ctx!.beginPath();
        ctx!.ellipse(0, 10, 10, 15, 0, 0, Math.PI * 2);
        ctx!.fill();

        // Eyes
        ctx!.fillStyle = "#ff0000";
        ctx!.shadowColor = "#ff0000";
        ctx!.shadowBlur = 10;
        ctx!.beginPath();
        ctx!.arc(-8, -10, 5, 0, Math.PI * 2);
        ctx!.arc(8, -10, 5, 0, Math.PI * 2);
        ctx!.fill();
      } else if (mob.type === "phantom") {
        // Floating shadow
        ctx!.globalAlpha = 0.5 + Math.sin(mob.phase) * 0.3;
        const gradient = ctx!.createRadialGradient(0, 0, 0, 0, 0, mob.size);
        gradient.addColorStop(0, "rgba(40, 0, 0, 0.8)");
        gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx!.fillStyle = gradient;
        ctx!.beginPath();
        ctx!.arc(0, 0, mob.size, 0, Math.PI * 2);
        ctx!.fill();

        // Eyes
        ctx!.fillStyle = "#ff0000";
        ctx!.shadowColor = "#ff0000";
        ctx!.shadowBlur = 8;
        ctx!.beginPath();
        ctx!.arc(-6, -3, 3, 0, Math.PI * 2);
        ctx!.arc(6, -3, 3, 0, Math.PI * 2);
        ctx!.fill();
      } else if (mob.type === "blob") {
        // Amorphous blob
        ctx!.fillStyle = "#3a0000";
        ctx!.beginPath();
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * Math.PI * 2;
          const radius = mob.size + Math.sin(mob.phase + i) * 5;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          if (i === 0) ctx!.moveTo(x, y);
          else ctx!.lineTo(x, y);
        }
        ctx!.closePath();
        ctx!.fill();

        // Multiple eyes
        ctx!.fillStyle = "#ff0000";
        for (let i = 0; i < 5; i++) {
          const angle = (i / 5) * Math.PI * 2 + mob.phase * 0.5;
          const dist = mob.size * 0.4;
          ctx!.beginPath();
          ctx!.arc(Math.cos(angle) * dist, Math.sin(angle) * dist, 3, 0, Math.PI * 2);
          ctx!.fill();
        }
      }

      // Health bar
      if (mob.health < mob.maxHealth) {
        ctx!.fillStyle = "#000";
        ctx!.fillRect(-mob.size, -mob.size - 10, mob.size * 2, 4);
        ctx!.fillStyle = "#ff0000";
        ctx!.fillRect(-mob.size, -mob.size - 10, (mob.health / mob.maxHealth) * mob.size * 2, 4);
      }

      ctx!.restore();
    }

    function drawTomato(t: Tomato) {
      const screenX = t.x - data.camera.x;
      const screenY = t.y - data.camera.y;

      // Skip if off screen
      if (screenX < -50 || screenX > canvas!.width + 50 || screenY < -50 || screenY > canvas!.height + 50) {
        return;
      }

      t.wobble += t.wobbleSpeed;
      t.pulsePhase += 0.05;
      const pulse = Math.sin(t.pulsePhase) * 2;
      const r = t.radius + pulse;

      ctx!.save();
      ctx!.translate(screenX, screenY);
      ctx!.rotate(Math.sin(t.wobble) * 0.1);

      ctx!.beginPath();
      ctx!.ellipse(0, r + 5, r * 0.8, 4, 0, 0, Math.PI * 2);
      ctx!.fillStyle = "rgba(0, 0, 0, 0.3)";
      ctx!.fill();

      const gradient = ctx!.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
      if (t.isGolden) {
        gradient.addColorStop(0, "#ffdd00");
        gradient.addColorStop(0.5, "#ffaa00");
        gradient.addColorStop(1, "#885500");
      } else if (t.isCursed) {
        gradient.addColorStop(0, "#4a0000");
        gradient.addColorStop(0.5, "#2a0000");
        gradient.addColorStop(1, "#1a0000");
      } else {
        gradient.addColorStop(0, "#cc2200");
        gradient.addColorStop(0.5, "#8b0000");
        gradient.addColorStop(1, "#4a0000");
      }

      ctx!.beginPath();
      ctx!.arc(0, 0, r, 0, Math.PI * 2);
      ctx!.fillStyle = gradient;
      ctx!.fill();

      ctx!.beginPath();
      ctx!.moveTo(-3, -r);
      ctx!.lineTo(0, -r - 8);
      ctx!.lineTo(3, -r);
      ctx!.fillStyle = "#2d4a00";
      ctx!.fill();

      if (t.isCursed) {
        ctx!.fillStyle = "#ff0000";
        ctx!.beginPath();
        ctx!.arc(-r * 0.3, -r * 0.1, 3, 0, Math.PI * 2);
        ctx!.arc(r * 0.3, -r * 0.1, 3, 0, Math.PI * 2);
        ctx!.fill();

        ctx!.shadowColor = "#ff0000";
        ctx!.shadowBlur = 10;
        ctx!.beginPath();
        ctx!.arc(-r * 0.3, -r * 0.1, 2, 0, Math.PI * 2);
        ctx!.arc(r * 0.3, -r * 0.1, 2, 0, Math.PI * 2);
        ctx!.fillStyle = "#ff4444";
        ctx!.fill();
        ctx!.shadowBlur = 0;
      }

      if (t.isGolden) {
        ctx!.shadowColor = "#ffdd00";
        ctx!.shadowBlur = 15;
        ctx!.strokeStyle = "#ffdd00";
        ctx!.lineWidth = 2;
        ctx!.beginPath();
        ctx!.arc(0, 0, r + 3, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.shadowBlur = 0;
      }

      if (t.dripping) {
        ctx!.beginPath();
        ctx!.moveTo(-2, r - 2);
        ctx!.lineTo(-1, r + 10 + Math.sin(t.wobble * 2) * 5);
        ctx!.lineTo(1, r + 10 + Math.sin(t.wobble * 2) * 5);
        ctx!.lineTo(2, r - 2);
        ctx!.fillStyle = "#8b0000";
        ctx!.fill();
      }

      ctx!.restore();
    }

    function drawShadow(s: ShadowEntity) {
      const screenX = s.x - data.camera.x;
      const screenY = s.y - data.camera.y;

      ctx!.save();
      ctx!.globalAlpha = s.alpha;
      const gradient = ctx!.createRadialGradient(screenX, screenY, 0, screenX, screenY, s.size);
      gradient.addColorStop(0, "rgba(20, 0, 0, 0.8)");
      gradient.addColorStop(0.5, "rgba(10, 0, 0, 0.4)");
      gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx!.fillStyle = gradient;
      ctx!.beginPath();
      ctx!.arc(screenX, screenY, s.size, 0, Math.PI * 2);
      ctx!.fill();

      if (s.alpha > 0.2 && Math.random() < 0.02) {
        ctx!.fillStyle = `rgba(255, 0, 0, ${s.alpha})`;
        ctx!.beginPath();
        ctx!.arc(screenX - 8, screenY - 5, 2, 0, Math.PI * 2);
        ctx!.arc(screenX + 8, screenY - 5, 2, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.restore();
    }

    function drawEye(e: WallEye) {
      if (e.isBlinking) return;
      const screenX = e.x - data.camera.x;
      const screenY = e.y - data.camera.y;

      const alpha = Math.min(1, e.age / 30) * Math.min(1, (e.lifetime - e.age) / 30);
      ctx!.save();
      ctx!.globalAlpha = alpha * 0.8;

      ctx!.fillStyle = "#1a0000";
      ctx!.beginPath();
      ctx!.ellipse(screenX, screenY, e.size, e.size * 0.6, 0, 0, Math.PI * 2);
      ctx!.fill();

      ctx!.fillStyle = "#ff0000";
      ctx!.beginPath();
      ctx!.arc(screenX + e.pupilX, screenY + e.pupilY, e.size * 0.3, 0, Math.PI * 2);
      ctx!.fill();

      ctx!.shadowColor = "#ff0000";
      ctx!.shadowBlur = 5;
      ctx!.beginPath();
      ctx!.arc(screenX + e.pupilX, screenY + e.pupilY, e.size * 0.15, 0, Math.PI * 2);
      ctx!.fillStyle = "#ff4444";
      ctx!.fill();

      ctx!.restore();
    }

    function drawChaseEntity(ce: ChaseEntity) {
      ce.trail.forEach((t, i) => {
        const screenX = t.x - data.camera.x;
        const screenY = t.y - data.camera.y;
        ctx!.save();
        ctx!.globalAlpha = t.alpha * 0.3;
        ctx!.fillStyle = "#1a0000";
        ctx!.beginPath();
        ctx!.arc(screenX, screenY, ce.size * (i / ce.trail.length), 0, Math.PI * 2);
        ctx!.fill();
        ctx!.restore();
      });

      const screenX = ce.x - data.camera.x;
      const screenY = ce.y - data.camera.y;

      ctx!.save();
      const gradient = ctx!.createRadialGradient(screenX, screenY, 0, screenX, screenY, ce.size);
      gradient.addColorStop(0, "rgba(40, 0, 0, 0.9)");
      gradient.addColorStop(0.7, "rgba(20, 0, 0, 0.5)");
      gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx!.fillStyle = gradient;
      ctx!.beginPath();
      ctx!.arc(screenX, screenY, ce.size, 0, Math.PI * 2);
      ctx!.fill();

      ctx!.fillStyle = "#ff0000";
      ctx!.shadowColor = "#ff0000";
      ctx!.shadowBlur = 15;
      ctx!.beginPath();
      ctx!.arc(screenX - 10, screenY - 5, 4, 0, Math.PI * 2);
      ctx!.arc(screenX + 10, screenY - 5, 4, 0, Math.PI * 2);
      ctx!.fill();

      ctx!.beginPath();
      ctx!.arc(screenX, screenY + 10, 8, 0, Math.PI);
      ctx!.strokeStyle = "#ff0000";
      ctx!.lineWidth = 2;
      ctx!.stroke();
      ctx!.restore();
    }

    function drawParticle(p: Particle) {
      const screenX = p.x - data.camera.x;
      const screenY = p.y - data.camera.y;

      ctx!.save();
      ctx!.globalAlpha = p.life;
      ctx!.fillStyle = p.color;
      ctx!.beginPath();
      ctx!.arc(screenX, screenY, p.size, 0, Math.PI * 2);
      ctx!.fill();
      ctx!.restore();
    }

    // Game loop
    function gameLoop() {
      if (!data.running) return;

      data.frameCount++;

      // Update camera
      data.camera.x = data.acPlayer.x - canvas!.width / 2;
      data.camera.y = data.acPlayer.y - canvas!.height / 2;

      // Move player
      const dx = data.mouseX - (data.acPlayer.x - data.camera.x);
      const dy = data.mouseY - (data.acPlayer.y - data.camera.y);
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 5) {
        data.acPlayer.x += (dx / dist) * data.acPlayer.speed;
        data.acPlayer.y += (dy / dist) * data.acPlayer.speed;
      }

      // Clamp to world bounds
      data.acPlayer.x = Math.max(0, Math.min(WORLD_WIDTH, data.acPlayer.x));
      data.acPlayer.y = Math.max(0, Math.min(WORLD_HEIGHT, data.acPlayer.y));

      // Update shield
      if (data.acPlayer.shieldActive) {
        data.acPlayer.shieldTimer--;
        if (data.acPlayer.shieldTimer <= 0) {
          data.acPlayer.shieldActive = false;
        }
      }

      // Update helpers
      data.helpers.forEach((helper) => {
        helper.phase += 0.05;
        const hdx = data.acPlayer.x - helper.x;
        const hdy = data.acPlayer.y - helper.y;
        const hdist = Math.sqrt(hdx * hdx + hdy * hdy);
        const followDist = helper.type === "turbo" ? 40 : 60;

        if (hdist > followDist) {
          const speed = helper.type === "turbo" ? 3.5 : 2.5;
          helper.x += (hdx / hdist) * speed;
          helper.y += (hdy / hdist) * speed;
        }

        // Helper collects tomatoes
        if (helper.type === "mini" || helper.type === "turbo") {
          for (let i = data.tomatoes.length - 1; i >= 0; i--) {
            const t = data.tomatoes[i];
            const tdx = helper.x - t.x;
            const tdy = helper.y - t.y;
            const tdist = Math.sqrt(tdx * tdx + tdy * tdy);

            if (tdist < 40) {
              if (!t.isCursed) {
                data.score += t.isGolden ? 5 : 1;
                playCollectSound();
                for (let j = 0; j < 8; j++) {
                  data.particles.push({
                    x: t.x,
                    y: t.y,
                    vx: (Math.random() - 0.5) * 4,
                    vy: (Math.random() - 0.5) * 4,
                    life: 1,
                    decay: 0.02 + Math.random() * 0.03,
                    size: 2 + Math.random() * 4,
                    color: t.isGolden ? "#ffdd00" : "#cc2200",
                  });
                }
              } else {
                data.sanity -= 5;
                playCreepySound(60, 0.8, "square");
              }
              data.tomatoes.splice(i, 1);
              helper.collectedTomatoes++;
            }
          }
        }
      });

      // Update mobs
      data.mobs.forEach((mob) => {
        const mdx = data.acPlayer.x - mob.x;
        const mdy = data.acPlayer.y - mob.y;
        const mdist = Math.sqrt(mdx * mdx + mdy * mdy);

        if (mdist > 0) {
          mob.x += (mdx / mdist) * mob.speed;
          mob.y += (mdy / mdist) * mob.speed;
        }

        // Check collision with player
        if (mdist < mob.size + 30) {
          mob.attackCooldown--;
          if (mob.attackCooldown <= 0) {
            if (!data.acPlayer.shieldActive) {
              data.sanity -= mob.damage;
              playCreepySound(50, 0.5, "square");
              triggerGlitch();
              spawnBloodParticles(data.acPlayer.x, data.acPlayer.y);
            }
            mob.attackCooldown = 60;
          }
        }

        // Check collision with helpers (shield type damages mobs)
        data.helpers.forEach((helper) => {
          if (helper.type === "shield") {
            const hdx = helper.x - mob.x;
            const hdy = helper.y - mob.y;
            const hdist = Math.sqrt(hdx * hdx + hdy * hdy);
            if (hdist < 50) {
              mob.health -= 0.05;
            }
          }
        });
      });

      // Remove dead mobs
      data.mobs = data.mobs.filter((mob) => mob.health > 0);

      // Clear and draw
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
      drawBackground();

      // Draw shadows
      data.shadows = data.shadows.filter((s) => {
        s.age++;
        s.phase += 0.02;
        s.x += Math.sin(s.phase) * s.speed;
        s.y += Math.cos(s.phase * 0.7) * s.speed * 0.5;
        if (s.age < 60) s.alpha = (s.age / 60) * s.targetAlpha;
        else if (s.age > s.lifetime - 60) s.alpha = ((s.lifetime - s.age) / 60) * s.targetAlpha;
        return s.age < s.lifetime;
      });
      data.shadows.forEach(drawShadow);

      // Draw eyes
      data.eyes = data.eyes.filter((e) => {
        e.age++;
        e.blinkTimer++;
        if (e.blinkTimer > e.blinkDuration) {
          e.isBlinking = true;
          if (e.blinkTimer > e.blinkDuration + 10) {
            e.blinkTimer = 0;
            e.isBlinking = false;
          }
        }
        const edx = data.acPlayer.x - e.x;
        const edy = data.acPlayer.y - e.y;
        const edist = Math.sqrt(edx * edx + edy * edy);
        if (edist > 0) {
          e.pupilX = (edx / edist) * 2;
          e.pupilY = (edy / edist) * 2;
        }
        return e.age < e.lifetime;
      });
      data.eyes.forEach(drawEye);

      // Draw tomatoes
      data.tomatoes.forEach(drawTomato);

      // Draw helpers
      data.helpers.forEach(drawHelper);

      // Draw player
      drawACPlayer();

      // Draw mobs
      data.mobs.forEach(drawMob);

      // Draw chase entity
      if (data.chaseEntity) {
        const ce = data.chaseEntity;
        const cdx = data.acPlayer.x - ce.x;
        const cdy = data.acPlayer.y - ce.y;
        const cdist = Math.sqrt(cdx * cdx + cdy * cdy);
        ce.x += (cdx / cdist) * ce.speed;
        ce.y += (cdy / cdist) * ce.speed;
        ce.trail.push({ x: ce.x, y: ce.y, alpha: 1 });
        if (ce.trail.length > 20) ce.trail.shift();
        ce.trail.forEach((t) => (t.alpha *= 0.9));

        if (cdist < 40) {
          if (!data.acPlayer.shieldActive) {
            data.sanity -= 20;
            playJumpscareSound();
            triggerGlitch();
            spawnBloodParticles(data.acPlayer.x, data.acPlayer.y);
          }
          data.chaseEntity = null;
        } else {
          drawChaseEntity(ce);
        }
      }

      // Update particles
      data.particles = data.particles.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.life -= p.decay;
        return p.life > 0;
      });
      data.particles.forEach(drawParticle);

      // Collisions with tomatoes
      for (let i = data.tomatoes.length - 1; i >= 0; i--) {
        const t = data.tomatoes[i];
        const tdx = data.acPlayer.x - t.x;
        const tdy = data.acPlayer.y - t.y;
        const tdist = Math.sqrt(tdx * tdx + tdy * tdy);

        if (tdist < data.acPlayer.collectionRadius) {
          if (t.isCursed) {
            if (!data.acPlayer.shieldActive) {
              data.sanity -= 10;
              playCreepySound(60, 0.8, "square");
              triggerGlitch();
              spawnBloodParticles(t.x, t.y);
              if (Math.random() < 0.3) showCreepyMessage();
            }
          } else {
            data.score += t.isGolden ? 5 : 1;
            playCollectSound();
            for (let j = 0; j < 8; j++) {
              data.particles.push({
                x: t.x,
                y: t.y,
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4,
                life: 1,
                decay: 0.02 + Math.random() * 0.03,
                size: 2 + Math.random() * 4,
                color: t.isGolden ? "#ffdd00" : "#cc2200",
              });
            }
          }
          data.tomatoes.splice(i, 1);
        }
      }

      // Spawning
      if (data.frameCount % 60 === 0) {
        const maxTomatoes = 30 + data.level * 5;
        if (data.tomatoes.length < maxTomatoes) {
          data.tomatoes.push({
            x: Math.random() * WORLD_WIDTH,
            y: Math.random() * WORLD_HEIGHT,
            radius: 15 + Math.random() * 10,
            wobble: Math.random() * Math.PI * 2,
            wobbleSpeed: 0.02 + Math.random() * 0.03,
            isCursed: Math.random() < 0.15 + data.level * 0.02,
            isGolden: Math.random() < 0.05,
            pulsePhase: Math.random() * Math.PI * 2,
            dripping: Math.random() < 0.5,
          });
        }
      }

      // Spawn mobs
      if (data.frameCount % 300 === 0 && data.mobs.length < 5 + data.level * 2) {
        spawnMob();
      }

      if (data.shadows.length < 3 + data.level && Math.random() < 0.01) {
        data.shadows.push({
          x: data.acPlayer.x + (Math.random() - 0.5) * 1000,
          y: data.acPlayer.y + (Math.random() - 0.5) * 1000,
          size: 30 + Math.random() * 50,
          speed: 0.5 + Math.random() * 1.5,
          alpha: 0,
          targetAlpha: 0.3 + Math.random() * 0.4,
          phase: Math.random() * Math.PI * 2,
          lifetime: 300 + Math.random() * 500,
          age: 0,
        });
      }

      if (data.eyes.length < 5 + data.level * 2 && Math.random() < 0.005) {
        const side = Math.floor(Math.random() * 4);
        let ex: number, ey: number;
        const offset = 10;
        switch (side) {
          case 0: ex = data.acPlayer.x + (Math.random() - 0.5) * 1000; ey = data.acPlayer.y - 500; break;
          case 1: ex = data.acPlayer.x + (Math.random() - 0.5) * 1000; ey = data.acPlayer.y + 500; break;
          case 2: ex = data.acPlayer.x - 500; ey = data.acPlayer.y + (Math.random() - 0.5) * 1000; break;
          default: ex = data.acPlayer.x + 500; ey = data.acPlayer.y + (Math.random() - 0.5) * 1000; break;
        }
        data.eyes.push({
          x: ex,
          y: ey,
          size: 4 + Math.random() * 6,
          blinkTimer: 0,
          blinkDuration: 100 + Math.random() * 200,
          isBlinking: false,
          lifetime: 500 + Math.random() * 500,
          age: 0,
          pupilX: 0,
          pupilY: 0,
        });
      }

      // Chase entity spawning
      if (data.level >= 3 && !data.chaseEntity && Math.random() < 0.002 * data.level) {
        data.chaseEntity = {
          x: data.acPlayer.x + (Math.random() < 0.5 ? -500 : 500),
          y: data.acPlayer.y + (Math.random() - 0.5) * 500,
          speed: 2 + data.level * 0.3,
          size: 40,
          active: true,
          trail: [],
        };
        playCreepySound(30, 2, "sawtooth");
        showCreepyMessage();
      }

      // Update React state
      if (data.frameCount % 10 === 0) {
        setScore(data.score);
        setSanity(Math.max(0, data.sanity));
        if (data.score > 0 && data.score % 10 === 0) {
          const newLevel = Math.floor(data.score / 10) + 1;
          if (newLevel !== data.level) {
            data.level = newLevel;
            setLevel(newLevel);
            showCreepyMessage();
            playCreepySound(40, 1.5, "sawtooth");
          }
        }
      }

      // Sanity drain
      data.sanity -= 0.005 + data.level * 0.003;

      // Ambient sounds
      if (data.frameCount - data.lastAmbientTime > 300 + Math.random() * 200) {
        playHorrorAmbient();
        data.lastAmbientTime = data.frameCount;
      }

      // Random events
      if (Math.random() < 0.002 * data.level) triggerGlitch();
      if (Math.random() < 0.003 * data.level) createBloodDrip();
      if (Math.random() < 0.001 * data.level && data.sanity < 50) showCreepyMessage();

      // Low sanity red overlay
      if (data.sanity < 30) {
        ctx!.save();
        ctx!.globalAlpha = 0.1 + Math.sin(data.frameCount * 0.1) * 0.05;
        ctx!.fillStyle = "#ff0000";
        ctx!.fillRect(0, 0, canvas!.width, canvas!.height);
        ctx!.restore();
      }

      // Game over
      if (data.sanity <= 0) {
        gameOver();
        return;
      }

      data.animFrameId = requestAnimationFrame(gameLoop);
    }

    data.animFrameId = requestAnimationFrame(gameLoop);

    return () => {
      data.running = false;
      cancelAnimationFrame(data.animFrameId);
      window.removeEventListener("resize", resizeCanvas);
    };
  }, [gameState, triggerGlitch, showCreepyMessage, createBloodDrip, gameOver]);

  // Mouse tracking
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      gameDataRef.current.mouseX = e.clientX;
      gameDataRef.current.mouseY = e.clientY;
      const cursor = document.getElementById("custom-cursor");
      if (cursor) {
        cursor.style.left = e.clientX - 10 + "px";
        cursor.style.top = e.clientY - 10 + "px";
      }
    };
    document.addEventListener("mousemove", handleMouseMove);
    return () => document.removeEventListener("mousemove", handleMouseMove);
  }, []);

  // Prevent context menu
  useEffect(() => {
    const handler = (e: Event) => e.preventDefault();
    document.addEventListener("contextmenu", handler);
    return () => document.removeEventListener("contextmenu", handler);
  }, []);

  return (
    <div className="game-root">
      <div id="custom-cursor" />
      <div className="game-container">
        <canvas ref={canvasRef} className="game-canvas" />
      </div>

      <div className="scanlines" />
      <div className="vignette" />
      <div className="flicker-overlay" />
      <div className="static-noise" />

      {bloodDrips.map((drip) => (
        <div key={drip.id} className="blood-drip" style={{ left: `${drip.left}%` }} />
      ))}

      {gameState === "playing" && (
        <div className="hud">
          <div className="score">ПОМИДОРЫ: {score}</div>
          <div className="sanity-label">РАССУДОК:</div>
          <div className="sanity-bar">
            <div className="sanity-fill" style={{ width: `${Math.max(0, sanity)}%` }} />
          </div>
          <div className={`warning ${sanity < 50 ? "visible" : ""}`}>ОНО НАБЛЮДАЕТ...</div>
          <div className="level-display">ЭТАЖ: {level}</div>
          <button className="shop-btn" onClick={openShop}>
            МАГАЗИН [B]
          </button>
        </div>
      )}

      <div
        className="creepy-message"
        style={{
          opacity: showMsg ? 1 : 0,
          transform: `translate(-50%, -50%) rotate(${showMsg ? (Math.random() - 0.5) * 5 : 0}deg)`,
        }}
      >
        {creepyMsg}
      </div>

      {glitchActive && <div className="glitch-overlay" />}

      {gameState === "start" && (
        <div className="start-screen">
          <h1 className="game-title">КОНДИЦИОНЕР</h1>
          <div className="subtitle">
            Он проснулся в огромном подвале. Помидоры повсюду.
            <br />
            Что-то наблюдает из темноты. Собирай. Выживай.
            <br />
            Не оглядывайся.
            <br />
            <br />
            <span style={{ color: "#888", fontSize: "14px" }}>
              Управление: мышь | Магазин: B | Открытый мир
            </span>
          </div>
          <button className="start-btn" onClick={startGame}>
            НАЧАТЬ ЖАТВУ
          </button>
        </div>
      )}

      {gameState === "shop" && (
        <div className="shop-screen">
          <h1 className="shop-title">МАГАЗИН</h1>
          <div className="shop-score">Помидоры: {score}</div>
          <div className="shop-items">
            {gameDataRef.current.shopItems.map((item) => (
              <div key={item.id} className={`shop-item ${item.purchased ? "purchased" : ""}`}>
                <div className="item-name">{item.name}</div>
                <div className="item-desc">{item.description}</div>
                <div className="item-cost">Цена: {item.cost}</div>
                {!item.purchased ? (
                  <button
                    className="buy-btn"
                    onClick={() => purchaseItem(item.id)}
                    disabled={score < item.cost}
                  >
                    КУПИТЬ
                  </button>
                ) : (
                  <div className="purchased-label">КУПЛЕНО</div>
                )}
              </div>
            ))}
          </div>
          <button className="close-shop-btn" onClick={closeShop}>
            ЗАКРЫТЬ [ESC]
          </button>
        </div>
      )}

      {gameState === "gameover" && (
        <div className="gameover-screen">
          <h1 className="gameover-title">ТЫ ПОГЛОЩЁН</h1>
          <div className="final-score">Собрано помидоров: {finalScore}</div>
          <div className="death-message">{deathMsg}</div>
          <button className="restart-btn" onClick={startGame}>
            ПОПРОБОВАТЬ СНОВА
          </button>
        </div>
      )}
    </div>
  );
}
