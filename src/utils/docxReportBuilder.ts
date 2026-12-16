import {
  AlignmentType,
  BorderStyle,
  convertInchesToTwip,
  Document,
  Footer,
  ImageRun,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { STATUS_ORDER } from '../constants/legend';
import type { Drawer, InventoryItem, ItemStatus } from '../types/inventory';

export interface NormalizedDocxPhoto {
  bytes: Uint8Array;
  width: number;
  height: number;
}

export interface DocxReportOptions {
  title?: string;
  subtitle?: string;
  preparedBy: string;
  includeAllPhotos: boolean;
  liveAppUrl?: string;
  generatedAt?: Date;
}

const FONT = 'Calibri';

const STATUS_STYLE: Record<
  ItemStatus,
  {
    bannerTitle: string;
    shortTitle: string;
    subtitle: string;
    bannerFill: string;
    cellFill: string;
    rowTint?: string;
    textColor: string;
    borderColor: string;
  }
> = {
  '=': {
    bannerTitle: '= TAMA / MATCH',
    shortTitle: '= Tama / Match',
    subtitle: 'Verified in drawer',
    bannerFill: 'D1FAE5',
    cellFill: 'ECFDF5',
    textColor: '065F46',
    borderColor: '6EE7B7',
  },
  '+': {
    bannerTitle: '+ BAGONG UPDATE (TEXT / QUANTITY)',
    shortTitle: '+ Bagong Update',
    subtitle: 'Text / Quantity changed',
    bannerFill: 'FEF3C7',
    cellFill: 'FFFBEB',
    textColor: '92400E',
    borderColor: 'FCD34D',
  },
  '-': {
    bannerTitle: '- TANGGALIN SA DRAWER (UNASSIGN SA ASHAI)',
    shortTitle: '- Tanggalin sa Drawer',
    subtitle: 'Unassign sa Ashai',
    bannerFill: 'FFE4E6',
    cellFill: 'FFF1F2',
    rowTint: 'FFF8F8',
    textColor: '9F1239',
    borderColor: 'FDA4AF',
  },
  '*': {
    bannerTitle: '* BAGONG DATA (WALA SA ASHAI)',
    shortTitle: '* Bagong Data',
    subtitle: 'Wala sa Ashai',
    bannerFill: 'E0F2FE',
    cellFill: 'F0F9FF',
    textColor: '075985',
    borderColor: '7DD3FC',
  },
};

const TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
};

const CELL_MARGINS = {
  top: 90,
  bottom: 90,
  left: 110,
  right: 110,
};

function fitImageDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxWidthPx: number,
  maxHeightPx: number,
): { width: number; height: number } {
  const safeW = naturalWidth > 0 ? naturalWidth : 400;
  const safeH = naturalHeight > 0 ? naturalHeight : 400;
  const scale = Math.min(maxWidthPx / safeW, maxHeightPx / safeH);
  return {
    width: Math.max(48, Math.round(safeW * scale)),
    height: Math.max(48, Math.round(safeH * scale)),
  };
}

function makeCell(
  widthDxa: number,
  children: Paragraph[],
  options?: {
    fill?: string;
    columnSpan?: number;
    margins?: typeof CELL_MARGINS;
  },
): TableCell {
  return new TableCell({
    width: { size: widthDxa, type: WidthType.DXA },
    columnSpan: options?.columnSpan,
    verticalAlign: VerticalAlign.CENTER,
    margins: options?.margins ?? CELL_MARGINS,
    shading: options?.fill
      ? { type: ShadingType.CLEAR, color: 'auto', fill: options.fill }
      : undefined,
    children,
  });
}

function buildLegendBar(compact = false): Table {
  const colWidth = 3600;
  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: 14400, type: WidthType.DXA },
    columnWidths: [colWidth, colWidth, colWidth, colWidth],
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: STATUS_ORDER.map((status) => {
          const st = STATUS_STYLE[status];
          return makeCell(
            colWidth,
            [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: compact ? 0 : 20 },
                children: [
                  new TextRun({
                    text: st.shortTitle.toUpperCase(),
                    bold: true,
                    font: FONT,
                    size: compact ? 16 : 18,
                    color: st.textColor,
                  }),
                ],
              }),
              ...(compact
                ? []
                : [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0 },
                      children: [
                        new TextRun({
                          text: st.subtitle,
                          font: FONT,
                          size: 16,
                          color: '475569',
                        }),
                      ],
                    }),
                  ]),
            ],
            {
              fill: st.bannerFill,
              margins: compact
                ? { top: 50, bottom: 50, left: 80, right: 80 }
                : { top: 80, bottom: 80, left: 100, right: 100 },
            },
          );
        }),
      }),
    ],
  });
}

