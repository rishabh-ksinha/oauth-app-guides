"use client";
import { useState } from "react";

/** Copies text, or the page's own address when there is no text. */
export function Copy({ label, text, main }: { label: string; text?: string; main?: boolean }) {
  const [done, setDone] = useState<"" | "yes" | "no">("");
  return (
    <>
      <button
        type="button"
        className={main ? "main" : undefined}
        aria-label={label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text ?? location.href);
            setDone("yes");
          } catch {
            setDone("no");
          }
          setTimeout(() => setDone(""), 2500);
        }}
      >
        {/* every label takes up its space, so nothing beside the button moves when it changes */}
        <span className="swap">
          {[["", label], ["yes", "Copied"], ["no", "Not copied"]].map(([when, says]) => <span key={when} aria-hidden={done !== when}>{says}</span>)}
        </span>
      </button>
      <span className="hidden" aria-live="polite">{done === "yes" ? "Copied" : done === "no" ? "Not copied. The browser blocked it." : ""}</span>
    </>
  );
}
