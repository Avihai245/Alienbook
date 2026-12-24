"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

/** A member's number, or null (a Guide, a test account, or before member numbers exist). */
export function useMemberNo(id: string | null | undefined, isGuide?: boolean): number | null {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    setN(null);
    if (!id || isGuide) return;
    let on = true;
    supabase().from("profiles").select("member_no").eq("id", id).maybeSingle().then(({ data, error }) => {
      if (on && !error) setN(((data as { member_no?: number | null } | null)?.member_no) ?? null);
    }, () => undefined);
    return () => { on = false; };
  }, [id, isGuide]);
  return n;
}