function buildKpiTable(
  areasCount: number,
  drawersCount: number,
  activeCount: number,
  photographedCount: number,
  statusCounts: Record<ItemStatus, number>,
): Table {
  const pct = activeCount > 0 ? Math.round((photographedCount / activeCount) * 100) : 0;
  const kpis = [
    { label: 'AREAS (OF)', value: String(areasCount), sub: `${drawersCount} drawers total` },
    { label: 'ACTIVE ITEMS', value: String(activeCount), sub: 'Across all included drawers' },
    {
      label: 'PHOTO COVERAGE',
      value: `${photographedCount} / ${activeCount}`,
      sub: `${pct}% photographed`,
    },
    {
      label: 'ACTION NEEDED (ASHAI)',
      value: String(statusCounts['-'] + statusCounts['+'] + statusCounts['*']),
      sub: `${statusCounts['-']} Unassign · ${statusCounts['+']} Update · ${statusCounts['*']} New`,
    },
  ];

  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: 14400, type: WidthType.DXA },
    columnWidths: [3600, 3600, 3600, 3600],
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: kpis.map((kpi) =>
          makeCell(
            3600,
            [
              new Paragraph({
                spacing: { before: 0, after: 30 },
                children: [
                  new TextRun({
                    text: kpi.label,
                    bold: true,
                    font: FONT,
                    size: 16,
                    color: '64748B',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 30 },
                children: [
                  new TextRun({
                    text: kpi.value,
                    bold: true,
                    font: FONT,
                    size: 32,
                    color: '0F172A',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: kpi.sub,
                    font: FONT,
                    size: 16,
                    color: '475569',
                  }),
                ],
              }),
            ],
            { fill: 'F8FAFC' },
          ),
        ),
      }),
    ],
  });
}

function buildDrawerOverviewTable(drawers: Drawer[], activeItems: InventoryItem[]): Table {
  const colWidths = [2200, 2200, 1400, 1800, 1700, 1700, 1700, 1700];
  const headers = [
    'Drawer',
    'OF / Level',
    'Items',
    'Photos',
    '= Tama / Match',
    '+ Bagong Update',
    '- Tanggalin',
    '* Bagong Data',
  ];

  const rows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: headers.map((label, idx) =>
        makeCell(
          colWidths[idx],
          [
            new Paragraph({
              alignment: idx >= 2 ? AlignmentType.CENTER : AlignmentType.LEFT,
              spacing: { before: 0, after: 0 },
              children: [
                new TextRun({
                  text: label,
                  bold: true,
                  font: FONT,
                  size: 18,
                  color: 'FFFFFF',
                }),
              ],
            }),
          ],
          { fill: '0F172A' },
        ),
      ),
    }),
  ];

  for (const drawer of drawers) {
    const dItems = activeItems.filter((i) => i.drawerId === drawer.id);
    const photographed = dItems.filter((i) => i.photoIds.length > 0).length;
    const eqCount = dItems.filter((i) => i.status === '=').length;
    const plusCount = dItems.filter((i) => i.status === '+').length;
    const minusCount = dItems.filter((i) => i.status === '-').length;
    const starCount = dItems.filter((i) => i.status === '*').length;

    const cellsData: Array<{ text: string; bold?: boolean; fill?: string; color?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType] }> = [
      { text: drawer.code, bold: true, color: '0F172A', align: AlignmentType.LEFT },
      { text: [drawer.area, drawer.level].filter(Boolean).join(' · ') || '—', color: '475569', align: AlignmentType.LEFT },
      { text: String(dItems.length), bold: true, align: AlignmentType.CENTER },
      { text: `${photographed}/${dItems.length}`, align: AlignmentType.CENTER },
      { text: String(eqCount), bold: eqCount > 0, fill: eqCount > 0 ? 'ECFDF5' : undefined, color: eqCount > 0 ? '065F46' : '94A3B8', align: AlignmentType.CENTER },
      { text: String(plusCount), bold: plusCount > 0, fill: plusCount > 0 ? 'FFFBEB' : undefined, color: plusCount > 0 ? '92400E' : '94A3B8', align: AlignmentType.CENTER },
      { text: String(minusCount), bold: minusCount > 0, fill: minusCount > 0 ? 'FFF1F2' : undefined, color: minusCount > 0 ? '9F1239' : '94A3B8', align: AlignmentType.CENTER },
      { text: String(starCount), bold: starCount > 0, fill: starCount > 0 ? 'F0F9FF' : undefined, color: starCount > 0 ? '075985' : '94A3B8', align: AlignmentType.CENTER },
    ];

    rows.push(
      new TableRow({
        cantSplit: true,
        children: cellsData.map((cell, idx) =>
          makeCell(
            colWidths[idx],
            [
              new Paragraph({
                alignment: cell.align ?? AlignmentType.LEFT,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: cell.text,
                    bold: cell.bold,
                    font: FONT,
                    size: 18,
                    color: cell.color ?? '0F172A',
                  }),
                ],
              }),
            ],
            { fill: cell.fill },
          ),
        ),
      }),
    );
  }

  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: 14400, type: WidthType.DXA },
    columnWidths: colWidths,
    borders: TABLE_BORDERS,
    rows,
  });
}

