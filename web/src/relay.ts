export type Role = "patient" | "desk";
export type Slot = { date: string; time: string; timezone: "Asia/Kolkata" };
export type Appointment = {
  offer_id: string;
  slot: Slot;
  status: "open" | "declined" | "countered" | "accepted" | "confirmed";
};
export type Decision = {
  turn_id: string;
  revision: number;
  approved_text: string;
  voice_render?: string;
  intent: "message" | "decline" | "counter" | "accept";
  offer_id?: string;
  requested_slot?: Slot;
};
type PatientMessage = {
  type: "patient.message"; seq: number; turn_seq?: number; turn_id?: string; sender: "patient"; message_id: string;
  decision: Decision; appointment: Appointment | null;
};
type DeskOffer = {
  type: "desk.offer"; seq: number; sender: "desk"; message_id: string; appointment: Appointment;
};
export type Message = PatientMessage | DeskOffer;
type ReceiptStatus = "delivered" | "played" | "failed";
export type History = {
  event: Message; delivered: boolean; playback: Exclude<ReceiptStatus, "delivered"> | null;
};
type Snapshot = {
  type: "room.snapshot"; seq: number; turn_seq?: number; last_turn_id?: string | null; desk_connected: boolean; ended: boolean;
  appointment: Appointment | null; history: History[];
};
type Resumed = {
  type: "room.resumed"; seq: number; turn_seq?: number; last_turn_id?: string | null; replayed?: number;
};
export type RelayEvent = Snapshot | Resumed | Message
  | { type: "desk.joined"; seq: number }
  | { type: "room.ended"; seq: number }
  | { type: "desk.confirmed"; seq: number; appointment: Appointment }
  | { type: "peer.receipt"; seq: number; message_id: string; delivered: boolean; playback: History["playback"] };
type Reply =
  | { type: "command.ack"; event_id: string; seq?: number }
  | { type: "command.error"; event_id?: string; code?: string; detail: string }
  | { type: "connection.error"; code?: string; detail: string };
type Command =
  | { type: "desk.offer"; slot: Slot }
  | { type: "desk.confirm"; offer_id: string }
  | ({ type: "patient.commit" } & Decision)
  | { type: "peer.receipt"; message_id: string; status: ReceiptStatus }
  | { type: "room.end" };

export type Credentials = { room_id: string; token: string; invite?: string };
export type RoomState = Pick<Snapshot, "appointment" | "desk_connected" | "ended" | "history">;
export const emptyRoom: RoomState = { appointment: null, desk_connected: false, ended: false, history: [] };

export function reduceRoom(state: RoomState, event: RelayEvent): RoomState {
  switch (event.type) {
    case "room.snapshot":
      return event;
    case "room.resumed":
      return state;
    case "desk.joined":
      return { ...state, desk_connected: true };
    case "desk.confirmed":
      return { ...state, appointment: event.appointment };
    case "patient.message":
    case "desk.offer": {
      if (state.history.some(item => item.event.message_id === event.message_id)) {
        return { ...state, appointment: event.appointment };
      }
      return {
        ...state, appointment: event.appointment,
        history: [...state.history, { event, delivered: false, playback: null }].slice(-64),
      };
    }
    case "peer.receipt":
      return {
        ...state,
        history: state.history.map(item => item.event.message_id === event.message_id
          ? { ...item, delivered: event.delivered, playback: event.playback }
          : item),
      };
    case "room.ended":
      return { ...emptyRoom, ended: true };
  }
}

export class ApiError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export async function api(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(path, init);
  if (response.ok) return response;
  const body = await response.json().catch(() => null);
  throw new ApiError(body?.code ?? "request_failed", typeof body?.detail === "string" ? body.detail : `Request failed (${response.status}).`);
}

export function createRoom(): Promise<Credentials> {
  return api("/api/rooms", { method: "POST" }).then(response => response.json());
}

export function joinRoom(room_id: string, invite: string): Promise<Credentials> {
  return api("/api/rooms/join", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room_id, invite }),
  }).then(response => response.json());
}

export type RelayTelemetry = {
  seq: number | null;
  turnSeq: number | null;
  lastTurnId: string | null;
  drops: number;
  replayed: number;
};

export class Relay {
  private readonly credentials: Credentials;
  private readonly onEvent: (event: RelayEvent) => void;
  private readonly onStatus: (ready: boolean, detail: string) => void;
  private readonly onTelemetry?: (info: RelayTelemetry) => void;
  private socket!: WebSocket;
  private ready = false;
  private lastSeq: number | null = null;
  private turnSeq: number | null = null;
  private lastTurnId: string | null = null;
  private dropCount = 0;
  private replayedCount = 0;
  private reconnectAttempts = 0;
  private reconnectTimer: number | undefined;
  private intentionallyClosed = false;
  private pending = new Map<string, { resolve: () => void; reject: (error: Error) => void; timer: number }>();

