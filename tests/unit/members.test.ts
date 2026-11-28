import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DM_MEMBERS_CHANGED, dmMembersChanged, memberHandles, memberNames } from "@/features/messaging/members";

const m = (handle: string) => ({ handle, display_name: handle.toUpperCase() });

describe("conversation membership guard (security review C-1)", () => {
  it("a dm must have exactly one other member", () => {
    assert.equal(dmMembersChanged({ type: "dm", members: [m("bob")] as never }), false);
    assert.equal(dmMembersChanged({ type: "dm", members: [m("bob"), m("mallory")] as never }), true);
    assert.equal(dmMembersChanged({ type: "dm", members: [] }), true);
  });
  it("groups are not one-to-one chats", () => {
    assert.equal(dmMembersChanged({ type: "group", members: [m("a"), m("b"), m("c")] as never }), false);
  });
  it("names every member", () => {
    assert.equal(memberNames([m("bob"), m("mallory")]), "BOB, MALLORY");
    assert.equal(memberHandles([m("bob"), m("mallory")]), "@bob, @mallory");
  });
  it("has the agreed error copy", () => assert.equal(DM_MEMBERS_CHANGED, "This conversation's members changed — start a new message"));
});
