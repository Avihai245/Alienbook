import type { Metadata } from "next";
import { ArrivalForm } from "@/features/arrival/ArrivalForm";
import { ArrivalPage } from "@/features/arrival/ArrivalPage";

export const metadata: Metadata = {
  title: "When did you arrive on Earth?",
  description: "Enter your birth date and see the Moon on the day you were born, the star whose light is as old as you are, and what was happening on the UFO record.",
  alternates: { canonical: "/arrival" },
};
export default function Page() {
  return <ArrivalPage title="When did you arrive on Earth?" lead="Enter your birth date. You get the Moon on that day, the star whose light is as old as you are, and what was happening on the Record."><ArrivalForm /></ArrivalPage>;
}
