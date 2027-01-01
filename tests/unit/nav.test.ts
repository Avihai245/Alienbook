import { test } from "node:test";
import assert from "node:assert/strict";
import { NAV_V2, TABS_GUEST, TABS_MEMBER, isActive, isSection, isWide, tabHref } from "@/components/shell/nav";

test("the mobile bar is X's five tabs, for members and guests", () => {
  for (const tabs of [TABS_MEMBER, TABS_GUEST]) {
    assert.deepEqual(tabs.map((t) => t.to), ["/feed", "/explore", "/communities", "/notifications", "/messages"]);
  }
  const inbox = TABS_GUEST.find((t) => t.to === "/messages")!;
  assert.equal(tabHref(inbox, false), "/auth?next=%2Fmessages", "guests are taken to sign in");
  assert.equal(tabHref(inbox, true), "/messages");
  assert.equal(tabHref(TABS_GUEST[0], false), "/feed");
});

test("the rail leads with the social network: Home, Explore, the inbox, Ali, Communities", () => {
  assert.deepEqual(NAV_V2.slice(0, 6).map((n) => n.to), ["/feed", "/explore", "/notifications", "/messages", "/ali", "/communities"]);
  for (const to of ["/notifications", "/messages", "/bookmarks", "/profile"]) assert.ok(NAV_V2.find((n) => n.to === to)?.member, `${to} is members only`);
  const news = NAV_V2.find((n) => n.to === "/wire")!;
  assert.ok(news.label === "News" && !news.offRail && !news.member, "News is in the menu for everyone");
});

test("Learn stays active on course pages and Saved on history", () => {
  const learn = NAV_V2.find((n) => n.to === "/learn")!;
  assert.ok(isActive("/channels/abc/db-1", learn));
  assert.ok(isActive("/history", NAV_V2.find((n) => n.to === "/bookmarks")!));
});

test("Sound, Games and Astrology are in the rail and lead the mobile drawer", () => {
  for (const to of ["/sound", "/games", "/astrology"]) {
    const n = NAV_V2.find((x) => x.to === to);
    assert.ok(n && !n.offRail && !n.member, `${to} is open to everyone in the rail`);
    assert.equal(n.group, "practice");
  }
});

test("moving between menu sections never changes the layout", () => {
  // Chat (two panes of its own) and the staff console are the only menu entries that use the whole frame.
  const wide = NAV_V2.filter((n) => !n.offRail && isWide(n.to)).map((n) => n.to);
  assert.deepEqual(wide, ["/messages", "/admin"]);
  assert.equal(isWide("/messages/abc"), true);
  assert.equal(isWide("/creators"), false, "only whole path segments count");
  assert.equal(isSection("/learn"), true);
  assert.equal(isSection("/atlas/timeline"), false, "inner pages keep their back arrow");
});
