import {
  ArrowLeft,
  CheckCircle2,
  Download,
  ImagePlus,
  Paperclip,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { usePhotoUrl } from '../hooks/usePhotoUrl';
import type { BugAttachment, BugFrequency, BugReport, BugReportStatus } from '../types/inventory';
import { blobToDataUrl } from '../utils/imageCompression';

interface ReportBugViewProps {
  reports: BugReport[];
  actorName: string;
  onBack: () => void;
  onSubmitReport: (input: {
    screen: string;
    whatWentWrong: string;
    whatShouldHappen: string;
    whatDidYouTap: string;
    frequency: BugFrequency;
    screenshotFiles: File[];
    attachments: BugAttachment[];
    deviceInfo: string;
  }) => Promise<BugReport>;
  onUpdateStatus: (reportId: string, status: BugReportStatus, jerichoNote?: string) => Promise<void>;
  onDeleteReport: (reportId: string) => Promise<void>;
}

const PRIMARY_SCREENS = ['Inventory', 'Drawer Items', 'Camera / Photos', 'Paste Import'] as const;
const OTHER_SCREENS = ['Export / Backup', 'Archived', 'Search & Filters', 'Settings', 'Offline / Sync', 'Other'] as const;

const FREQUENCY_OPTIONS: Array<{ value: BugFrequency; label: string }> = [
  { value: 'every_time', label: 'Every time' },
  { value: 'sometimes', label: 'Sometimes' },
  { value: 'only_once', label: 'Only once' },
];

const MAX_SCREENSHOTS = 4;
const MAX_ATTACHMENTS = 3;
const MAX_ATTACHMENT_BYTES = 200 * 1024; // ~200KB raw (~267KB base64) to fit Firestore rule bounds

function detectDeviceSummary(actorName: string): string {
  if (typeof window === 'undefined') return `desk · ${actorName}`;
  const width = window.innerWidth;
  const device = width < 640 ? 'phone' : width < 1024 ? 'tablet' : 'desk';
  return `${device} · ${width}px · ${actorName} · Build 2026.12`;
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function ReportScreenshotThumb({ photoId }: { photoId: string }) {
  const url = usePhotoUrl(photoId);
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="block h-20 w-20 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 hover:opacity-90"
    >
      <img src={url} alt="Bug screenshot" className="h-full w-full object-cover" />
    </a>
  );
}

export function ReportBugView({
  reports,
  actorName,
  onBack,
  onSubmitReport,
  onUpdateStatus,
  onDeleteReport,
}: ReportBugViewProps) {
  const formId = useId();
  const screenshotInputId = useId();
  const attachmentInputId = useId();

  const [subTab, setSubTab] = useState<'new' | 'list'>('new');
  const [screen, setScreen] = useState('');
  const [otherScreen, setOtherScreen] = useState('');
  const [whatWentWrong, setWhatWentWrong] = useState('');
  const [whatShouldHappen, setWhatShouldHappen] = useState('');
  const [whatDidYouTap, setWhatDidYouTap] = useState('');
  const [frequency, setFrequency] = useState<BugFrequency | ''>('');
  const [screenshots, setScreenshots] = useState<Array<{ file: File; previewUrl: string }>>([]);
  const [attachments, setAttachments] = useState<BugAttachment[]>([]);
  const [attachmentWarning, setAttachmentWarning] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const deviceSummary = useMemo(() => detectDeviceSummary(actorName), [actorName]);

  const needCheckCount = useMemo(
    () => reports.filter((r) => r.status === 'needs_check').length,
    [reports],
  );

  // Support Ctrl+V pasting screenshots directly into the form
  useEffect(() => {
    if (subTab !== 'new') return;
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          setScreenshots((prev) => {
            if (prev.length >= MAX_SCREENSHOTS) return prev;
            const previewUrl = URL.createObjectURL(file);
            return [...prev, { file, previewUrl }];
          });
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [subTab]);

  useEffect(() => {
    return () => {
      for (const s of screenshots) {
        URL.revokeObjectURL(s.previewUrl);
      }
    };
  }, [screenshots]);

  const selectedScreen = screen || otherScreen;

  const missingFields = useMemo(() => {
    const missing: string[] = [];
    if (!selectedScreen) missing.push('where');
    if (!whatDidYouTap.trim()) missing.push('what you tapped');
    if (!whatWentWrong.trim()) missing.push('what happened');
    if (!whatShouldHappen.trim()) missing.push('what should happen');
    if (!frequency) missing.push('how often');
    if (screenshots.length === 0) missing.push('a photo');
    return missing;
  }, [selectedScreen, whatDidYouTap, whatWentWrong, whatShouldHappen, frequency, screenshots.length]);

  const canSubmit = missingFields.length === 0 && !submitting;

  const handlePickScreenshots = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setScreenshots((prev) => {
      const remaining = MAX_SCREENSHOTS - prev.length;
      if (remaining <= 0) return prev;
      const added = files.slice(0, remaining).map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      return [...prev, ...added];
    });
  };

  const handleRemoveScreenshot = (idx: number) => {
    setScreenshots((prev) => {
      const removed = prev[idx];
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handlePickAttachments = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setAttachmentWarning(null);
    const next: BugAttachment[] = [];
    for (const file of files) {
      if (attachments.length + next.length >= MAX_ATTACHMENTS) break;
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setAttachmentWarning(
          `"${file.name}" is larger than 200 KB. Use Screenshots (#6) for photos or attach a smaller file.`,
        );
        continue;
      }
      const dataUrl = await blobToDataUrl(file);
      next.push({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
      });
    }
    if (next.length > 0) {
      setAttachments((prev) => [...prev, ...next]);
    }
  };

  const handleClear = () => {
    setScreen('');
    setOtherScreen('');
    setWhatWentWrong('');
    setWhatShouldHappen('');
    setWhatDidYouTap('');
    setFrequency('');
    for (const s of screenshots) {
      URL.revokeObjectURL(s.previewUrl);
    }
    setScreenshots([]);
    setAttachments([]);
    setAttachmentWarning(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !frequency) return;

    setSubmitting(true);
    try {
      await onSubmitReport({
        screen: selectedScreen,
        whatWentWrong,
        whatShouldHappen,
        whatDidYouTap,
        frequency,
        screenshotFiles: screenshots.map((s) => s.file),
        attachments,
        deviceInfo: deviceSummary,
      });
      handleClear();
      setSubTab('list');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Report a bug</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Something wrong with DrawerVault? Tell us here.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Inventory</span>
        </button>
      </div>

      {/* 3-Step Process Cards (matching reference with Jericho) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-100/70 px-3.5 py-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
            1
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900">You report it</div>
            <div className="text-[11px] text-slate-500">Tell us what went wrong</div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-100/70 px-3.5 py-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700">
            2
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900">We fix it</div>
            <div className="text-[11px] text-slate-500">Jericho checks it, then it gets fixed</div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-100/70 px-3.5 py-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700">
            3
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900">You check it</div>
            <div className="text-[11px] text-slate-500">You and Jericho both confirm it works</div>
          </div>
        </div>
      </div>

      {/* Underlined Sub-tabs */}
      <div role="tablist" aria-label="Bug report sections" className="flex items-center gap-5 border-b border-slate-200">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'new'}
          onClick={() => setSubTab('new')}
          className={`relative pb-2.5 text-sm font-semibold transition ${
            subTab === 'new'
              ? 'text-slate-900 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-teal-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Report a problem
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'list'}
          onClick={() => setSubTab('list')}
          className={`relative inline-flex items-center gap-2 pb-2.5 text-sm font-semibold transition ${
            subTab === 'list'
              ? 'text-slate-900 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-teal-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <span>My reports</span>
          {needCheckCount > 0 ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
              {needCheckCount} need you
            </span>
          ) : (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
              {reports.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: Report a problem */}
      {subTab === 'new' && (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
        >
          {/* 1. Which screen? */}
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-bold text-slate-900">1. Which screen?</legend>
            <div className="flex flex-wrap gap-2">
              {PRIMARY_SCREENS.map((label) => {
                const active = screen === label;
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setScreen(active ? '' : label);
                      setOtherScreen('');
                    }}
                    className={`min-h-10 rounded-xl border px-3.5 text-xs font-semibold transition ${
                      active
                        ? 'border-teal-600 bg-teal-600 text-white shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div>
              <label htmlFor={`${formId}-other-screen`} className="visually-hidden">
                Other screen
              </label>
              <select
                id={`${formId}-other-screen`}
                value={otherScreen}
                onChange={(e) => {
                  setOtherScreen(e.target.value);
                  if (e.target.value) setScreen('');
                }}
                className="min-h-11 w-full max-w-xs rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-700 focus:border-teal-600 focus:outline-none"
              >
                <option value="">Other screen...</option>
                {OTHER_SCREENS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>

          {/* 2. What went wrong? & 3. What should happen instead? */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${formId}-wrong`} className="block text-sm font-bold text-slate-900">
                2. What went wrong?
              </label>
              <p className="mt-0.5 text-xs text-slate-500">What did the screen do?</p>
              <textarea
                id={`${formId}-wrong`}
                rows={4}
                value={whatWentWrong}
                onChange={(e) => setWhatWentWrong(e.target.value)}
                placeholder="e.g. Nag-update ako ng quantity sa OF3-L1A pero hindi lumabas sa ibang phone"
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor={`${formId}-expected`} className="block text-sm font-bold text-slate-900">
                3. What should happen instead?
              </label>
              <p className="mt-0.5 text-xs text-slate-500">What did you expect to see?</p>
              <textarea
                id={`${formId}-expected`}
                rows={4}
                value={whatShouldHappen}
                onChange={(e) => setWhatShouldHappen(e.target.value)}
                placeholder="e.g. Dapat mag-sync agad ang bagong count at picture"
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          {/* 4. What did you tap? */}
          <div>
            <label htmlFor={`${formId}-steps`} className="block text-sm font-bold text-slate-900">
              4. What did you tap?
            </label>
            <p className="mt-0.5 text-xs text-slate-500">
              Step by step, so somebody else can do the same thing.
            </p>
            <textarea
              id={`${formId}-steps`}
              rows={3}
              value={whatDidYouTap}
              onChange={(e) => setWhatDidYouTap(e.target.value)}
              placeholder="e.g. OF3-L1B -> Micro SD -> tap Camera -> Take Photo"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
            />
          </div>

          {/* 5. Does it happen every time? */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-bold text-slate-900">5. Does it happen every time?</legend>
            <div className="flex flex-wrap gap-2">
              {FREQUENCY_OPTIONS.map((opt) => {
                const active = frequency === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFrequency(opt.value)}
                    className={`min-h-10 rounded-xl border px-3.5 text-xs font-semibold transition ${
                      active
                        ? 'border-teal-600 bg-teal-600 text-white shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 6. Add a screenshot */}
          <div className="space-y-2">
            <span className="block text-sm font-bold text-slate-900">6. Add a screenshot</span>
            <div className="relative flex flex-wrap items-center gap-3">
              {screenshots.map((entry, idx) => (
                <div
                  key={entry.previewUrl}
                  className="relative h-36 w-28 overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                >
                  <img src={entry.previewUrl} alt={`Screenshot ${idx + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => handleRemoveScreenshot(idx)}
                    aria-label="Remove screenshot"
                    className="absolute top-1.5 right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900/75 text-white hover:bg-rose-600"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}

              {screenshots.length < MAX_SCREENSHOTS && (
                <>
                  <input
                    id={screenshotInputId}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePickScreenshots}
                    className="visually-hidden"
                  />
                  <label
                    htmlFor={screenshotInputId}
                    className="flex h-36 w-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 text-slate-500 transition hover:border-teal-500 hover:bg-teal-50/40 hover:text-teal-700"
                  >
                    <ImagePlus className="h-5 w-5" aria-hidden="true" />
                    <span className="text-xs font-medium">Add a photo</span>
                  </label>
                </>
              )}
            </div>
            <p className="text-xs text-slate-500">
              One is enough. Add more if the problem takes more than one screen to show. Copy a screenshot and press Ctrl+V — it lands in the next empty box.
            </p>
          </div>

          {/* 7. Attach a file (optional) */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900">7. Attach a file</span>
              <span className="text-xs font-normal text-slate-400">optional</span>
            </div>
            <p className="text-xs text-slate-500">
              A spreadsheet, PDF, or small file that shows the problem. Up to {MAX_ATTACHMENTS} files (max 200 KB each).
            </p>

            {attachmentWarning && (
              <p role="alert" className="text-xs font-medium text-amber-700">
                {attachmentWarning}
              </p>
            )}

            {attachments.length > 0 && (
              <ul className="space-y-1.5">
                {attachments.map((file, idx) => (
                  <li
                    key={`${file.name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <span className="truncate font-medium text-slate-700">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove ${file.name}`}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {attachments.length < MAX_ATTACHMENTS && (
              <div className="relative">
                <input
                  id={attachmentInputId}
                  type="file"
                  multiple
                  onChange={handlePickAttachments}
                  className="visually-hidden"
                />
                <label
                  htmlFor={attachmentInputId}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Attach a file</span>
                </label>
              </div>
            )}
          </div>

          {/* Submit Footer */}
          <div className="space-y-2.5 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={!canSubmit}
                className="min-h-11 rounded-xl bg-teal-600 px-5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-teal-600/45"
              >
                {submitting ? 'Sending...' : 'Send report'}
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear
              </button>
              {missingFields.length > 0 && (
                <span className="text-xs text-slate-500">
                  Still needed: {missingFields.join(', ')}.
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Your name, device and screen size are added — taken automatically: {deviceSummary}.
            </p>
          </div>
        </form>
      )}

      {/* TAB 2: My reports */}
      {subTab === 'list' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-sm font-medium text-slate-700">No bug reports yet.</p>
              <p className="mt-1 text-xs text-slate-500">
                When someone submits a bug, it appears here in real time for Jericho to check and fix.
              </p>
            </div>
          ) : (
            reports.map((report) => {
              const statusBadge =
                report.status === 'confirmed'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : report.status === 'needs_check'
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-sky-200 bg-sky-50 text-sky-800';

              const statusLabel =
                report.status === 'confirmed'
                  ? 'Confirmed fixed'
                  : report.status === 'needs_check'
                    ? 'Fixed by Jericho — Needs your check'
                    : 'Open · Waiting for Jericho';

              const freqLabel =
                FREQUENCY_OPTIONS.find((f) => f.value === report.frequency)?.label ?? report.frequency;

              return (
                <article
                  key={report.id}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadge}`}>
                        {statusLabel}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {report.screen}
                      </span>
                      <span className="text-xs text-slate-500">{freqLabel}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteReport(report.id)}
                      aria-label="Delete bug report"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        What went wrong
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-slate-800">{report.whatWentWrong}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Expected instead
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-slate-800">{report.whatShouldHappen}</p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3 text-sm">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Steps tapped
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-slate-800">{report.whatDidYouTap}</p>
                  </div>

                  {report.screenshotIds.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {report.screenshotIds.map((pid) => (
                        <ReportScreenshotThumb key={pid} photoId={pid} />
                      ))}
                    </div>
                  )}

                  {report.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {report.attachments.map((att, idx) => (
                        <a
                          key={`${att.name}-${idx}`}
                          href={att.dataUrl}
                          download={att.name}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{att.name}</span>
                        </a>
                      ))}
                    </div>
                  )}

                  {report.jerichoNote && (
                    <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs text-teal-900">
                      <strong>Jericho&apos;s note:</strong> {report.jerichoNote}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="text-[11px] text-slate-400">
                      {report.reportedBy} · {formatDate(report.createdAt)} · {report.deviceInfo}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {report.status === 'open' && (
                        <>
                          <input
                            type="text"
                            aria-label="Optional fix note from Jericho"
                            value={noteDrafts[report.id] ?? ''}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [report.id]: e.target.value }))
                            }
                            placeholder="Fix note (optional)..."
                            className="min-h-9 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStatus(report.id, 'needs_check', noteDrafts[report.id] ?? '')
                            }
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-700"
                          >
                            <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Jericho fixed it</span>
                          </button>
                        </>
                      )}

                      {report.status === 'needs_check' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(report.id, 'confirmed')}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Confirm it works</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(report.id, 'open')}
                            className="min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Still broken
                          </button>
                        </>
                      )}

                      {report.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(report.id, 'open')}
                          className="min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Reopen
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