function buildActionNeededTable(
  drawers: Drawer[],
  activeItems: InventoryItem[],
): Table | null {
  const drawerMap = new Map(drawers.map((d) => [d.id, d]));
  const priorityOrder: Record<ItemStatus, number> = { '-': 0, '+': 1, '*': 2, '=': 3 };

  const actionItems = activeItems
    .filter((i) => i.status !== '=')
    .sort((a, b) => {
      if (priorityOrder[a.status] !== priorityOrder[b.status]) {
        return priorityOrder[a.status] - priorityOrder[b.status];
      }
      const codeA = drawerMap.get(a.drawerId)?.code ?? '';
      const codeB = drawerMap.get(b.drawerId)?.code ?? '';
      if (codeA !== codeB) return codeA.localeCompare(codeB);
      return a.name.localeCompare(b.name);
    });

  if (actionItems.length === 0) return null;

  const colWidths = [1600, 5600, 1600, 2800, 2800];
  const headers = ['Drawer', 'Item Description', 'Qty / Unit', 'Action / Status', 'Notes'];

  const rows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: headers.map((label, idx) =>
        makeCell(
          colWidths[idx],
          [
            new Paragraph({
              alignment: idx === 2 ? AlignmentType.CENTER : AlignmentType.LEFT,
              spacing: { before: 0, after: 0 },
              children: [
                new TextRun({
                  text: label,
                  bold: true,
                  font: FONT,
                  size: 18,
                  color: 'FFFFFF',
                }),
              ],
            }),
          ],
          { fill: '1E293B' },
        ),
      ),
    }),
  ];

  for (const item of actionItems) {
    const st = STATUS_STYLE[item.status];
    const drawerCode = drawerMap.get(item.drawerId)?.code ?? '';
    const isUnassign = item.status === '-';

    rows.push(
      new TableRow({
        cantSplit: true,
        children: [
          makeCell(
            colWidths[0],
            [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: drawerCode,
                    bold: true,
                    font: FONT,
                    size: 18,
                    color: '0F172A',
                  }),
                ],
              }),
            ],
            { fill: st.rowTint },
          ),
          makeCell(
            colWidths[1],
            [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: item.name,
                    bold: true,
                    strike: isUnassign,
                    font: FONT,
                    size: 18,
                    color: isUnassign ? '9F1239' : '0F172A',
                  }),
                ],
              }),
            ],
            { fill: st.rowTint },
          ),
          makeCell(
            colWidths[2],
            [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `${item.quantity} ${item.unit}`,
                    bold: true,
                    font: FONT,
                    size: 18,
                    color: '0F172A',
                  }),
                ],
              }),
            ],
            { fill: st.rowTint },
          ),
          makeCell(
            colWidths[3],
            [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: st.shortTitle,
                    bold: true,
                    font: FONT,
                    size: 18,
                    color: st.textColor,
                  }),
                ],
              }),
            ],
            { fill: st.cellFill },
          ),
          makeCell(
            colWidths[4],
            [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: item.notes.trim() || '—',
                    font: FONT,
                    size: 17,
                    color: item.notes.trim() ? '334155' : '94A3B8',
                  }),
                ],
              }),
            ],
            { fill: st.rowTint },
          ),
        ],
      }),
    );
  }

  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: 14400, type: WidthType.DXA },
    columnWidths: colWidths,
    borders: TABLE_BORDERS,
    rows,
  });
}

