import React from "react";

interface PipelineFlowProps {
  phase: "idle" | "starting" | "recording" | "processing" | "playing" | "sending";
  hasDraft: boolean;
  reviewed: boolean;
  connected: boolean;
  waitMs: number;
  lastEventStatus?: string;
}

export const PipelineFlow: React.FC<PipelineFlowProps> = ({
  phase,
  hasDraft,
  reviewed,
  connected,
  waitMs,
  lastEventStatus,
}) => {
  const stageIndex =
    phase === "sending"
      ? 3
      : reviewed
        ? 3
        : hasDraft
          ? 2
          : phase === "processing"
            ? 1
            : phase === "recording" || phase === "starting"
              ? 0
              : connected
                ? 0
                : -1;

  const stages = [
    {
      num: "1.1",
      title: "Capture & Cadence Guard",
      detail: `${(waitMs / 1000).toFixed(1)}s Silero VAD window · zero mid-pause cutoff`,
      status: phase === "recording" ? "Listening" : "Armed",
    },
    {
      num: "1.2",
      title: "Hindi ASR & Phonetic Lexicon",
      detail: "Devanagari recognition + reversible clinic-scoped entity map",
      status: phase === "processing" ? "Transcribing" : hasDraft ? "Resolved" : "Standby",
    },
    {
      num: "1.3",
      title: "Private Review & Consent Gate",
      detail: "Raw wording visible, 300ms echo guard, explicit read-back check",
      status: reviewed ? "Approved" : hasDraft ? "Reviewing" : "Confidential",
    },
    {
      num: "1.4",
      title: "Verified Clinic / Voice Delivery",
      detail: lastEventStatus || "Authoritative WebSocket relay & personal WAV parity",
      status: phase === "sending" ? "Sending" : connected ? "Synced" : "Solo ready",
    },
  ];

  return (
    <section className="svara-pipeline-section" aria-label="SvaraBridge Clinical Safety Pipeline">
      <div className="svara-pipeline-hero svara-lab-bracket">
        <div className="svara-kicker-row">
          <span className="svara-kicker-dot" aria-hidden="true" />
          <span className="font-mono svara-kicker-label">HOW IT WORKS</span>
        </div>
        <h2 className="font-editorial svara-pipeline-heading">
          Patient-controlled speech pipeline
        </h2>
        <p className="svara-pipeline-sub">
          Every spoken turn passes through four verifiable safety stages before leaving your device.
        </p>

        {/* Animated SVG Signal Path Visualizer */}
        <div className="svara-svg-flow-wrap" aria-hidden="true">
          <svg viewBox="0 0 680 68" className="svara-svg-flow" preserveAspectRatio="xMidYMid meet">
            <line x1="65" y1="30" x2="615" y2="30" stroke="#C6ECEB" strokeWidth="2.5" strokeLinecap="round" />
            <line
              x1="65"
              y1="30"
              x2="615"
              y2="30"
              stroke="#16ABA9"
              strokeWidth="2.5"
              strokeDasharray="10 14"
              className="svara-svg-flow-pulse"
            />
            {stages.map((st, idx) => {
              const x = 65 + idx * 183;
              const active = idx <= stageIndex;
              const current = idx === stageIndex;
              return (
                <g key={st.num} transform={`translate(${x}, 30)`}>
                  {current && <circle r="19" fill="rgba(242, 92, 84, 0.16)" />}
                  <circle
                    r="13"
                    fill={current ? "#F25C54" : active ? "#005453" : "#FFFFFF"}
                    stroke={current ? "#F25C54" : "#005453"}
                    strokeWidth="1.75"
                  />
                  <text
                    y="4"
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fontFamily="Space Mono, monospace"
                    fill={current || active ? "#FFFFFF" : "#005453"}
                  >
                    {st.num}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Polpharma Mint Table Header Bar + Laboratory Bracketed Rows */}
      <div className="svara-pipeline-table-head font-mono">
        <span>STAGE</span>
        <span>CLINICAL SAFEGUARD</span>
        <span>STATUS</span>
      </div>

      <div className="svara-pipeline-rows">
        {stages.map((st, idx) => {
          const isCurrent = idx === stageIndex;
          const isDone = idx < stageIndex;
          return (
            <div
              key={st.num}
              className={`svara-pipeline-row svara-lab-bracket ${isCurrent ? "is-active" : ""}`}
            >
              <div className="svara-pipeline-stage-cell">
                <span
                  className={`svara-stage-dot ${isCurrent ? "is-coral" : isDone ? "is-teal" : ""}`}
                  aria-hidden="true"
                />
                <span className="font-mono svara-tabular-num">{st.num}</span>
                <strong>{st.title}</strong>
              </div>
              <p className="svara-pipeline-detail">{st.detail}</p>
              <div className="svara-pipeline-status-cell">
                <span className="svara-dot-matrix" aria-hidden="true">
                  <span /><span /><span /><span />
                </span>
                <span className="font-mono">{st.status}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
