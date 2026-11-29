import { redirect } from "next/navigation";
// The old single-screen Ads Manager moved into the Business area.
export default function Ads() { redirect("/business"); }
