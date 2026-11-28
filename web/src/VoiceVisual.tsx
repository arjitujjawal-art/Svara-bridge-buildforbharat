import { useEffect, useRef } from "react";
import type { Recorder } from "./audio";

interface VoiceVisualProps {
  active: boolean;
  recorder: Recorder | null;
  phase: "idle" | "starting" | "recording" | "processing" | "playing" | "sending";
  waitMs: number;
  onToggleRecord?: () => void;
  disabled?: boolean;
}

export function VoiceVisual({
  active,
  recorder,
  phase,
  waitMs,
  onToggleRecord,
  disabled,
}: VoiceVisualProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrame = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let time = 0;
    let smoothEnergy = 0.05;

    // Check if user prefers reduced motion
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const render = () => {
      // Slow, meditative Endel-like cadence
      const timeStep = prefersReducedMotion ? 0.002 : (phase === "recording" ? 0.035 : phase === "processing" ? 0.04 : 0.012);
      time += timeStep;

      // Handle retina high-DPI scaling
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;

      // Real microphone energy from AnalyserNode
      let targetEnergy = 0.08;
      if (phase === "recording" && recorder) {
        targetEnergy = Math.max(0.12, recorder.getEnergy() * 2.2);
      } else if (phase === "processing") {
        targetEnergy = 0.35 + Math.sin(time * 2.5) * 0.15;
      } else if (phase === "playing") {
        targetEnergy = 0.45 + Math.sin(time * 3.5) * 0.2;
      }
      smoothEnergy += (targetEnergy - smoothEnergy) * 0.14;

      const baseR = Math.min(width, height) * 0.28;

      // -------------------------------------------------------------
      // 1. ENDEL-STYLE CONCENTRIC HARMONIC RINGS
      // Fine, delicate, geometric orbital rings with varying opacities
      // -------------------------------------------------------------
      const ringCount = 5;
      for (let i = 1; i <= ringCount; i++) {
        const ringOffset = Math.sin(time * 0.8 + i * 1.1) * (4 + i * 2) * (smoothEnergy + 0.2);
        const radius = baseR * (0.4 + i * 0.18) + ringOffset;
        
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(8, radius), 0, Math.PI * 2);
        
        // Monochrome opacities: subtle, high contrast, non-distracting
        const alpha = (0.07 + (i % 2 === 0 ? 0.06 : 0.02)) * (phase === "recording" ? 1.8 : 1.2);
        ctx.strokeStyle = phase === "recording"
          ? `rgba(255, 255, 255, ${Math.min(0.8, alpha * 2.2)})`
          : phase === "playing"
          ? `rgba(200, 230, 210, ${alpha * 2})`
          : `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = i === 3 ? 1.2 : 0.75;
        ctx.stroke();

        // Delicate orbital nodes (Endel planetary / acoustic dots)
        if (!prefersReducedMotion && (i === 2 || i === 4)) {
          const nodeAngle = time * (0.4 / i) * (i % 2 === 0 ? 1 : -1) + (i * Math.PI) / 3;
          const nx = cx + Math.cos(nodeAngle) * radius;
          const ny = cy + Math.sin(nodeAngle) * radius;
          ctx.beginPath();
          ctx.arc(nx, ny, 2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 2.5})`;
          ctx.fill();
        }
      }

      // -------------------------------------------------------------
      // 2. ABSTRACT GENERATIVE VOCAL WAVEFORM CONTOURS
      // Morphing radial splines that react to live speech energy
      // -------------------------------------------------------------
      const layers = phase === "recording" ? 3 : 2;
      for (let l = 0; l < layers; l++) {
        ctx.beginPath();
        const points = 48;
        const layerR = baseR * (0.85 + l * 0.22);
        const lSpeed = (l + 1) * 0.7;

        for (let p = 0; p < points; p++) {
          const angle = (p / points) * Math.PI * 2;
          
          // Harmonic wave distortion
          const wave1 = Math.sin(angle * 4 + time * lSpeed) * (8 * smoothEnergy * (l + 1));
          const wave2 = Math.cos(angle * 7 - time * 0.6) * (5 * smoothEnergy);
          const wave3 = Math.sin(angle * 2 + time * 1.2) * (6 * smoothEnergy);
          
          const r = Math.max(12, layerR + wave1 + wave2 + wave3);
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;

          if (p === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();

        // Monochrome line styling
        const lAlpha = (0.2 + l * 0.15) * (phase === "recording" ? 1.6 : 1);
        ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.9, lAlpha)})`;
        ctx.lineWidth = l === 0 ? 1.5 : 0.85;
        ctx.stroke();

        // Subtle dark translucent radial fill for depth
        if (l === 0) {
          const innerGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, layerR);
          innerGrad.addColorStop(0, "rgba(255, 255, 255, 0.04)");
          innerGrad.addColorStop(0.7, "rgba(255, 255, 255, 0.01)");
          innerGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = innerGrad;
          ctx.fill();
        }
      }

      // -------------------------------------------------------------
      // 3. CENTRAL PULSING CORE (THE VOCAL ANCHOR)
      // -------------------------------------------------------------
      const coreR = baseR * 0.38 + Math.sin(time * 1.5) * 2 * (smoothEnergy + 0.5);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(10, coreR), 0, Math.PI * 2);
      
      const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      if (phase === "recording") {
        coreGrad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
        coreGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.25)");
        coreGrad.addColorStop(1, "rgba(255, 255, 255, 0.02)");
      } else if (phase === "playing") {
        coreGrad.addColorStop(0, "rgba(200, 230, 210, 0.9)");
        coreGrad.addColorStop(0.5, "rgba(155, 201, 168, 0.2)");
        coreGrad.addColorStop(1, "rgba(155, 201, 168, 0)");
      } else if (phase === "processing") {
        coreGrad.addColorStop(0, "rgba(255, 255, 255, 0.6)");
        coreGrad.addColorStop(0.6, "rgba(255, 255, 255, 0.15)");
        coreGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      } else {
        // Idle calm core
        coreGrad.addColorStop(0, "rgba(255, 255, 255, 0.2)");
        coreGrad.addColorStop(0.7, "rgba(255, 255, 255, 0.05)");
        coreGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      }
      ctx.fillStyle = coreGrad;
      ctx.fill();

      // Core hairline boundary
      ctx.strokeStyle = phase === "recording" ? "rgba(255, 255, 255, 0.85)" : "rgba(255, 255, 255, 0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();

      animFrame.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animFrame.current);
    };
  }, [phase, recorder]);

  const stateLabels = {
    idle: "TAP TO SPEAK",
    starting: "OPENING MIC",
    recording: "LISTENING",
    processing: "RECOGNISING",
    playing: "PLAYING AUDIO",
    sending: "TRANSMITTING",
  };

  return (
    <div className="svara-visual-container">
      {/* Interactive Central Composition */}
      <div
        className={`svara-visual-stage ${phase === "recording" ? "is-recording" : ""}`}
        onClick={!disabled ? onToggleRecord : undefined}
      >
        {/* Generative Canvas */}
        <canvas ref={canvasRef} className="svara-visual-canvas" />

        {/* Central Minimal Acoustic Control & Label */}
        <div className="svara-visual-center">
          <div className={`svara-visual-indicator ${phase}`}>
            {phase === "recording" ? (
              <span className="svara-visual-stop-mark"></span>
            ) : (
              <span className="svara-visual-pulse-ring"></span>
            )}
          </div>
          <span className="svara-visual-state font-mono">{stateLabels[phase]}</span>
          {phase === "recording" && (
            <span className="svara-visual-sub font-mono">Tap to finish</span>
          )}
        </div>
      </div>

      {/* Cadence Tolerance & Reassurance Status */}
      <div className="svara-cadence-bar">
        <div className="svara-cadence-pill">
          <span className="svara-cadence-indicator"></span>
          <span className="svara-cadence-text font-mono">
            {phase === "recording"
              ? `Listening through your pause · ${(waitMs / 1000).toFixed(1)}s cadence guard active`
              : `Calibrated cadence: ${(waitMs / 1000).toFixed(1)}s pause tolerance`}
          </span>
        </div>
        <p className="svara-cadence-reassurance">
          Take your time. Mid-sentence pauses will not cut you off.
        </p>
      </div>
    </div>
  );
}
