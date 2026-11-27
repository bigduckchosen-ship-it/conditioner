import { useEffect, useRef, useState, useCallback } from "react";

// ============ TYPES ============
interface Tomato {
  x: number;
  y: number;
  radius: number;
  wobble: number;
  wobbleSpeed: number;
  isCursed: boolean;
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

interface ACPlayer {
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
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

// ============ CREEPY MESSAGES ============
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
  const [gameState, setGameState] = useState<"start" | "playing" | "gameover">("start");
  const [score, setScore] = useState(0);
  const [sanity, setSanity] = useState(100);
  const [level, setLevel] = useState(1);
  const [creepyMsg, setCreepyMsg] = useState("");
  const [showMsg, setShowMsg] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [deathMsg, setDeathMsg] = useState("");
  const [glitchActive, setGlitchActive] = useState(false);
  const [bloodDrips, setBloodDrips] = useState<{ id: number; left: number }[]>([]);

  const gameDataRef = useRef({
    mouseX: 0,
    mouseY: 0,
    tomatoes: [] as Tomato[],
    shadows: [] as ShadowEntity[],
    particles: [] as Particle[],
    eyes: [] as WallEye[],
    chaseEntity: null as ChaseEntity | null,
    acPlayer: { x: 0, y: 0, width: 60, height: 80, speed: 4 } as ACPlayer,
    score: 0,
    sanity: 100,
    level: 1,
    frameCount: 0,
    lastAmbientTime: 0,
    darknessPulse: 0,
    running: false,
    animFrameId: 0,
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
    data.frameCount = 0;
    data.lastAmbientTime = 0;
    data.darknessPulse = 0;
    data.acPlayer.x = canvas.width / 2;
    data.acPlayer.y = canvas.height / 2;
    data.running = true;

    for (let i = 0; i < 5; i++) {
      data.tomatoes.push({
        x: Math.random() * (canvas.width - 40) + 20,
        y: Math.random() * (canvas.height - 40) + 20,
        radius: 15 + Math.random() * 10,
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: 0.02 + Math.random() * 0.03,
        isCursed: Math.random() < 0.15,
        pulsePhase: Math.random() * Math.PI * 2,
        dripping: Math.random() < 0.5,
      });
    }

    setScore(0);
    setSanity(100);
    setLevel(1);
    setGameState("playing");
    playHorrorAmbient();
  }, []);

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

    // Helper functions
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

    function drawBackground() {
      ctx!.fillStyle = "#0d0d0d";
      ctx!.fillRect(0, 0, canvas!.width, canvas!.height);

      const tileSize = 60;
      for (let x = 0; x < canvas!.width; x += tileSize) {
        for (let y = 0; y < canvas!.height; y += tileSize) {
          const brightness = 8 + Math.sin(x * 0.01 + y * 0.01 + data.frameCount * 0.005) * 3;
          ctx!.fillStyle = `rgb(${brightness}, ${brightness * 0.8}, ${brightness * 0.8})`;
          ctx!.fillRect(x, y, tileSize - 1, tileSize - 1);
        }
      }

      ctx!.strokeStyle = "rgba(30, 0, 0, 0.3)";
      ctx!.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const sx = (i * 200 + data.frameCount * 0.1) % canvas!.width;
        ctx!.beginPath();
        ctx!.moveTo(sx, 0);
        ctx!.lineTo(sx + 30, canvas!.height * 0.3);
        ctx!.lineTo(sx + 10, canvas!.height * 0.6);
        ctx!.stroke();
      }

      data.darknessPulse += 0.01;
      const pulseAlpha = 0.3 + Math.sin(data.darknessPulse) * 0.1;
      const darkGrad = ctx!.createRadialGradient(
        data.acPlayer.x,
        data.acPlayer.y,
        100,
        data.acPlayer.x,
        data.acPlayer.y,
        400
      );
      darkGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
      darkGrad.addColorStop(1, `rgba(0, 0, 0, ${pulseAlpha})`);
      ctx!.fillStyle = darkGrad;
      ctx!.fillRect(0, 0, canvas!.width, canvas!.height);
    }

