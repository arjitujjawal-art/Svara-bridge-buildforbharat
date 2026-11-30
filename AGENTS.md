# SvaraBridge project context for AI agents

## Required workflow

Read this file before starting **any** repository task. Run `git status --short --branch` and `git log -3 --oneline` to see local work and commits since the handoff. Read the implementation and tests for the path you will touch. The [README](README.md) contains the operator walkthrough and installation commands.

For every repository change, update **Latest handoff** in the same change. Record the behavior changed, the relevant paths, the checks actually run, and any remaining blocker. When a capability ships, update the corresponding architecture, evidence, and remaining-work sections. Add a history entry for significant milestones. Keep the accumulated product context useful to someone who has never seen the chat.

## End goal and acceptance scenario

SvaraBridge is a Build for Bharat hackathon prototype for an adult whose speech an unfamiliar listener may struggle to understand and whose hands make typing corrections difficult. The patient uses Android Chrome and speaks Hindi or Hinglish. A receptionist on a separate laptop can listen and respond. A caregiver may assist with first launch, microphone permission, audio setup, and pairing. **Success means the patient completes a correct exchange independently after setup.**

The reference exchange starts when the receptionist offers Friday at five. The patient says “Paanch baje nahi. Monday ko chaar baje milega?” The app must preserve the refusal, privately clarify morning or afternoon, and let the patient hear or inspect the complete counteroffer. Only the patient can authorize delivery. The receptionist hears it on their device and can offer another slot. Confirmation requires the patient to accept that exact offer and the desk to confirm it. Repeat with a judge-selected day or time to prove the exchange works beyond the example.

The original scope was a turn-based in-app conversation about fictional clinic logistics. The PRD prioritizes live patient input, private correction, single-switch access, two-way playback, keyless CPU operation, and a repeatable judge walkthrough. The expanded goal is personal communication after speech impairment. A consenting speaker can use pre-impairment recordings, express an intention through speech or accessible controls, hear the result in a personalized voice and decide whether to use it in the room, with the clinic or in a message. Hindi and English personal playback and an optional one-way outbound telephone adapter are implemented. Native two-way carrier audio, external appointment systems and clinical deployment remain future integrations.

## How the project reached this point

| Milestone | What it contributed |
|---|---|
| Empty repository and PRD v1.0, 27 Nov 2026 | Onboarding initially found an unborn checkout. The PRD established patient control, the clinic scenario, acceptance tests, and a Docker-first distribution plan. |
| `7f980fc` | Introduced FastAPI speech and room APIs, role credentials, in-memory offer transitions, revision checks, replay, and backend tests. |
| `f69ac74` | Connected the React patient, desk, and lab views to the relay. Added Compose, local speech adapters, microphone capture, Silero endpointing, switch controls, a simulated desk, and Chromium tests. |
| `00c041f` | Added optional three-phrase pause calibration, device-local timing preferences, reset, and a lab comparison using the saved wait. |
| `3f63b69` | Fixed the case where any “nahi” could become an appointment refusal. Added offer-aware interpretation, hour clarification, verbatim fallback, and one reviewed decision for caption, speech, and delivery. |
| `08bb33c` and `cab06f6` | Established mandatory agent handoffs and expanded the file into a standalone account of the product, implementation, evidence, and release goals. |
| Personal voice and delivery, 28 Nov 2026 | Added consented voice profiles, local multilingual Chatterbox, the independent voice studio, reviewed WAV delivery to the desk, phone-message integration, and spoken follow-up on an ambiguous hour or period. Verified local Whisper inference. |
| Everyday conversations, 30 Nov 2026 | Made the home screen a choice of home, mall, transit and clinic. Added bilingual, multi-turn conversations on a shared device with a standard voice for first use. |

## Everyday conversation workflow

The home screen at `/` opens the family, mall or transit conversation in the voice studio. Scene-specific suggestions live in `web/src/everyday.ts`. Each offers opening and follow-up phrases in Hindi and English. The speaker can dictate or edit any turn. With an enrolled profile, the studio uses Chatterbox. Without enrollment it uses the room-authenticated speech endpoint, which accepts English or Hindi and defaults to Hindi for existing callers. Approval and playback operate on the same rendered WAV. After **Speak aloud** finishes, the nearby listener can type their words on the same device. A solo walkthrough offers a labeled example reply for the first turn. Finishing shows the session transcript. Leaving discards local conversation history. These scenarios represent spoken interactions with people. They do not place orders or fetch live transit information.

