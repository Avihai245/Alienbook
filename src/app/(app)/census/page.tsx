import type { Metadata } from "next";
import { CensusView } from "@/features/census/CensusView";

export const metadata: Metadata = {
  title: "The Truth Census: what do you believe about aliens?",
  description: "Ten questions on UFOs, government secrecy, contact and who you trust. Answer, then see what published polls and Alienbook members say.",
  alternates: { canonical: "/census" },
};

export default function Census() {
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <header className="border-b border-ab-line px-4 pb-5 pt-6">
        <h1 className="text-[30px] font-extrabold leading-[34px] tracking-[-0.03em] text-ab-text">The Truth Census</h1>
        <p className="mt-2 max-w-[560px] text-[15px] leading-[22px] text-ab-text2">Ten questions about aliens, secrecy and who we trust. Answer, then see how it compares with published polls.</p>
      </header>
      <CensusView />
    </main>
  );
}
