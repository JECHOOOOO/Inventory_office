import {
  Archive,
  ArrowLeft,
  Box,
  Bug,
  Camera,
  ClipboardCopy,
  ClipboardPaste,
  Download,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  Search,
  Settings,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ArchivedView } from './components/ArchivedView';
import { BulkImportDialog } from './components/BulkImportDialog';
import { CameraCaptureButtons } from './components/CameraCaptureButtons';
import { DrawerFormDialog } from './components/DrawerFormDialog';
import { ExportBackupDialog } from './components/ExportBackupDialog';
import { ItemCard } from './components/ItemCard';
import { ItemFormDialog } from './components/ItemFormDialog';
import { MoveItemDialog } from './components/MoveItemDialog';
import { PhotoLightboxDialog } from './components/PhotoLightboxDialog';
import { PhotoThumbnail } from './components/PhotoThumbnail';
import { ReportBugView } from './components/ReportBugView';
import { SettingsDialog } from './components/SettingsDialog';
import { STATUS_META, STATUS_ORDER } from './constants/legend';
import { useInventoryStore } from './hooks/useInventoryStore';
import { usePhotoUrl } from './hooks/usePhotoUrl';
import type { Drawer, InventoryItem, ItemStatus } from './types/inventory';
import { formatLegendText } from './utils/parser';

type ActiveView = 'home' | 'drawer' | 'archived' | 'bugs';

