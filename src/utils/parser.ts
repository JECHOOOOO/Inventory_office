import { STATUS_META } from '../constants/legend';
import type { Drawer, InventoryItem, ItemStatus, ParsedDrawerBlock } from '../types/inventory';
import { normalizeDrawerCode, parseDrawerCode } from './drawerCode';

const KNOWN_UNITS = [
  'containers',
  'container',
  'bottles',
  'bottle',
  'meters',
  'meter',
  'pieces',
  'piece',
  'rolls',
  'roll',
  'packs',
  'pack',
  'boxes',
  'box',
  'pairs',
  'pair',
  'units',
  'unit',
  'sets',
  'set',
  'bags',
  'bag',
  'pcs',
  'pc',
  'kg',
  'g',
  'm',
];

const UNIT_PATTERN = KNOWN_UNITS.join('|');
const STANDALONE_QTY_RE = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})\\.?$`, 'i');
const TRAILING_QTY_RE = new RegExp(`(?:\\s+|\\.)(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})\\.?$`, 'i');
const ITEM_LINE_RE = /^([=+\-*])\s+(.+)$/;
const ITEM_LINE_COMPACT_RE = /^([=+\-*])([^\s].*)$/;

function isLegendLine(line: string): boolean {
  const trimmed = line.trim();
  if (/^LEGEND\s*:?$/i.test(trimmed)) return true;
  if (/^=\s*Tama\s*\/\s*Match$/i.test(trimmed)) return true;
  if (/^-\s*Tanggalin\s+sa\s+Drawer/i.test(trimmed)) return true;
  if (/^\+\s*Bagong\s+Update/i.test(trimmed)) return true;
  if (/^\*\s*Bagong\s+Data/i.test(trimmed)) return true;
  return false;
}

function cleanItemName(name: string): string {
  return name
    .replace(/\s+/g, ' ')
    .replace(/\s*\.\s*$/, '')
    .trim();
}

function extractTrailingQty(text: string): { name: string; quantity: number | null; unit: string | null } {
  const trimmed = text.trim();
  const match = trimmed.match(TRAILING_QTY_RE);
  if (!match || match.index === undefined) {
    return { name: cleanItemName(trimmed), quantity: null, unit: null };
  }

  const namePart = cleanItemName(trimmed.slice(0, match.index));
  const quantity = Number(match[1]);
  const unit = match[2].toLowerCase();

  if (!namePart || Number.isNaN(quantity)) {
    return { name: cleanItemName(trimmed), quantity: null, unit: null };
  }

  return { name: namePart, quantity, unit };
}

function isLikelyDrawerHeader(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^[=+\-*]/.test(trimmed)) return false;
  if (STANDALONE_QTY_RE.test(trimmed)) return false;
  // Drawer codes usually have no spaces and are short alphanumeric/dash identifiers
  return /^[A-Za-z0-9][A-Za-z0-9_\-/]{1,32}$/.test(trimmed);
}

export function parseInventoryNotes(rawText: string): ParsedDrawerBlock[] {
  const lines = rawText.split(/\r?\n/);
  const blocksByCode = new Map<string, ParsedDrawerBlock>();
  const orderedBlocks: ParsedDrawerBlock[] = [];

  let currentBlock: ParsedDrawerBlock | null = null;
  let lastItem: ParsedDrawerBlock['items'][number] | null = null;
  let lastItemHadQty = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || isLegendLine(line)) {
      continue;
    }

    // Check continuation line like "2 pcs" or "1pcs"
    const standaloneQtyMatch = line.match(STANDALONE_QTY_RE);
    if (standaloneQtyMatch && lastItem && !lastItemHadQty) {
      lastItem.quantity = Number(standaloneQtyMatch[1]);
      lastItem.unit = standaloneQtyMatch[2].toLowerCase();
      lastItemHadQty = true;
      continue;
    }

    // Check status-prefixed item line
    const itemMatch = line.match(ITEM_LINE_RE) ?? line.match(ITEM_LINE_COMPACT_RE);
    if (itemMatch) {
      if (!currentBlock) {
        const fallback = parseDrawerCode('UNASSIGNED');
        currentBlock = { ...fallback, items: [] };
        blocksByCode.set(fallback.code, currentBlock);
        orderedBlocks.push(currentBlock);
      }

      const status = itemMatch[1] as ItemStatus;
      const body = itemMatch[2].trim();
      const extracted = extractTrailingQty(body);

      const newItem = {
        name: extracted.name,
        quantity: extracted.quantity ?? 1,
        unit: extracted.unit ?? 'pcs',
        status,
      };
      currentBlock.items.push(newItem);
      lastItem = newItem;
      lastItemHadQty = extracted.quantity !== null;
      continue;
    }

    // Check drawer header line
    if (isLikelyDrawerHeader(line)) {
      const normalized = normalizeDrawerCode(line);
      const existing = blocksByCode.get(normalized);
      if (existing) {
        currentBlock = existing;
      } else {
        const parsed = parseDrawerCode(normalized);
        currentBlock = {
          code: parsed.code,
          area: parsed.area,
          level: parsed.level,
          items: [],
        };
        blocksByCode.set(parsed.code, currentBlock);
        orderedBlocks.push(currentBlock);
      }
      lastItem = null;
      lastItemHadQty = false;
    }
  }

  return orderedBlocks;
}

export function formatLegendText(
  drawers: Drawer[],
  items: InventoryItem[],
  options?: { includeLegend?: boolean; drawerId?: string },
): string {
  const includeLegend = options?.includeLegend ?? true;
  const targetDrawers = options?.drawerId
    ? drawers.filter((d) => d.id === options.drawerId)
    : [...drawers].sort((a, b) => a.code.localeCompare(b.code));

  const lines: string[] = [];

  if (includeLegend) {
    lines.push('LEGEND:');
    lines.push(STATUS_META['='].legendLine);
    lines.push(STATUS_META['-'].legendLine);
    lines.push(STATUS_META['+'].legendLine);
    lines.push(STATUS_META['*'].legendLine);
    lines.push('');
  }

  targetDrawers.forEach((drawer, index) => {
    const drawerItems = items.filter((item) => item.drawerId === drawer.id && !item.archived);
    if (index > 0) {
      lines.push('');
    }
    lines.push(drawer.code);
    for (const item of drawerItems) {
      const noteSuffix = item.notes.trim() ? ` [${item.notes.trim()}]` : '';
      lines.push(`${item.status} ${item.name} ${item.quantity} ${item.unit}${noteSuffix}`);
    }
  });

  return lines.join('\n').trim();
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatCsv(drawers: Drawer[], items: InventoryItem[]): string {
  const drawerMap = new Map(drawers.map((d) => [d.id, d]));
  const headers = [
    'Drawer',
    'Area',
    'Level',
    'Status',
    'Status Label',
    'Item Name',
    'Quantity',
    'Unit',
    'Photos Count',
    'Notes',
    'Updated By',
    'Last Updated',
  ];

  const activeItems = items
    .filter((i) => !i.archived)
    .sort((a, b) => {
      const dA = drawerMap.get(a.drawerId)?.code ?? '';
      const dB = drawerMap.get(b.drawerId)?.code ?? '';
      if (dA !== dB) return dA.localeCompare(dB);
      return a.name.localeCompare(b.name);
    });

  const rows = [headers.map(escapeCsvCell).join(',')];

  for (const item of activeItems) {
    const drawer = drawerMap.get(item.drawerId);
    rows.push(
      [
        drawer?.code ?? '',
        drawer?.area ?? '',
        drawer?.level ?? '',
        item.status,
        STATUS_META[item.status].label,
        item.name,
        item.quantity,
        item.unit,
        item.photoIds.length,
        item.notes,
        item.updatedBy,
        item.updatedAt,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  return rows.join('\r\n');
}