## Personal communication, end to end

1. At `/voice`, the user explicitly consents and selects up to three recordings of their own voice. The browser decodes, downmixes and resamples the beginnings to 3–15 seconds of 24 kHz mono PCM. The API validates consent, type, length and signal before encoding them on the app server.
2. One shared CPU Chatterbox model creates conditioning data specific to the speaker. The server stores four feature arrays and the consent version and time in a per-profile file. The uploaded waveform is temporary. A random access key held by the browser controls synthesis and deletion. Protect the host, browser and disk backups as voice data. There is no account recovery.
3. In the studio, type, dictate in Hindi/Hinglish, or use switch-accessible phrases. Choose Hindi or English output. Listen to the private generated WAV and explicitly approve it before download, device sharing, or an optional outbound call. Editing clears approval. Nearby listeners can hear the audio from the device. The user selects the external messaging recipient in their own app.
4. On a paired clinic call, the same device defaults to its personal voice. Only the patient can attach the reviewed clip to an event, turn, revision and matching text. A successful relay commit makes the retained WAV available to the authenticated desk. The desk's completed playback produces the played receipt. Historical audio expires even if its approved text remains in the room.
5. The optional Twilio adapter allows one configured profile to call one configured number and play an approved clip. The provider receives a ten-minute HTTPS playback grant and announces synthetic speech. The server records submission status for that clip to avoid duplicate calls after an uncertain outcome. Pairing, enrollment and personal synthesis work independently of the phone provider.
6. Deleting a profile removes its conditioning arrays and revokes hosted clips and grants. External copies persist. The browser that enrolled owns the key. The persistent profile volume, temporary clip memory and model cache have separate lifetimes.

## The current call, end to end

1. **Pair the participants.** At `/patient`, **Call my clinic** creates a room and a single-use desk invite. Opening it in a separate browser profile or device pairs `/desk`. The desk sends a date and time in India time. **Try a sample call** instead connects a clearly labeled simulated desk through the same protocol.
2. **Capture the patient’s turn.** An AudioWorklet captures microphone samples. Browser-side Silero VAD measures speech in 512-sample frames at 16 kHz. The endpoint policy retains roughly 300 ms of pre-roll and defaults to a three-second wait. The patient can finish manually. A turn is capped at 30 seconds and submitted as 16 kHz, mono, signed 16-bit PCM WAV. Hang-up and backgrounding disarm capture.
3. **Adjust timing when needed.** Before a call, **Find my pause time** measures three phrases locally. It uses internal pauses of at least 256 ms bounded by sustained speech. With usable gaps in at least two phrases, it suggests 1.8 times the median gap, clamped to 2.5–4 seconds. Applying it stores the wait and a format version on the device. Cancel, manual override, and reset are supported.
4. **Interpret and repair privately.** The recognizer returns raw text for a turn ID and revision. Review binds that turn to the offer open at capture. A limited Hindi/Hinglish grammar checks the refused weekday, hour, or period against that offer. “Monday chaar ya saat baje” retains Monday and presents hour choices followed by AM/PM. A second recording can resolve just the pending hour or period (for example “शाम”). The response is applied only while that revision and offer remain current. Weekdays resolve against the demo week beginning 30 Nov 2026 in `Asia/Kolkata`. Conditional speech such as “haan, lekin…” and unsupported language remain editable in the patient’s own words.
5. **Approve and deliver.** The caption, private Hindi read-back, and outgoing decision derive from one revision. Editing invalidates the previous review. A replaced offer blocks the old structured decision. The patient explicitly approves. The desk receives the committed message and can play it. **Delivered** records peer receipt. **Played** records completed playback.
6. **Complete or decline the appointment.** A refusal or counteroffer closes the old offer for acceptance. The desk can issue a fresh offer. Patient acceptance leaves confirmation pending until the desk confirms the same offer ID. The patient can also send a general message or end the call.
7. **Exercise the accessible and judge paths.** Space selects a highlighted action while switch scanning is enabled. Scan speed and pause controls are available. **Use sample recording** sends a synthetic Hindi WAV through recognition. **Use example transcript** seeds a labeled draft in solo mode. The lab at `/lab` compares the same recording and Silero frame trace at 800 ms, 3,000 ms, and a distinct saved automatic wait when present.

