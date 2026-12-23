import { ExcelBoqRow, createEmptyExcelRow } from '@/components/ExcelBoqGrid';

export type CellColorMap = Record<string, { bg?: string; text?: string }>;

const META_PREFIX = '__BOQ_META__:';

export function encodeBoqItemMeta(meta: { cellColors?: CellColorMap; catColors?: CellColorMap }): string {
  const hasCell = meta.cellColors && Object.keys(meta.cellColors).length > 0;
  const hasCat = meta.catColors && Object.keys(meta.catColors).length > 0;
  if (!hasCell && !hasCat) return '';
  return `${META_PREFIX}${JSON.stringify({
    ...(hasCell ? { cellColors: meta.cellColors } : {}),
    ...(hasCat ? { catColors: meta.catColors } : {}),
  })}`;
}

export function decodeBoqItemMeta(notes?: string | null): {
  cellColors?: CellColorMap;
  catColors?: CellColorMap;
} {
  if (!notes || !notes.startsWith(META_PREFIX)) return {};
  try {
    const parsed = JSON.parse(notes.slice(META_PREFIX.length));
    return {
      cellColors: parsed?.cellColors,
      catColors: parsed?.catColors,
    };
  } catch {
    return {};
  }
}

export interface MappedBoqItem {
  id?: string;
  itemNo: number;
  itemCode?: string | null;
  description: string;
  specification: string;
  unit: string;
  quantity: number;
  materialPrice: number;
  materialAmount: number;
  laborPrice: number;
  laborAmount: number;
  unitPrice: number;
  amount: number;
  notes: string;
}

export interface MappedCategory {
  itemCode?: string | null;
  name: string;
  items: MappedBoqItem[];
}

function parseNum(val: unknown): number {
  const cleaned = String(val ?? '').replace(/,/g, '').trim();
  const n = Number(cleaned);
  return isNaN(n) ? 0 : n;
}

function stripNumberPrefix(text: string): string {
  return (text || '').replace(/^\d+(\.\d+)?[\s.\-:]*/, '').trim();
}

export function formatSubItemWithDash(text: string): string {
  const trimmed = (text || '').trim();
  if (!trimmed || trimmed === '-') return '';
  const cleaned = trimmed.replace(/^[\s\-•]+/, '').trim();
  return cleaned ? `- ${cleaned}` : '';
}

export function stripSubItemDash(text: string): string {
  return (text || '').replace(/^[\s\-•]+/, '').trim();
}

export function isSubtotalDescription(text: string, _itemCode?: string | null): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  const cleaned = trimmed.replace(/^[\s\-•]+/, '').trim();
  return cleaned.startsWith('รวม');
}

function buildBoqItem(
  itemNo: number,
  description: string,
  row: ExcelBoqRow,
  defaultQty = 0,
  itemCode?: string,
  catColors?: CellColorMap
): MappedBoqItem {
  const resolvedCode = itemCode !== undefined ? itemCode : (row.itemCode ?? '').trim();
  const isSubtotal = isSubtotalDescription(description, resolvedCode);
  const q = isSubtotal ? 0 : row.quantity.trim() !== '' ? parseNum(row.quantity) : defaultQty;
  const m = isSubtotal ? 0 : parseNum(row.materialPrice);
  const l = isSubtotal ? 0 : parseNum(row.laborPrice);
  const mAmt = Math.round(q * m * 100) / 100;
  const lAmt = Math.round(q * l * 100) / 100;
  const unitPrice = Math.round((m + l) * 100) / 100;
  const amount = Math.round((mAmt + lAmt) * 100) / 100;

  return {
    itemNo,
    itemCode: itemCode !== undefined ? itemCode : (row.itemCode ?? '').trim(),
    description,
    specification: '',
    unit: isSubtotal ? '' : row.unit.trim(),
    quantity: q,
    materialPrice: m,
    materialAmount: mAmt,
    laborPrice: l,
    laborAmount: lAmt,
    unitPrice,
    amount,
    notes: encodeBoqItemMeta({ cellColors: row.cellColors, catColors }),
  };
}

