import { ClipboardPaste, FileUp } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import type { ParsedDrawerBlock } from '../types/inventory';
import { parseInventoryNotes } from '../utils/parser';
import { ModalDialog } from './ModalDialog';
import { StatusBadge } from './StatusBadge';

interface BulkImportDialogProps {
  open: boolean;
  onClose: () => void;
  onImport: (
    blocks: ParsedDrawerBlock[],
    options: { skipDuplicates: boolean },
  ) => Promise<{ addedItems: number; addedDrawers: number; skippedCount: number }>;
}

const SAMPLE_PLACEHOLDER = `OF3-L2A
= Packing Tape 4 rolls
+ Scissors - Heavy Duty
2 pcs
* Thermal Label Roll 5 rolls
- Broken Stapler 1 pcs`;

export function BulkImportDialog({ open, onClose, onImport }: BulkImportDialogProps) {
  const textareaId = useId();
  const skipDupId = useId();
  const [rawText, setRawText] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importing, setImporting] = useState(false);

  const parsedBlocks = useMemo(() => parseInventoryNotes(rawText), [rawText]);
  const totalParsedItems = useMemo(
    () => parsedBlocks.reduce((sum, block) => sum + block.items.length, 0),
    [parsedBlocks],
  );

  const handleConfirm = async () => {
    if (totalParsedItems === 0) return;
    setImporting(true);
    try {
      await onImport(parsedBlocks, { skipDuplicates });
      setRawText('');
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Bulk Paste Import"
      subtitle="Paste drawer notes using your = / - / + / * legend format to auto-create drawers and items."
      size="lg"
    >
      <div className="space-y-4">
        <div>
          <label htmlFor={textareaId} className="block text-sm font-medium text-slate-700">
            Paste Drawer Notes
          </label>
          <textarea
            id={textareaId}
            name="rawNotes"
            rows={7}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={SAMPLE_PLACEHOLDER}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
          />
          <p className="mt-1 text-xs text-slate-500">
            Automatically skips LEGEND headers, fixes doubled drawer codes, and merges wrapped qty lines (e.g. "2 pcs" on the next line).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <input
            id={skipDupId}
            type="checkbox"
            checked={skipDuplicates}
            onChange={(e) => setSkipDuplicates(e.target.checked)}
            className="h-4 w-4 rounded accent-slate-900"
          />
          <label htmlFor={skipDupId} className="text-sm text-slate-700">
            Skip items with the same name already in the same drawer
          </label>
        </div>

        {parsedBlocks.length > 0 && (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Live Preview
              </span>
              <span className="text-xs font-semibold text-slate-700">
                {parsedBlocks.length} drawer{parsedBlocks.length === 1 ? '' : 's'} · {totalParsedItems}{' '}
                item{totalParsedItems === 1 ? '' : 's'}
              </span>
            </div>

            <div className="max-h-56 space-y-3 overflow-y-auto pr-1">
              {parsedBlocks.map((block) => (
                <div key={block.code} className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">{block.code}</span>
                    <span className="text-xs text-slate-500">
                      {[block.area, block.level].filter(Boolean).join(' · ')} ({block.items.length})
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {block.items.map((item, idx) => (
                      <li key={`${block.code}-${idx}`} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <StatusBadge status={item.status} size="xs" />
                          <span className="truncate text-slate-800">{item.name}</span>
                        </div>
                        <span className="shrink-0 font-mono font-semibold text-slate-600">
                          {item.quantity} {item.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={async () => {
              try {
                const text = await navigator.clipboard.readText();
                if (text) setRawText(text);
              } catch {
                // Clipboard read not permitted; user can paste directly into textarea
              }
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
            <span>Paste Clipboard</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={totalParsedItems === 0 || importing}
              onClick={handleConfirm}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <FileUp className="h-4 w-4" aria-hidden="true" />
              <span>
                {importing
                  ? 'Importing...'
                  : `Import ${totalParsedItems} Item${totalParsedItems === 1 ? '' : 's'}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
