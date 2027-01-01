// push — wakes the phones and browsers of the people something is for. The database calls it: trigger messages_push with
// the conversation and sender ids, trigger notifications_push and the daily reminder with user ids and a kind. The push
// itself is EMPTY: no text, no name, no id. Google, Apple and Mozilla only learn that something arrived; the service
// worker (public/sw.js) then asks us what kind it was and shows one fixed line.
// The VAPID key pair is made here on first use and kept in private.push_keys (service_role only).
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CONTACT = "https://alienbook.io";
type Keys = { public_key: string; private_jwk: JsonWebKey };

const rpc = async (fn: string, body: unknown = {}) => {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  return r.status === 204 ? null : r.json();
};
const b64u = (a: Uint8Array) => btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const EC = { name: "ECDSA", namedCurve: "P-256" };

let cached: { pub: string; key: CryptoKey } | null = null;
async function keys() {
  if (cached) return cached;
  let k = (await rpc("push_keys_get")) as Keys | null;
  if (!k?.public_key) {
    const pair = (await crypto.subtle.generateKey(EC, true, ["sign", "verify"])) as CryptoKeyPair;
    const pub = b64u(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
    k = (await rpc("push_keys_init", { _public: pub, _private: await crypto.subtle.exportKey("jwk", pair.privateKey) })) as Keys;
  }
  cached = { pub: k.public_key, key: await crypto.subtle.importKey("jwk", k.private_jwk, EC, false, ["sign"]) };
  return cached;
}
const tokens = new Map<string, { t: string; exp: number }>();
async function vapid(origin: string) {
  const { pub, key } = await keys();
  const now = Math.floor(Date.now() / 1000), hit = tokens.get(origin);
  if (hit && hit.exp > now + 600) return `vapid t=${hit.t}, k=${pub}`;
  const enc = (o: unknown) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const exp = now + 12 * 3600, head = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({ aud: origin, exp, sub: CONTACT })}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head)));
  const t = `${head}.${b64u(sig)}`;
  tokens.set(origin, { t, exp });
  return `vapid t=${t}, k=${pub}`;
}

Deno.serve(async (req) => {
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const secret = req.headers.get("x-cron-secret") ?? "";
  if (!secret || secret.length > 200 || (await rpc("check_cron_secret", { _secret: secret }).catch(() => false)) !== true) return json({ error: "forbidden" }, 403);
  const b = await req.json().catch(() => ({}));
  await keys();
  if (b.init === true) return json({ ready: true });
  const uuid = /^[0-9a-f-]{36}$/;
  const people = Array.isArray(b.users) && (b.kind === "social" || b.kind === "daily");
  if (people ? !b.users.length || b.users.length > 500 || !b.users.every((u: unknown) => uuid.test(String(u))) : !uuid.test(String(b.conversation)) || !uuid.test(String(b.sender))) return json({ error: "bad request" }, 400);
  const targets = (people ? await rpc("push_targets_for", { _users: b.users, _kind: b.kind }) : await rpc("push_targets", { _conversation: b.conversation, _sender: b.sender })) as string[];
  const topic = people ? b.kind : "chat";
  // A reminder that arrives the next morning is noise; a message is not.
  const ttl = topic === "daily" ? "10800" : "86400";
  const gone: string[] = [];
  let sent = 0;
  for (let i = 0; i < targets.length; i += 25) {
    await Promise.all(targets.slice(i, i + 25).map(async (endpoint) => {
      try {
        const r = await fetch(endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(6000),
          headers: { Authorization: await vapid(new URL(endpoint).origin), TTL: ttl, Urgency: topic === "chat" ? "high" : "normal", Topic: topic, "Content-Length": "0" } });
        if (r.status === 404 || r.status === 410) gone.push(endpoint); else if (r.ok) sent++;
        await r.body?.cancel();
      } catch { /* that device misses one push; the message itself is in the inbox */ }
    }));
  }
  if (gone.length) await rpc("push_gone", { _endpoints: gone }).catch(() => undefined);
  return json({ sent, gone: gone.length });
});