    function drawACPlayer() {
      ctx!.save();
      ctx!.translate(data.acPlayer.x, data.acPlayer.y);

      const w = data.acPlayer.width;
      const h = data.acPlayer.height;

      ctx!.fillStyle = "rgba(0, 0, 0, 0.3)";
      ctx!.fillRect(-w / 2 + 5, -h / 2 + 5, w, h);

      const bodyGrad = ctx!.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      bodyGrad.addColorStop(0, "#2a2a2a");
      bodyGrad.addColorStop(0.5, "#1a1a1a");
      bodyGrad.addColorStop(1, "#0a0a0a");
      ctx!.fillStyle = bodyGrad;
      ctx!.fillRect(-w / 2, -h / 2, w, h);

      ctx!.strokeStyle = "#333";
      ctx!.lineWidth = 2;
      ctx!.strokeRect(-w / 2, -h / 2, w, h);

      for (let i = 0; i < 4; i++) {
        ctx!.fillStyle = "#111";
        ctx!.fillRect(-w / 2 + 8, -h / 2 + 10 + i * 12, w - 16, 6);
        ctx!.fillStyle = `rgba(0, 100, 255, ${0.1 + Math.sin(data.frameCount * 0.05 + i) * 0.05})`;
        ctx!.fillRect(-w / 2 + 8, -h / 2 + 10 + i * 12, w - 16, 6);
      }

      ctx!.fillStyle = "#001100";
      ctx!.fillRect(-w / 2 + 10, h / 2 - 25, w - 20, 15);
      ctx!.fillStyle = `rgba(0, 255, 0, ${0.5 + Math.sin(data.frameCount * 0.1) * 0.3})`;
      ctx!.font = "10px monospace";
      ctx!.fillText(`${data.sanity.toFixed(0)}°`, -w / 2 + 15, h / 2 - 14);

      const eyeY = -h / 2 + 35;
      ctx!.fillStyle = "#ff0000";
      ctx!.shadowColor = "#ff0000";
      ctx!.shadowBlur = 8 + Math.sin(data.frameCount * 0.1) * 4;
      ctx!.beginPath();
      ctx!.arc(-10, eyeY, 4, 0, Math.PI * 2);
      ctx!.arc(10, eyeY, 4, 0, Math.PI * 2);
      ctx!.fill();

      const dx = data.mouseX - data.acPlayer.x;
      const dy = data.mouseY - data.acPlayer.y;
      const angle = Math.atan2(dy, dx);
      ctx!.fillStyle = "#440000";
      ctx!.shadowBlur = 0;
      ctx!.beginPath();
      ctx!.arc(-10 + Math.cos(angle) * 2, eyeY + Math.sin(angle) * 2, 2, 0, Math.PI * 2);
      ctx!.arc(10 + Math.cos(angle) * 2, eyeY + Math.sin(angle) * 2, 2, 0, Math.PI * 2);
      ctx!.fill();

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

    function drawTomato(t: Tomato) {
      t.wobble += t.wobbleSpeed;
      t.pulsePhase += 0.05;
      const pulse = Math.sin(t.pulsePhase) * 2;
      const r = t.radius + pulse;

      ctx!.save();
      ctx!.translate(t.x, t.y);
      ctx!.rotate(Math.sin(t.wobble) * 0.1);

      ctx!.beginPath();
      ctx!.ellipse(0, r + 5, r * 0.8, 4, 0, 0, Math.PI * 2);
      ctx!.fillStyle = "rgba(0, 0, 0, 0.3)";
      ctx!.fill();

      const gradient = ctx!.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
      if (t.isCursed) {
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
      ctx!.save();
      ctx!.globalAlpha = s.alpha;
      const gradient = ctx!.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.size);
      gradient.addColorStop(0, "rgba(20, 0, 0, 0.8)");
      gradient.addColorStop(0.5, "rgba(10, 0, 0, 0.4)");
      gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx!.fillStyle = gradient;
      ctx!.beginPath();
      ctx!.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx!.fill();

      if (s.alpha > 0.2 && Math.random() < 0.02) {
        ctx!.fillStyle = `rgba(255, 0, 0, ${s.alpha})`;
        ctx!.beginPath();
        ctx!.arc(s.x - 8, s.y - 5, 2, 0, Math.PI * 2);
        ctx!.arc(s.x + 8, s.y - 5, 2, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.restore();
    }

    function drawEye(e: WallEye) {
      if (e.isBlinking) return;
      const alpha = Math.min(1, e.age / 30) * Math.min(1, (e.lifetime - e.age) / 30);
      ctx!.save();
      ctx!.globalAlpha = alpha * 0.8;

      ctx!.fillStyle = "#1a0000";
      ctx!.beginPath();
      ctx!.ellipse(e.x, e.y, e.size, e.size * 0.6, 0, 0, Math.PI * 2);
      ctx!.fill();

      ctx!.fillStyle = "#ff0000";
      ctx!.beginPath();
      ctx!.arc(e.x + e.pupilX, e.y + e.pupilY, e.size * 0.3, 0, Math.PI * 2);
      ctx!.fill();

      ctx!.shadowColor = "#ff0000";
      ctx!.shadowBlur = 5;
      ctx!.beginPath();
      ctx!.arc(e.x + e.pupilX, e.y + e.pupilY, e.size * 0.15, 0, Math.PI * 2);
      ctx!.fillStyle = "#ff4444";
      ctx!.fill();

      ctx!.restore();
    }

    function drawChaseEntity(ce: ChaseEntity) {
      ce.trail.forEach((t, i) => {
        ctx!.save();
        ctx!.globalAlpha = t.alpha * 0.3;
        ctx!.fillStyle = "#1a0000";
        ctx!.beginPath();
        ctx!.arc(t.x, t.y, ce.size * (i / ce.trail.length), 0, Math.PI * 2);
        ctx!.fill();
        ctx!.restore();
      });

      ctx!.save();
      const gradient = ctx!.createRadialGradient(ce.x, ce.y, 0, ce.x, ce.y, ce.size);
      gradient.addColorStop(0, "rgba(40, 0, 0, 0.9)");
      gradient.addColorStop(0.7, "rgba(20, 0, 0, 0.5)");
      gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx!.fillStyle = gradient;
      ctx!.beginPath();
      ctx!.arc(ce.x, ce.y, ce.size, 0, Math.PI * 2);
      ctx!.fill();

      ctx!.fillStyle = "#ff0000";
      ctx!.shadowColor = "#ff0000";
      ctx!.shadowBlur = 15;
      ctx!.beginPath();
      ctx!.arc(ce.x - 10, ce.y - 5, 4, 0, Math.PI * 2);
      ctx!.arc(ce.x + 10, ce.y - 5, 4, 0, Math.PI * 2);
      ctx!.fill();

      ctx!.beginPath();
      ctx!.arc(ce.x, ce.y + 10, 8, 0, Math.PI);
      ctx!.strokeStyle = "#ff0000";
      ctx!.lineWidth = 2;
      ctx!.stroke();
      ctx!.restore();
    }

    function drawParticle(p: Particle) {
      ctx!.save();
      ctx!.globalAlpha = p.life;
      ctx!.fillStyle = p.color;
      ctx!.beginPath();
      ctx!.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx!.fill();
      ctx!.restore();
    }

    // Game loop
    function gameLoop() {
      if (!data.running) return;

      data.frameCount++;

      // Move player
      const dx = data.mouseX - data.acPlayer.x;
      const dy = data.mouseY - data.acPlayer.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 5) {
        data.acPlayer.x += (dx / dist) * data.acPlayer.speed;
        data.acPlayer.y += (dy / dist) * data.acPlayer.speed;
      }

      // Clear and draw background
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
      drawBackground();

      // Update shadows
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

      // Update eyes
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

      // Draw player
      drawACPlayer();

      // Update particles
      data.particles = data.particles.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.life -= p.decay;
        return p.life > 0;
      });
      data.particles.forEach(drawParticle);

      // Chase entity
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
          data.sanity -= 20;
          playJumpscareSound();
          triggerGlitch();
          spawnBloodParticles(data.acPlayer.x, data.acPlayer.y);
          data.chaseEntity = null;
        } else {
          drawChaseEntity(ce);
        }
      }

      // Collisions
      for (let i = data.tomatoes.length - 1; i >= 0; i--) {
        const t = data.tomatoes[i];
        const tdx = data.acPlayer.x - t.x;
        const tdy = data.acPlayer.y - t.y;
        const tdist = Math.sqrt(tdx * tdx + tdy * tdy);

        if (tdist < t.radius + 30) {
          if (t.isCursed) {
            data.sanity -= 10;
            playCreepySound(60, 0.8, "square");
            triggerGlitch();
            spawnBloodParticles(t.x, t.y);
            if (Math.random() < 0.3) showCreepyMessage();
          } else {
            data.score++;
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
                color: "#cc2200",
              });
            }
          }
          data.tomatoes.splice(i, 1);
        }
      }

      // Spawning
      if (data.frameCount % 60 === 0) {
        const maxTomatoes = 5 + data.level * 2;
        if (data.tomatoes.length < maxTomatoes) {
          data.tomatoes.push({
            x: Math.random() * (canvas!.width - 40) + 20,
            y: Math.random() * (canvas!.height - 40) + 20,
            radius: 15 + Math.random() * 10,
            wobble: Math.random() * Math.PI * 2,
            wobbleSpeed: 0.02 + Math.random() * 0.03,
            isCursed: Math.random() < 0.15 + data.level * 0.02,
            pulsePhase: Math.random() * Math.PI * 2,
            dripping: Math.random() < 0.5,
          });
        }
      }

      if (data.shadows.length < 3 + data.level && Math.random() < 0.01) {
        data.shadows.push({
          x: Math.random() * canvas!.width,
          y: Math.random() * canvas!.height,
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
        switch (side) {
          case 0: ex = Math.random() * canvas!.width; ey = 10; break;
          case 1: ex = Math.random() * canvas!.width; ey = canvas!.height - 10; break;
          case 2: ex = 10; ey = Math.random() * canvas!.height; break;
          default: ex = canvas!.width - 10; ey = Math.random() * canvas!.height; break;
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
          x: Math.random() < 0.5 ? -50 : canvas!.width + 50,
          y: Math.random() * canvas!.height,
          speed: 2 + data.level * 0.3,
          size: 40,
          active: true,
          trail: [],
        };
        playCreepySound(30, 2, "sawtooth");
        showCreepyMessage();
      }

      // Update React state periodically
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
      data.sanity -= 0.01 + data.level * 0.005;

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

      {/* Blood drips */}
      {bloodDrips.map((drip) => (
        <div
          key={drip.id}
          className="blood-drip"
          style={{ left: `${drip.left}%` }}
        />
      ))}

      {/* HUD */}
      {gameState === "playing" && (
        <div className="hud">
          <div className="score">ПОМИДОРЫ: {score}</div>
          <div className="sanity-label">РАССУДОК:</div>
          <div className="sanity-bar">
            <div
              className="sanity-fill"
              style={{ width: `${Math.max(0, sanity)}%` }}
            />
          </div>
          <div className={`warning ${sanity < 50 ? "visible" : ""}`}>
            ОНО НАБЛЮДАЕТ...
          </div>
          <div className="level-display">ЭТАЖ: {level}</div>
        </div>
      )}

      {/* Creepy message */}
      <div
        className="creepy-message"
        style={{
          opacity: showMsg ? 1 : 0,
          transform: `translate(-50%, -50%) rotate(${showMsg ? (Math.random() - 0.5) * 5 : 0}deg)`,
        }}
      >
        {creepyMsg}
      </div>

      {/* Glitch effect */}
      {glitchActive && <div className="glitch-overlay" />}

      {/* Start screen */}
      {gameState === "start" && (
        <div className="start-screen">
          <h1 className="game-title">КОНДИЦИОНЕР</h1>
          <div className="subtitle">
            Он проснулся в подвале. Помидоры повсюду.
            <br />
            Что-то наблюдает из темноты. Собирай. Выживай.
            <br />
            Не оглядывайся.
          </div>
          <button className="start-btn" onClick={startGame}>
            НАЧАТЬ ЖАТВУ
          </button>
        </div>
      )}

      {/* Game over screen */}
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