## Architecture and ownership

| Boundary | Where to work | Contract to preserve |
|---|---|---|
| Patient, desk and lab UI | [main.tsx](web/src/main.tsx), [Comparison.tsx](web/src/Comparison.tsx) | The two roles have independent controls. Drafts belong to the patient browser. Sound requires browser permission or user interaction. Reconnect disarms approval and restores committed history. |
| Capture, detection and calibration | [audio.ts](web/src/audio.ts), [capture.worklet.js](web/src/capture.worklet.js), [vad.ts](web/src/vad.ts), [endpoint.ts](web/src/endpoint.ts), [Calibration.tsx](web/src/Calibration.tsx), [timing.ts](web/src/timing.ts) | Release microphone tracks after capture. Keep prompts and listening mutually exclusive. Preserve manual finish when detection cannot keep up. Calibration audio stays in the browser. |
| Meaning and consent | [clinic.ts](web/src/clinic.ts), [review.ts](web/src/review.ts) | Keep original wording available. Generate the outgoing text and requested slot together. A stale recognition response, edit, ambiguous field, or replaced offer must never silently commit a decision. |
| Transport and room state | [relay.ts](web/src/relay.ts), [protocol.py](api/protocol.py), [rooms.py](api/rooms.py), [main.py](api/main.py) | One FastAPI worker owns authoritative appointment state. Role checks, serialized transitions, event IDs, and sequence numbers support idempotent retries and ordered recovery. The server can replay a retained range or return a snapshot. Historical messages require explicit playback. |
| Speech services and distribution | [speech.py](api/speech.py), [Compose](docker-compose.yml), [ASR image](infra/Dockerfile.asr), [model startup](infra/start-asr.sh), [fixture generation](infra/make_sample.py) | The app serves the built React/TypeScript assets, HTTP APIs, WebSocket relay, and Hindi eSpeak NG synthesis. A separate internal whisper.cpp CPU service transcribes Hindi without translation. The app validates uploaded audio before forwarding it to the recognizer. The clinic receives approved text and can fetch an attached personal rendering after commit. |
| Voice enrollment, inference and delivery | [voice_engine.py](api/voice_engine.py), [personal.py](api/personal.py), [VoiceStudio.tsx](web/src/VoiceStudio.tsx), [personal.ts](web/src/personal.ts), [model manifest](voice/model.json) | Enrollment requires active consent. Render and preview require the owner's key. Preserve exact audio across approval and desk playback, bounded CPU work, profile revocation and short-lived provider URLs. Keep raw reference audio, keys, and recipient numbers out of logs and Git. |

**Service entry points.** Create and join rooms via `POST /api/rooms` and `POST /api/rooms/join`. Use `POST /api/turns/transcribe` for patient audio, `POST /api/speech` for private or peer playback, and `WS /api/relay` for committed events and receipts. `GET /api/health` reports app, recognition, synthesis, and sample readiness separately. `GET /api/sample.wav` returns the synthetic fixture. `GET /api/voice/status` checks for model assets, `/api/voice/profile` handles enrollment, ownership and deletion, and `/api/voice/renders` creates private previews. See the README for operator phone configuration.

**Operational assumptions.** Patient and desk credentials are distinct. Invites expire after ten minutes. Rooms expire after 30 minutes of inactivity and disappear on process restart. The app bounds room count, event history, command count, audio size, and concurrent speech work. One recognition job runs at a time with a bounded pending queue. Preserve these ownership and concurrency assumptions if changing the worker topology.

## Running and verifying a change

Start a normal local checkout with `docker compose up --build`. The app defaults to host port 8080. Android microphone testing requires a trusted HTTPS origin with WebSocket forwarding. In the managed cloud checkout the app has run on port 3000 using `SVARA_PORT=3000 docker compose -f docker-compose.yml -f infra/compose.proxy.yml up --build -d`. The proxy override supplies CA trust. First ASR startup downloads and verifies the 142 MiB multilingual base model into a named volume. The voice-model provisioner verifies about 1.5 GiB of SHA-256-pinned Chatterbox assets separately and exits. Later starts reuse the verified files. Check actual feature readiness after every restart.

