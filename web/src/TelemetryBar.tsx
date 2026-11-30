import { useState, type CSSProperties } from "react";
import type { GatePhase } from "./playbackGate";
import type { RelayTelemetry } from "./relay";
import { seconds } from "./timing";

export interface TelemetrySnapshot {
  endpointMs?: number;
  asrMs?: number | null;
  asrQueueMs?: number | null;
  ttsMs?: number | null;
  ttsEngine?: string;
  refusalStatus: string;
  wsConnected?: boolean;
  relay?: RelayTelemetry;
  gatePhase?: GatePhase;
}

const pillChipStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  padding: "0.22rem 0.62rem",
  borderRadius: "9999px",
  background: "var(--surface-well)",
  border: "1px solid var(--border-subtle)",
  color: "var(--text-primary)",
  fontSize: "0.7rem",
  fontWeight: 600,
  lineHeight: 1.3,
  fontVariantNumeric: "tabular-nums lining-nums",
  maxWidth: "100%",
  overflowWrap: "anywhere",
};

const bentoTileStyle: CSSProperties = {
  padding: "0.7rem 0.85rem",
};

const bentoLabelStyle: CSSProperties = {
  color: "var(--text-muted)",
  fontSize: "0.62rem",
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
};

const bentoValueStyle: CSSProperties = {
  color: "var(--text-strong)",
  fontSize: "0.8rem",
  fontWeight: 700,
  marginTop: "0.24rem",
  lineHeight: 1.35,
  fontVariantNumeric: "tabular-nums lining-nums",
  overflowWrap: "anywhere",
};

export function TelemetryBar({ metrics }: { metrics: TelemetrySnapshot }) {
  const [expanded, setExpanded] = useState(false);
  const endpointLabel = metrics.endpointMs !== undefined ? seconds(metrics.endpointMs) : "—";
  const asrLabel = metrics.asrMs != null ? `${metrics.asrMs} ms` : "Standby";
  const ttsLabel = metrics.ttsMs != null ? `${metrics.ttsMs} ms` : "Standby";
  const isOffline = metrics.wsConnected === false;
  const isRefusal = metrics.refusalStatus.toLowerCase().includes("refusal");

  const bentoCards = [
    { label: "ENDPOINT WINDOW", value: endpointLabel },
    {
      label: "ASR LATENCY",
      value: `${asrLabel}${metrics.asrQueueMs ? ` (q:${metrics.asrQueueMs}ms)` : ""}`,
    },
    {
      label: "TTS LATENCY",
      value: `${ttsLabel}${metrics.ttsEngine ? ` · ${metrics.ttsEngine}` : ""}`,
    },
    { label: "REFUSAL / OFFER", value: metrics.refusalStatus },
    {
      label: "RELAY & VAD GATE",
      value: `${
        metrics.relay
          ? `seq ${metrics.relay.seq ?? 0} · turn ${metrics.relay.turnSeq ?? 0} · drops ${metrics.relay.drops}`
          : "Offline"
      }${metrics.gatePhase ? ` · ${metrics.gatePhase}` : ""}`,
    },
  ];

  return (
    <aside
      aria-label="Live telemetry"
      className="svara-telemetry-bar"
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "0.5rem 0.75rem",
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(prev => !prev)}
          style={{
            background: "transparent",
            border: "none",
            boxShadow: "none",
            padding: 0,
            minHeight: "auto",
            color: "var(--text-secondary)",
            fontSize: "0.75rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-start",
            flexWrap: "wrap",
            gap: "0.35rem 0.45rem",
            cursor: "pointer",
            textAlign: "left",
            flex: "1 1 180px",
            minWidth: 0,
            maxWidth: "100%",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              flexShrink: 0,
              background: isOffline ? "var(--coral)" : "var(--status-success)",
              boxShadow: isOffline
                ? "0 0 0 3px var(--status-warning-bg)"
                : "0 0 0 3px var(--status-success-bg)",
              display: "inline-block",
            }}
          />
          <span
            className="font-mono"
            style={{
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "var(--text-strong)",
              fontSize: "0.7rem",
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            Telemetry
          </span>
          <span
            className="font-mono"
            style={{
              display: "inline-flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "0.3rem",
              minWidth: 0,
              maxWidth: "100%",
            }}
          >
            <span style={pillChipStyle}>WIN {endpointLabel}</span>
            <span style={pillChipStyle}>ASR {asrLabel}</span>
            <span style={pillChipStyle}>TTS {ttsLabel}</span>
            <span
              style={{
                ...pillChipStyle,
                color: isRefusal ? "var(--status-warning)" : "var(--text-strong)",
                borderColor: isRefusal ? "var(--status-warning-border)" : "var(--border-subtle)",
                background: isRefusal ? "var(--status-warning-bg)" : pillChipStyle.background,
                fontWeight: 700,
              }}
            >
              {metrics.refusalStatus}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setExpanded(prev => !prev)}
          className="font-mono svara-metrics-toggle"
          style={{
            flexShrink: 0,
            minHeight: "32px",
            marginLeft: "auto",
            background: "var(--ice-mint)",
            border: "1px solid var(--border-strong)",
            color: "var(--emerald-deep)",
            fontSize: "0.68rem",
            fontWeight: 700,
            letterSpacing: "0.05em",
            padding: "0.28rem 0.82rem",
            borderRadius: "9999px",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {expanded ? "Hide" : "Metrics"}
        </button>
      </div>

      {expanded && (
        <div
          className="font-mono"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 118px), 1fr))",
            gap: "0.65rem",
            marginTop: "0.75rem",
            paddingTop: "0.75rem",
            borderTop: "1px solid var(--border-subtle)",
          }}
        >
          {bentoCards.map(card => (
            <div key={card.label} className="svara-bento-well" style={bentoTileStyle}>
              <div style={bentoLabelStyle}>{card.label}</div>
              <div style={bentoValueStyle}>{card.value}</div>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
