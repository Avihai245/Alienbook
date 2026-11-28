"use client";
// This device's encryption identity and its setup flow.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { cryptoSupported, generateDeviceKey, parsePublicKey, type DeviceIdentity } from "./crypto";
import { loadDeviceKey, saveDeviceKey } from "./keystore";
import { fetchPublishedKey, publishKey } from "./api";

export type KeyState =
  | { status: "loading" }
  | { status: "unsupported"; message: string }
  | { status: "ready"; identity: DeviceIdentity; firstSetup: boolean }
  | { status: "needs-setup"; reason: "other-device" | "missing-local" }
  | { status: "error"; message: string };

type Ctx = { state: KeyState; identity: DeviceIdentity | null; setupThisDevice: () => Promise<void>; retry: () => void };
const KeyCtx = createContext<Ctx | null>(null);

async function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  return locks ? (locks.request(name, fn) as Promise<T>) : fn();
}

async function createAndPublish(uid: string): Promise<DeviceIdentity> {
  const id = await generateDeviceKey(uid);
  await saveDeviceKey(id);
  await publishKey(uid, id.publicText);
  return id;
}

export function DeviceKeyProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [state, setState] = useState<KeyState>({ status: "loading" });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    (async () => {
      if (!cryptoSupported()) {
        return { status: "unsupported", message: "This browser can't run end-to-end encryption (WebCrypto and IndexedDB are required, over HTTPS)." } as KeyState;
      }
      return withLock(`ab-e2ee:${userId}`, async (): Promise<KeyState> => {
        let local: DeviceIdentity | null;
        try { local = await loadDeviceKey(userId); }
        catch { return { status: "unsupported", message: "This browser blocked secure storage (for example in a private window), so your encryption key can't be kept on this device." }; }
        const published = await fetchPublishedKey(userId);
        const parsed = parsePublicKey(published);
        if (parsed?.kind !== "ab1") {
          // Nothing usable is published yet (no key, or a key from the previous encryption version).
          if (local) { await publishKey(userId, local.publicText); return { status: "ready", identity: local, firstSetup: false }; }
          return { status: "ready", identity: await createAndPublish(userId), firstSetup: true };
        }
        if (local && local.publicText === published) return { status: "ready", identity: local, firstSetup: false };
        return { status: "needs-setup", reason: local ? "other-device" : "missing-local" };
      });
    })()
      .then((s) => { if (alive) setState(s); })
      .catch((e: unknown) => { if (alive) setState({ status: "error", message: (e as { message?: string })?.message || "Couldn't load your encryption key." }); });
    return () => { alive = false; };
  }, [userId, nonce]);

  // If encryption is set up on another device while this tab is open, stop sending with the old key.
  const readyKey = state.status === "ready" ? state.identity.publicText : null;
  useEffect(() => {
    if (!readyKey) return;
    const check = () => {
      fetchPublishedKey(userId).then((pub) => {
        if (pub && pub !== readyKey && parsePublicKey(pub)?.kind === "ab1") setState({ status: "needs-setup", reason: "other-device" });
      }).catch(() => undefined);
    };
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [userId, readyKey]);

  const setupThisDevice = useCallback(async () => {
    const id = await withLock(`ab-e2ee:${userId}`, () => createAndPublish(userId));
    setState({ status: "ready", identity: id, firstSetup: true });
  }, [userId]);
  const retry = useCallback(() => setNonce((n) => n + 1), []);

  const value = useMemo<Ctx>(() => ({ state, identity: state.status === "ready" ? state.identity : null, setupThisDevice, retry }), [state, setupThisDevice, retry]);
  return <KeyCtx.Provider value={value}>{children}</KeyCtx.Provider>;
}

export function useDeviceKey(): Ctx {
  const v = useContext(KeyCtx);
  if (!v) throw new Error("useDeviceKey must be used inside <DeviceKeyProvider>");
  return v;
}