function buildDrawerVisualTable(
  drawerItems: InventoryItem[],
  photoMap: Map<string, NormalizedDocxPhoto>,
  includeAllPhotos: boolean,
): Table {
  // Total = 14,400 DXA (10.00 inches)
  const colWidths = [640, 2880, 6680, 1600, 2600];
  const headers = ['#', 'Photo', 'Item Name & Notes', 'Qty & Unit', 'Status'];

  const rows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: headers.map((label, idx) =>
        makeCell(
          colWidths[idx],
          [
            new Paragraph({
              alignment: idx === 0 || idx === 1 || idx === 3 || idx === 4 ? AlignmentType.CENTER : AlignmentType.LEFT,
              spacing: { before: 0, after: 0 },
              children: [
                new TextRun({
                  text: label,
                  bold: true,
                  font: FONT,
                  size: 19,
                  color: '0F172A',
                }),
              ],
            }),
          ],
          { fill: 'E2E8F0' },
        ),
      ),
    }),
  ];

  let rowNum = 0;

  // Group items under colored status banner headers: =, +, -, *
  for (const status of STATUS_ORDER) {
    const groupItems = drawerItems.filter((i) => i.status === status);
    if (groupItems.length === 0) continue;

    const st = STATUS_STYLE[status];

    // Full-width colored status banner header row
    rows.push(
      new TableRow({
        cantSplit: true,
        children: [
          makeCell(
            14400,
            [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `${st.bannerTitle}  (${groupItems.length} ${groupItems.length === 1 ? 'item' : 'items'})`,
                    bold: true,
                    font: FONT,
                    size: 20,
                    color: st.textColor,
                  }),
                ],
              }),
            ],
            {
              columnSpan: 5,
              fill: st.bannerFill,
              margins: { top: 80, bottom: 80, left: 130, right: 130 },
            },
          ),
        ],
      }),
    );

    for (const item of groupItems) {
      rowNum += 1;
      const isUnassign = item.status === '-';

      // Build Photo cell paragraphs
      const targetPhotoIds = includeAllPhotos
        ? item.photoIds
        : item.photoIds.slice(0, 1);

      const photoParagraphs: Paragraph[] = [];
      for (const pid of targetPhotoIds) {
        const photo = photoMap.get(pid);
        if (!photo) continue;

        // Primary photo: crisp 168x168 px (~1.75" x 1.75"); multi-photo stacked: 156x130 px
        const fitted = includeAllPhotos && targetPhotoIds.length > 1
          ? fitImageDimensions(photo.width, photo.height, 156, 130)
          : fitImageDimensions(photo.width, photo.height, 168, 168);

        photoParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 20, after: 20 },
            children: [
              new ImageRun({
                type: 'jpg',
                data: photo.bytes,
                transformation: {
                  width: fitted.width,
                  height: fitted.height,
                },
              }),
            ],
          }),
        );
      }

      if (photoParagraphs.length === 0) {
        photoParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 80, after: 80 },
            children: [
              new TextRun({
                text: isUnassign ? 'No photo\n(Unassigned)' : 'Pending photo',
                italics: true,
                font: FONT,
                size: 17,
                color: '94A3B8',
              }),
            ],
          }),
        );
      } else if (!includeAllPhotos && item.photoIds.length > 1) {
        const extra = item.photoIds.length - 1;
        photoParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 20, after: 0 },
            children: [
              new TextRun({
                text: `+${extra} more ${extra === 1 ? 'photo' : 'photos'} in app`,
                italics: true,
                font: FONT,
                size: 15,
                color: '64748B',
              }),
            ],
          }),
        );
      }

      // Build Item Name & Notes paragraphs
      const descParagraphs: Paragraph[] = [
        new Paragraph({
          spacing: { before: 0, after: item.notes.trim() ? 40 : 20 },
          children: [
            new TextRun({
              text: item.name,
              bold: true,
              strike: isUnassign,
              font: FONT,
              size: 21,
              color: isUnassign ? '9F1239' : '0F172A',
            }),
          ],
        }),
      ];

      if (item.notes.trim()) {
        descParagraphs.push(
          new Paragraph({
            spacing: { before: 0, after: 20 },
            children: [
              new TextRun({
                text: `Notes: ${item.notes.trim()}`,
                font: FONT,
                size: 18,
                color: '334155',
              }),
            ],
          }),
        );
      }

      if (item.updatedBy?.trim()) {
        descParagraphs.push(
          new Paragraph({
            spacing: { before: 0, after: 0 },
            children: [
              new TextRun({
                text: `Updated by: ${item.updatedBy.trim()}`,
                font: FONT,
                size: 16,
                color: '64748B',
              }),
            ],
          }),
        );
      }

      rows.push(
        new TableRow({
          cantSplit: true,
          children: [
            makeCell(
              colWidths[0],
              [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: String(rowNum),
                      bold: true,
                      font: FONT,
                      size: 19,
                      color: '475569',
                    }),
                  ],
                }),
              ],
              { fill: st.rowTint },
            ),
            makeCell(colWidths[1], photoParagraphs, {
              fill: st.rowTint,
              margins: { top: 80, bottom: 80, left: 80, right: 80 },
            }),
            makeCell(colWidths[2], descParagraphs, { fill: st.rowTint }),
            makeCell(
              colWidths[3],
              [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: `${item.quantity} ${item.unit}`,
                      bold: true,
                      font: FONT,
                      size: 21,
                      color: '0F172A',
                    }),
                  ],
                }),
              ],
              { fill: st.rowTint },
            ),
            makeCell(
              colWidths[4],
              [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 20 },
                  children: [
                    new TextRun({
                      text: st.shortTitle,
                      bold: true,
                      font: FONT,
                      size: 19,
                      color: st.textColor,
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: st.subtitle,
                      font: FONT,
                      size: 15,
                      color: '475569',
                    }),
                  ],
                }),
              ],
              { fill: st.cellFill },
            ),
          ],
        }),
      );
    }
  }

  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: 14400, type: WidthType.DXA },
    columnWidths: colWidths,
    borders: TABLE_BORDERS,
    rows,
  });
}

