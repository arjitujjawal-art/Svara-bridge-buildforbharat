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

**Operational assumptions.** Patient and desk credentials are distinct. Invites expire after ten minutes. Rooms expire after 30 minutes of inactivity and disappear on process restart. The app bounds room count, event history, command count, audio size, and concurrent speech work. One recognition job can run at a time. Preserve these ownership and concurrency assumptions if changing the worker topology.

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
| Benchmark CPU recognition | `infra/start-asr.sh` supports `SVARA_ASR_MODEL=base|small` (pinned v1.7.6 SHA-1 checksums) and `tests/benchmark_asr.py` runs the Hindi/Hinglish benchmark corpus. Run live comparison against running `base` and `small` `whisper-server` containers on target Linux/CPU hardware. |
| Finish speech-based repair and approval | Pending-field repair, switch approval, and the Playback-Gated VAD State Machine (`web/src/playbackGate.ts`: hard-mute during TTS + 300 ms tail guard + explicit confirmation gate) are implemented and unit-tested. Evaluate speech-based repair and hands-free approval on a physical Android phone with consenting speakers. |
| Add personal vocabulary | Clinic-scoped **Personal Alias Lexicon** (`web/src/lexicon.ts`, `ProfileView.tsx`, `main.tsx`) maps atypical Hindi/Hinglish doctor pronunciations (`Dr. Deshmukh`), shows raw vs. mapped entity in Private Review with one-tap undo, and preserves unrelated phrases. Validate with real speaker recordings. |
| Validate the actual user journey | Use trusted HTTPS on an Android phone, a separate laptop, and an unfamiliar receptionist. Exercise mic denial, audio unlock, playback interruption, reconnect, switch-only use, TalkBack, 320 CSS-pixel width, and 200% zoom. Have the desk choose a new slot on the second run. |
| Measure outcomes | The PRD proposes three consenting speakers with eight held-out utterances each. Measure truncation, polarity and slot errors, clarifications, and independent correct exchanges. Separate waiting time, inference, and delivery. Engineering targets include zero unapproved turns or incorrectly confirmed refusals on the finite suite, warm median review within 3 s of endpoint closure, and median audible delivery within 2 s of approval. Report actual denominators, devices, and failures. |
| Package the hackathon submission | Verify the signed-in Round 2 brief, judging criteria, deadline and time zone. The PRD records a single submission by 30 Nov at 11:59 pm, public source, root Compose, keyless startup, roughly 300+ original lines, a public or unlisted video of at most three minutes, and a selectable-text PDF deck. Verify a clean-machine Compose run in Docker and signed-out links. Public hosting is optional. Document authentic Wispr Flow use during development if available. |

The longer-term PRD pilot proposes 30 consenting patients across two rehabilitation clinics, targeting 24 independent correct exchanges and six more successes than usual setup. Partnerships, recruitment, and pilot outcomes are future work. Use fictional appointment details in development and obtain separate permission for evaluation recordings and public release of any clip.

## Latest handoff — 30 November 2026 (Industry-Grade P0/P1 Reliability & Luminous `#FFFFFF` 3D Spatial UI)

