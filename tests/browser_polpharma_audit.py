"""Comprehensive Polpharma UI, responsiveness, accessibility & FreeLLMAPI audit in Chromium."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

ORIGIN = os.environ.get("SVARA_TEST_ORIGIN", "http://127.0.0.1:8080")
SHOT_DIR = Path(__file__).resolve().parent / ".audit_shots"
ROUTES = ("/", "/patient", "/phrases", "/decks", "/voice", "/sos", "/profile", "/desk", "/lab")
VIEWPORTS = (
    ("desktop1440", 1440, 900),
    ("desktop1280", 1280, 800),
    ("tablet768", 768, 900),
    ("mobile320", 320, 780),
)


def run() -> None:
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH"),
            args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
        )

        # 1. Multi-viewport, multi-route layout, overflow & zero-error check
        for vp_name, width, height in VIEWPORTS:
            ctx = browser.new_context(viewport={"width": width, "height": height}, permissions=["microphone"])
            page = ctx.new_page()
            page_errors = []
            console_errors = []
            bad_responses = []
            page.on("pageerror", lambda err: page_errors.append(str(err)))
            page.on("console", lambda msg: console_errors.append(msg.text)
                    if msg.type == "error" and "ERR_CONNECTION_CLOSED" not in msg.text and "ERR_ABORTED" not in msg.text
                    else None)
            page.on("response", lambda res: bad_responses.append((res.status, res.url)) if res.status >= 500 else None)

            for route in ROUTES:
                page.goto(f"{ORIGIN}{route}", wait_until="networkidle")
                overflow = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
                assert not overflow, f"Horizontal overflow on {route} at {vp_name} ({width}x{height})"
                if vp_name in ("desktop1440", "tablet768", "mobile320"):
                    slug = route.strip("/") or "root"
                    page.screenshot(path=str(SHOT_DIR / f"{vp_name}_{slug}.png"), full_page=False)

            assert not page_errors, (vp_name, page_errors)
            assert not console_errors, (vp_name, console_errors)
            assert not bad_responses, (vp_name, bad_responses)
            ctx.close()

        # 2. Interactive checks for repaired bugs + FreeLLMAPI + Standalone + Decks + SOS
        ctx = browser.new_context(viewport={"width": 1280, "height": 800}, permissions=["microphone"])
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))

        # 2a. VoiceVisual keyboard activation (Enter/Space) & Standalone Speech Assistant + AI Clarity Assist
        page.goto(f"{ORIGIN}/patient", wait_until="networkidle")
        sphere = page.locator("button.svara-visual-stage")
        expect(sphere).to_be_visible()
        sphere.focus()
        page.keyboard.press("Enter")
        expect(page.get_by_text("Listening. Take your time.")).to_be_visible()
        page.get_by_role("button", name="Finish recording").click()
        # Wait for local recognition / processing to finish or sample recording
        page.wait_for_timeout(1500)
        if page.get_by_role("button", name="Stop").is_visible():
            page.get_by_role("button", name="Stop").click()

        # Quick Conversational Dock plays real TTS via /api/speech without error
        page.get_by_role("button", name="हाँ Yes").click()
        expect(page.get_by_role("alert")).to_have_count(0)

        # Standalone Write a message + AI clarity assist (Private) + Speak aloud (In-room)
        page.get_by_role("button", name="Write a message").click()
        page.get_by_role("textbox", name="Message", exact=True).fill("सोमवार सोमवार चार बजे मिल मिल सकता है")
        page.get_by_role("button", name="AI clarity assist (Private)").click()
        expect(page.get_by_text("PRIVATE CLARITY SUGGESTION")).to_be_visible(timeout=20000)
        page.get_by_role("button", name="Apply suggestion").click()
        expect(page.get_by_role("button", name="Speak aloud (In-room)")).to_be_enabled()
        page.get_by_role("button", name="Speak aloud (In-room)").click()
        page.wait_for_timeout(600)
        page.get_by_role("button", name="Cancel draft").click()

        # Guided Tour Language Label check (not raw "Hi")
        page.get_by_role("button", name="✧ Guided Tour").click()
        for _ in range(4):
            page.locator("[role='dialog'] button.primary").click()
        expect(page.get_by_text("Hindi (हिंदी)")).to_be_visible()
        page.get_by_role("button", name="Enter SvaraBridge").click()

        # Capture Private Review + Sample Call screenshot
        page.get_by_role("button", name="Try a sample call").click()
        expect(page.get_by_text("Offer open")).to_be_visible()
        page.get_by_role("button", name="Use sample recording").click()
        expect(page.get_by_role("heading", name="Private review")).to_be_visible(timeout=30000)
        page.screenshot(path=str(SHOT_DIR / "desktop1280_private_review.png"), full_page=False)

        # 2b. ProfileView dynamic calibrated wait option & non-destructive reset (keeps voice key)
        page.evaluate("localStorage.setItem('svara.personalVoice.v1', 'dummy-keep-key')")
        page.evaluate("localStorage.setItem('svara.patient.timing', JSON.stringify({version: 1, waitMs: 2700}))")
        page.goto(f"{ORIGIN}/profile", wait_until="networkidle")
        expect(page.locator("select").first).to_have_value("2700")
        page.on("dialog", lambda d: d.accept())
        page.get_by_role("button", name="Reset local data & preferences").click()
        assert page.evaluate("localStorage.getItem('svara.personalVoice.v1')") == "dummy-keep-key"
        page.evaluate("localStorage.removeItem('svara.personalVoice.v1')")

        # 2c. Saved Phrases & Daily Decks & Nightstand SOS
        page.goto(f"{ORIGIN}/phrases", wait_until="networkidle")
        page.get_by_role("button", name="Speak aloud").first.click()
        page.wait_for_timeout(400)
        expect(page.get_by_role("alert")).to_have_count(0)

        page.goto(f"{ORIGIN}/decks", wait_until="networkidle")
        page.get_by_role("button", name="Chest · सीना").click()
        expect(page.get_by_text("सीने", exact=False).first).to_be_visible()

        page.goto(f"{ORIGIN}/sos", wait_until="networkidle")
        page.get_by_role("button", name="RING CAREGIVER CHIME").click()
        expect(page.get_by_role("button", name="STOP CAREGIVER CHIME")).to_be_visible()
        page.get_by_role("button", name="STOP CAREGIVER CHIME").click()

        assert not errors, errors
        ctx.close()
        browser.close()
        print(f"browser_polpharma_audit OK across all {len(ROUTES)} routes & 4 viewports!")


if __name__ == "__main__":
    run()