  constructor(
    credentials: Credentials,
    onEvent: (event: RelayEvent) => void,
    onStatus: (ready: boolean, detail: string) => void,
    onTelemetry?: (info: RelayTelemetry) => void,
  ) {
    this.credentials = credentials;
    this.onEvent = onEvent;
    this.onStatus = onStatus;
    this.onTelemetry = onTelemetry;
    this.connect();
  }

  private emitTelemetry() {
    this.onTelemetry?.({
      seq: this.lastSeq,
      turnSeq: this.turnSeq,
      lastTurnId: this.lastTurnId,
      drops: this.dropCount,
      replayed: this.replayedCount,
    });
  }

  private connect() {
    if (this.intentionallyClosed) return;
    if (this.reconnectTimer !== undefined) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${protocol}//${location.host}/api/relay`);
    this.socket = socket;

    socket.onopen = () => {
      const payload: Record<string, unknown> = {
        room_id: this.credentials.room_id,
        token: this.credentials.token,
      };
      if (this.lastSeq !== null) payload.after = this.lastSeq;
      if (this.lastTurnId !== null) payload.last_turn_id = this.lastTurnId;
      socket.send(JSON.stringify(payload));
    };

    let closeDetail = "Connection lost. Reconnect and review before sending.";
    socket.onmessage = message => {
      if (this.socket !== socket) return;
      const event: RelayEvent | Reply = JSON.parse(message.data);
      if (event.type === "connection.error") {
        closeDetail = event.detail;
        if (event.code === "room_ended" || event.code === "room_missing" || event.code === "forbidden") {
          this.intentionallyClosed = true;
        }
        return;
      }
      if (event.type === "command.ack" || event.type === "command.error") {
        const pending = this.pending.get(event.event_id ?? "");
        if (pending) {
          clearTimeout(pending.timer);
          this.pending.delete(event.event_id!);
          if (event.type === "command.ack") pending.resolve();
          else pending.reject(new Error(event.detail));
        } else if (!event.event_id && event.type === "command.error") {
          this.onStatus(this.ready, event.detail);
        }
        return;
      }
      if ("seq" in event && typeof event.seq === "number") {
        this.lastSeq = event.seq;
      }
      if (event.type === "room.snapshot") {
        if (typeof event.turn_seq === "number") this.turnSeq = event.turn_seq;
        if (event.last_turn_id) this.lastTurnId = event.last_turn_id;
      } else if (event.type === "patient.message") {
        if (typeof event.turn_seq === "number") this.turnSeq = event.turn_seq;
        this.lastTurnId = event.turn_id ?? event.decision.turn_id;
      } else if (event.type === "room.resumed") {
        if (typeof event.turn_seq === "number") this.turnSeq = event.turn_seq;
        if (event.last_turn_id) this.lastTurnId = event.last_turn_id;
        this.replayedCount += event.replayed ?? 0;
      }
      this.emitTelemetry();
      this.onEvent(event);
      if (event.type === "room.snapshot" && !event.ended) {
        this.ready = true;
        this.reconnectAttempts = 0;
        this.onStatus(true, "Connected.");
      } else if (event.type === "room.resumed") {
        this.ready = true;
        this.reconnectAttempts = 0;
        const n = event.replayed ?? 0;
        this.onStatus(true, n > 0 ? `Reconnected · replayed ${n} missed event${n === 1 ? "" : "s"}.` : "Reconnected · stream synchronized.");
      }
      if (event.type === "room.ended" || (event.type === "room.snapshot" && event.ended)) {
        closeDetail = "Call ended.";
        this.close();
      }
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.ready = false;
      this.rejectPending(closeDetail);
      if (!this.intentionallyClosed && this.reconnectAttempts < 10) {
        this.dropCount += 1;
        const delayMs = Math.min(5000, Math.round(500 * Math.pow(1.6, this.reconnectAttempts)));
        this.reconnectAttempts += 1;
        this.emitTelemetry();
        this.onStatus(false, `Connection interrupted · reconnecting (${this.reconnectAttempts})…`);
        this.reconnectTimer = window.setTimeout(() => this.connect(), delayMs);
      } else {
        this.emitTelemetry();
        this.onStatus(false, closeDetail);
      }
    };
  }

  reconnect() {
    this.intentionallyClosed = false;
    this.reconnectAttempts = 0;
    if (this.reconnectTimer !== undefined) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    if (this.socket && this.socket.readyState !== WebSocket.CLOSED) {
      const old = this.socket;
      old.onclose = null;
      old.close();
    }
    this.connect();
  }

  send(command: Command, event_id: string = crypto.randomUUID()): Promise<void> {
    if (!this.ready || this.socket.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error("Reconnect before sending."));
    }
    if (this.pending.has(event_id)) {
      return Promise.reject(new Error("Waiting for the room to acknowledge this action."));
    }
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(event_id);
        reject(new Error("No acknowledgement yet. Review the room and retry if needed."));
      }, 5000);
      this.pending.set(event_id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ ...command, event_id }));
    });
  }

  close() {
    this.intentionallyClosed = true;
    if (this.reconnectTimer !== undefined) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    this.ready = false;
    this.socket?.close();
  }

  private rejectPending(detail: string) {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error(detail));
    }
    this.pending.clear();
  }
}
