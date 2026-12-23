import { CellColorMap, decodeBoqItemMeta } from './excelBoqMapper';

export interface PrintableBoqRow {
  key: string;
  type: 'single' | 'category' | 'item';
  itemCode: string;
  description: string;
  specification: string;
  isLongTitle: boolean;
  isSelfSub: boolean;
  hasSubCode: boolean;
  isBold?: boolean;
  isSubtotal?: boolean;
  unit: string;
  quantity: number;
  materialPrice: number;
  materialAmount: number;
  laborPrice: number;
  laborAmount: number;
  rowTotal: number;
  heightMm: number;
  cellColors?: CellColorMap;
}

export interface BoqPageSlice {
  rows: PrintableBoqRow[];
  isLastPage: boolean;
  spacerHeightMm: number;
}

export function formatDescriptionTitle(text: string): string {
  if (!text) return '';
  return text.replace(/^\d+(\.\d+)?[\s.\-:]*/, '').trim();
}

function getVisualLength(text: string): number {
  if (!text) return 0;
  // Strip Thai combining marks (above/below vowels & tone marks) so visual width isn't over-counted
  return text.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '').length;
}

function countWrappedLines(text: string, charsPerLine: number): number {
  if (!text || !text.trim()) return 0;
  return text.split('\n').reduce((sum, line) => {
    const len = getVisualLength(line.trim());
    return sum + Math.max(1, Math.ceil(len / charsPerLine));
  }, 0);
}

function estimateRowHeightMm(
  description: string,
  specification: string,
  isLongTitle: boolean
): number {
  const descLines = Math.max(1, countWrappedLines(description, isLongTitle ? 72 : 46));
  const specLines = specification ? countWrappedLines(specification, 46) : 0;
  // Base vertical padding (~2.0mm) + ~3.8mm per visual line at 9.5px-10px print font
  return Math.round((2.0 + (descLines + specLines) * 3.8) * 10) / 10;
}

function isSubtotalDesc(text: string): boolean {
  const cleaned = (text || '').replace(/^[\s\-•]+/, '').trim();
  return cleaned.startsWith('รวม');
}

