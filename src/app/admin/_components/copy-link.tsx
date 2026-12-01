"use client";

import { useState } from "react";

export function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <input className="input" readOnly value={link} aria-label="Link do convite" onFocus={(e) => e.currentTarget.select()} style={{ flex: "1 1 260px", minWidth: 0 }} />
      <button
        type="button" className="btn btn-s btn-sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? "Copiado!" : "Copiar link"}
      </button>
    </div>
  );
}
