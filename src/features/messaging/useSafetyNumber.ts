"use client";
import { useCallback, useEffect, useState } from "react";
import { fingerprintOfText, isUsableKey, safetyNumber, type DeviceIdentity } from "./crypto";
import { loadPeer, setPeerVerified } from "./keystore";

export type Safety = { state: "loading" } | { state: "no-key" } | { state: "ready"; number: string; peerFp: string; verified: boolean };

export function useSafetyNumber(identity: DeviceIdentity, peer: { id: string; public_key: string | null } | null) {
  const [safety, setSafety] = useState<Safety>({ state: "loading" });
  const key = peer?.public_key ?? null;
  const peerId = peer?.id ?? null;

  useEffect(() => {
    let alive = true;
    if (!peerId || !isUsableKey(key)) { setSafety({ state: "no-key" }); return; }
    setSafety({ state: "loading" });
    (async () => {
      const [number, peerFp, rec] = await Promise.all([
        safetyNumber({ userId: identity.userId, publicText: identity.publicText }, { userId: peerId, publicText: key! }),
        fingerprintOfText(key!),
        loadPeer(identity.userId, peerId).catch(() => null),
      ]);
      if (alive && peerFp) setSafety({ state: "ready", number, peerFp, verified: rec?.verified === peerFp });
    })().catch(() => { if (alive) setSafety({ state: "no-key" }); });
    return () => { alive = false; };
  }, [identity.userId, identity.publicText, peerId, key]);

  const setVerified = useCallback(async (on: boolean) => {
    if (safety.state !== "ready" || !peerId) return;
    await setPeerVerified(identity.userId, peerId, on ? safety.peerFp : null);
    setSafety({ ...safety, verified: on });
  }, [safety, identity.userId, peerId]);

  return { safety, setVerified };
}