| Check | What it demonstrates |
|---|---|
| `python -m unittest discover -s tests -v` | Backend contract coverage for role isolation, invitation reuse, offer replacement, two-party confirmation, retry/replay, audio validation, and cancellation of a recognition request. |
| `node --experimental-strip-types --test web/tests/*.test.mjs` | Deterministic tests for endpoint timing, calibration, local settings, interpretation, ambiguous hours, and obsolete offers. |
| `npm --prefix web ci` then `npm --prefix web run build` | Locked frontend installation, TypeScript checks, and production asset bundling. CI also validates `docker compose config --quiet`. |
| `python tests/browser_exchange.py` and `python tests/browser_review.py` | Separate Chromium contexts exercise pairing, playback, private review, refusal, counteroffer, and confirmation. The review test injects transcripts at the ASR boundary. |
| `python tests/browser_capture.py` and `python tests/browser_calibration.py` | A synthetic microphone exercises the production AudioWorklet, automatic endpoint, upload, track release, and private three-phrase calibration. Capture can pass when the upload receives the expected ASR-unavailable response. |
| `python tests/browser_voice.py` | Uses a synthetic enrollment and real local CPU inference. Exercises dictation with recovery from an expired room, English preview and export, patient review of Hindi speech, byte-for-byte delivery to a separate desk, and deletion. `tests/test_personal.py` exercises API isolation, revocation and a mocked telephone provider. |

Use Python 3.12 and Node 22 as in [CI](.github/workflows/checks.yml). Install the packages in [requirements.txt](requirements.txt) and, for browser runs, [requirements-browser.txt](requirements-browser.txt) plus Playwright Chromium. Browser tests use `SVARA_TEST_ORIGIN` for a different port and `CHROMIUM_PATH` for a system browser. Run the checks that exercise the affected behavior and report the input used.

## Evidence and unfinished work

The synthetic fixture contains a 1.5-second internal pause. A recorded browser run cut the same audio at 3.07 s with the fixed wait and 6.03 s with the longer wait. A three-phrase synthetic microphone run produced a 2.707 s suggestion and verified apply, reload, and reset. These measurements establish software behavior on those inputs. Fresh Hindi/Hinglish recognition, natural-voice intelligibility, and independent use on physical Android remain open.

| Remaining milestone | Exit evidence |
|---|---|
| Benchmark CPU recognition | The verified base weights are installed and synthetic speech was transcribed in Compose. Compare base and small on target hardware for refusals, names, days, times, and inference latency. |
| Finish speech-based repair and approval | The pending-field repair and switch approval paths are implemented. Evaluate speech-based repair on a physical phone with consenting speakers. The product branch implements a separate spoken-confirmation step with a playback gate. Evaluate it with representative speakers. |
| Validate personal vocabulary with speakers | An explicit patient choice saves a pronunciation mapping scoped to doctor selection. Show the raw wording, support reversal and deletion, and verify unrelated phrases retain their meaning. |
| Validate the actual user journey | Use trusted HTTPS on an Android phone, a separate laptop, and an unfamiliar receptionist. Exercise mic denial, audio unlock, playback interruption, reconnect, switch-only use, TalkBack, 320 CSS-pixel width, and 200% zoom. Have the desk choose a new slot on the second run. |
| Measure outcomes | The PRD proposes three consenting speakers with eight held-out utterances each. Measure truncation, polarity and slot errors, clarifications, and independent correct exchanges. Separate waiting time, inference, and delivery. Engineering targets include zero unapproved turns or incorrectly confirmed refusals on the finite suite, warm median review within 3 s of endpoint closure, and median audible delivery within 2 s of approval. Report actual denominators, devices, and failures. |
| Package the hackathon submission | Verify the signed-in Round 2 brief, judging criteria, deadline and time zone. The PRD records a single submission by 30 Nov at 11:59 pm, public source, root Compose, keyless startup, roughly 300+ original lines, a public or unlisted video of at most three minutes, and a selectable-text PDF deck. Verify a clean-machine run and signed-out links. Public hosting is optional. Document authentic Wispr Flow use during development if available. |

