import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseUserMessageEvent } from "@/lib/userTopic";

describe("parseUserMessageEvent()", () => {
  const ok = { conversation_id: "c1", message_id: "m1", sender_id: "u1" };
  it("accepts the payload broadcast by private.broadcast_new_message", () => {
    assert.deepEqual(parseUserMessageEvent(ok), ok);
    assert.deepEqual(parseUserMessageEvent({ ...ok, extra: 1 }), ok);
  });
  it("rejects anything else", () => {
    for (const bad of [null, undefined, "x", 1, {}, { ...ok, message_id: 5 }, { ...ok, sender_id: "" }, { ...ok, conversation_id: "x".repeat(65) }]) {
      assert.equal(parseUserMessageEvent(bad), null);
    }
  });
});
