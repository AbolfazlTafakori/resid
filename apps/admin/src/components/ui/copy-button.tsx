'use client';

import { Check, Copy } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/format';

export function CopyButton({
  value,
  label = 'کپی در حافظه',
  toastMessage = 'در حافظه کپی شد',
  className,
  size = 'sm',
  variant = 'ghost',
  showText = false,
}: {
  value: string;
  label?: string;
  toastMessage?: string;
  className?: string;
  size?: ButtonProps['size'];
  variant?: ButtonProps['variant'];
  showText?: boolean;
}) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(toastMessage);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('کپی در حافظه ناموفق بود');
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      aria-label={label}
      title={label}
      onClick={handleCopy}
      className={cn('gap-1.5', className)}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {showText && <span>{copied ? 'کپی شد' : label}</span>}
    </Button>
  );
}
