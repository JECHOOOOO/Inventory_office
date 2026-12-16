import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  HardDriveDownload,
  Loader2,
  Upload,
} from 'lucide-react';
import { useEffect, useId, useMemo, useState, type ChangeEvent } from 'react';
import type { Drawer, FullBackupPayload, InventoryItem } from '../types/inventory';
import { generateInventoryDocxBlob } from '../utils/docxBrowserExport';
import { formatCsv, formatLegendText } from '../utils/parser';
import { ModalDialog } from './ModalDialog';

interface ExportBackupDialogProps {
  open: boolean;
  onClose: () => void;
  drawers: Drawer[];
  items: InventoryItem[];
  selectedDrawerId?: string | null;
  defaultPreparedBy?: string;
  onExportFullBackup: () => Promise<FullBackupPayload>;
  onImportFullBackup: (payload: FullBackupPayload, mode: 'replace' | 'merge') => Promise<void>;
  onToast: (message: string) => void;
}

type TabKey = 'docx' | 'text' | 'csv' | 'backup';

function triggerDownload(filename: string, content: string | Blob, mimeType?: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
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
  defaultPreparedBy = 'Jericho',
  onExportFullBackup,
  onImportFullBackup,
  onToast,
}: ExportBackupDialogProps) {
  const scopeId = useId();
  const docxScopeId = useId();
  const preparedById = useId();
  const allPhotosId = useId();
  const restoreInputId = useId();

  const [tab, setTab] = useState<TabKey>('docx');
  const [drawerScope, setDrawerScope] = useState<string>(selectedDrawerId ?? 'all');
  const [docxScope, setDocxScope] = useState<string>('all');
  const [preparedBy, setPreparedBy] = useState<string>(defaultPreparedBy || 'Jericho');
  const [includeAllPhotos, setIncludeAllPhotos] = useState<boolean>(false);
  const [docxProgress, setDocxProgress] = useState<{ loaded: number; total: number } | null>(null);

  const [copied, setCopied] = useState(false);
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDocxProgress(null);
    setDrawerScope(selectedDrawerId ?? 'all');
    setPreparedBy(defaultPreparedBy || 'Jericho');
  }, [open, selectedDrawerId, defaultPreparedBy]);

  const areas = useMemo(() => {
    const set = new Set<string>();
    for (const d of drawers) {
      if (d.area) set.add(d.area);
    }
    return [...set].sort();
  }, [drawers]);

  const scopedDocxDrawers = useMemo(() => {
    if (docxScope === 'all') return drawers;
    if (docxScope.startsWith('area:')) {
      const area = docxScope.slice(5);
      return drawers.filter((d) => d.area === area);
    }
    return drawers.filter((d) => d.id === docxScope);
  }, [drawers, docxScope]);

  const scopedDocxActiveCount = useMemo(() => {
    const ids = new Set(scopedDocxDrawers.map((d) => d.id));
    return items.filter((i) => !i.archived && ids.has(i.drawerId)).length;
  }, [scopedDocxDrawers, items]);

  const legendText = useMemo(
    () =>
      formatLegendText(drawers, items, {
        includeLegend: true,
        drawerId: drawerScope === 'all' ? undefined : drawerScope,
      }),
    [drawers, items, drawerScope],
  );

  const handleDownloadDocx = async () => {
    if (scopedDocxDrawers.length === 0) return;
    setBusy(true);
    setError(null);
    setDocxProgress({ loaded: 0, total: 0 });
    try {
      const blob = await generateInventoryDocxBlob(
        scopedDocxDrawers,
        items,
        {
          preparedBy: preparedBy.trim() || 'Jericho',
          includeAllPhotos,
        },
        (loaded, total) => setDocxProgress({ loaded, total }),
      );
      const stamp = new Date().toISOString().slice(0, 10);
      const scopeSuffix =
        docxScope === 'all'
          ? 'All'
          : docxScope.startsWith('area:')
            ? docxScope.slice(5)
            : (scopedDocxDrawers[0]?.code ?? 'Drawer');
      triggerDownload(`Office_Inventory_Report_${scopeSuffix}_${stamp}.docx`, blob);
      onToast(`Downloaded Google Docs report (${scopedDocxActiveCount} items)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate .docx report.');
    } finally {
      setBusy(false);
      setDocxProgress(null);
    }
  };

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
      title="Export & Backup"
      subtitle="Download a formatted Google Docs (.docx) report with photos, copy legend text, export CSV, or backup JSON."
      size="lg"
    >
      <div className="space-y-4">
        <div role="tablist" aria-label="Export options" className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 sm:grid-cols-4">
          {(
            [
              ['docx', 'Google Docs'],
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
              className={`min-h-10 rounded-lg px-2.5 text-xs font-semibold transition sm:text-sm ${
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

        {tab === 'docx' && (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Visual Inventory Report for Google Docs (.docx)
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Landscape tables with Overall Summary, Action Needed checklist, colored status banners (=, +, -, *), and crisp fitted item photos. Upload to Google Drive → Open with Google Docs.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={docxScopeId} className="block text-sm font-medium text-slate-700">
                  Report Scope
                </label>
                <select
                  id={docxScopeId}
                  value={docxScope}
                  onChange={(e) => setDocxScope(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  <option value="all">All Drawers ({drawers.length})</option>
                  {areas.length > 0 && (
                    <optgroup label="By OF / Area">
                      {areas.map((area) => (
                        <option key={area} value={`area:${area}`}>
                          {area} ({drawers.filter((d) => d.area === area).length} drawers)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Single Drawer">
                    {drawers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div>
                <label htmlFor={preparedById} className="block text-sm font-medium text-slate-700">
                  Prepared by
                </label>
                <input
                  id={preparedById}
                  type="text"
                  value={preparedBy}
                  onChange={(e) => setPreparedBy(e.target.value)}
                  placeholder="Jericho"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <input
                id={allPhotosId}
                type="checkbox"
                checked={includeAllPhotos}
                onChange={(e) => setIncludeAllPhotos(e.target.checked)}
                className="h-4 w-4 rounded accent-slate-900"
              />
              <label htmlFor={allPhotosId} className="text-sm text-slate-700">
                Include all photos per item (unchecked = 1st primary photo only for compact tables)
              </label>
            </div>

            {docxProgress && (
              <div className="space-y-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
                <div className="flex items-center justify-between font-semibold">
                  <span>Converting &amp; embedding JPEG photos for Google Docs...</span>
                  <span className="tabular-nums">
                    {docxProgress.loaded} / {docxProgress.total}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-200">
                  <div
                    className="h-full rounded-full bg-sky-600 transition-all"
                    style={{
                      width:
                        docxProgress.total > 0
                          ? `${Math.round((docxProgress.loaded / docxProgress.total) * 100)}%`
                          : '15%',
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              <span className="text-xs font-medium text-slate-600">
                Ready to export: <strong>{scopedDocxDrawers.length}</strong>{' '}
                {scopedDocxDrawers.length === 1 ? 'drawer' : 'drawers'} ·{' '}
                <strong>{scopedDocxActiveCount}</strong> active items
              </span>
              <button
                type="button"
                disabled={busy || scopedDocxDrawers.length === 0}
                onClick={handleDownloadDocx}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{busy ? 'Generating Report...' : 'Download Google Docs (.docx)'}</span>
              </button>
            </div>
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
              <h2 className="text-sm font-semibold text-slate-900">1. Export Full Backup (.json)</h2>
              <p className="mt-1 text-xs text-slate-600">
                Includes every drawer, active &amp; archived item, settings, and all synced photos.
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
