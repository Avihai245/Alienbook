import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrivalCard } from "@/features/arrival/ArrivalCard";
import { ArrivalForm } from "@/features/arrival/ArrivalForm";
import { ArrivalPage } from "@/features/arrival/ArrivalPage";
import { arrivalFile, readArrival } from "@/features/arrival/arrival";

export const revalidate = 86400;
type P = { params: Promise<{ date: string }> };

// A shared file. It carries someone's birth date, so search engines are asked to stay out of it.
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const at = readArrival((await params).date);
  if (!at) return { robots: { index: false } };
  const a = arrivalFile(at), title = `Arrived under a ${a.moon.name}, ${a.lit}% lit`, description = "When did you arrive on Earth? Enter your birth date and open your own arrival file.";
  return { title, description, robots: { index: false, follow: true }, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
}
export default async function Page({ params }: P) {
  const at = readArrival((await params).date);
  if (!at) notFound();
  return (
    <ArrivalPage title="An arrival file">
      <ArrivalCard a={arrivalFile(at)} />
      <section aria-labelledby="yours" className="mt-20"><h2 id="yours" className="mb-5 text-[28px] leading-8 text-white">Now yours. When did you arrive?</h2><ArrivalForm /></section>
    </ArrivalPage>
  );
}
