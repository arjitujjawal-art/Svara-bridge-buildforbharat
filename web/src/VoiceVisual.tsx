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

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface ProjectedPoint {
  x: number;
  y: number;
  z: number;
  scale: number;
}

interface PhasePalette {
  primary: readonly [number, number, number];
  secondary: readonly [number, number, number];
  tertiary: readonly [number, number, number];
}

interface DepthSegment {
  p1: ProjectedPoint;
  p2: ProjectedPoint;
  avgZ: number;
  color: readonly [number, number, number];
  alpha: number;
  width: number;
}

interface DepthNode {
  p: ProjectedPoint;
  z: number;
  radius: number;
  color: readonly [number, number, number];
  alpha: number;
  glow: boolean;
}

// Polpharma Biologics chromatic glass signature:
// Deep Forest Emerald (#005453), Vibrant Teal-Cyan (#16ABA9), Ice Mint (#C6ECEB), High-Contrast Coral (#F25C54)
const PHASE_PALETTES: Record<VoiceVisualProps["phase"], PhasePalette> = {
  idle: {
    primary: [0, 84, 83],
    secondary: [22, 171, 169],
    tertiary: [198, 236, 235],
  },
  starting: {
    primary: [0, 84, 83],
    secondary: [22, 171, 169],
    tertiary: [242, 92, 84],
  },
  recording: {
    primary: [242, 92, 84],
    secondary: [22, 171, 169],
    tertiary: [0, 84, 83],
  },
  processing: {
    primary: [0, 84, 83],
    secondary: [22, 171, 169],
    tertiary: [242, 92, 84],
  },
  sending: {
    primary: [0, 84, 83],
    secondary: [22, 171, 169],
    tertiary: [242, 92, 84],
  },
  playing: {
    primary: [5, 150, 105],
    secondary: [22, 171, 169],
    tertiary: [198, 236, 235],
  },
};