export function buildInventoryDocxDocument(
  drawers: Drawer[],
  items: InventoryItem[],
  photoMap: Map<string, NormalizedDocxPhoto>,
  options: DocxReportOptions,
): Document {
  const sortedDrawers = [...drawers].sort((a, b) => a.code.localeCompare(b.code));
  const includedDrawerIds = new Set(sortedDrawers.map((d) => d.id));
  const activeItems = items.filter((i) => !i.archived && includedDrawerIds.has(i.drawerId));

  const areas = [...new Set(sortedDrawers.map((d) => d.area || 'GENERAL'))].sort();
  const levels = [...new Set(sortedDrawers.map((d) => d.level).filter(Boolean))].sort();
  const levelSpan =
    levels.length > 1 ? ` (${levels[0]}–${levels[levels.length - 1]})` : levels.length === 1 ? ` (${levels[0]})` : '';

  const title = options.title || 'OFFICE INVENTORY UPDATE REPORT';
  const subtitle =
    options.subtitle || `DrawerVault Live Audit — ${areas.join(', ')}${levelSpan}`;
  const preparedBy = options.preparedBy.trim() || 'Jericho';
  const liveAppUrl = options.liveAppUrl || 'https://inventoryoffice-dfacc.web.app';
  const generatedDate = options.generatedAt ?? new Date();
  const formattedDate = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(generatedDate);

  const photographedCount = activeItems.filter((i) => i.photoIds.length > 0).length;
  const statusCounts: Record<ItemStatus, number> = { '=': 0, '+': 0, '-': 0, '*': 0 };
  for (const item of activeItems) {
    statusCounts[item.status] += 1;
  }

  const children: Array<Paragraph | Table> = [
    // Title Banner Table
    new Table({
      layout: TableLayoutType.FIXED,
      width: { size: 14400, type: WidthType.DXA },
      columnWidths: [14400],
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: '0F172A' },
        bottom: { style: BorderStyle.NONE, size: 0, color: '0F172A' },
        left: { style: BorderStyle.NONE, size: 0, color: '0F172A' },
        right: { style: BorderStyle.NONE, size: 0, color: '0F172A' },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: '0F172A' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: '0F172A' },
      },
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            makeCell(
              14400,
              [
                new Paragraph({
                  spacing: { before: 0, after: 40 },
                  children: [
                    new TextRun({
                      text: title,
                      bold: true,
                      font: FONT,
                      size: 36,
                      color: 'FFFFFF',
                    }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 0, after: 60 },
                  children: [
                    new TextRun({
                      text: subtitle,
                      font: FONT,
                      size: 22,
                      color: '38BDF8',
                    }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: `Generated: ${formattedDate}   |   Prepared by: ${preparedBy}   |   Live App: ${liveAppUrl}`,
                      font: FONT,
                      size: 17,
                      color: 'CBD5E1',
                    }),
                  ],
                }),
              ],
              {
                fill: '0F172A',
                margins: { top: 180, bottom: 180, left: 220, right: 220 },
              },
            ),
          ],
        }),
      ],
    }),

    new Paragraph({
      spacing: { before: 160, after: 80 },
      children: [
        new TextRun({
          text: 'STATUS COLOR LEGEND',
          bold: true,
          font: FONT,
          size: 18,
          color: '475569',
        }),
      ],
    }),
    buildLegendBar(false),

    new Paragraph({
      spacing: { before: 180, after: 80 },
      children: [
        new TextRun({
          text: 'OVERALL INVENTORY SUMMARY',
          bold: true,
          font: FONT,
          size: 20,
          color: '0F172A',
        }),
      ],
    }),
    buildKpiTable(areas.length, sortedDrawers.length, activeItems.length, photographedCount, statusCounts),

    new Paragraph({
      spacing: { before: 180, after: 80 },
      children: [
        new TextRun({
          text: 'BREAKDOWN PER DRAWER',
          bold: true,
          font: FONT,
          size: 20,
          color: '0F172A',
        }),
      ],
    }),
    buildDrawerOverviewTable(sortedDrawers, activeItems),
  ];

  // Action Needed Summary Table (Para sa Ashai)
  const actionTable = buildActionNeededTable(sortedDrawers, activeItems);
  if (actionTable) {
    children.push(
      new Paragraph({
        pageBreakBefore: true,
        spacing: { before: 0, after: 40 },
        children: [
          new TextRun({
            text: 'ACTION NEEDED SUMMARY (PARA SA ASHAI)',
            bold: true,
            font: FONT,
            size: 24,
            color: '0F172A',
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 0, after: 100 },
        children: [
          new TextRun({
            text: 'Quick checklist of all items marked Tanggalin (-), Bagong Update (+), and Bagong Data (*).',
            font: FONT,
            size: 18,
            color: '475569',
          }),
        ],
      }),
      actionTable,
    );
  }

  // Per-OF & Per-Drawer Visual Tables
  for (const area of areas) {
    const areaDrawers = sortedDrawers.filter((d) => (d.area || 'GENERAL') === area);
    for (const drawer of areaDrawers) {
      const dItems = activeItems.filter((i) => i.drawerId === drawer.id);
      const dPhotos = dItems.filter((i) => i.photoIds.length > 0).length;
      const dCounts = STATUS_ORDER.map((s) => {
        const count = dItems.filter((i) => i.status === s).length;
        return count > 0 ? `${STATUS_STYLE[s].shortTitle}: ${count}` : null;
      })
        .filter(Boolean)
        .join('   ·   ');

      children.push(
        new Paragraph({
          pageBreakBefore: true,
          spacing: { before: 0, after: 60 },
          children: [
            new TextRun({
              text: `${area}  ▸  ${drawer.code}`,
              bold: true,
              font: FONT,
              size: 28,
              color: '0F172A',
            }),
            new TextRun({
              text: `    (${dItems.length} ${dItems.length === 1 ? 'item' : 'items'} · ${dPhotos}/${dItems.length} photographed)`,
              font: FONT,
              size: 19,
              color: '475569',
            }),
          ],
        }),
      );

      if (dCounts) {
        children.push(
          new Paragraph({
            spacing: { before: 0, after: 80 },
            children: [
              new TextRun({
                text: dCounts,
                bold: true,
                font: FONT,
                size: 17,
                color: '334155',
              }),
            ],
          }),
        );
      }

      children.push(
        buildLegendBar(true),
        new Paragraph({ spacing: { before: 0, after: 80 }, children: [] }),
        buildDrawerVisualTable(dItems, photoMap, options.includeAllPhotos),
      );
    }
  }

  return new Document({
    creator: preparedBy,
    title,
    description: subtitle,
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.LANDSCAPE,
              width: convertInchesToTwip(8.5),
              height: convertInchesToTwip(11),
            },
            margin: {
              top: convertInchesToTwip(0.5),
              right: convertInchesToTwip(0.5),
              bottom: convertInchesToTwip(0.5),
              left: convertInchesToTwip(0.5),
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `DrawerVault Office Inventory Report  ·  Prepared by ${preparedBy}  ·  Page `,
                    font: FONT,
                    size: 16,
                    color: '64748B',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: FONT,
                    size: 16,
                    color: '64748B',
                  }),
                  new TextRun({
                    text: ' of ',
                    font: FONT,
                    size: 16,
                    color: '64748B',
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    font: FONT,
                    size: 16,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
}