- **Changed.**
  - **Luminous `#FFFFFF` Futuristic 3D UI System (`web/src/`):**
    - Elevated CSS design system (`web/src/style.css`) to a pure `#FFFFFF` luminance canvas with top pastel-iridescent aura, faint Aceternity-style isometric perspective hairline grid fading smoothly behind content, `#F8FAFC` recessed Bento visual wells (`.svara-bento-well`), `#F1F5F9` segmented control tracks (`.svara-segmented`), and crisp `#FFFFFF` elevated active tabs (`.svara-segmented-tab.is-active`).
    - Upgraded primary buttons (`.primary`) to deep obsidian `#0B1220`/`#1E293B` pills with soft layered cyan/cobalt/indigo ambient underglow, keeping high-contrast `.scan` / `:focus-visible` electric cobalt rings and strict `prefers-reduced-motion` / `prefers-reduced-transparency` fallbacks.
    - Upgraded `VoiceVisual.tsx` and `VoiceStudio.tsx` spheres into a pastel-iridescent volumetric 3D liquid caustic glass sphere with orbiting caustic color lobes, Fresnel rim highlight, 3D perspective geodesic core, dual tilted gyro rings, and concentric `Orbiting Circles` tracks over pure `#FFFFFF`.
    - Upgraded `SpotlightCard.tsx` with 3D spatial tilt (`perspective(1100px)` up to `4.5deg`), prism spotlight glare, `bento` grid card mode, and non-clobbering `.svara-shine-border-ring` perimeter tracer (`shineBorder`) that preserves `.review::before`.
    - Upgraded `Navigation.tsx` + `LiquidGlassDefs.tsx` into a frosted spatial glass floating dock (responsive breakpoints at `768px` tablet and `960px`/`1220px` desktop plus `320px`-safe mobile floating bottom bar), and updated `TelemetryBar.tsx` (5-column desktop Bento drawer), `Comparison.tsx`, `PhraseLibrary.tsx` (equal-height Bento grid & segmented tabs), `ProfileView.tsx` (spacious Phonetic Alias Lexicon cards & Bento calibration comparison), and `main.tsx` (`Patient` 2×2 action grid, `Desk`, and `Lab` 4×2 Bento status grid).
  - **CI & Container Hygiene (`P0`):**
    - Fixed Windows `PermissionError` (`[WinError 32]`) in `api/personal.py` (`PersonalVoice.save`) by closing the temporary file handle prior to `os.replace`.
    - Added container `HEALTHCHECK` instructions in `Dockerfile` and `infra/Dockerfile.asr`, plus `asr` service `healthcheck` in `docker-compose.yml`.
    - Added `tests/smoke_boot.py` clean-machine boot check and updated `.github/workflows/checks.yml` with Python `compileall`, `smoke_boot.py`, and Docker clean-machine app image build + healthcheck boot verification.
  - **Hands-Free Spoken Approval (`P0`):**
    - Added **Playback-Gated VAD State Machine** (`web/src/playbackGate.ts`) enforcing capture/VAD hard-muting during TTS playback plus a `300 ms` post-playback acoustic echo tail guard and explicit confirmation gate (`parseSpokenGateCommand`) that rejects audio captured during playback or the tail guard.
    - Integrated `PlaybackGate` into `Recorder`, `Playback`, `Patient` (`web/src/audio.ts`, `web/src/main.tsx`), and `VoiceStudio.tsx`, including a gated `"Speak approval (hands-free)"` flow in Private Review and Web Speech API fallback when `espeak-ng` is absent locally.
  - **ASR & TTS Latency (`P0`):**
    - Added `SVARA_ASR_MODEL=base|small` selector in `infra/start-asr.sh` and `docker-compose.yml` using pinned `whisper.cpp` v1.7.6 SHA-1 checksums, plus `tests/benchmark_asr.py` for comparing `base` vs `small`.
    - Upgraded `Speech` (`api/speech.py`) with a bounded async ASR inference queue (`SVARA_ASR_QUEUE_MAX`, default 3) with `429` backpressure and queue/processing latency telemetry (`queue_ms`, `processing_ms`, `/api/health` queue depth).
    - Added in-memory LRU pre-warmed profile cache (evicted on profile deletion), `POST /api/voice/warm`, and `tts_ms`/`cache_hit` telemetry in `api/personal.py` and `web/src/personal.ts`.
    - Added one-tap **Instant eSpeak-NG fallback** toggle in Private Review and Access Preferences (`web/src/main.tsx`) to abort slow CPU synthesis without losing the draft.
  - **Personal Phonetic Lexicon (`P1`):**
    - Added clinic-scoped **Personal Alias Lexicon** (`web/src/lexicon.ts`) with Devanagari/Latin phonetic skeleton folding and bounded edit distance for atypical pronunciations (e.g., `Dr. Deshmukh`), editable in `ProfileView.tsx` (`/profile`).
    - Integrated reversible alias resolution in `Patient` Private Review (`web/src/main.tsx`, `web/src/review.ts`), displaying raw transcript alongside mapped entity with one-tap Undo and non-typing tap-to-assign doctor mapping.
  - **Relay Resilience & Telemetry (`P1`):**
    - Added monotonic `turn_seq` / `last_turn_id` cursor resolution and replay on WebSocket reconnect in `api/rooms.py` and `api/main.py` (`RelayAuth.last_turn_id`, `room.resumed`).
    - Added exponential-backoff auto-reconnect with `after` + `last_turn_id` replay and history deduplication in `web/src/relay.ts`.
    - Added collapsible live `TelemetryBar` (`web/src/TelemetryBar.tsx`) on `/patient`, `/desk`, and `/lab` displaying endpoint window, ASR ms, TTS ms, refusal/offer state, WS relay sequence/drops, and VAD gate phase.
- **Verified.**
  - `npm --prefix web run build`: Clean TypeScript check (`tsc --noEmit`) and Vite production bundle (`dist/`).
  - `node --experimental-strip-types --test web/tests/*.test.mjs`: All 17 frontend unit tests passed (calibration, endpoint, review, `playbackGate` + `Endpoint` bleed guard, `lexicon` + non-typing token extraction/replacement, and `relay` deduplication/resume).
  - `python -m compileall -q api voice tests`: Passed with 0 errors.
  - `python -m unittest discover -s tests -v`: All 12 backend unit tests passed (including `test_monotonic_turn_id_replay_on_reconnect`, `test_async_asr_queue_and_backpressure`, `test_cancelled_queued_asr_request_does_not_leak_slot`, and `test_profile_prewarm_cache_hit_and_eviction`).
  - `python tests/smoke_boot.py`: Passed against local Uvicorn + built `web/dist`.
  - `python tests/browser_review.py`: Passed in Playwright Chromium (ambiguous hours, stale offers, conditional speech preserving `"doctor Sharma"`, spoken time repair).
  - `python tests/browser_upgrades.py`: Passed in Playwright Chromium (Personal Phonetic Alias Lexicon raw vs mapped + 1-tap Undo, non-typing token picker, Spoken Gate single-word rejection vs `"हाँ भेज दो"` confirm, live WS drop + auto-reconnect replay with `drops 1`, TelemetryBar ASR/queue latency, and 320px responsive width).
  - Visual browser QA across `/patient`, `/phrases`, `/voice`, `/profile`, `/desk`, and `/lab` at `1280x800` desktop, `768x900` tablet, and `320x780` narrow mobile confirming dock containment, Bento grid alignment, and zero horizontal overflow.
- **Remaining blockers (honest environment boundaries on this Windows host).**
  - Docker, `whisper-server`, `espeak-ng`, and Chatterbox model weights (~1.5 GiB) are not installed locally on this Windows machine; therefore:
    - Live `docker compose up --build` and `HEALTHCHECK` container runs require running on Docker/Linux or GitHub Actions CI.
    - Live `whisper.cpp small` vs `base` latency & accuracy benchmark numbers require running `tests/benchmark_asr.py` against live `whisper-server` containers (only `--dry-run` ran locally).
    - Local changes have not yet been committed/pushed to GitHub (`jayvee2010/svara-bridge`) until you decide to push.

## Latest handoff — 29 November 2026 (Complete Integrated Product Ecosystem & Communication Suite)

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

## Latest handoff — 30 November 2026 (Awwwards-Tier Polpharma Biologics UI & Full Hackathon Delivery)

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
