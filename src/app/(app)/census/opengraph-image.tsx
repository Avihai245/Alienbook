import { QUESTIONS } from "@/features/census/questions";
import { OG_SIZE, OG_TYPE, ogCard } from "@/features/share/og";

export const alt = "The Truth Census on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 86400;

export default async function Image() {
  return ogCard({
    eyebrow: "The Truth Census",
    title: "Do governments tell us the truth about UFOs?",
    summary: `${QUESTIONS.length} questions about aliens, secrecy and who we trust. Answer, then see what published polls found.`,
    footer: "Answers are private",
  });
}
