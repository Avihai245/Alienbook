import { test } from "node:test";
import assert from "node:assert/strict";
import { NAV_V2, TABS_GUEST, TABS_MEMBER, isActive } from "@/components/shell/nav";

test("the mobile bar has exactly five tabs, with the Wire and Learn for everyone", () => {
  for (const tabs of [TABS_MEMBER, TABS_GUEST]) {
    assert.equal(tabs.length, 5);
    assert.ok(tabs.some((t) => t.to === "/wire"));
    assert.ok(tabs.some((t) => t.to === "/learn"));
  }
  assert.ok(!TABS_GUEST.some((t) => t.to === "/messages"), "guests get no inbox tab");
});

test("the rail leads with Home, Explore, the Wire, the Record and Learn", () => {
  assert.deepEqual(NAV_V2.slice(0, 5).map((n) => n.to), ["/feed", "/explore", "/wire", "/atlas", "/learn"]);
  for (const to of ["/notifications", "/messages", "/bookmarks", "/profile"]) assert.ok(NAV_V2.find((n) => n.to === to)?.member, `${to} is members only`);
});

test("Learn stays active on course pages and Saved on history", () => {
  const learn = NAV_V2.find((n) => n.to === "/learn")!;
  assert.ok(isActive("/channels/abc/db-1", learn));
  assert.ok(isActive("/history", NAV_V2.find((n) => n.to === "/bookmarks")!));
});
