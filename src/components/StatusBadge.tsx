import { Check, MinusCircle, Pencil, Sparkles } from 'lucide-react';
import { STATUS_META } from '../constants/legend';
import type { ItemStatus } from '../types/inventory';

interface StatusBadgeProps {
  status: ItemStatus;
  showFullLabel?: boolean;
  size?: 'xs' | 'sm';
}

export function StatusIcon({ status, className = 'h-3.5 w-3.5' }: { status: ItemStatus; className?: string }) {
  switch (status) {
    case '=':
      return <Check className={className} aria-hidden="true" />;
    case '+':
      return <Pencil className={className} aria-hidden="true" />;
    case '-':
      return <MinusCircle className={className} aria-hidden="true" />;
    case '*':
      return <Sparkles className={className} aria-hidden="true" />;
  }
}

export function StatusBadge({ status, showFullLabel = false, size = 'sm' }: StatusBadgeProps) {
  const meta = STATUS_META[status];
  const sizeClass = size === 'xs' ? 'px-2 py-0.5 text-xs gap-1' : 'px-2.5 py-1 text-xs gap-1.5';

  return (
    <span
      title={meta.label}
      className={`inline-flex items-center rounded-full border font-semibold ${meta.badgeClass} ${sizeClass}`}
    >
      <StatusIcon status={status} className="h-3 w-3 shrink-0" />
      <span className="font-mono">{meta.symbol}</span>
      <span>{showFullLabel ? meta.label : meta.shortLabel}</span>
    </span>
  );
}
