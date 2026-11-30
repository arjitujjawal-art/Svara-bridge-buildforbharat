import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyRoom, reduceRoom } from "../src/relay.ts";

test("reduceRoom deduplicates replayed events and preserves state on room.resumed", () => {
  const offer = {
    type: "desk.offer",
    seq: 1,
    sender: "desk",
    message_id: "m1",
    appointment: { offer_id: "o1", slot: { date: "2026-12-04", time: "17:00", timezone: "Asia/Kolkata" }, status: "open" },
  };
  const turn = {
    type: "patient.message",
    seq: 2,
    turn_seq: 1,
    turn_id: "t1",
    sender: "patient",
    message_id: "m2",
    decision: { turn_id: "t1", revision: 1, approved_text: "नहीं", intent: "decline", offer_id: "o1" },
    appointment: { offer_id: "o1", slot: { date: "2026-12-04", time: "17:00", timezone: "Asia/Kolkata" }, status: "declined" },
  };

  let state = reduceRoom(emptyRoom, offer);
  state = reduceRoom(state, turn);
  // Replayed duplicate must not duplicate history
  state = reduceRoom(state, turn);
  state = reduceRoom(state, { type: "room.resumed", seq: 2, turn_seq: 1, last_turn_id: "t1", replayed: 1 });

  assert.equal(state.history.length, 2);
  assert.equal(state.appointment?.status, "declined");
});
