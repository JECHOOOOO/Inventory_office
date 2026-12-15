import { Check, Copy, Download, FileSpreadsheet, HardDriveDownload, Upload } from 'lucide-react';
import { useId, useMemo, useState, type ChangeEvent } from 'react';
import type { Drawer, FullBackupPayload, InventoryItem } from '../types/inventory';
import { formatCsv, formatLegendText } from '../utils/parser';
import { ModalDialog } from './ModalDialog';

interface ExportBackupDialogProps {
  open: boolean;
  onClose: () => void;
  drawers: Drawer[];
  items: InventoryItem[];
  selectedDrawerId?: string | null;
  onExportFullBackup: () => Promise<FullBackupPayload>;
  onImportFullBackup: (payload: FullBackupPayload, mode: 'replace' | 'merge') => Promise<void>;
  onToast: (message: string) => void;
}

type TabKey = 'text' | 'csv' | 'backup';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function ExportBackupDialog({
  open,
  onClose,
  drawers,
  items,
  selectedDrawerId,
  onExportFullBackup,
  onImportFullBackup,
  onToast,
}: ExportBackupDialogProps) {
  const scopeId = useId();
  const restoreInputId = useId();
  const [tab, setTab] = useState<TabKey>('text');
  const [drawerScope, setDrawerScope] = useState<string>(selectedDrawerId ?? 'all');
  const [copied, setCopied] = useState(false);
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const legendText = useMemo(
    () =>
      formatLegendText(drawers, items, {
        includeLegend: true,
        drawerId: drawerScope === 'all' ? undefined : drawerScope,
      }),
    [drawers, items, drawerScope],
  );

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(legendText);
      setCopied(true);
      onToast('Copied legend summary to clipboard');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Could not access clipboard — copy manually from the box');
    }
  };

  const handleDownloadCsv = () => {
    const csv = formatCsv(drawers, items);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`drawervault-inventory-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    onToast('Downloaded CSV spreadsheet');
  };

  const handleDownloadJsonBackup = async () => {
    setBusy(true);
    setError(null);
    try {
      const payload = await onExportFullBackup();
      const json = JSON.stringify(payload);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerDownload(`drawervault-backup-${stamp}.json`, json, 'application/json');
      onToast(`Downloaded full backup (${payload.photos.length} photos included)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FullBackupPayload;
      await onImportFullBackup(parsed, restoreMode);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restore backup file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Export & Offline Backup"
      subtitle="Copy your = / - / + / * report, download CSV, or transfer full data + photos between phone and PC."
      size="lg"
    >
      <div className="space-y-4">
        <div role="tablist" aria-label="Export options" className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
          {(
            [
              ['text', 'Legend Text'],
              ['csv', 'CSV Sheet'],
              ['backup', 'JSON Backup'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => {
                setTab(key);
                setError(null);
              }}
              className={`min-h-10 rounded-lg px-3 text-sm font-semibold transition ${
                tab === key
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
            {error}
          </div>
        )}

        {tab === 'text' && (
          <div className="space-y-3">
            <div>
              <label htmlFor={scopeId} className="block text-sm font-medium text-slate-700">
                Drawer Scope
              </label>
              <select
                id={scopeId}
                value={drawerScope}
                onChange={(e) => setDrawerScope(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                <option value="all">All Drawers ({drawers.length})</option>
                {drawers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              readOnly
              aria-label="Legend text preview"
              rows={11}
              value={legendText}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800"
            />

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const stamp = new Date().toISOString().slice(0, 10);
                  triggerDownload(`drawervault-report-${stamp}.txt`, legendText, 'text/plain;charset=utf-8');
                  onToast('Downloaded text report');
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download .txt</span>
              </button>
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                <span>{copied ? 'Copied!' : 'Copy Summary'}</span>
              </button>
            </div>
          </div>
        )}

        {tab === 'csv' && (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Export Inventory to CSV</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Downloads all {items.filter((i) => !i.archived).length} active items across {drawers.length} drawers with columns for Drawer, Area, Level, Status, Item Name, Quantity, Unit, Photo Count, Notes, Updated By, and Last Updated.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download CSV</span>
              </button>
            </div>
          </div>
        )}

        {tab === 'backup' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <h2 className="text-sm font-semibold text-slate-900">1. Export Full Offline Backup (.json)</h2>
              <p className="mt-1 text-xs text-slate-600">
                Includes every drawer, active &amp; archived item, settings, and all compressed photos stored in IndexedDB.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleDownloadJsonBackup}
                className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <HardDriveDownload className="h-4 w-4" aria-hidden="true" />
                <span>{busy ? 'Preparing Backup...' : 'Download Full Backup (.json)'}</span>
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-slate-900">2. Restore / Transfer Backup (.json)</h2>
              <p className="mt-1 text-xs text-slate-600">
                Import a backup file exported from your phone or PC.
              </p>

              <fieldset className="mt-3 flex flex-wrap gap-3">
                <legend className="visually-hidden">Restore mode</legend>
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                  <input
                    type="radio"
                    name="restoreMode"
                    value="replace"
                    checked={restoreMode === 'replace'}
                    onChange={() => setRestoreMode('replace')}
                    className="h-4 w-4 accent-slate-900"
                  />
                  <span>Replace all current data</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                  <input
                    type="radio"
                    name="restoreMode"
                    value="merge"
                    checked={restoreMode === 'merge'}
                    onChange={() => setRestoreMode('merge')}
                    className="h-4 w-4 accent-slate-900"
                  />
                  <span>Merge with current data</span>
                </label>
              </fieldset>

              <div className="mt-3">
                <input
                  id={restoreInputId}
                  type="file"
                  accept="application/json,.json"
                  disabled={busy}
                  onChange={handleRestoreFile}
                  className="visually-hidden"
                />
                <label
                  htmlFor={restoreInputId}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 ${
                    busy ? 'pointer-events-none opacity-50' : ''
                  }`}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>{busy ? 'Restoring...' : 'Choose Backup .json File'}</span>
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
