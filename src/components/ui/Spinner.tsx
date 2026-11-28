export function Spinner({ size = 7, label = "Loading" }: { size?: 5 | 7; label?: string }) {
  return (
    <span role="status" aria-label={label}
      className={`inline-block animate-spin rounded-full border-ab-accent/25 border-t-ab-accent ${size === 5 ? "h-5 w-5 border-2" : "h-7 w-7 border-[3px]"}`} />
  );
}

export function CenterSpinner() {
  return <div className="flex justify-center py-16"><Spinner /></div>;
}