The longer-term PRD pilot proposes 30 consenting patients across two rehabilitation clinics, targeting 24 independent correct exchanges and six more successes than usual setup. Partnerships, recruitment, and pilot outcomes are future work. Use fictional appointment details in development and obtain separate permission for evaluation recordings and public release of any clip.

## Previous handoff — 28 November 2026

- **Changed.** Shipped the personal communication path described above. The voice owner can enroll, privately review and approve an utterance, use it in person or as a WAV message, and revoke their profile. The clinic desk can play the exact reviewed audio. A spoken follow-up resolves a missing time detail. The previous Whisper model download blocker was resolved on this instance.
- **Verified.** Eight backend tests and nine frontend tests passed. The production frontend built, Compose configuration validated and the live app reported ASR, eSpeak and sample ready with Chatterbox installed. In Chromium the studio enrolled a synthetic eSpeak reference, exported English, and sent a Hindi rendering to an independent desk that played the exact preview bytes. Deleting the test profile invalidated its access key. The synthetic microphone upload returned HTTP 200 from Whisper. Chromium also passed the paired exchange, automatic capture, and three-phrase calibration checks. A second browser test injected “शाम” at the recognition boundary and verified the counteroffer kept its day, refusal and selected hour. The phone submission, recipient restriction, replay behavior and revocation were tested against a simulated provider. The relay test now waits for the server’s rejection close frame to finish before tearing down the duplicate connection.
- **Observed limitation.** Passing the generated Hindi “मुझे पानी चाहिए।” through Whisper produced different wording including a negation. That round trip exercises two models and cannot identify which changed the words. Speaker identity, partial-speech recognition, naturalness and semantic accuracy need human listening and representative recordings. Preserve the private playback and explicit approval.
- **Where to resume.** Have a consenting speaker enroll privately and review familiar and unfamiliar phrases with a trusted listener. Run the physical Android and held-out evaluation above. For a live phone trial configure the authorized profile, calling-enabled Twilio credentials, verified numbers and a public HTTPS audio path as documented in the README. No live PSTN call or external messaging delivery has been verified.

## Previous handoff — 30 November 2026

- **Changed.** The new home screen leads into a family conversation, mall shopping, transit or the existing clinic. Everyday conversations support edited phrases, free text, dictation, private playback and explicit approval. The listener can enter an actual reply on the device. Solo demos label the sample reply. The README has a judge walkthrough and the implementation map is in **Everyday conversation workflow**.
- **Checks.** Eight Python contracts, nine frontend tests, the TypeScript production build, Compose configuration and the two-client clinic review passed. In Chromium at 360 CSS pixels, three complete standard-voice exchanges passed, including a typed family reply and a Hindi refusal at the mall. The voice browser test passed enrollment, personalized shopping playback and byte-identical clinic delivery using a synthetic reference.
- **Remaining validation.** Ask a consenting speaker to try an unscripted conversation with someone unfamiliar on a physical phone. Check how reliably the listener understands a changed plan or a refusal and whether the speaker can complete the exchange independently. Partner replies in the everyday scenes use one shared device.

## Archived fork handoffs

These entries describe Jayvee’s source repository and its environment. The integration destination is the product branch of arjitujjawal-art/Svara-bridge-buildforbharat.


### Fork handoff — 30 November 2026 (Live Localhost Deployment & Complete Architecture)

- **Pulled & Running.**
  - Pulled latest changes from `https://github.com/jayvee2010/svara-bridge.git` (`main` branch, commit `521f777`).
  - Production Vite frontend built (`dist/index.html`, `dist/assets/index-_BXFx4mQ.js`, `dist/assets/index-B_AhQOPS.css`).
  - App and speech containers deployed and running live on **`http://localhost:8080`**.