function normalizeVec3(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function buildGeodesicSphere(): {
  vertices: Vec3[];
  edges: [number, number][];
  primaryCount: number;
} {
  const t = (1 + Math.sqrt(5)) / 2;
  const rawVerts: Vec3[] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map(([x, y, z]) => normalizeVec3({ x, y, z }));

  const primaryCount = rawVerts.length;
  const baseFaces: [number, number, number][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  const vertices = [...rawVerts];
  const midpointCache = new Map<string, number>();

  const getMidpoint = (i1: number, i2: number): number => {
    const key = i1 < i2 ? `${i1}:${i2}` : `${i2}:${i1}`;
    const existing = midpointCache.get(key);
    if (existing !== undefined) return existing;
    const v1 = vertices[i1];
    const v2 = vertices[i2];
    const mid = normalizeVec3({
      x: (v1.x + v2.x) * 0.5,
      y: (v1.y + v2.y) * 0.5,
      z: (v1.z + v2.z) * 0.5,
    });
    const idx = vertices.push(mid) - 1;
    midpointCache.set(key, idx);
    return idx;
  };

  const edgeSet = new Set<string>();
  const edges: [number, number][] = [];

  const addEdge = (a: number, b: number) => {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (!edgeSet.has(key)) {
      edgeSet.add(key);
      edges.push(a < b ? [a, b] : [b, a]);
    }
  };

  for (const [a, b, c] of baseFaces) {
    const ab = getMidpoint(a, b);
    const bc = getMidpoint(b, c);
    const ca = getMidpoint(c, a);
    const subFaces: [number, number, number][] = [
      [a, ab, ca],
      [b, bc, ab],
      [c, ca, bc],
      [ab, bc, ca],
    ];
    for (const [f0, f1, f2] of subFaces) {
      addEdge(f0, f1);
      addEdge(f1, f2);
      addEdge(f2, f0);
    }
  }

  return { vertices, edges, primaryCount };
}

const GEODESIC = buildGeodesicSphere();

function rotate3D(p: Vec3, rx: number, ry: number, rz: number): Vec3 {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y1 = p.y * cx - p.z * sx;
  const z1 = p.y * sx + p.z * cx;

  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x2 = p.x * cy + z1 * sy;
  const z2 = -p.x * sy + z1 * cy;

  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const x3 = x2 * cz - y1 * sz;
  const y3 = x2 * sz + y1 * cz;

  return { x: x3, y: y3, z: z2 };
}

function project3D(p: Vec3, cx: number, cy: number, fov: number): ProjectedPoint {
  const denom = Math.max(fov * 0.25, fov - p.z);
  const scale = fov / denom;
  return {
    x: cx + p.x * scale,
    y: cy + p.y * scale,
    z: p.z,
    scale,
  };
}

function rgba(rgb: readonly [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function drawHarmonicSpline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  fov: number,
  time: number,
  energy: number,
  layer: number,
  tiltX: number,
  tiltZ: number,
  color: readonly [number, number, number],
  alpha: number,
  lineWidth: number
) {
  const count = 64;
  const pts: ProjectedPoint[] = [];
  const speed = (layer + 1) * 0.85;

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const wave1 = Math.sin(angle * 4 + time * speed) * (6.2 * energy * (layer + 0.85));
    const wave2 = Math.cos(angle * 7 - time * 0.95) * (4.0 * energy);
    const wave3 = Math.sin(angle * 2 + time * 1.45) * (4.8 * energy);
    const r = Math.max(10, radius + wave1 + wave2 + wave3);

    const local: Vec3 = {
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      z: Math.sin(angle * 3 - time * 1.1) * (6 * energy),
    };
    const tilted = rotate3D(local, tiltX, 0, tiltZ);
    pts.push(project3D(tilted, cx, cy, fov));
  }

  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % count];
    const midX = (curr.x + next.x) * 0.5;
    const midY = (curr.y + next.y) * 0.5;
    if (i === 0) {
      const prev = pts[count - 1];
      ctx.moveTo((prev.x + curr.x) * 0.5, (prev.y + curr.y) * 0.5);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
  }
  ctx.closePath();
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = lineWidth;
  ctx.stroke();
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
  const timeRef = useRef<number>(0);
  const energyRef = useRef<number>(0.08);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const isActive = active || phase === "recording";

    const render = () => {
      const prefersReducedMotion = motionQuery.matches;
      const timeStep = prefersReducedMotion
        ? 0.002
        : isActive
          ? 0.032
          : phase === "processing" || phase === "sending"
            ? 0.038
            : phase === "playing"
              ? 0.026
              : 0.011;
      timeRef.current += timeStep;
      const time = timeRef.current;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;

      if (width < 4 || height < 4) {
        animFrame.current = requestAnimationFrame(render);
        return;
      }

      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const minDim = Math.min(width, height);
      const baseR = minDim * 0.285;
      const fov = baseR * 5.2;
      const palette = PHASE_PALETTES[phase];

      let targetEnergy = 0.09;
      if (isActive && recorder) {
        targetEnergy = Math.max(0.16, recorder.getEnergy() * 2.25);
      } else if (isActive) {
        targetEnergy = 0.30 + Math.sin(time * 2.2) * 0.08;
      } else if (phase === "processing" || phase === "sending") {
        targetEnergy = 0.36 + Math.sin(time * 2.7) * 0.14;
      } else if (phase === "playing") {
        targetEnergy = 0.44 + Math.sin(time * 3.4) * 0.18;
      } else if (phase === "starting") {
        targetEnergy = 0.22 + Math.sin(time * 2.0) * 0.06;
      }
      energyRef.current += (targetEnergy - energyRef.current) * 0.14;
      const smoothEnergy = energyRef.current;

      // 1. Twin refractive biopharma halo aura
      const haloR = Math.max(12, baseR * 1.75);
      const haloGrad = ctx.createRadialGradient(cx, cy, baseR * 0.25, cx, cy, haloR);
      haloGrad.addColorStop(0, rgba(palette.secondary, isActive ? 0.18 : 0.11));
      haloGrad.addColorStop(0.55, rgba(palette.primary, isActive ? 0.11 : 0.06));
      haloGrad.addColorStop(0.85, rgba(palette.tertiary, 0.04));
      haloGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Transform 3D geodesic lattice
      const sphereR = baseR * (0.95 + smoothEnergy * 0.1);
      const rx = time * 0.42 + (prefersReducedMotion ? 0 : Math.sin(time * 0.5) * 0.12);
      const ry = time * 0.65;
      const rz = time * 0.18;

      const projVerts: ProjectedPoint[] = new Array(GEODESIC.vertices.length);
      for (let i = 0; i < GEODESIC.vertices.length; i++) {
        const v = GEODESIC.vertices[i];
        const ripple =
          prefersReducedMotion
            ? 1
            : 1 +
              0.08 * smoothEnergy * Math.sin(v.x * 3.3 + v.y * 2.6 + time * 3.1) +
              0.04 * smoothEnergy * Math.cos(v.z * 4.1 - time * 2.3);
        const scaled: Vec3 = {
          x: v.x * sphereR * ripple,
          y: v.y * sphereR * ripple,
          z: v.z * sphereR * ripple,
        };
        projVerts[i] = project3D(rotate3D(scaled, rx, ry, rz), cx, cy, fov);
      }

      const backSegments: DepthSegment[] = [];
      const frontSegments: DepthSegment[] = [];
      const backNodes: DepthNode[] = [];
      const frontNodes: DepthNode[] = [];

      for (let i = 0; i < GEODESIC.edges.length; i++) {
        const [a, b] = GEODESIC.edges[i];
        const p1 = projVerts[a];
        const p2 = projVerts[b];
        const avgZ = (p1.z + p2.z) * 0.5;
        const depthNorm = (avgZ / Math.max(1, sphereR) + 1) * 0.5;
        const boost = isActive || phase === "playing" ? 1.22 : 1;
        const alpha = (0.08 + depthNorm * 0.34) * boost;
        const widthPx = 0.5 + depthNorm * 0.78;
        const edgeColor = i % 3 === 0 ? palette.secondary : i % 5 === 0 ? palette.tertiary : palette.primary;

        const seg: DepthSegment = { p1, p2, avgZ, color: edgeColor, alpha, width: widthPx };
        if (avgZ < 0) backSegments.push(seg);
        else frontSegments.push(seg);
      }

      for (let i = 0; i < GEODESIC.primaryCount; i++) {
        const p = projVerts[i];
        const depthNorm = (p.z / Math.max(1, sphereR) + 1) * 0.5;
        const node: DepthNode = {
          p,
          z: p.z,
          radius: (1.4 + depthNorm * 1.6) * (isActive ? 1.15 : 1),
          color: i % 2 === 0 ? palette.secondary : palette.primary,
          alpha: 0.24 + depthNorm * 0.7,
          glow: p.z > 0,
        };
        if (p.z < 0) backNodes.push(node);
        else frontNodes.push(node);
      }

      const rings = [
        {
          radius: baseR * (1.2 + smoothEnergy * 0.08),
          tiltX: 1.08 + Math.sin(time * 0.38) * 0.14,
          tiltY: time * 0.42,
          tiltZ: 0.46,
          spin: time * 0.85,
          color: palette.secondary,
          accent: [242, 92, 84] as const,
          segments: 68,
          satellites: 2,
        },
        {
          radius: baseR * (1.36 + smoothEnergy * 0.11),
          tiltX: -0.92 + Math.cos(time * 0.32) * 0.12,
          tiltY: -time * 0.34,
          tiltZ: -0.62,
          spin: -time * 0.72,
          color: palette.primary,
          accent: palette.secondary,
          segments: 76,
          satellites: 3,
        },
      ];

      for (const ring of rings) {
        const ringPts: ProjectedPoint[] = [];
        for (let s = 0; s < ring.segments; s++) {
          const theta = (s / ring.segments) * Math.PI * 2 + ring.spin;
          const local: Vec3 = {
            x: Math.cos(theta) * ring.radius,
            y: Math.sin(theta) * ring.radius,
            z: 0,
          };
          ringPts.push(project3D(rotate3D(local, ring.tiltX, ring.tiltY, ring.tiltZ), cx, cy, fov));
        }

        for (let s = 0; s < ring.segments; s++) {
          const p1 = ringPts[s];
          const p2 = ringPts[(s + 1) % ring.segments];
          const avgZ = (p1.z + p2.z) * 0.5;
          const depthNorm = (avgZ / Math.max(1, ring.radius) + 1) * 0.5;
          const isTick = s % 8 === 0;
          const seg: DepthSegment = {
            p1,
            p2,
            avgZ,
            color: isTick ? ring.accent : ring.color,
            alpha: (isTick ? 0.34 : 0.18) + depthNorm * (isActive ? 0.62 : 0.46),
            width: isTick ? 1.85 : 0.9 + depthNorm * 0.85,
          };
          if (avgZ < 0) backSegments.push(seg);
          else frontSegments.push(seg);
        }

        for (let n = 0; n < ring.satellites; n++) {
          const satAngle = ring.spin * 1.4 + (n * Math.PI * 2) / ring.satellites;
          const localSat: Vec3 = {
            x: Math.cos(satAngle) * ring.radius,
            y: Math.sin(satAngle) * ring.radius,
            z: 0,
          };
          const projSat = project3D(rotate3D(localSat, ring.tiltX, ring.tiltY, ring.tiltZ), cx, cy, fov);
          const depthNorm = (projSat.z / Math.max(1, ring.radius) + 1) * 0.5;
          const satNode: DepthNode = {
            p: projSat,
            z: projSat.z,
            radius: 2.2 + depthNorm * 2.2,
            color: n % 2 === 0 ? ring.accent : ring.color,
            alpha: 0.38 + depthNorm * 0.6,
            glow: true,
          };
          if (projSat.z < 0) backNodes.push(satNode);
          else frontNodes.push(satNode);
        }
      }

      const drawSegments = (segs: DepthSegment[]) => {
        segs.sort((a, b) => a.avgZ - b.avgZ);
        ctx.lineCap = "round";
        for (const s of segs) {
          ctx.beginPath();
          ctx.moveTo(s.p1.x, s.p1.y);
          ctx.lineTo(s.p2.x, s.p2.y);
          ctx.strokeStyle = rgba(s.color, s.alpha);
          ctx.lineWidth = s.width;
          ctx.stroke();
        }
      };

      const drawNodes = (nodes: DepthNode[]) => {
        nodes.sort((a, b) => a.z - b.z);
        for (const node of nodes) {
          if (node.glow) {
            ctx.beginPath();
            ctx.arc(node.p.x, node.p.y, node.radius * 2.2, 0, Math.PI * 2);
            ctx.fillStyle = rgba(node.color, node.alpha * 0.22);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(node.p.x, node.p.y, node.radius, 0, Math.PI * 2);
          ctx.fillStyle = rgba(node.color, node.alpha);
          ctx.fill();
        }
      };

      drawSegments(backSegments);
      drawNodes(backNodes);

      // 4. Polpharma Optical Refractive Liquid Glass Lens Sphere
      const pulseAmp = prefersReducedMotion ? 0 : Math.sin(time * 1.8) * 2.0 * (smoothEnergy + 0.35);
      const coreR = Math.max(18, baseR * (0.70 + smoothEnergy * 0.08) + pulseAmp);
      const energyBoost = Math.min(1.5, 0.72 + smoothEnergy * 1.15);

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.clip();

      const lensBase = ctx.createRadialGradient(
        cx - coreR * 0.25,
        cy - coreR * 0.25,
        coreR * 0.06,
        cx,
        cy,
        coreR * 1.06
      );
      lensBase.addColorStop(0, "rgba(255, 255, 255, 0.98)");
      lensBase.addColorStop(0.45, "rgba(237, 244, 244, 0.94)");
      lensBase.addColorStop(0.78, "rgba(198, 236, 235, 0.88)");
      lensBase.addColorStop(1, "rgba(22, 171, 169, 0.42)");
      ctx.fillStyle = lensBase;
      ctx.fillRect(cx - coreR - 2, cy - coreR - 2, coreR * 2 + 4, coreR * 2 + 4);

      const causticBlobs: Array<{
        color: readonly [number, number, number];
        orbitR: number;
        blobR: number;
        speedX: number;
        speedY: number;
        phaseOffset: number;
        baseAlpha: number;
      }> = [
        {
          color: [22, 171, 169], // Teal cyan
          orbitR: coreR * (0.34 + smoothEnergy * 0.12),
          blobR: coreR * (0.78 + smoothEnergy * 0.14),
          speedX: 0.78,
          speedY: 0.62,
          phaseOffset: 0.2,
          baseAlpha: 0.38,
        },
        {
          color: [0, 84, 83], // Deep forest emerald
          orbitR: coreR * (0.36 + smoothEnergy * 0.11),
          blobR: coreR * (0.74 + smoothEnergy * 0.14),
          speedX: -0.64,
          speedY: 0.84,
          phaseOffset: 1.9,
          baseAlpha: 0.30,
        },
        {
          color: [198, 236, 235], // Ice mint
          orbitR: coreR * (0.32 + smoothEnergy * 0.14),
          blobR: coreR * (0.76 + smoothEnergy * 0.12),
          speedX: 0.56,
          speedY: -0.74,
          phaseOffset: 3.6,
          baseAlpha: 0.42,
        },
        {
          color: isActive ? [242, 92, 84] : [255, 138, 128], // Warm coral refraction
          orbitR: coreR * (0.38 + smoothEnergy * 0.1),
          blobR: coreR * (0.68 + smoothEnergy * 0.14),
          speedX: -0.72,
          speedY: -0.54,
          phaseOffset: 5.1,
          baseAlpha: isActive ? 0.34 : 0.16,
        },
      ];

      for (const blob of causticBlobs) {
        const bx = cx + Math.cos(time * blob.speedX + blob.phaseOffset) * blob.orbitR;
        const by = cy + Math.sin(time * blob.speedY + blob.phaseOffset * 1.15) * blob.orbitR;
        const bGrad = ctx.createRadialGradient(bx, by, blob.blobR * 0.06, bx, by, blob.blobR);
        const peakAlpha = Math.min(0.62, blob.baseAlpha * energyBoost);
        bGrad.addColorStop(0, rgba(blob.color, peakAlpha));
        bGrad.addColorStop(0.5, rgba(blob.color, peakAlpha * 0.45));
        bGrad.addColorStop(1, rgba(blob.color, 0));
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(bx, by, blob.blobR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Chromatic Fresnel edge refraction (Polpharma lens dispersion rim)
      const fresnelGrad = ctx.createRadialGradient(cx, cy, coreR * 0.56, cx, cy, coreR);
      fresnelGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
      fresnelGrad.addColorStop(0.72, rgba(palette.secondary, isActive ? 0.18 : 0.12));
      fresnelGrad.addColorStop(0.88, rgba(palette.primary, isActive ? 0.30 : 0.20));
      fresnelGrad.addColorStop(0.96, "rgba(242, 92, 84, 0.24)");
      fresnelGrad.addColorStop(1, "rgba(255, 255, 255, 0.85)");
      ctx.fillStyle = fresnelGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      // Top-left specular highlight
      ctx.save();
      ctx.translate(cx - coreR * 0.28, cy - coreR * 0.3);
      ctx.rotate(-Math.PI / 4);
      const specGrad = ctx.createRadialGradient(0, 0, coreR * 0.04, 0, 0, coreR * 0.46);
      specGrad.addColorStop(0, "rgba(255, 255, 255, 0.94)");
      specGrad.addColorStop(0.55, "rgba(255, 255, 255, 0.34)");
      specGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.scale(1.35, 0.62);
      ctx.fillStyle = specGrad;
      ctx.beginPath();
      ctx.arc(0, 0, coreR * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 0.87, Math.PI * 1.06, Math.PI * 1.44);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
      ctx.lineWidth = Math.max(1.5, coreR * 0.035);
      ctx.lineCap = "round";
      ctx.stroke();

      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(palette.primary, isActive ? 0.56 : 0.34);
      ctx.lineWidth = isActive ? 1.5 : 1.1;
      ctx.stroke();

      // 5. Reactive Harmonic Acoustic Spline Wave
      const waveLayers = isActive ? 3 : 2;
      for (let l = 0; l < waveLayers; l++) {
        const layerRadius = baseR * (0.88 + l * 0.17);
        const layerColor = l === 0 ? palette.primary : l === 1 ? palette.secondary : palette.tertiary;
        const layerAlpha = (isActive ? 0.74 : 0.48) - l * 0.13;
        drawHarmonicSpline(
          ctx,
          cx,
          cy,
          layerRadius,
          fov,
          time,
          smoothEnergy,
          l,
          Math.sin(time * 0.4 + l) * 0.24,
          Math.cos(time * 0.3 - l) * 0.18,
          layerColor,
          layerAlpha,
          l === 0 ? 1.7 : 1.1
        );
      }

      drawSegments(frontSegments);
      drawNodes(frontNodes);

      ctx.restore();
      animFrame.current = requestAnimationFrame(render);
    };

    animFrame.current = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animFrame.current);
    };
  }, [active, phase, recorder]);

  const stateLabels = {
    idle: "TAP TO SPEAK",
    starting: "OPENING MIC",
    recording: "LISTENING",
    processing: "RECOGNISING",
    playing: "PLAYING AUDIO",
    sending: "TRANSMITTING",
  };

  const buttonAriaLabel =
    phase === "recording"
      ? "Voice sphere: Listening, activate to complete capture"
      : "Voice sphere: Activate to capture speech turn";

  return (
    <div className="svara-visual-container">
      <button
        type="button"
        data-scan
        disabled={disabled}
        aria-pressed={phase === "recording"}
        aria-label={buttonAriaLabel}
        className={`svara-visual-stage ${phase === "recording" ? "is-recording" : ""}`}
        onClick={!disabled ? onToggleRecord : undefined}
      >
        <canvas ref={canvasRef} className="svara-visual-canvas" />

        <span className="svara-visual-center">
          <span className={`svara-visual-indicator ${phase}`}>
            {phase === "recording" ? (
              <span className="svara-visual-stop-mark"></span>
            ) : (
              <span className="svara-visual-pulse-ring"></span>
            )}
          </span>
          <span className="svara-visual-state font-mono">{stateLabels[phase]}</span>
          {phase === "recording" && (
            <span className="svara-visual-sub font-mono">Tap to finish</span>
          )}
        </span>
      </button>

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
