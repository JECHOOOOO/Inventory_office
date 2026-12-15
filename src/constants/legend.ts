import type { ItemStatus } from '../types/inventory';

export interface StatusMeta {
  symbol: ItemStatus;
  shortLabel: string;
  label: string;
  legendLine: string;
  badgeClass: string;
  activeButtonClass: string;
  dotClass: string;
}

export const STATUS_ORDER: ItemStatus[] = ['=', '+', '-', '*'];

export const STATUS_META: Record<ItemStatus, StatusMeta> = {
  '=': {
    symbol: '=',
    shortLabel: 'Match',
    label: 'Tama / Match',
    legendLine: '= Tama / Match',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    activeButtonClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
    dotClass: 'bg-emerald-500',
  },
  '+': {
    symbol: '+',
    shortLabel: 'Update',
    label: 'Bagong Update (Text/Quantity)',
    legendLine: '+ Bagong Update (Text/Quantity)',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    activeButtonClass: 'bg-amber-500 text-white border-amber-500 shadow-xs',
    dotClass: 'bg-amber-500',
  },
  '-': {
    symbol: '-',
    shortLabel: 'Unassign',
    label: 'Tanggalin sa Drawer (Unassign sa Ashai)',
    legendLine: '- Tanggalin sa Drawer (Unassign sa Ashai)',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    activeButtonClass: 'bg-rose-600 text-white border-rose-600 shadow-xs',
    dotClass: 'bg-rose-500',
  },
  '*': {
    symbol: '*',
    shortLabel: 'New',
    label: 'Bagong Data (Wala sa Ashai)',
    legendLine: '* Bagong Data (Wala sa Ashai)',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    activeButtonClass: 'bg-sky-600 text-white border-sky-600 shadow-xs',
    dotClass: 'bg-sky-500',
  },
};

export const COMMON_UNITS = [
  'pcs',
  'pc',
  'rolls',
  'packs',
  'box',
  'set',
  'container',
  'pair',
  'unit',
] as const;

export const MAX_PHOTOS_PER_ITEM = 3;
