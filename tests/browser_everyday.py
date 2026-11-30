"""Run three face-to-face conversations against the real Compose speech service."""
import os

from playwright.sync_api import expect, sync_playwright


def speak(page):
    page.get_by_role("button", name="Generate private preview").click()
    approve = page.get_by_role("button", name="Approve this audio")
    expect(approve).to_be_disabled(timeout=20000)
    page.locator("audio").evaluate("(player) => player.playbackRate = 4")
    page.get_by_role("button", name="Play private preview").click()
    expect(approve).to_be_enabled()
    approve.click()
    page.get_by_role("button", name="Speak aloud", exact=True).click()
    expect(page.get_by_role("button", name="Finish conversation")).to_be_visible(timeout=10000)


def run():
    origin = os.getenv("SVARA_TEST_ORIGIN", "http://127.0.0.1:8080")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width": 360, "height": 780})
        page.goto(origin)
        for name, language, first, second in [
            ("At home", "en", "Could we have dinner together tonight?", "Let's cook together and eat at home."),
            ("At the mall", "hi", "क्या यह कमीज़ एक साइज़ बड़ी मिलेगी?", "शुक्रिया। आज मुझे यह नहीं चाहिए।"),
            ("On the move", "en", "Does this bus go to the railway station?", "Please tell me when we reach the station."),
        ]:
            page.get_by_role("link", name=name).click()
            page.get_by_label("Spoken language").select_option(language)
            page.get_by_role("button", name=first, exact=True).click()
            speak(page)
            if name == "At home":
                page.get_by_label("Reply on this device").fill("How about seven?")
                page.get_by_role("button", name="Add reply", exact=True).click()
                expect(page.get_by_text("How about seven?", exact=True)).to_be_visible()
            else:
                page.get_by_role("button", name="Use an example reply").click()
                expect(page.get_by_text("Example reply", exact=True)).to_be_visible()
            page.get_by_role("button", name=second, exact=True).click()
            speak(page)
            page.get_by_role("button", name="Finish conversation").click()
            expect(page.get_by_role("heading", name="Conversation finished")).to_be_visible()
            history = page.get_by_role("region", name="Conversation", exact=True)
            expect(history.get_by_role("listitem")).to_have_count(3)
            expect(history.get_by_text(second, exact=True)).to_be_visible()
            page.get_by_role("link", name="Choose another conversation").click()
        page.get_by_role("link", name="At the clinic").click()
        expect(page.get_by_role("button", name="Call my clinic")).to_be_visible()
        browser.close()
    print("Family, mall and travel exchanges passed, including Hindi playback and a live typed reply.")


if __name__ == "__main__":
    run()
