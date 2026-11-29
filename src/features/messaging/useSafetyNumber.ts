"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { fingerprintOfText, isUsableKey, safetyNumber, type DeviceIdentity } from "./crypto";
import { loadPeer, setPeerVerified } from "./keystore";

export type Safety = { state: "loading" } | { state: "no-key" } | { state: "ready"; number: string; peerFp: string; verified: boolean };
type Peer = { id: string; public_key: string | null };

/**
 * Safety number for every member of a conversation (members excludes me), keyed by member id.
 * Every member is shown on the safety screen so an extra member can never hide behind the first one.
 */
export function useSafetyNumbers(identity: DeviceIdentity, peers: Peer[]) {
  const [safety, setSafety] = useState<Record<string, Safety>>({});
  const peersRef = useRef(peers);
  peersRef.current = peers;
  const sig = peers.map((p) => `${p.id}=${p.public_key ?? ""}`).join(",");

  useEffect(() => {
    let alive = true;
    const list = peersRef.current;
    setSafety(Object.fromEntries(list.map((p) => [p.id, isUsableKey(p.public_key) ? { state: "loading" } : { state: "no-key" }])));
    for (const p of list) {
      const key = p.public_key;
      if (!isUsableKey(key)) continue;
      (async () => {
        const [number, peerFp, rec] = await Promise.all([
          safetyNumber({ userId: identity.userId, publicText: identity.publicText }, { userId: p.id, publicText: key! }),
          fingerprintOfText(key!),
          loadPeer(identity.userId, p.id).catch(() => null),
        ]);
        if (alive && peerFp) setSafety((s) => ({ ...s, [p.id]: { state: "ready", number, peerFp, verified: rec?.verified === peerFp } }));
      })().catch(() => { if (alive) setSafety((s) => ({ ...s, [p.id]: { state: "no-key" } })); });
    }
    return () => { alive = false; };
  }, [identity.userId, identity.publicText, sig]);

  const setVerified = useCallback(async (peerId: string, on: boolean) => {
    const cur = safety[peerId];
    if (cur?.state !== "ready") return;
    await setPeerVerified(identity.userId, peerId, on ? cur.peerFp : null);
    setSafety((s) => ({ ...s, [peerId]: { ...cur, verified: on } }));
  }, [safety, identity.userId]);

  return { safety, setVerified };
}