function DrawerCard({
  drawer,
  items,
  onSelect,
}: {
  drawer: Drawer;
  items: InventoryItem[];
  onSelect: () => void;
}) {
  const coverUrl = usePhotoUrl(drawer.coverPhotoId);
  const photographedCount = items.filter((i) => i.photoIds.length > 0).length;
  const counts = STATUS_ORDER.map((status) => ({
    status,
    count: items.filter((i) => i.status === status).length,
  })).filter((entry) => entry.count > 0);

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-2xs transition hover:border-slate-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
    >
      {coverUrl && (
        <div className="h-28 w-full overflow-hidden border-b border-slate-100 bg-slate-100">
          <img
            src={coverUrl}
            alt={`Cover of ${drawer.code}`}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
          />
        </div>
      )}

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="font-mono text-lg font-bold tracking-tight text-slate-900">
              {drawer.code}
            </span>
            {(drawer.area || drawer.level) && (
              <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                {drawer.area && <span className="rounded-md bg-slate-100 px-1.5 py-0.5">{drawer.area}</span>}
                {drawer.level && <span className="rounded-md bg-slate-100 px-1.5 py-0.5">{drawer.level}</span>}
              </div>
            )}
          </div>

          <span className="rounded-full bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        {drawer.notes && (
          <p className="mt-2 line-clamp-2 text-xs text-slate-600">{drawer.notes}</p>
        )}

        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {photographedCount}/{items.length} photographed
            </span>
          </span>
          {items.length > 0 && (
            <span className="font-medium text-slate-700 tabular-nums">
              {Math.round((photographedCount / items.length) * 100)}%
            </span>
          )}
        </div>

        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-sky-500 transition-all"
            style={{ width: items.length > 0 ? `${(photographedCount / items.length) * 100}%` : '0%' }}
          />
        </div>

        {counts.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5 pt-1">
            {counts.map(({ status, count }) => (
              <span
                key={status}
                title={STATUS_META[status].label}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_META[status].badgeClass}`}
              >
                <span className="font-mono">{status}</span>
                <span className="tabular-nums">{count}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </button>
  );
}

export default function App() {
  const store = useInventoryStore();

  const [view, setView] = useState<ActiveView>('home');
  const [selectedDrawerId, setSelectedDrawerId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState<string>('ALL');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<ItemStatus | 'ALL'>('ALL');
  const [needsPhotoOnly, setNeedsPhotoOnly] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  // Dialog states
  const [itemFormOpen, setItemFormOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [drawerFormOpen, setDrawerFormOpen] = useState(false);
  const [editingDrawer, setEditingDrawer] = useState<Drawer | null>(null);
  const [lightboxItemId, setLightboxItemId] = useState<string | null>(null);
  const [lightboxDrawerCoverId, setLightboxDrawerCoverId] = useState<string | null>(null);
  const [movingItem, setMovingItem] = useState<InventoryItem | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const drawerMap = useMemo(
    () => new Map(store.drawers.map((d) => [d.id, d])),
    [store.drawers],
  );

  const selectedDrawer = selectedDrawerId ? drawerMap.get(selectedDrawerId) ?? null : null;
  const editingItem = editingItemId
    ? store.items.find((i) => i.id === editingItemId) ?? null
    : null;
  const lightboxItem = lightboxItemId
    ? store.items.find((i) => i.id === lightboxItemId) ?? null
    : null;
  const lightboxDrawerCover = lightboxDrawerCoverId
    ? drawerMap.get(lightboxDrawerCoverId) ?? null
    : null;

  const areas = useMemo(() => {
    const set = new Set<string>();
    for (const d of store.drawers) {
      if (d.area) set.add(d.area);
    }
    return [...set].sort();
  }, [store.drawers]);

  const levels = useMemo(() => {
    const set = new Set<string>();
    for (const d of store.drawers) {
      if (areaFilter !== 'ALL' && d.area !== areaFilter) continue;
      if (d.level) set.add(d.level);
    }
    return [...set].sort();
  }, [store.drawers, areaFilter]);

  const stats = useMemo(() => {
    const total = store.activeItems.length;
    const photographed = store.activeItems.filter((i) => i.photoIds.length > 0).length;
    const needsPhoto = total - photographed;
    const byStatus: Record<ItemStatus, number> = { '=': 0, '+': 0, '-': 0, '*': 0 };
    for (const item of store.activeItems) {
      byStatus[item.status] += 1;
    }
    return { total, photographed, needsPhoto, byStatus };
  }, [store.activeItems]);

  const filteredDrawers = useMemo(() => {
    return store.drawers.filter((drawer) => {
      if (areaFilter !== 'ALL' && drawer.area !== areaFilter) return false;
      if (levelFilter !== 'ALL' && drawer.level !== levelFilter) return false;
      return true;
    });
  }, [store.drawers, areaFilter, levelFilter]);

  const filteredDrawerIds = useMemo(
    () => new Set(filteredDrawers.map((d) => d.id)),
    [filteredDrawers],
  );

  const hasItemLevelFilter =
    searchQuery.trim().length > 0 || statusFilter !== 'ALL' || needsPhotoOnly;

  const filteredGlobalItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.activeItems.filter((item) => {
      if (!filteredDrawerIds.has(item.drawerId)) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (needsPhotoOnly && item.photoIds.length > 0) return false;
      if (q) {
        const drawer = drawerMap.get(item.drawerId);
        const haystack = `${item.name} ${item.notes} ${item.unit} ${drawer?.code ?? ''} ${drawer?.area ?? ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [store.activeItems, filteredDrawerIds, statusFilter, needsPhotoOnly, searchQuery, drawerMap]);

  const groupedGlobalItems = useMemo(() => {
    const map = new Map<string, InventoryItem[]>();
    for (const item of filteredGlobalItems) {
      const list = map.get(item.drawerId) ?? [];
      list.push(item);
      map.set(item.drawerId, list);
    }
    return [...map.entries()]
      .map(([drawerId, list]) => ({
        drawer: drawerMap.get(drawerId),
        items: list,
      }))
      .filter((entry): entry is { drawer: Drawer; items: InventoryItem[] } => Boolean(entry.drawer))
      .sort((a, b) => a.drawer.code.localeCompare(b.drawer.code));
  }, [filteredGlobalItems, drawerMap]);

  const selectedDrawerItems = useMemo(() => {
    if (!selectedDrawer) return [];
    const q = searchQuery.trim().toLowerCase();
    return store.activeItems.filter((item) => {
      if (item.drawerId !== selectedDrawer.id) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (needsPhotoOnly && item.photoIds.length > 0) return false;
      if (q) {
        const haystack = `${item.name} ${item.notes} ${item.unit}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [selectedDrawer, store.activeItems, statusFilter, needsPhotoOnly, searchQuery]);

  const selectedDrawerAllActiveCount = useMemo(() => {
    if (!selectedDrawer) return 0;
    return store.activeItems.filter((i) => i.drawerId === selectedDrawer.id).length;
  }, [selectedDrawer, store.activeItems]);

  const openDrawer = (drawerId: string) => {
    setSelectedDrawerId(drawerId);
    setView('drawer');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyDrawerText = async (drawerId: string) => {
    const text = formatLegendText(store.drawers, store.items, {
      includeLegend: true,
      drawerId,
    });
    try {
      await navigator.clipboard.writeText(text);
      const code = drawerMap.get(drawerId)?.code ?? 'drawer';
      store.showToast(`Copied ${code} legend summary`);
    } catch {
      setExportOpen(true);
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setAreaFilter('ALL');
    setLevelFilter('ALL');
    setStatusFilter('ALL');
    setNeedsPhotoOnly(false);
  };

  return (
    <div className="min-h-dvh bg-slate-50 pb-20 text-slate-900">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
          <button
            type="button"
            onClick={() => {
              setView('home');
              setSelectedDrawerId(null);
            }}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-sky-400 shadow-xs">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-base font-bold leading-tight text-slate-900">
                DrawerVault
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                Live Cloud Sync · Drawer Inventory
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            {isOffline && (
              <span
                title="Working offline — all changes saved locally"
                className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800"
              >
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Offline</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              title="Bulk Paste Import"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Paste Import</span>
            </button>

            <button
              type="button"
              onClick={() => setExportOpen(true)}
              title="Download Google Docs Report & Export"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 text-xs font-semibold text-sky-900 hover:bg-sky-100"
            >
              <Download className="h-4 w-4 text-sky-700" aria-hidden="true" />
              <span>Report</span>
              <span className="hidden md:inline">/ Export</span>
            </button>

            <button
              type="button"
              onClick={() => setView(view === 'bugs' ? 'home' : 'bugs')}
              title="Report a Bug"
              aria-pressed={view === 'bugs'}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                view === 'bugs'
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bug className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Report Bug</span>
              {store.bugReports.filter((r) => r.status !== 'confirmed').length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    view === 'bugs'
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {store.bugReports.filter((r) => r.status !== 'confirmed').length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setView(view === 'archived' ? 'home' : 'archived')}
              title="Archived Items"
              aria-pressed={view === 'archived'}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                view === 'archived'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Archive className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">{store.archivedItems.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              title="Settings & Storage"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 pt-5">
        {store.syncError && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            <strong>Cloud Sync Notice:</strong> {store.syncError}
          </div>
        )}
        {store.loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading offline inventory...
          </div>
        ) : view === 'bugs' ? (
          <ReportBugView
            reports={store.bugReports}
            actorName={store.settings.updatedBy.trim() || 'Team Member'}
            onBack={() => setView(selectedDrawer ? 'drawer' : 'home')}
            onSubmitReport={store.createBugReport}
            onUpdateStatus={store.updateBugReportStatus}
            onDeleteReport={store.deleteBugReport}
          />
        ) : view === 'archived' ? (
          <ArchivedView
            items={store.archivedItems}
            drawers={store.drawers}
            onBack={() => setView(selectedDrawer ? 'drawer' : 'home')}
            onRestore={(id) => store.restoreItem(id)}
            onDeletePermanent={(id) => store.permanentlyDeleteItem(id)}
          />
        ) : (
          <>
            {/* Summary Strip (Home View) */}
            {view === 'home' && (
              <section aria-label="Inventory summary" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  <span className="text-xs font-medium text-slate-500">Drawers</span>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {store.drawers.length}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  <span className="text-xs font-medium text-slate-500">Active Items</span>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {stats.total}
                  </div>
                </div>
                <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-500">Photo Coverage</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {stats.photographed} / {stats.total} photographed
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all"
                      style={{
                        width: stats.total > 0 ? `${(stats.photographed / stats.total) * 100}%` : '0%',
                      }}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                    {STATUS_ORDER.map((s) => (
                      <span
                        key={s}
                        title={STATUS_META[s].label}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${STATUS_META[s].badgeClass}`}
                      >
                        <span className="font-mono">{s}</span>
                        <span className="tabular-nums">{stats.byStatus[s]}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* Drawer Detail Header */}
            {view === 'drawer' && selectedDrawer && (
              <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setView('home');
                        setSelectedDrawerId(null);
                      }}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>Drawers</span>
                    </button>
                    <div>
                      <div className="flex items-center gap-2">
                        <h1 className="font-mono text-xl font-bold text-slate-900">
                          {selectedDrawer.code}
                        </h1>
                        {(selectedDrawer.area || selectedDrawer.level) && (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                            {[selectedDrawer.area, selectedDrawer.level].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                      {selectedDrawer.notes && (
                        <p className="text-xs text-slate-500">{selectedDrawer.notes}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyDrawerText(selectedDrawer.id)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <ClipboardCopy className="h-4 w-4" aria-hidden="true" />
                      <span>Copy Text</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDrawer(selectedDrawer);
                        setDrawerFormOpen(true);
                      }}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>Edit Drawer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItemId(null);
                        setItemFormOpen(true);
                      }}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add Item</span>
                    </button>
                  </div>
                </div>

                {/* Optional Drawer Overview Photo Bar */}
                <div className="border-t border-slate-100 pt-3">
                  {selectedDrawer.coverPhotoId ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <PhotoThumbnail
                        photoId={selectedDrawer.coverPhotoId}
                        alt={`Overview of ${selectedDrawer.code}`}
                        size="lg"
                        onClick={() => setLightboxDrawerCoverId(selectedDrawer.id)}
                      />
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-slate-700">
                          Drawer Overview Photo
                        </div>
                        <CameraCaptureButtons
                          compact
                          cameraLabel="Retake Cover"
                          galleryLabel="Replace"
                          onSelectFile={(file) => store.setDrawerCoverPhoto(selectedDrawer.id, file)}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                      <span className="text-xs font-medium text-slate-600">
                        Optional: Add a drawer overview photo for {selectedDrawer.code}
                      </span>
                      <CameraCaptureButtons
                        compact
                        cameraLabel="Take Cover"
                        galleryLabel="Gallery"
                        onSelectFile={(file) => store.setDrawerCoverPhoto(selectedDrawer.id, file)}
                      />
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Global Search & Filter Controls */}
            <search className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label={view === 'drawer' && selectedDrawer ? `Search items in ${selectedDrawer.code}` : 'Search all items or drawers'}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      view === 'drawer' && selectedDrawer
                        ? `Search inside ${selectedDrawer.code}...`
                        : 'Search items, ribbons, blades, or drawer codes...'
                    }
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2 pr-9 pl-10 text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearchQuery('')}
                      className="absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {view === 'home' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDrawer(null);
                        setDrawerFormOpen(true);
                      }}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <FolderPlus className="h-4 w-4" aria-hidden="true" />
                      <span>New Drawer</span>
                    </button>
                    <button
                      type="button"
                      disabled={store.drawers.length === 0}
                      onClick={() => {
                        setEditingItemId(null);
                        setItemFormOpen(true);
                      }}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add Item</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {view === 'home' && areas.length > 0 && (
                  <>
                    <button
                      type="button"
                      aria-pressed={areaFilter === 'ALL'}
                      onClick={() => {
                        setAreaFilter('ALL');
                        setLevelFilter('ALL');
                      }}
                      className={`min-h-9 rounded-full border px-3 text-xs font-semibold transition ${
                        areaFilter === 'ALL'
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      All Areas
                    </button>
                    {areas.map((area) => (
                      <button
                        key={area}
                        type="button"
                        aria-pressed={areaFilter === area}
                        onClick={() => {
                          setAreaFilter(area);
                          setLevelFilter('ALL');
                        }}
                        className={`min-h-9 rounded-full border px-3 font-mono text-xs font-semibold transition ${
                          areaFilter === area
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {area}
                      </button>
                    ))}
                  </>
                )}

                {view === 'home' && levels.length > 1 && (
                  <>
                    <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />
                    {levels.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        aria-pressed={levelFilter === lvl}
                        onClick={() => setLevelFilter(levelFilter === lvl ? 'ALL' : lvl)}
                        className={`min-h-9 rounded-full border px-3 font-mono text-xs font-semibold transition ${
                          levelFilter === lvl
                            ? 'border-sky-600 bg-sky-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </>
                )}

                <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />

                {STATUS_ORDER.map((sym) => {
                  const meta = STATUS_META[sym];
                  const active = statusFilter === sym;
                  return (
                    <button
                      key={sym}
                      type="button"
                      aria-pressed={active}
                      title={meta.label}
                      onClick={() => setStatusFilter(active ? 'ALL' : sym)}
                      className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition ${
                        active
                          ? meta.activeButtonClass
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="font-mono">{sym}</span>
                      <span>{meta.shortLabel}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  aria-pressed={needsPhotoOnly}
                  onClick={() => setNeedsPhotoOnly((prev) => !prev)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${
                    needsPhotoOnly
                      ? 'border-amber-500 bg-amber-500 text-white'
                      : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Needs Photo ({stats.needsPhoto})</span>
                </button>

                {(hasItemLevelFilter || areaFilter !== 'ALL' || levelFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="min-h-9 rounded-full px-2.5 text-xs font-medium text-sky-700 hover:bg-sky-50"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </search>

            {/* HOME VIEW: Either Filtered Item Results OR Drawer Grid */}
            {view === 'home' &&
              (hasItemLevelFilter ? (
                <section aria-label="Filtered items" className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-700">
                      Matching Items ({filteredGlobalItems.length})
                    </h2>
                  </div>

                  {groupedGlobalItems.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                      <p className="text-sm font-medium text-slate-700">No items match your current filter.</p>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="mt-3 min-h-11 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white"
                      >
                        Reset Filters
                      </button>
                    </div>
                  ) : (
                    groupedGlobalItems.map(({ drawer, items }) => (
                      <div key={drawer.id} className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => openDrawer(drawer.id)}
                            className="inline-flex items-center gap-2 font-mono text-sm font-bold text-slate-900 hover:text-sky-700"
                          >
                            <Box className="h-4 w-4 text-slate-400" aria-hidden="true" />
                            <span>{drawer.code}</span>
                            <span className="font-sans text-xs font-medium text-slate-500">
                              ({items.length})
                            </span>
                          </button>
                        </div>
                        <div className="space-y-2.5">
                          {items.map((item) => (
                            <ItemCard
                              key={item.id}
                              item={item}
                              drawerCode={drawer.code}
                              onAdjustQty={store.adjustQuantity}
                              onChangeStatus={store.setItemStatus}
                              onQuickCameraPhoto={store.addItemPhoto}
                              onOpenPhotos={(target) => setLightboxItemId(target.id)}
                              onEdit={(target) => {
                                setEditingItemId(target.id);
                                setItemFormOpen(true);
                              }}
                              onMove={(target) => setMovingItem(target)}
                              onArchive={(target) => store.archiveItem(target.id)}
                              onOpenDrawer={openDrawer}
                            />
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </section>
              ) : (
                <section aria-label="Drawers" className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-700">
                      Drawers ({filteredDrawers.length})
                    </h2>
                    <span className="text-xs text-slate-500">Tap a drawer to audit items &amp; take photos</span>
                  </div>

                  {filteredDrawers.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                      <p className="text-sm font-medium text-slate-700">No drawers found.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDrawer(null);
                          setDrawerFormOpen(true);
                        }}
                        className="mt-3 min-h-11 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white"
                      >
                        Create First Drawer
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                      {filteredDrawers.map((drawer) => (
                        <DrawerCard
                          key={drawer.id}
                          drawer={drawer}
                          items={store.activeItems.filter((i) => i.drawerId === drawer.id)}
                          onSelect={() => openDrawer(drawer.id)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              ))}

            {/* DRAWER DETAIL VIEW */}
            {view === 'drawer' && selectedDrawer && (
              <section aria-label={`Items in ${selectedDrawer.code}`} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-700">
                    Items ({selectedDrawerItems.length}
                    {selectedDrawerItems.length !== selectedDrawerAllActiveCount
                      ? ` of ${selectedDrawerAllActiveCount}`
                      : ''}
                    )
                  </h2>
                </div>

                {selectedDrawerItems.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      {selectedDrawerAllActiveCount === 0
                        ? `No items in ${selectedDrawer.code} yet.`
                        : 'No items in this drawer match your filter.'}
                    </p>
                    <div className="mt-3 flex justify-center gap-2">
                      {selectedDrawerAllActiveCount > 0 ? (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700"
                        >
                          Clear Filters
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItemId(null);
                            setItemFormOpen(true);
                          }}
                          className="min-h-11 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white"
                        >
                          Add First Item
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {selectedDrawerItems.map((item) => (
                      <ItemCard
                        key={item.id}
                        item={item}
                        onAdjustQty={store.adjustQuantity}
                        onChangeStatus={store.setItemStatus}
                        onQuickCameraPhoto={store.addItemPhoto}
                        onOpenPhotos={(target) => setLightboxItemId(target.id)}
                        onEdit={(target) => {
                          setEditingItemId(target.id);
                          setItemFormOpen(true);
                        }}
                        onMove={(target) => setMovingItem(target)}
                        onArchive={(target) => store.archiveItem(target.id)}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* Native <dialog> Modals */}
      <ItemFormDialog
        open={itemFormOpen}
        onClose={() => {
          setItemFormOpen(false);
          setEditingItemId(null);
        }}
        drawers={store.drawers}
        defaultDrawerId={selectedDrawer?.id}
        editingItem={editingItem}
        onSaveNew={async (input) => {
          await store.createItem(input);
        }}
        onSaveEdit={store.updateItem}
        onAddPhotoToExisting={store.addItemPhoto}
        onRemovePhotoFromExisting={store.removeItemPhoto}
      />

      <DrawerFormDialog
        open={drawerFormOpen}
        onClose={() => {
          setDrawerFormOpen(false);
          setEditingDrawer(null);
        }}
        editingDrawer={editingDrawer}
        itemCount={
          editingDrawer
            ? store.items.filter((i) => i.drawerId === editingDrawer.id).length
            : 0
        }
        onCreate={async (input) => {
          const created = await store.createDrawer(input);
          openDrawer(created.id);
        }}
        onUpdate={store.updateDrawer}
        onSetCoverPhoto={store.setDrawerCoverPhoto}
        onDelete={async (drawerId) => {
          await store.deleteDrawer(drawerId);
          if (selectedDrawerId === drawerId) {
            setSelectedDrawerId(null);
            setView('home');
          }
        }}
      />

      <PhotoLightboxDialog
        open={Boolean(lightboxItem)}
        onClose={() => setLightboxItemId(null)}
        title={lightboxItem?.name ?? 'Item Photos'}
        photoIds={lightboxItem?.photoIds ?? []}
        onAddPhoto={async (file) => {
          if (lightboxItem) await store.addItemPhoto(lightboxItem.id, file);
        }}
        onRemovePhoto={async (photoId) => {
          if (lightboxItem) await store.removeItemPhoto(lightboxItem.id, photoId);
        }}
      />

      <PhotoLightboxDialog
        open={Boolean(lightboxDrawerCover)}
        onClose={() => setLightboxDrawerCoverId(null)}
        title={lightboxDrawerCover ? `${lightboxDrawerCover.code} Cover Photo` : 'Drawer Photo'}
        photoIds={lightboxDrawerCover?.coverPhotoId ? [lightboxDrawerCover.coverPhotoId] : []}
        maxPhotos={1}
        onAddPhoto={async (file) => {
          if (lightboxDrawerCover) await store.setDrawerCoverPhoto(lightboxDrawerCover.id, file);
        }}
        onRemovePhoto={async () => {
          if (lightboxDrawerCover) await store.setDrawerCoverPhoto(lightboxDrawerCover.id, null);
        }}
      />

      <MoveItemDialog
        open={Boolean(movingItem)}
        onClose={() => setMovingItem(null)}
        item={movingItem}
        drawers={store.drawers}
        onMove={store.moveItem}
      />

      <BulkImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={store.bulkImportParsed}
      />

      <ExportBackupDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        drawers={store.drawers}
        items={store.items}
        selectedDrawerId={selectedDrawerId}
        defaultPreparedBy={store.settings.updatedBy.trim() || 'Jericho'}
        onExportFullBackup={store.exportBackup}
        onImportFullBackup={store.importBackup}
        onToast={store.showToast}
      />

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={store.settings}
        onSaveSettings={store.updateSettings}
        onResetSeed={store.resetSeed}
      />

      {/* Accessible Live Toast */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4"
      >
        {store.toast && (
          <div className="pointer-events-auto rounded-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg">
            {store.toast}
          </div>
        )}
      </div>
    </div>
  );
}
