export function Footer() {
  return (
    <footer className="svara-footer">
      <div className="svara-footer-inner svara-lab-bracket-light">
        <div className="svara-footer-top">
          <div>
            <div className="svara-kicker-row">
              <span className="svara-kicker-dot" aria-hidden="true" />
              <span className="font-mono svara-kicker-label">SVARABRIDGE CLINICAL RELAY</span>
            </div>
            <p className="font-editorial svara-footer-headline">
              Patient-controlled speech relay &amp; personal voice identity.
            </p>
            <p className="svara-footer-copy">
              Drafts remain confidential on this device until explicitly reviewed and approved. Built for Build for Bharat with single-switch scanning, Hindi/Hinglish pause preservation, and private neural synthesis.
            </p>
          </div>

          <div className="svara-footer-links">
            <div className="svara-footer-col">
              <span className="font-mono svara-footer-col-title">PATIENT SUITE</span>
              <a href="/patient">Live Communicate</a>
              <a href="/phrases">Saved Phrases</a>
              <a href="/decks">Daily Situation Decks</a>
              <a href="/sos">Nightstand SOS</a>
            </div>
            <div className="svara-footer-col">
              <span className="font-mono svara-footer-col-title">VOICE &amp; CLINIC</span>
              <a href="/voice">My Voice Studio</a>
              <a href="/profile">Adaptive Profile</a>
              <a href="/desk">Clinic Reception Desk</a>
              <a href="/lab">Speech Diagnostics Lab</a>
            </div>
          </div>
        </div>

        <div className="svara-footer-bottom font-mono">
          <span>SILERO VAD · FREELLMAPI · CHATTERBOX ONNX · PLAYBACK GATE</span>
          <span>PRESS SPACE TO SELECT DURING SWITCH SCAN</span>
        </div>
      </div>
    </footer>
  );
}
