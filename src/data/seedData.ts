import type { Drawer, InventoryItem, ItemStatus } from '../types/inventory';

export const SEED_PHOTOS_VERSION = 1;

interface SeedItemSpec {
  drawerCode: string;
  status: ItemStatus;
  name: string;
  quantity: number;
  unit: string;
  imagePath?: string;
}

const SEED_DRAWER_SPECS = [
  { id: 'drawer-of3-l1a', code: 'OF3-L1A', area: 'OF3', level: 'L1', notes: '' },
  { id: 'drawer-of3-l1b', code: 'OF3-L1B', area: 'OF3', level: 'L1', notes: '' },
  { id: 'drawer-of3-l1c', code: 'OF3-L1C', area: 'OF3', level: 'L1', notes: '' },
] as const;

const SEED_ITEM_SPECS: SeedItemSpec[] = [
  // OF3-L1A (8 items)
  {
    drawerCode: 'OF3-L1A',
    status: '=',
    name: 'Mechanical Keyboard Switches',
    quantity: 14,
    unit: 'pcs',
    imagePath: '/item-images/keyboard.jpeg',
  },
  {
    drawerCode: 'OF3-L1A',
    status: '+',
    name: "Michelle's Grosgrain Ribbon - size 1 inch",
    quantity: 2,
    unit: 'pcs',
    imagePath: '/item-images/michelle.jpeg',
  },
  {
    drawerCode: 'OF3-L1A',
    status: '*',
    name: 'Supreme C/E Ribbon - size# 9 (36mm)',
    quantity: 2,
    unit: 'pcs',
    imagePath: '/item-images/supreme.jpeg',
  },
  {
    drawerCode: 'OF3-L1A',
    status: '=',
    name: 'Supreme C/E Ribbon - size# 5 (22mm)',
    quantity: 7,
    unit: 'pcs',
    imagePath: '/item-images/supreme.jpeg',
  },
  {
    drawerCode: 'OF3-L1A',
    status: '=',
    name: 'Supreme C/E Ribbon - size# 16 (50mm)',
    quantity: 1,
    unit: 'pcs',
    imagePath: '/item-images/supreme.jpeg',
  },
  {
    drawerCode: 'OF3-L1A',
    status: '=',
    name: 'Classic D/E Ribbon - Size 1',
    quantity: 1,
    unit: 'pcs',
    imagePath: '/item-images/parrot.jpeg',
  },
  {
    drawerCode: 'OF3-L1A',
    status: '=',
    name: 'Peacock Ribbon - size 1.5 inch',
    quantity: 1,
    unit: 'pcs',
    imagePath: '/item-images/peacock.jpeg',
  },
  {
    drawerCode: 'OF3-L1A',
    status: '=',
    name: 'White Ribbon (unknown) - size 1-1/2',
    quantity: 1,
    unit: 'pcs',
    imagePath: '/item-images/ato.jpeg',
  },

  // OF3-L1B (7 items)
  {
    drawerCode: 'OF3-L1B',
    status: '=',
    name: 'Micro SD',
    quantity: 2,
    unit: 'pcs',
    imagePath: '/item-images/kingston.jpeg',
  },
  {
    drawerCode: 'OF3-L1B',
    status: '=',
    name: 'Laser',
    quantity: 7,
    unit: 'pcs',
    imagePath: '/item-images/laser.jpeg',
  },
  {
    drawerCode: 'OF3-L1B',
    status: '-',
    name: 'Cutting Machine Blade',
    quantity: 1,
    unit: 'pcs',
  },
  {
    drawerCode: 'OF3-L1B',
    status: '*',
    name: 'Plotter Blade Silhouette AutoBlade',
    quantity: 2,
    unit: 'pcs',
    imagePath: '/item-images/autoblade.jpeg',
  },
  {
    drawerCode: 'OF3-L1B',
    status: '*',
    name: 'Fabric Cutting Blade Strong H RS-100',
    quantity: 1,
    unit: 'pcs',
    imagePath: '/item-images/rs100.jpeg',
  },
  {
    drawerCode: 'OF3-L1B',
    status: '*',
    name: 'Li-ion Battery SUN-INTE-103 7.2V',
    quantity: 1,
    unit: 'pcs',
    imagePath: '/item-images/ymx.jpeg',
  },
  {
    drawerCode: 'OF3-L1B',
    status: '*',
    name: 'Sewing Machine Upper Knife Assembly - Kenlen (Overlock / Edging)',
    quantity: 1,
    unit: 'pcs',
    imagePath: '/item-images/kenlen-knife.jpeg',
  },

  // OF3-L1C (12 items)
  {
    drawerCode: 'OF3-L1C',
    status: '=',
    name: 'Black polypropylene webbing',
    quantity: 2,
    unit: 'rolls',
    imagePath: '/item-images/webbing.jpeg',
  },
  {
    drawerCode: 'OF3-L1C',
    status: '*',
    name: 'Metal Tack Button Assorted Sizes',
    quantity: 1,
    unit: 'container',
    imagePath: '/item-images/tack-buttons.jpeg',
  },
  {
    drawerCode: 'OF3-L1C',
    status: '*',
    name: 'Mini Wrench & Allen Key Tool',
    quantity: 2,
    unit: 'packs',
  },
  {
    drawerCode: 'OF3-L1C',
    status: '*',
    name: 'Thread Snipper / Cutter (Metal)',
    quantity: 1,
    unit: 'box',
    imagePath: '/item-images/thread-snipper-box.jpeg',
  },
  {
    drawerCode: 'OF3-L1C',
    status: '*',
    name: 'Cutter',
    quantity: 6,
    unit: 'pcs',
    imagePath: '/item-images/sk5.jpeg',
  },
  {
    drawerCode: 'OF3-L1C',
    status: '*',
    name: 'Cutter Blade (SK5)',
    quantity: 10,
    unit: 'pcs',
    imagePath: '/item-images/sk5.jpeg',
  },
  {
    drawerCode: 'OF3-L1C',
    status: '*',
    name: 'Assorted Screws, Bolts & Washers',
    quantity: 1,
    unit: 'set',
    imagePath: '/item-images/assorted-screws.jpeg',
  },
  {
    drawerCode: 'OF3-L1C',
    status: '*',
    name: 'Micro Screw Set - Assorted (18 Sizes)',
    quantity: 1,
    unit: 'box',
    imagePath: '/item-images/micro-screws.jpeg',
  },
  {
    drawerCode: 'OF3-L1C',
    status: '*',
    name: 'Brush',
    quantity: 2,
    unit: 'pcs',
    imagePath: '/item-images/brush.jpeg',
  },
  {
    drawerCode: 'OF3-L1C',
    status: '*',
    name: 'Screwdriver & Precision Bit Sets',
    quantity: 2,
    unit: 'pcs',
    imagePath: '/item-images/tools.jpeg',
  },
  {
    drawerCode: 'OF3-L1C',
    status: '*',
    name: 'Digital Multimeter',
    quantity: 1,
    unit: 'pc',
    imagePath: '/item-images/multimeter.jpeg',
  },
  {
    drawerCode: 'OF3-L1C',
    status: '*',
    name: 'Soldering Tool Kit',
    quantity: 1,
    unit: 'pc',
    imagePath: '/item-images/kit.jpeg',
  },
];

