import { Fragment } from "react";
import { LiquidGlassDefs } from "./LiquidGlassDefs";

export function Navigation({ activeRoute }: { activeRoute: string }) {
  const routes = [
    { path: "/patient", label: "Communicate", mobileLabel: "Talk", icon: "◎" },
    { path: "/phrases", label: "Phrases", mobileLabel: "Phrases", icon: "▤" },
    { path: "/decks", label: "Decks", mobileLabel: "Decks", icon: "◫" },
    { path: "/voice", label: "My Voice", mobileLabel: "Voice", icon: "◌" },
    { path: "/profile", label: "Profile", mobileLabel: "Profile", icon: "◈" },
    { path: "/desk", label: "Clinic Desk", mobileLabel: "Desk", icon: "▢" },
    { path: "/lab", label: "Test Lab", mobileLabel: "Lab", icon: "◇" },
  ];

  const sosActive = activeRoute === "/sos";

  return (
    <>
      <header className="svara-top-nav">
        <LiquidGlassDefs />
        <div className="svara-nav-shell">
          <a href="/patient" className="svara-brand-emblem" aria-label="SvaraBridge Home">
            <span className="svara-brand-marks" aria-hidden="true">
              <span className="svara-mark-square" />
              <span className="svara-mark-circle" />
            </span>
            <span className="svara-brand-stack">
              <span className="svara-brand-name">SVARA</span>
              <span className="svara-brand-sub">BRIDGE</span>
            </span>
          </a>

          <div className="svara-nav-cluster">
            <nav className="svara-nav-desktop svara-connected-capsule" aria-label="Main Navigation">
              {routes.map((r, index) => {
                const isActive =
                  activeRoute === r.path || (r.path === "/patient" && (activeRoute === "/" || activeRoute === ""));
                return (
                  <Fragment key={r.path}>
                    {index > 0 && <span className="svara-capsule-bridge" aria-hidden="true" />}
                    <a
                      href={r.path}
                      data-scan
                      className={`svara-capsule-link ${isActive ? "active" : ""}`}
                      aria-current={isActive ? "page" : undefined}
                    >
                      <span className="svara-dock-icon" aria-hidden="true">
                        {r.icon}
                      </span>
                      <span>{r.label}</span>
                    </a>
                  </Fragment>
                );
              })}
            </nav>

            <a
              href="/sos"
              data-scan
              className={`svara-coral-nav-cta ${sosActive ? "active" : ""}`}
              aria-current={sosActive ? "page" : undefined}
            >
              <span className="svara-kicker-dot" aria-hidden="true" />
              <span>SOS</span>
            </a>
          </div>
        </div>
      </header>

      <nav className="svara-mobile-nav svara-liquid-glass" aria-label="Mobile Navigation">
        <div className="svara-mobile-bar">
          {[
            { path: "/patient", mobileLabel: "Talk", icon: "◎" },
            { path: "/phrases", mobileLabel: "Phrases", icon: "▤" },
            { path: "/decks", mobileLabel: "Decks", icon: "◫" },
            { path: "/voice", mobileLabel: "Voice", icon: "◌" },
            { path: "/sos", mobileLabel: "SOS", icon: "▲" },
            { path: "/profile", mobileLabel: "Profile", icon: "◈" },
            { path: "/desk", mobileLabel: "Desk", icon: "▢" },
            { path: "/lab", mobileLabel: "Lab", icon: "◇" },
          ].map(r => {
            const isActive =
              activeRoute === r.path || (r.path === "/patient" && (activeRoute === "/" || activeRoute === ""));
            const isSos = r.path === "/sos";
            return (
              <a
                key={r.path}
                href={r.path}
                data-scan
                className={`svara-mobile-tab ${isActive ? "active" : ""} ${isSos ? "is-sos" : ""}`.trim()}
                aria-current={isActive ? "page" : undefined}
              >
                <span className="svara-tab-icon" aria-hidden="true">
                  {r.icon}
                </span>
                <span className="svara-tab-label">{r.mobileLabel}</span>
              </a>
            );
          })}
        </div>
      </nav>
    </>
  );
}