/**
 * Converts spreadsheet rows from ExcelBoqGrid into structured categories/items
 * compatible with the document API and PDF print renderer.
 */
export function excelRowsToCategories(rows: ExcelBoqRow[]): MappedCategory[] {
  const isRowNonEmpty = (r: ExcelBoqRow) =>
    stripSubItemDash(r.description) !== '' ||
    parseNum(r.materialPrice) > 0 ||
    parseNum(r.laborPrice) > 0;

  let lastNonEmptyIdx = -1;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (isRowNonEmpty(rows[i])) {
      lastNonEmptyIdx = i;
      break;
    }
  }

  if (lastNonEmptyIdx === -1) {
    return [
      {
        itemCode: '1',
        name: 'หมวดงานที่ 1',
        items: [
          {
            itemNo: 1,
            itemCode: '',
            description: '',
            specification: '',
            unit: '',
            quantity: 0,
            materialPrice: 0,
            materialAmount: 0,
            laborPrice: 0,
            laborAmount: 0,
            unitPrice: 0,
            amount: 0,
            notes: '',
          },
        ],
      },
    ];
  }

  // Preserve intentional blank separator rows (e.g. blank rows after yellow subtotal rows)
  const keptRows: ExcelBoqRow[] = [];
  for (let i = 0; i <= lastNonEmptyIdx; i++) {
    const r = rows[i];
    if (isRowNonEmpty(r)) {
      keptRows.push(r);
    } else if (keptRows.length > 0 && r.rowType === 'item' && (r.description || '').trim() === '') {
      keptRows.push(r);
    }
  }

  const groups: { catRow: ExcelBoqRow | null; subItems: ExcelBoqRow[] }[] = [];

  for (const r of keptRows) {
    if (r.rowType === 'category') {
      groups.push({ catRow: r, subItems: [] });
    } else {
      if (groups.length === 0) {
        groups.push({ catRow: null, subItems: [r] });
      } else {
        groups[groups.length - 1].subItems.push(r);
      }
    }
  }

  return groups.map((g, gIdx) => {
    const catName = g.catRow
      ? stripSubItemDash(g.catRow.description) || `หมวดงานที่ ${gIdx + 1}`
      : 'รายการงานและอุปกรณ์';
    const catCode = g.catRow ? (g.catRow.itemCode ?? '').trim() : '';

    if (g.subItems.length === 0 && g.catRow) {
      return {
        itemCode: catCode,
        name: catName,
        items: [buildBoqItem(1, catName, g.catRow, 0, catCode)],
      };
    }

    const items: MappedBoqItem[] = [];
    const catHasSelfPrices =
      g.catRow &&
      (parseNum(g.catRow.materialPrice) > 0 || parseNum(g.catRow.laborPrice) > 0);
    if (catHasSelfPrices && g.catRow) {
      items.push(buildBoqItem(1, catName, g.catRow, 0, catCode));
    }

    g.subItems.forEach((sub, sIdx) => {
      const subCode = (sub.itemCode ?? '').trim();
      const isSubSum = isSubtotalDescription(sub.description, subCode);
      const formattedDesc =
        subCode || isSubSum
          ? stripSubItemDash(sub.description) || sub.description.trim()
          : sub.description.trim();
      const attachCatColors =
        !catHasSelfPrices && sIdx === 0 ? g.catRow?.cellColors : undefined;
      items.push(buildBoqItem(items.length + 1, formattedDesc, sub, 0, subCode, attachCatColors));
    });

    return {
      itemCode: catCode,
      name: catName,
      items,
    };
  });
}

/**
 * Converts structured categories/items (from DB or templates) into flat rows
 * for editing inside ExcelBoqGrid.
 */