- **Verified.**
  - `GET http://localhost:8080/api/health` returns HTTP 200:
    `{"app":"ready","asr":"ready","asr_model":"base","asr_engine":"whisper.cpp (base)","asr_busy":false,"asr_queue_depth":0,"asr_queue_max":3,"tts":"ready","tts_engine":"espeak-ng","sample":"ready","llm":"offline-fallback","llm_engine":"deterministic-local"}`.
  - All application routes (`/`, `/patient`, `/decks`, `/voice`, `/sos`, `/profile`, `/desk`, `/lab`) verified returning HTTP 200 OK.
  - `tests/browser_upgrades.py`: Passed 100% in Playwright Chromium (Personal Phonetic Alias Lexicon raw vs mapped + 1-tap Undo, non-typing token picker, Spoken Gate, TelemetryBar ASR/queue latency, 320px responsive width).
  - `tests/browser_polpharma_audit.py`: Passed 100% across all 8 routes and 4 viewports (`desktop1440`, `desktop1280`, `tablet768`, `mobile320`) with zero console errors and zero horizontal overflow.
  - All 17 frontend unit tests passed in 260ms (`node --experimental-strip-types --test web/tests/*.test.mjs`).
  - All 13 backend unit tests passed (`python -m unittest discover -s tests -v`).
- **Where to resume.**
  - Access the application in any browser at **`http://localhost:8080`** (or **`http://localhost:8080/patient`**).
  - Test the Daily Situation Decks & Pain Scale at `http://localhost:8080/decks`.
  - Test Nightstand SOS Mode at `http://localhost:8080/sos`.
  - Test Voice Profile Studio at `http://localhost:8080/voice`.
  - Test Clinic Desk at `http://localhost:8080/desk`.

### Fork handoff — 29 November 2026 (Complete Integrated Product Ecosystem & Communication Suite)

- **Changed.** Delivered the complete SvaraBridge communication ecosystem, transforming the application into a cohesive, adaptive platform for people with speech differences (dysarthria, stroke recovery, stutter):
  - **Saved Phrases Library (`/phrases`, `PhraseLibrary.tsx`):**
    - Built comprehensive phrase management and quick communication center with categorized filters (`Everyday`, `Healthcare`, `Assistance`, `Questions`, `Personal`, `Favorites`) and real-time search.
    - Integrated multi-modal actions per phrase: 1-click device playback via Web Speech API (`SpeechSynthesisUtterance`), clipboard copy, favorite toggling, and deletion.
    - Custom phrase creation modal allowing users to save personal phrases with optional English/Hindi translations.
    - Modal integration directly inside `/patient` (`Browse saved phrases`), enabling immediate insertion of any saved phrase into the active message composer for private Hindi review before sending.
  - **Adaptive Communication Profile (`/profile`, `ProfileView.tsx`):**
    - Speech cadence profile management displaying current pause tolerance ($2.5\text{--}4.0\text{s}$, clamped), telemetry comparison against typical conversational cadence ($0.8\text{s}$), and 1-click launcher for the 3-phrase pause calibration test bench.
    - Personal Vocabulary & Contacts manager: custom medical terms and clinician names (e.g., "Sharma doctor", "BP ki dawa", "Apollo clinic", "Ghar bhej dijiye") with category tagging and notes to ensure personalized speech context.
    - Voice Identity status overview linking directly to consented Voice Studio enrollment.
    - Clear Privacy & Control Guarantees detailing local RAM handling of audio and private review enforcement, with full local storage reset capability.
  - **Interactive Guided Tour (`OnboardingModal.tsx`):**
    - 5-step non-blocking onboarding walkthrough covering SvaraBridge philosophy, preferred communication modality, cadence calibration overview, neural voice identity, and ready state.
    - Accessible via subtle `✧ Guided Tour` badge in `/patient` header and `Re-run guided tour` in `/profile` without blocking automated tests or interfering with emergency communication.
  - **Local Persistence & Data Layer (`profile.ts`):**
    - Type-safe storage layer managing `UserProfile`, `VocabularyItem`, and `SavedPhrase` collections in browser `localStorage`, pre-seeded with clinical appointment phrases and medical terminology.
  - **Navigation & Mobile Layout (`Navigation.tsx`, `style.css`):**
    - Expanded desktop header and mobile bottom bar to 6 unified destinations: `Communicate` (`/patient`), `Saved Phrases` (`/phrases`), `My Voice` (`/voice`), `Profile` (`/profile`), `Clinic Desk` (`/desk`), `Test Lab` (`/lab`).
    - Configured compact 6-column mobile grid with ergonomic thumb tap targets and concise mobile labels (`Call`, `Phrases`, `Voice`, `Profile`, `Desk`, `Lab`).
  - **Backend SPA Routing (`api/main.py`):**
    - Added `@app.get("/phrases")` and `@app.get("/profile")` routes to FastAPI front-end static handler.
  - **Test Suite Headroom (`tests/browser_exchange.py`):**
    - Expanded comparison timeout to 60s to accommodate sequential CPU Whisper ASR transcribing across multiple Silero frame boundaries on constrained host environments.
