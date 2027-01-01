// Flying for the fun of it: rolls, loops and turns on the spot, the way fighter pilots do them.
import * as THREE from "three";
import { clamp, smooth } from "./util";

export type Stunt = "left" | "right" | "loop" | "turn";
/** How long each one takes in seconds, what it is called, and what it pays the first time. */
export const STUNTS: Record<Stunt, { name: string; len: number; pay: number }> = { left: { name: "Barrel roll", len: 0.85, pay: 15 }, right: { name: "Barrel roll", len: 0.85, pay: 15 }, loop: { name: "Loop", len: 2.1, pay: 30 }, turn: { name: "Flip turn", len: 1.5, pay: 25 } };
/** What a stunt pays. A new one within a few seconds pays more, the same one again pays nothing. */
export function stuntPay(kind: Stunt, last: Stunt | null, row: number, low: boolean) { const same = last !== null && STUNTS[kind].name === STUNTS[last].name; return same ? 0 : STUNTS[kind].pay * clamp(row, 1, 5) * (low ? 2 : 1); }

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), a = new THREE.Quaternion();
/** One stunt from start to end. Rolls leave the steering to you, the other two fly themselves. */
export class Flight {
  t = 0; readonly len: number; /** Where the nose points, and how the wings lie. */ q = new THREE.Quaternion(); vel = new THREE.Vector3(); private base: THREE.Quaternion; readonly kind: Stunt; readonly yaw: number; readonly pitch: number; private bank: number; private speed: number;
  constructor(kind: Stunt, yaw: number, pitch: number, bank: number, speed: number) { this.kind = kind; this.yaw = yaw; this.pitch = pitch; this.bank = bank; this.speed = speed; this.len = STUNTS[kind].len; this.base = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, yaw, 0, "YXZ")); this.q.copy(this.base); this.step(0); }
  /** You only roll, and can steer all the way through. */
  get free() { return this.kind === "left" || this.kind === "right"; }
  get k() { return clamp(this.t / this.len, 0, 1); }
  get done() { return this.t >= this.len; }
  /** For a roll: how far round the wings are. */
  get angle() { return (this.kind === "right" ? 1 : -1) * smooth(0, 1, this.k) * Math.PI * 2; }
  step(dt: number) {
    this.t += dt; if (this.free) return; const k = this.k, up = this.kind === "loop" ? k * Math.PI * 2 : clamp(k / 0.72, 0, 1) * Math.PI;
    this.q.copy(this.base).multiply(a.setFromAxisAngle(X, -up)); this.vel.copy(Z).applyQuaternion(this.q).multiplyScalar(this.speed);
    this.q.multiply(a.setFromAxisAngle(Z, this.bank * (1 - smooth(0, 0.25, k)) + (this.kind === "turn" ? smooth(0.55, 1, k) * Math.PI : 0)));
  }
  /** Which way is right and which way is up for the one who flies. */
  static sides(q: THREE.Quaternion, right: THREE.Vector3, up: THREE.Vector3) { right.copy(X).applyQuaternion(q).negate(); up.copy(Y).applyQuaternion(q); }
}
