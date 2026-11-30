import { DecryptedText } from "./DecryptedText";
import { ShinyText } from "./ShinyText";

export function Navigation({ activeRoute }: { activeRoute: string }) {
  const routes = [
    { path: "/patient", label: "Live Talk", mobileLabel: "Talk", icon: "◎" },
    { path: "/decks", label: "Daily Decks", mobileLabel: "Decks", icon: "▤" },
    { path: "/voice", label: "My Voice", mobileLabel: "Voice", icon: "◌" },
    { path: "/sos", label: "Nightstand SOS", mobileLabel: "SOS", icon: "▲" },
    { path: "/profile", label: "Profile", mobileLabel: "Profile", icon: "◈" },
    { path: "/desk", label: "Clinic Desk", mobileLabel: "Clinic", icon: "▢" },
  ];

  return (
    <>
      {/* Desktop Header Navigation */}
      <header className="svara-top-nav">
        <div className="svara-nav-inner">
          <div className="svara-brand-zone">
            <a href="/patient" className="svara-logo-link">
              <span className="svara-logo-dot"></span>
              <span className="svara-logo-text">
                <ShinyText speed={5}>SvaraBridge</ShinyText>
              </span>
            </a>
            <span className="svara-tagline font-mono">
              <DecryptedText text="ENDEL-INSPIRED AUDIO SUITE" speed={35} maxIterations={5} />
            </span>
          </div>

          <nav className="svara-nav-desktop" aria-label="Main Navigation">
            {routes.map(item => {
              const isActive =
                activeRoute === item.path ||
                (item.path === "/patient" && (activeRoute === "/" || activeRoute === "")) ||
                (item.path === "/decks" && activeRoute === "/phrases");
              return (
                <a
                  key={item.path}
                  href={item.path}
                  data-scan
                  className={`svara-desktop-link ${isActive ? "active" : ""}`}
                >
                  <span>{item.icon}</span>
                  {item.label}
                </a>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (Endel-Style Minimalist Thumb Bar) */}
      <nav className="svara-mobile-nav" aria-label="Mobile Navigation">
        <div className="svara-mobile-bar">
          {routes.map(item => {
            const isActive =
              activeRoute === item.path ||
              (item.path === "/patient" && (activeRoute === "/" || activeRoute === "")) ||
              (item.path === "/decks" && activeRoute === "/phrases");
            return (
              <a
                key={item.path}
                href={item.path}
                data-scan
                className={`svara-mobile-tab ${isActive ? "active" : ""}`}
                aria-current={isActive ? "page" : undefined}
              >
                <span className="svara-tab-icon">{item.icon}</span>
                <span className="svara-tab-label">{item.mobileLabel}</span>
              </a>
            );
          })}
        </div>
      </nav>
    </>
  );
}