- **Verified.**
  - `python -m unittest discover -s tests -v`: All 8 backend unit tests passed (role isolation, invite reuse, offer replacement, two-party confirmation, retry/replay, audio validation, cancellation, and personal voice storage).
  - `node --experimental-strip-types --test web/tests/*.test.mjs`: All 9 unit tests passed (endpoint timing, pause calibration, local settings, interpretation, ambiguous hours, and obsolete offers).
  - `npm --prefix web run build`: Built production Vite bundle cleanly with zero TypeScript errors.
  - `python tests/browser_exchange.py`: 100% passed in Chromium (pairing, appointment offer, private review, counteroffer, approval, reception confirmation, switch scanning, and simulated desk).
  - `python tests/browser_review.py`: 100% passed in Chromium (ambiguous hours, stale offers, conditional speech, missing time detail spoken repair).
  - `python tests/browser_calibration.py`: 100% passed in Chromium (3 phrases, 2.765s pause calculation, apply, reload, cancellation, reset).
  - `python tests/browser_capture.py`: 100% passed in Chromium (AudioWorklet, automatic endpointing, 10.94s 16kHz mono PCM upload, mic release, HTTP 200).
  - `python tests/browser_voice.py`: 100% passed in Chromium (voice enrollment, Chatterbox CPU neural synthesis, preview, byte-for-byte WAV delivery to desk, English export, profile revocation).
  - `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8080/phrases` & `/profile`: Both return HTTP 200 OK.
- **Where to resume.**
  - Pushed all commits and tags to remote origin (`https://github.com/jayvee2010/svara-bridge.git`). The upstream fork remains connected (`https://github.com/arjitujjawal-art/Svara-bridge-buildforbharat`).
  - Visit `http://localhost:8080/phrases` to explore the Saved Phrases Library and test Web Speech API audio playback.
  - Visit `http://localhost:8080/profile` to test personal vocabulary additions and pause cadence settings.
  - Test the full call workflow at `http://localhost:8080/patient` with the embedded `Browse saved phrases` modal and guided tour.

### Fork handoff — 30 November 2026 (Awwwards-Tier Polpharma Biologics UI & Full Hackathon Delivery)

- **Changed.**
  - **Polpharma Biologics Clinical Optical Design Overhaul (`style.css`):**
    - Transitioned to the signature Polpharma Biologics palette: Deep Forest Emerald (`#005453`), Vibrant Teal-Cyan (`#16ABA9`), Ice Mint (`#C6ECEB`), Mist (`#EDF4F4`), Porcelain White (`#FFFFFF`), and High-Contrast Coral (`#F25C54`).
    - Integrated typography with editorial display serif (`Instrument Serif`) and crisp geometric sans (`Plus Jakarta Sans`), with strict elimination of mid-word gradient breaks on headings.
    - Added optical glass apertures, laboratory hairline corner brackets (`[data-bracket]`), frosted glass pill buttons, and responsive gooey capsule navigation dock with detached Coral CTA pill.
  - **Live End-to-End Speech Pipeline & No False Success:**
    - Upgraded `infra/make_sample.py` with `edge-tts` (`hi-IN-SwaraNeural`) + `PyAV` fallback, generating valid 16 kHz mono Hindi PCM audio with realistic 1.5s internal pause (`assets/sample.wav`).
    - Added multi-tier Hindi ASR fallback in `api/speech.py`: Docker `whisper-server` -> FreeLLMAPI (`whisper-large-v3-turbo` via port 3001) -> local `faster-whisper` (`Systran/faster-whisper-small` with Devanagari context prompt).
    - Added multi-tier Hindi TTS fallback in `api/speech.py`: `espeak-ng` -> `edge-tts` (`hi-IN-SwaraNeural`) via `PyAV` with in-memory caching.
    - Fixed false-success browser speech playback in `web/src/audio.ts` (`speakBrowser` error rejection and Hindi voice matching check).
    - Connected FreeLLMAPI (`SVARA_FREELLMAPI_ORIGIN=http://127.0.0.1:3001`) via `api/assist.py` for AI Private Clarity Assist with deterministic fallback.
  - **Full Daily-Life Ecosystem Integration:**
    - Preserved and styled Situation Decks (`/decks`, `DecksView.tsx`) and Nightstand SOS (`/sos`, `SosView.tsx`) with high-contrast Polpharma styling, acoustic caregiver chime, and `PlaybackGate` protection.
    - Integrated Standalone Speech Assistant and Quick Conversational Dock directly into `/patient`.
    - Added interactive SVG Pipeline HUD (`PipelineFlow.tsx`) illustrating the active speech pipeline.
  - **Clean Multi-Viewport Layout & Accessibility:**
    - Zero horizontal overflow across `1440x900`, `1280x800`, `768x900` tablet, and `320x780` narrow mobile on all 8 routes (`/patient`, `/phrases`, `/decks`, `/voice`, `/sos`, `/profile`, `/desk`, `/lab`).