export function flattenBoqCategories(categories: any[]): {
  rows: PrintableBoqRow[];
  totalMaterial: number;
  totalLabour: number;
  itemsSubtotal: number;
} {
  const rows: PrintableBoqRow[] = [];
  let totalMaterial = 0;
  let totalLabour = 0;
  let itemsSubtotal = 0;
  let secMat = 0;
  let secLab = 0;
  let secTotal = 0;

  (categories || []).forEach((cat: any, cIdx: number) => {
    const items = cat.items || [];
    const catItemCode =
      cat.itemCode !== undefined && cat.itemCode !== null
        ? String(cat.itemCode)
        : String(cIdx + 1);
    const firstSubCode = (items[0]?.itemCode || '').trim();
    const firstHasDistinctSubCode =
      Boolean(firstSubCode) && firstSubCode !== catItemCode.trim();

    const isSingleItemCategory =
      items.length === 1 &&
      !firstHasDistinctSubCode &&
      (cat.name?.trim() === items[0].description?.trim() ||
        items[0].description?.trim().includes(cat.name?.trim()) ||
        cat.name?.trim().includes(items[0].description?.trim()) ||
        formatDescriptionTitle(cat.name) === formatDescriptionTitle(items[0].description) ||
        !items[0].description?.trim());

    if (isSingleItemCategory) {
      const it = items[0];
      const q = Number(it.quantity) || 0;
      const mPrice = Number(it.materialPrice) || 0;
      const lPrice = Number(it.laborPrice) || 0;
      const mAmt =
        it.materialAmount !== undefined && it.materialAmount !== null
          ? Number(it.materialAmount)
          : q * mPrice;
      const lAmt =
        it.laborAmount !== undefined && it.laborAmount !== null
          ? Number(it.laborAmount)
          : q * lPrice;
      const rowTotal = mAmt + lAmt > 0 ? mAmt + lAmt : Number(it.amount) || 0;

      const displayDesc = formatDescriptionTitle(cat.name || it.description);
      const spec = (it.specification || '').trim();
      const isSubSum = isSubtotalDesc(displayDesc);

      if (isSubSum) {
        rows.push({
          key: `single-${cat.id || cIdx}`,
          type: 'single',
          itemCode: catItemCode,
          description: displayDesc,
          specification: spec,
          isLongTitle: false,
          isSelfSub: false,
          hasSubCode: false,
          isBold: true,
          isSubtotal: true,
          unit: '',
          quantity: 0,
          materialPrice: 0,
          materialAmount: secMat,
          laborPrice: 0,
          laborAmount: secLab,
          rowTotal: secTotal,
          heightMm: estimateRowHeightMm(displayDesc, spec, false),
        });
        secMat = 0;
        secLab = 0;
        secTotal = 0;
        return;
      }

      totalMaterial += mAmt;
      totalLabour += lAmt;
      itemsSubtotal += rowTotal;
      secMat += mAmt;
      secLab += lAmt;
      secTotal += rowTotal;

      rows.push({
        key: `single-${cat.id || cIdx}`,
        type: 'single',
        itemCode: catItemCode,
        description: displayDesc,
        specification: spec,
        isLongTitle: false,
        isSelfSub: false,
        hasSubCode: false,
        isBold: true,
        isSubtotal: false,
        unit: it.unit || '',
        quantity: q,
        materialPrice: mPrice,
        materialAmount: mAmt,
        laborPrice: lPrice,
        laborAmount: lAmt,
        rowTotal,
        heightMm: estimateRowHeightMm(displayDesc, spec, false),
        cellColors: decodeBoqItemMeta(it.notes).cellColors,
      });
      return;
    }

    const headingText = formatDescriptionTitle(cat.name || '');
    const firstIsSelfHeader =
      items.length > 0 &&
      !firstHasDistinctSubCode &&
      Boolean(headingText) &&
      !isSubtotalDesc(items[0].description || '') &&
      (items[0].description?.trim() === (cat.name || '').trim() ||
        formatDescriptionTitle(items[0].description || '') === headingText);

    if (firstIsSelfHeader) {
      const it = items[0];
      const q = Number(it.quantity) || 0;
      const mPrice = Number(it.materialPrice) || 0;
      const lPrice = Number(it.laborPrice) || 0;
      const mAmt =
        it.materialAmount !== undefined && it.materialAmount !== null
          ? Number(it.materialAmount)
          : q * mPrice;
      const lAmt =
        it.laborAmount !== undefined && it.laborAmount !== null
          ? Number(it.laborAmount)
          : q * lPrice;
      const rowTotal = mAmt + lAmt > 0 ? mAmt + lAmt : Number(it.amount) || 0;

      totalMaterial += mAmt;
      totalLabour += lAmt;
      itemsSubtotal += rowTotal;
      secMat += mAmt;
      secLab += lAmt;
      secTotal += rowTotal;

      const spec = (it.specification || '').trim();
      rows.push({
        key: `cat-${cat.id || cIdx}`,
        type: 'single',
        itemCode: catItemCode,
        description: headingText,
        specification: spec,
        isLongTitle: (cat.name || '').length > 45 && q === 0 && mPrice === 0 && lPrice === 0 && rowTotal === 0,
        isSelfSub: true,
        hasSubCode: false,
        isBold: true,
        isSubtotal: false,
        unit: it.unit || '',
        quantity: q,
        materialPrice: mPrice,
        materialAmount: mAmt,
        laborPrice: lPrice,
        laborAmount: lAmt,
        rowTotal,
        heightMm: estimateRowHeightMm(headingText, spec, false),
        cellColors: decodeBoqItemMeta(it.notes).cellColors,
      });
    } else {
      // Category heading row
      const isLongTitle = (cat.name || '').length > 45;
      rows.push({
        key: `cat-${cat.id || cIdx}`,
        type: 'category',
        itemCode: catItemCode,
        description: headingText,
        specification: '',
        isLongTitle,
        isSelfSub: false,
        hasSubCode: false,
        unit: '',
        quantity: 0,
        materialPrice: 0,
        materialAmount: 0,
        laborPrice: 0,
        laborAmount: 0,
        rowTotal: 0,
        heightMm: estimateRowHeightMm(headingText, '', isLongTitle),
        cellColors: decodeBoqItemMeta(items[0]?.notes).catColors,
      });
    }

    // Sub-item rows
    const subItems = firstIsSelfHeader ? items.slice(1) : items;
    subItems.forEach((it: any, iIdx: number) => {
      const subItemCode = (it.itemCode || '').trim();
      const rawDesc = (it.description || '').trim();
      const isSelfSub =
        !subItemCode &&
        (rawDesc === (cat.name || '').trim() ||
          formatDescriptionTitle(rawDesc) === formatDescriptionTitle(cat.name || ''));
      const isSubSum = isSubtotalDesc(rawDesc);

      if (isSubSum) {
        const displayDesc = rawDesc.replace(/^[\s\-•]+/, '').trim();
        const spec = (it.specification || '').trim();
        rows.push({
          key: `item-${it.id || `${cIdx}-${iIdx}`}`,
          type: 'item',
          itemCode: subItemCode,
          description: displayDesc,
          specification: spec,
          isLongTitle: false,
          isSelfSub: false,
          hasSubCode: Boolean(subItemCode),
          isBold: true,
          isSubtotal: true,
          unit: '',
          quantity: 0,
          materialPrice: 0,
          materialAmount: secMat,
          laborPrice: 0,
          laborAmount: secLab,
          rowTotal: secTotal,
          heightMm: estimateRowHeightMm(displayDesc, spec, false),
        });
        secMat = 0;
        secLab = 0;
        secTotal = 0;
        return;
      }

      const q = Number(it.quantity) || 0;
      const mPrice = Number(it.materialPrice) || 0;
      const lPrice = Number(it.laborPrice) || 0;
      const mAmt =
        it.materialAmount !== undefined && it.materialAmount !== null
          ? Number(it.materialAmount)
          : q * mPrice;
      const lAmt =
        it.laborAmount !== undefined && it.laborAmount !== null
          ? Number(it.laborAmount)
          : q * lPrice;
      const rowTotal = mAmt + lAmt > 0 ? mAmt + lAmt : Number(it.amount) || 0;

      totalMaterial += mAmt;
      totalLabour += lAmt;
      itemsSubtotal += rowTotal;
      secMat += mAmt;
      secLab += lAmt;
      secTotal += rowTotal;

      const cleanedDesc = rawDesc.replace(/^[\s\-•]+/, '').trim();
      const displayDesc = isSelfSub
        ? rawDesc
        : subItemCode
          ? cleanedDesc || rawDesc
          : cleanedDesc
            ? `- ${cleanedDesc}`
            : '';
      const spec = (it.specification || '').trim();

      rows.push({
        key: `item-${it.id || `${cIdx}-${iIdx}`}`,
        type: 'item',
        itemCode: subItemCode,
        description: displayDesc,
        specification: spec,
        isLongTitle: false,
        isSelfSub,
        hasSubCode: Boolean(subItemCode),
        isBold: isSelfSub || Boolean(subItemCode),
        isSubtotal: false,
        unit: it.unit || '',
        quantity: q,
        materialPrice: mPrice,
        materialAmount: mAmt,
        laborPrice: lPrice,
        laborAmount: lAmt,
        rowTotal,
        heightMm: estimateRowHeightMm(displayDesc, spec, false),
        cellColors: decodeBoqItemMeta(it.notes).cellColors,
      });
    });
  });

  return {
    rows,
    totalMaterial,
    totalLabour,
    itemsSubtotal,
  };
}

