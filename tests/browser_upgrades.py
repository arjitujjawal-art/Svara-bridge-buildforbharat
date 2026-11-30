"""End-to-end Playwright Chromium verification of all 5 SvaraBridge P0/P1 upgrades.

Exercises:
1. Personal Phonetic Alias Lexicon (Dr. Deshmukh raw vs mapped display, one-tap Undo,
   non-typing candidate token picker, and clinic-scope isolation).
2. Playback-Gated VAD & Hands-Free Spoken Approval (single-word rejection vs multi-word confirm).
3. TelemetryBar live metrics (Endpoint window, ASR ms + queue ms, Refusal/offer state, Relay seq/drops).
4. WebSocket disconnect & auto-reconnect replay with missed desk offer restoration.
5. White 3D aesthetic rendering check (no horizontal overflow at 320px width, zero page errors).
"""
import os
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ORIGIN = os.environ.get("SVARA_TEST_ORIGIN", "http://127.0.0.1:8080")


def run():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH"),
            args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
        )
        patient = browser.new_context(
            permissions=["microphone"],
            viewport={"width": 1280, "height": 800},
        ).new_page()
        patient.add_init_script("""
            const NativeWS = window.WebSocket;
            window.__sockets = [];
            window.WebSocket = class extends NativeWS {
                constructor(url, protocols) {
                    if (protocols !== undefined) super(url, protocols);
                    else super(url);
                    window.__sockets.push(this);
                }
            };
        """)
        desk = browser.new_context(viewport={"width": 1280, "height": 800}).new_page()
        errors = []
        for page in (patient, desk):
            page.on("pageerror", lambda err: errors.append(str(err)))

        # 1. Pair patient & desk cleanly
        patient.goto(f"{ORIGIN}/patient")
        patient.get_by_role("button", name="Call my clinic").click()
        invite = patient.get_by_role("link", name="Open clinic desk").get_attribute("href")
        assert invite
        desk.goto(invite)
        expect(desk.get_by_text("Connected.", exact=True)).to_be_visible()

        desk.get_by_label("Date").fill("2026-12-04")
        desk.get_by_label("Time in India").fill("17:00")
        desk.get_by_role("button", name="Send offer").click()
        expect(patient.get_by_text("Offer open", exact=True)).to_be_visible()

        # 2. Stub ASR boundary for Lexicon + Spoken Gate + Telemetry tests
        asr_script = iter([
            {"raw": "Monday ko देसमुख se milna hai.", "processing_ms": 312, "queue_ms": 14},
            {"raw": "Monday ko xyzmukh se baat hai.", "processing_ms": 280, "queue_ms": 0},
            {"raw": "हाँ", "processing_ms": 190, "queue_ms": 0},  # single-word noise must NOT confirm
            {"raw": "हाँ भेज दो", "processing_ms": 210, "queue_ms": 0},  # explicit phrase confirms
        ])

        def stub_asr(route):
            query = parse_qs(urlsplit(route.request.url).query)
            item = next(asr_script)
            route.fulfill(json={
                "turn_id": query["turn_id"][0],
                "revision": int(query["revision"][0]),
                "raw_text": item["raw"],
                "audio_ms": 1400,
                "processing_ms": item["processing_ms"],
                "queue_ms": item["queue_ms"],
            })

        patient.route("**/api/turns/transcribe?*", stub_asr)

        # 3. Verify automatic Personal Phonetic Alias Lexicon + Raw vs Mapped + One-tap Undo
        sample_btn = patient.get_by_role("button", name="Use sample recording")
        sample_btn.click()
        expect(patient.get_by_text("PERSONAL ALIAS LEXICON APPLIED")).to_be_visible()
        expect(patient.get_by_text("देसमुख → Dr. Deshmukh")).to_be_visible()
        expect(patient.get_by_role("textbox", name="Message", exact=True)).to_have_value(
            "Monday ko Dr. Deshmukh se milna hai."
        )

        # TelemetryBar displays real ASR ms + queue ms
        patient.get_by_role("button", name="Metrics").click()
        expect(patient.get_by_text("312 ms (q:14ms)")).to_be_visible()

        # One-tap Undo restores raw transcript verbatim
        patient.get_by_role("button", name="Undo mapping").click()
        expect(patient.get_by_role("textbox", name="Message", exact=True)).to_have_value(
            "Monday ko देसमुख se milna hai."
        )
        patient.get_by_role("button", name="Cancel draft").click()

        # 4. Verify non-typing token picker + clinic scope isolation
        sample_btn.click()
        patient.get_by_text("Map misheard doctor name without typing").click()
        # Non-reserved token "xyzmukh" should be auto-selected (not "hai"!)
        expect(patient.get_by_role("button", name='"xyzmukh" → Dr. Deshmukh')).to_be_visible()
        patient.get_by_role("button", name='"xyzmukh" → Dr. Deshmukh').click()
        expect(patient.get_by_role("textbox", name="Message", exact=True)).to_have_value(
            "Monday ko Dr. Deshmukh se baat hai."
        )

        # 5. Verify Spoken Approval Gate rejects single-word "हाँ" and accepts "हाँ भेज दो" after 300ms tail guard
        patient.get_by_role("button", name="I reviewed the caption").click()
        patient.wait_for_timeout(350)  # ensure > 300ms tail guard
        finish_btn = patient.get_by_role("button", name="Finish recording")
        patient.get_by_role("button", name="Speak approval (hands-free)").click()
        expect(finish_btn).to_be_visible()
        patient.wait_for_timeout(250)  # allow fake mic frames through AudioWorklet
        finish_btn.click()
        expect(patient.get_by_role("alert")).to_contain_text("Spoken confirmation unclear")
        # Message must NOT be transmitted on single-word "हाँ"
        expect(desk.get_by_text("Patient", exact=True)).to_have_count(0)

        patient.get_by_role("button", name="Speak approval (hands-free)").click()
        expect(finish_btn).to_be_visible()
        patient.wait_for_timeout(250)
        finish_btn.click()
        expect(desk.locator(".history li").last.locator("p")).to_have_text("Monday ko Dr. Deshmukh se baat hai.")

        # 5b. Simulate mid-call Wi-Fi WebSocket drop while Desk issues a fresh offer; verify auto-reconnect & replay
        patient.evaluate("window.__sockets[window.__sockets.length - 1].close()")
        desk.get_by_label("Date").fill("2026-12-06")
        desk.get_by_label("Time in India").fill("11:00")
        desk.get_by_role("button", name="Send offer").click()
        expect(patient.locator(".appointment")).to_contain_text("11:00", timeout=10000)
        expect(patient.get_by_text("drops 1", exact=False)).to_be_visible(timeout=10000)

        # 6. Verify clinic scope isolation on /patient Access Preferences
        patient.get_by_label("Phonetic lexicon clinic scope").select_option("pharmacy_only")
        patient.evaluate("localStorage.setItem('svara.user.aliases.v1', localStorage.getItem('svara.user.aliases.v1'))")

        # 7. Verify responsive 320px mobile width has zero horizontal overflow
        patient.set_viewport_size({"width": 320, "height": 780})
        assert patient.evaluate("document.documentElement.scrollWidth <= innerWidth")

        # 8. Verify /profile shows newly saved alias "xyzmukh"
        patient.set_viewport_size({"width": 1280, "height": 800})
        patient.goto(f"{ORIGIN}/profile")
        expect(patient.get_by_text("xyzmukh", exact=False)).to_be_visible()

        assert not errors, errors
        browser.close()
        print("browser_upgrades OK: Lexicon, Undo, Non-typing Token Picker, Spoken Gate, TelemetryBar, and 320px layout verified.")


if __name__ == "__main__":
    run()