export function categoriesToExcelRows(
  categories: { itemCode?: string | null; name: string; items: Partial<MappedBoqItem>[] }[]
): ExcelBoqRow[] {
  if (!categories || categories.length === 0) {
    return [createEmptyExcelRow('category', '1'), createEmptyExcelRow('item', '')];
  }

  const rows: ExcelBoqRow[] = [];
  let uid = 0;
  let legacyCatCounter = 0;
  const nextId = () => `mapped_${Date.now()}_${++uid}`;

  for (const cat of categories) {
    const items = cat.items || [];
    const catTitle = (cat.name || '').trim();
    const catCode =
      cat.itemCode !== undefined && cat.itemCode !== null
        ? cat.itemCode
        : String(++legacyCatCounter);

    const firstItemCode = (items[0]?.itemCode ?? '').trim();
    const firstHasDistinctSubCode = Boolean(firstItemCode) && firstItemCode !== catCode.trim();

    const isSingleItemCategory =
      items.length === 1 &&
      !firstHasDistinctSubCode &&
      (!items[0].description?.trim() ||
        items[0].description.trim() === catTitle ||
        stripNumberPrefix(catTitle) === stripNumberPrefix(items[0].description));

    if (isSingleItemCategory) {
      const it = items[0];
      const fullDesc = [catTitle || it.description || '', it.specification?.trim() || '']
        .filter(Boolean)
        .join('\n');
      const meta = decodeBoqItemMeta(it.notes);

      rows.push({
        id: nextId(),
        rowType: 'category',
        itemCode: catCode,
        description: fullDesc,
        unit: it.unit || '',
        quantity: it.quantity ? String(it.quantity) : '',
        materialPrice: it.materialPrice ? String(it.materialPrice) : '',
        laborPrice: it.laborPrice ? String(it.laborPrice) : '',
        ...(meta.cellColors ? { cellColors: meta.cellColors } : {}),
      });
    } else {
      const firstIsSelfHeader =
        items.length > 0 &&
        !firstHasDistinctSubCode &&
        Boolean(catTitle) &&
        items[0].description?.trim() === catTitle;

      const headerIt = firstIsSelfHeader ? items[0] : null;
      const firstMeta = decodeBoqItemMeta(items[0]?.notes);
      const headerColors = firstIsSelfHeader ? firstMeta.cellColors : firstMeta.catColors;

      rows.push({
        id: nextId(),
        rowType: 'category',
        itemCode: catCode,
        description: catTitle,
        unit: headerIt?.unit || '',
        quantity: headerIt?.quantity ? String(headerIt.quantity) : '',
        materialPrice: headerIt?.materialPrice ? String(headerIt.materialPrice) : '',
        laborPrice: headerIt?.laborPrice ? String(headerIt.laborPrice) : '',
        ...(headerColors ? { cellColors: headerColors } : {}),
      });

      const subItemsList = firstIsSelfHeader ? items.slice(1) : items;
      for (const it of subItemsList) {
        const fullDesc = [it.description?.trim() || '', it.specification?.trim() || '']
          .filter(Boolean)
          .join('\n');
        const subCode = (it.itemCode ?? '').trim();
        const meta = decodeBoqItemMeta(it.notes);

        rows.push({
          id: nextId(),
          rowType: 'item',
          itemCode: subCode,
          description:
            subCode || isSubtotalDescription(fullDesc, subCode)
              ? stripSubItemDash(fullDesc) || fullDesc
              : fullDesc,
          unit: it.unit || '',
          quantity: it.quantity ? String(it.quantity) : '',
          materialPrice: it.materialPrice ? String(it.materialPrice) : '',
          laborPrice: it.laborPrice ? String(it.laborPrice) : '',
          ...(meta.cellColors ? { cellColors: meta.cellColors } : {}),
        });
      }
    }
  }

  return rows.length > 0
    ? rows
    : [createEmptyExcelRow('category', '1'), createEmptyExcelRow('item', '')];
}
