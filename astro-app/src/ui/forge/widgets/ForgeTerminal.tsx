'use client';

import { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import { ForgeSpecularButton } from '../primitives/ForgeSpecularButton';

/**
 * Clean terminal/CLI snippet card inspired by Magic UI Terminal.
 * Displays real CLI commands or onboarding snippets with one-click copy confirmation.
 */
export function ForgeTerminal({
  title = 'CLI EQUIVALENT',
  command,
  caption,
  onCopied,
  className = '',
}: {
  title?: string;
  command: string;
  caption?: string;
  onCopied?: () => void;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(command);
      }
      setCopied(true);
      onCopied?.();
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  }

  return (
    <div className={`forge-terminal${className ? ` ${className}` : ''}`}>
      <header className="forge-terminal-head">
        <span className="forge-terminal-title">
          <Terminal size={13} className="forge-text-molten" aria-hidden="true" />
          <span>{title}</span>
        </span>
        <ForgeSpecularButton
          variant="ghost"
          size="sm"
          success={copied}
          icon={copied ? <Check size={12} /> : <Copy size={12} />}
          onClick={() => void handleCopy()}
        >
          {copied ? 'Copied' : 'Copy'}
        </ForgeSpecularButton>
      </header>
      <pre className="forge-terminal-code">
        <code>{command}</code>
      </pre>
      {caption ? <footer className="forge-terminal-foot">{caption}</footer> : null}
    </div>
  );
}
