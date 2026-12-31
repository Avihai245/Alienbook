"use client";
import { toast } from "@/components/ui/toast";

export function CopyCode({ code }: { code: string }) {
  const copy = async () => { try { await navigator.clipboard.writeText(code); toast("Code copied"); } catch { toast.error("Couldn't copy. Select the code and copy it."); } };
  return (
    <div className="mt-4">
      <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-2xl bg-ab-surf p-4 text-[13px] leading-5 text-ab-text2"><code>{code}</code></pre>
      <button onClick={copy} className="mt-3 h-11 rounded-full bg-ab-text px-5 text-[15px] font-bold text-ab-bg hover:bg-ab-text/85">Copy code</button>
    </div>
  );
}