/**
 * Splits flattened BOQ rows into A4 pages so:
 * - Short BOQs stay strictly 1 single A4 page with vertical lines stretching cleanly to the bottom.
 * - Long BOQs split neatly across multiple A4 pages with repeated header/table header,
 *   no orphaned category headings at page bottom, and totals + signature block strictly on the last page.
 */
export function paginateBoqRows(
  rows: PrintableBoqRow[],
  options?: { extraPaymentLines?: number; hasDiscountRow?: boolean }
): BoqPageSlice[] {
  const extraPaymentLines = Math.max(0, options?.extraPaymentLines || 0);
  const hasDiscountRow = Boolean(options?.hasDiscountRow);

  // Calibrated for A4 (297mm) with 8-10mm page margins
  // Continuation page: Header + Info + Thead => ~198mm body
  const CONTINUATION_CAPACITY_MM = 198;
  // Last page (or single page): Header + Info + Thead + Subtotal + Totals (4 rows) + Remarks + Signatures => ~124mm body
  const LAST_PAGE_CAPACITY_MM = Math.max(
    60,
    124 - (hasDiscountRow ? 5.5 : 0) - extraPaymentLines * 4.5
  );

  const sumHeight = (list: PrintableBoqRow[]) =>
    list.reduce((acc, r) => acc + r.heightMm, 0);

  if (rows.length === 0) {
    return [
      {
        rows: [],
        isLastPage: true,
        spacerHeightMm: Math.max(12, Math.round(LAST_PAGE_CAPACITY_MM - 10)),
      },
    ];
  }

  const totalHeight = sumHeight(rows);
  if (totalHeight <= LAST_PAGE_CAPACITY_MM) {
    return [
      {
        rows,
        isLastPage: true,
        spacerHeightMm: Math.max(4, Math.round(LAST_PAGE_CAPACITY_MM - totalHeight)),
      },
    ];
  }

  // Group rows into atomic sections (each category/numbered-heading + its sub-items + yellow subtotal)
  // so a heading and its items stay on the same page; if it doesn't fit, move the whole group to the next page.
  const groups: PrintableBoqRow[][] = [];
  let pendingBareCategory: PrintableBoqRow | null = null;

  for (const row of rows) {
    const isNumberedHeading =
      row.type === 'category' || row.type === 'single' || Boolean((row.itemCode || '').trim());

    if (row.type === 'category' && groups.length === 0 && !pendingBareCategory) {
      pendingBareCategory = row;
      continue;
    }

    if (row.type === 'category') {
      if (pendingBareCategory) {
        groups.push([pendingBareCategory]);
      }
      pendingBareCategory = row;
    } else if (isNumberedHeading) {
      if (pendingBareCategory) {
        groups.push([pendingBareCategory, row]);
        pendingBareCategory = null;
      } else {
        groups.push([row]);
      }
    } else {
      if (pendingBareCategory) {
        groups.push([pendingBareCategory, row]);
        pendingBareCategory = null;
      } else if (groups.length === 0) {
        groups.push([row]);
      } else {
        groups[groups.length - 1].push(row);
      }
    }
  }
  if (pendingBareCategory) {
    groups.push([pendingBareCategory]);
  }

  // Multi-page packing by whole groups
  const rawPageGroups: PrintableBoqRow[][][] = [];
  let currentGroups: PrintableBoqRow[][] = [];
  let currentHeight = 0;

  for (const grp of groups) {
    const grpHeight = sumHeight(grp);

    if (currentGroups.length > 0 && currentHeight + grpHeight > CONTINUATION_CAPACITY_MM) {
      rawPageGroups.push(currentGroups);
      currentGroups = [];
      currentHeight = 0;
    }

    // If a single group by itself exceeds CONTINUATION_CAPACITY_MM, split only that oversized group
    if (grpHeight > CONTINUATION_CAPACITY_MM && currentGroups.length === 0) {
      let chunk: PrintableBoqRow[] = [];
      let chunkH = 0;
      for (const r of grp) {
        if (chunk.length > 0 && chunkH + r.heightMm > CONTINUATION_CAPACITY_MM) {
          rawPageGroups.push([chunk]);
          chunk = [r];
          chunkH = r.heightMm;
        } else {
          chunk.push(r);
          chunkH += r.heightMm;
        }
      }
      if (chunk.length > 0) {
        currentGroups = [chunk];
        currentHeight = chunkH;
      }
    } else {
      currentGroups.push(grp);
      currentHeight += grpHeight;
    }
  }

  if (currentGroups.length > 0) {
    rawPageGroups.push(currentGroups);
  }

  // Ensure the final page has room for Subtotal + Totals + Signatures, moving whole groups if needed
  const lastIdx = rawPageGroups.length - 1;
  const lastGroups = rawPageGroups[lastIdx];
  const lastHeight = lastGroups.reduce((acc, g) => acc + sumHeight(g), 0);

  if (lastHeight > LAST_PAGE_CAPACITY_MM) {
    const movedGroups: PrintableBoqRow[][] = [];
    const remainingGroups = [...lastGroups];

    while (remainingGroups.length > 1) {
      const candidate = remainingGroups[remainingGroups.length - 1];
      const movedH = movedGroups.reduce((acc, g) => acc + sumHeight(g), 0);
      if (movedH + sumHeight(candidate) > LAST_PAGE_CAPACITY_MM && movedGroups.length > 0) {
        break;
      }
      if (movedH + sumHeight(candidate) > LAST_PAGE_CAPACITY_MM) {
        break;
      }
      movedGroups.unshift(remainingGroups.pop()!);
      const remH = remainingGroups.reduce((acc, g) => acc + sumHeight(g), 0);
      if (remH <= CONTINUATION_CAPACITY_MM - 12 && movedGroups.length >= 1) {
        // Keep moving if remaining still fits comfortably and moved page still has room
        if (movedGroups.reduce((acc, g) => acc + sumHeight(g), 0) >= 20) {
          break;
        }
      }
    }

    const movedTotalH = movedGroups.reduce((acc, g) => acc + sumHeight(g), 0);
    if (movedGroups.length > 0 && movedTotalH <= LAST_PAGE_CAPACITY_MM) {
      rawPageGroups[lastIdx] = remainingGroups;
      rawPageGroups.push(movedGroups);
    } else {
      rawPageGroups.push([]);
    }
  }

  const rawPages: PrintableBoqRow[][] = rawPageGroups.map((pg) => pg.flat());

  return rawPages.map((pageRows, idx) => {
    const isLast = idx === rawPages.length - 1;
    // Drop trailing blank separator rows at the bottom of continuation pages
    const cleanedRows = !isLast ? [...pageRows] : pageRows;
    while (
      !isLast &&
      cleanedRows.length > 0 &&
      !cleanedRows[cleanedRows.length - 1].description &&
      !cleanedRows[cleanedRows.length - 1].itemCode &&
      cleanedRows[cleanedRows.length - 1].rowTotal === 0
    ) {
      cleanedRows.pop();
    }
    const used = sumHeight(cleanedRows);
    const cap = isLast ? LAST_PAGE_CAPACITY_MM : CONTINUATION_CAPACITY_MM;
    const remaining = Math.round(cap - used);
    return {
      rows: cleanedRows,
      isLastPage: isLast,
      spacerHeightMm: Math.max(0, remaining),
    };
  });
}
