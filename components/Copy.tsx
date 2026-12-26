"use client";
import { useState } from "react";

/** Copies text, or the page's own address when there is no text. */
export function Copy({ label, text, main }: { label: string; text?: string; main?: boolean }) {
  const [done, setDone] = useState<"" | "yes" | "no">("");
  return (
    <button
      type="button"
      className={main ? "main" : undefined}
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
      <span aria-live="polite">{done === "yes" ? "Copied" : done === "no" ? "Copying was blocked" : label}</span>
    </button>
  );
}
