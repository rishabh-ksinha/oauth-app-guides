"use client";
import { useState } from "react";

/** Copies text, or the page's own address when there is no text. */
export function Copy({ label, text }: { label: string; text?: string }) {
  const [done, setDone] = useState<"" | "yes" | "no">("");
  return (
    <button
      type="button"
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
      <span aria-live="polite">{done === "yes" ? "Copied" : done === "no" ? "Your browser blocked copying" : label}</span>
    </button>
  );
}
