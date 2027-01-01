// Every car you can drive: who makes it, and how it goes. The makers are companies of the world next door.
export type CarLook = "sedan" | "coupe" | "pickup" | "agent" | "rover" | "taxi" | "suv" | "limo" | "bus" | "one" | "hyper" | "mini" | "pursuit" | "tank";
export type CarSpec = { make: string; model: string; /** Top speed in metres a second. */ top: number; /** How hard it pulls. */ pull: number; /** How well it holds the road: lower slides more. */ grip: number; electric?: boolean };
export const GARAGE: Record<CarLook, CarSpec> = {
  tank: { make: "GALACTIC FEDERATION", model: "Bastion", top: 21, pull: 9, grip: 1.4 },
  one: { make: "ALIENBOOK", model: "ONE", top: 56, pull: 27, grip: 1.1, electric: true }, hyper: { make: "KESTREL", model: "Talon", top: 66, pull: 25, grip: 1.15 }, coupe: { make: "KESTREL", model: "Merlin", top: 54, pull: 19.5, grip: 1 },
  sedan: { make: "NOVA MOTORS", model: "Meridian", top: 43, pull: 16.5, grip: 0.95 }, suv: { make: "SOLARO", model: "Eight", top: 42, pull: 15.5, grip: 0.85 }, pickup: { make: "IRON MESA", model: "Rancher", top: 40, pull: 15.5, grip: 0.8 }, mini: { make: "QUARK", model: "Q1", top: 37, pull: 17, grip: 1.05, electric: true },
  taxi: { make: "NOVA MOTORS", model: "Taxi", top: 43, pull: 16.5, grip: 0.95 }, limo: { make: "NOVA MOTORS", model: "Long Night", top: 42, pull: 14, grip: 0.8 }, agent: { make: "GALACTIC FEDERATION", model: "Patrol", top: 50, pull: 19, grip: 0.95 }, pursuit: { make: "GALACTIC FEDERATION", model: "Interceptor", top: 74, pull: 30, grip: 1.2, electric: true }, bus: { make: "STARHAUL", model: "Double decker", top: 31, pull: 9, grip: 0.7 }, rover: { make: "ALIENBOOK SPACE", model: "Rover", top: 34, pull: 15, grip: 0.8, electric: true },
};
