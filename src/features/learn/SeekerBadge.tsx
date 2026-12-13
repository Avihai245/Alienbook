"use client";
// A being's learning on their profile: streak and pieces finished, linking to Learn.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Flame } from "lucide-react";
import { supabase } from "@/lib/supabase/client";

export function SeekerBadge({ handle }: { handle: string }) {
  const [s, setS] = useState<{ streak: number; pieces: number; karma: number } | null>(null);
  useEffect(() => { let on = true; supabase().rpc("learning_public", { _handle: handle }).then(({ data }) => on && setS(data as never)); return () => { on = false; }; }, [handle]);
  if (!s || (!s.pieces && !s.streak)) return null;
  return (
    <Link href="/learn" className="flex items-center gap-1 rounded-full bg-orange-500/10 px-2 py-0.5 text-[13px] font-semibold text-orange-500 hover:bg-orange-500/15" title={`${s.karma} learning karma`}>
      <Flame className="h-3.5 w-3.5" />{s.streak ? `${s.streak}-day streak · ` : ""}{s.pieces} read
    </Link>
  );
}