export const SEED_ITEM_IMAGE_MAP: Record<string, string> = Object.fromEntries(
  SEED_ITEM_SPECS.map((spec, index) => [
    `seed-item-${String(index + 1).padStart(2, '0')}`,
    spec.imagePath,
  ]).filter((entry): entry is [string, string] => Boolean(entry[1])),
);

export function createSeedRecords(): { drawers: Drawer[]; items: InventoryItem[] } {
  const now = new Date().toISOString();
  const drawerIdByCode = new Map<string, string>();

  const drawers: Drawer[] = SEED_DRAWER_SPECS.map((spec) => {
    drawerIdByCode.set(spec.code, spec.id);
    return {
      id: spec.id,
      code: spec.code,
      area: spec.area,
      level: spec.level,
      notes: spec.notes,
      createdAt: now,
      updatedAt: now,
    };
  });

  const items: InventoryItem[] = SEED_ITEM_SPECS.map((spec, index) => ({
    id: `seed-item-${String(index + 1).padStart(2, '0')}`,
    drawerId: drawerIdByCode.get(spec.drawerCode)!,
    name: spec.name,
    quantity: spec.quantity,
    unit: spec.unit,
    status: spec.status,
    notes: '',
    photoIds: [],
    archived: false,
    updatedBy: 'Initial Seed',
    createdAt: now,
    updatedAt: now,
  }));

  return { drawers, items };
}
