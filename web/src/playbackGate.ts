export const TAIL_GUARD_MS = 300;

export type GatePhase = "idle" | "playing" | "tail_guard" | "listening" | "awaiting_confirmation";

export type GateStatus = {
  phase: GatePhase;
  muted: boolean;
  tailRemainingMs: number;
  playbackEndedAt: number;
};

export type SpokenGateOutcome = "confirm" | "cancel" | "unclear";

const CONFIRM_PHRASES = new Set([
  "हाँ भेज दो",
  "हां भेज दो",
  "भेज दो",
  "हाँ ठीक है",
  "हां ठीक है",
  "haan bhej do",
  "ha bhej do",
  "bhej do",
  "yes send",
  "send it",
  "confirm",
  "approve",
  "approve and send",
  "ok send",
]);

const CANCEL_PHRASES = new Set([
  "रद्द करो",
  "कैंसल",
  "मत भेजो",
  "नहीं भेजना",
  "radd karo",
  "cancel",
  "cancel it",
  "discard",
  "mat bhejo",
  "nahi bhejna",
  "nahin bhejna",
]);

export class PlaybackGate {
  private playing = false;
  private playbackEndedAt = -Infinity;
  private listening = false;
  private awaitingConfirmation = false;
  private listeners = new Set<(status: GateStatus) => void>();
  private guardTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly now: () => number;

  constructor(now: () => number = () => performance.now()) {
    this.now = now;
  }

  subscribe(listener: (status: GateStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const status = this.getStatus();
    for (const listener of this.listeners) {
      listener(status);
    }
  }

  beginPlayback(): void {
    if (this.guardTimer !== undefined) {
      clearTimeout(this.guardTimer);
      this.guardTimer = undefined;
    }
    this.playing = true;
    this.listening = false;
    this.emit();
  }

  endPlayback(): void {
    if (!this.playing) return;
    this.playing = false;
    this.playbackEndedAt = this.now();
    this.emit();
    if (this.guardTimer !== undefined) {
      clearTimeout(this.guardTimer);
    }
    this.guardTimer = setTimeout(() => {
      this.guardTimer = undefined;
      this.emit();
    }, TAIL_GUARD_MS + 10);
  }

  beginListening(at = this.now()): boolean {
    if (this.isCaptureMuted(at)) return false;
    this.listening = true;
    this.emit();
    return true;
  }

  endListening(): void {
    if (!this.listening) return;
    this.listening = false;
    this.emit();
  }

  setAwaitingConfirmation(active: boolean): void {
    if (this.awaitingConfirmation === active) return;
    this.awaitingConfirmation = active;
    this.emit();
  }

  tailRemainingMs(at = this.now()): number {
    if (this.playing) return TAIL_GUARD_MS;
    const elapsed = at - this.playbackEndedAt;
    if (elapsed < 0) return TAIL_GUARD_MS;
    return elapsed < TAIL_GUARD_MS ? Math.max(0, Math.ceil(TAIL_GUARD_MS - elapsed)) : 0;
  }

  isCaptureMuted(at = this.now()): boolean {
    return this.playing || this.tailRemainingMs(at) > 0;
  }

  shouldAcceptVadFrame(at = this.now()): boolean {
    return !this.isCaptureMuted(at);
  }

  getPlaybackEndedAt(): number {
    return this.playbackEndedAt;
  }

  getStatus(at = this.now()): GateStatus {
    const tailRemainingMs = this.tailRemainingMs(at);
    let phase: GatePhase = "idle";
    if (this.playing) phase = "playing";
    else if (tailRemainingMs > 0) phase = "tail_guard";
    else if (this.listening) phase = "listening";
    else if (this.awaitingConfirmation) phase = "awaiting_confirmation";
    return {
      phase,
      muted: this.playing || tailRemainingMs > 0,
      tailRemainingMs,
      playbackEndedAt: this.playbackEndedAt,
    };
  }

  async waitForTailGuard(signal?: AbortSignal): Promise<void> {
    if (this.playing) {
      throw new Error("Playback is active. Wait for speech to finish.");
    }
    const remaining = this.tailRemainingMs();
    if (remaining <= 0) return;
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer);
        reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, remaining + 5);
      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }

  dispose(): void {
    if (this.guardTimer !== undefined) {
      clearTimeout(this.guardTimer);
      this.guardTimer = undefined;
    }
    this.listeners.clear();
  }
}

export function parseSpokenGateCommand(
  raw: string,
  context: {
    gateActive: boolean;
    captureStartedAt: number;
    playbackEndedAt: number;
  },
): SpokenGateOutcome {
  if (!context.gateActive) return "unclear";
  // Acoustic self-trigger guard: reject audio captured during playback or the 300ms tail guard.
  if (context.captureStartedAt < context.playbackEndedAt + TAIL_GUARD_MS) {
    return "unclear";
  }
  const normalized = raw
    .normalize("NFC")
    .toLowerCase()
    .replace(/[।.,!?]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return "unclear";
  if (CONFIRM_PHRASES.has(normalized)) return "confirm";
  if (CANCEL_PHRASES.has(normalized)) return "cancel";
  return "unclear";
}
