'use client';

import { Check, Copy } from 'lucide-react';
import * as React from 'react';

export function CopyShaButton({ sha256 }: { sha256: string }) {
  const [copiedSha, setCopiedSha] = React.useState(false);

  async function copySha() {
    try {
      await navigator.clipboard.writeText(sha256);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 2000);
    } catch {
      setCopiedSha(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copySha()}
      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-primary hover:bg-primary/10"
    >
      {copiedSha ? (
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{copiedSha ? 'کپی شد' : 'کپی'}</span>
    </button>
  );
}
