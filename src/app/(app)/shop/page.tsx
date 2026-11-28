import type { Metadata } from "next";
import { ShopScreen } from "@/features/extras/shop/ShopScreen";
export const metadata: Metadata = { title: "Shop", description: "Spend Starseeds on ships, mechs, frames and effects for your space.", alternates: { canonical: "/shop" } };
export default function Shop() { return <ShopScreen />; }
