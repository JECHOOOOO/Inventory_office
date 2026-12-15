import { STATUS_META, STATUS_ORDER } from '../constants/legend';
import type { ItemStatus } from '../types/inventory';

interface StatusPickerProps {
  value: ItemStatus;
  onChange: (next: ItemStatus) => void;
  compact?: boolean;
}

export function StatusPicker({ value, onChange, compact = false }: StatusPickerProps) {
  return (
    <div
      role="group"
      aria-label="Audit status"
      className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1"
    >
      {STATUS_ORDER.map((status) => {
        const meta = STATUS_META[status];
        const isActive = value === status;
        return (
          <button
            key={status}
            type="button"
            aria-pressed={isActive}
            title={meta.label}
            onClick={() => onChange(status)}
            className={`inline-flex items-center justify-center gap-1 rounded-lg border font-medium transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-600 ${
              compact ? 'min-h-9 min-w-9 px-2 text-xs' : 'min-h-10 px-2.5 text-xs'
            } ${
              isActive
                ? meta.activeButtonClass
                : 'border-transparent bg-transparent text-slate-600 hover:bg-white hover:text-slate-900'
            }`}
          >
            <span className="font-mono text-sm font-bold leading-none">{meta.symbol}</span>
            {!compact && <span>{meta.shortLabel}</span>}
          </button>
        );
      })}
    </div>
  );
}
