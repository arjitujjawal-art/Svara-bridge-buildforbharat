import assert from "node:assert/strict";
import { test } from "node:test";
import { Endpoint } from "../src/endpoint.ts";
import { parseSpokenGateCommand, PlaybackGate, TAIL_GUARD_MS } from "../src/playbackGate.ts";

test("hard-mutes capture during playback and enforces 300 ms tail guard", () => {
  let clock = 1000;
  const gate = new PlaybackGate(() => clock);

  assert.equal(gate.getStatus().phase, "idle");
  assert.equal(gate.shouldAcceptVadFrame(), true);

  gate.beginPlayback();
  assert.equal(gate.getStatus().phase, "playing");
  assert.equal(gate.isCaptureMuted(), true);
  assert.equal(gate.shouldAcceptVadFrame(), false);
  assert.equal(gate.beginListening(), false);

  clock = 2500;
  gate.endPlayback();
  assert.equal(gate.getStatus().phase, "tail_guard");
  assert.equal(gate.isCaptureMuted(), true);
  assert.equal(gate.shouldAcceptVadFrame(), false);
  assert.equal(gate.tailRemainingMs(), TAIL_GUARD_MS);

  clock = 2500 + TAIL_GUARD_MS - 1;
  assert.equal(gate.isCaptureMuted(), true);
  assert.equal(gate.shouldAcceptVadFrame(), false);
  assert.equal(gate.beginListening(), false);

  clock = 2500 + TAIL_GUARD_MS;
  assert.equal(gate.isCaptureMuted(), false);
  assert.equal(gate.shouldAcceptVadFrame(), true);
  assert.equal(gate.getStatus().phase, "idle");
  assert.equal(gate.beginListening(), true);
  assert.equal(gate.getStatus().phase, "listening");

  gate.dispose();
});

test("rejects spoken gate commands captured during playback or tail guard", () => {
  const playbackEndedAt = 5000;

  // Captured before tail guard expires -> must not confirm or cancel
  assert.equal(
    parseSpokenGateCommand("हाँ भेज दो", {
      gateActive: true,
      captureStartedAt: playbackEndedAt + TAIL_GUARD_MS - 50,
      playbackEndedAt,
    }),
    "unclear",
  );

  // Captured when gate is inactive -> must not confirm
  assert.equal(
    parseSpokenGateCommand("confirm", {
      gateActive: false,
      captureStartedAt: playbackEndedAt + TAIL_GUARD_MS + 100,
      playbackEndedAt,
    }),
    "unclear",
  );

  // Captured cleanly after tail guard -> explicit confirmation & cancel phrases work
  assert.equal(
    parseSpokenGateCommand("हाँ भेज दो।", {
      gateActive: true,
      captureStartedAt: playbackEndedAt + TAIL_GUARD_MS,
      playbackEndedAt,
    }),
    "confirm",
  );
  assert.equal(
    parseSpokenGateCommand("रद्द करो", {
      gateActive: true,
      captureStartedAt: playbackEndedAt + TAIL_GUARD_MS + 10,
      playbackEndedAt,
    }),
    "cancel",
  );

  // Single-word or ambiguous speech must never accidentally approve or cancel
  for (const ambiguous of ["हाँ", "haan", "stop", "maybe do not send yet"]) {
    assert.equal(
      parseSpokenGateCommand(ambiguous, {
        gateActive: true,
        captureStartedAt: playbackEndedAt + TAIL_GUARD_MS + 10,
        playbackEndedAt,
      }),
      "unclear",
      ambiguous,
    );
  }
});

test("endpoint ignores high-probability speaker bleed during TTS playback and 300 ms tail guard", () => {
  let clock = 1000;
  const gate = new PlaybackGate(() => clock);
  const endpoint = new Endpoint(2500);

  // Feed 10 loud frames (0.99) while TTS playback is active -> gate drops all of them
  gate.beginPlayback();
  for (let i = 0; i < 10; i++) {
    clock += 32;
    if (gate.shouldAcceptVadFrame()) {
      endpoint.push(0.99);
    }
  }
  assert.equal(endpoint.finish(), null);

  // Playback ends; feed 9 loud frames across 0..288ms tail guard -> gate still drops all
  gate.endPlayback();
  for (let i = 0; i < 9; i++) {
    clock += 32; // reaches +288ms (< 300ms)
    assert.equal(gate.shouldAcceptVadFrame(), false);
    if (gate.shouldAcceptVadFrame()) {
      endpoint.push(0.99);
    }
  }
  assert.equal(endpoint.finish(), null);

  // Once 300ms tail guard clears, genuine patient speech triggers onset cleanly
  clock += 32; // +320ms (>= 300ms)
  assert.equal(gate.shouldAcceptVadFrame(), true);
  for (let i = 0; i < 4; i++) {
    if (gate.shouldAcceptVadFrame()) endpoint.push(0.99);
    clock += 32;
  }
  assert.notEqual(endpoint.finish(), null);
  gate.dispose();
});