- **Verified.**
  - `npm --prefix web run build`: 100% clean TypeScript build (`tsc --noEmit && vite build`).
  - `node --experimental-strip-types --test web/tests/*.test.mjs`: 17/17 tests pass.
  - `python -m compileall -q api voice tests`: 0 syntax or compilation errors.
  - `python -m unittest discover -s tests -v`: 13/13 backend tests pass.
  - `python tests/smoke_boot.py`: 100% pass (SPA routes, health, WebSocket replay).
  - `python tests/browser_polpharma_audit.py`: 100% pass across all 8 routes and 4 viewports with zero console errors.
  - `python tests/browser_review.py`: 100% pass (two-client review, stale offers, conditional speech).
  - `python tests/browser_upgrades.py`: 100% pass (Lexicon, Undo, non-typing token picker, Spoken Gate, TelemetryBar).
  - `python tests/browser_capture.py`: 100% pass (AudioWorklet live 16 kHz capture, automatic endpointing, HTTP 200).
  - `python tests/browser_calibration.py`: 100% pass (synthetic pause calculation, apply, reload, cancellation, reset).
  - `python tests/browser_exchange.py`: 100% pass (live Hindi TTS playback, desk exchange, counteroffer, approval).
  - `python tests/browser_voice.py`: 100% pass (neural voice enrollment, preview, byte-for-byte WAV delivery, revocation).

## Latest handoff — product branch integration, 30 November 2026

- **Ancestry.** The common ancestor is the consented voice release at `132976a`. Upstream `0364d07` added three two-turn everyday conversations. Jayvee’s seven commits through `786bfba` contributed the redesigned suite, onboarding, phrase library, decks, bedside alarm, scoped vocabulary, spoken confirmation, speech queue, replay improvements, assistance providers and test coverage. Both histories are parents of the integration.
- **Entry points.** The shared navigation returns to the everyday chooser at `/`. `/voice?scene=family`, `shopping` and `travel` use the redesigned voice studio and its playback gate, with either the speaker’s enrolled voice or standard Hindi/English synthesis. `/patient` retains standalone speech, pairing and review. Use `/phrases`, `/decks`, `/profile`, `/sos` and `/lab` for the companion tools. See the README for optional assistance configuration and data handling.
- **Integration decisions.** Preserved the speaker’s approval and review paths from both branches. Included the language selection in local and optional fallback synthesis. Routed voice warmup through the bounded inference slot. Kept assist local by default, rejected late suggestions for edited drafts, and bundled the UI fonts for offline use.
- **Evidence.** The production frontend and Compose images built. Thirteen backend and seventeen frontend tests passed, along with the boot smoke test. Browser checks exercised enrollment and revocation, English export, personalized mall playback, identical Hindi audio at the paired desk, everyday exchanges, capture, calibration, private review, spoken confirmation, lexicon undo, reconnect and the clinic exchange. The route audit passed on nine routes at four viewport sizes down to 320 pixels. Live Compose reported Whisper base and eSpeak ready, Chatterbox installed and deterministic assistance active.
- **Remaining field checks.** The browser tests use synthetic speech. Physical Android, intelligibility for consenting speakers, live phone calls, and optional external AI providers need separate validation.
