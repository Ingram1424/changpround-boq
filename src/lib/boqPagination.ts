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

function countWrappedLines(text: string, charsPerLine: number): number {
  if (!text || !text.trim()) return 0;
  return text.split('\n').reduce((sum, line) => {
    const len = line.trim().length;
    return sum + Math.max(1, Math.ceil(len / charsPerLine));
  }, 0);
}

function estimateRowHeightMm(
  description: string,
  specification: string,
  isLongTitle: boolean
): number {
  const descLines = Math.max(1, countWrappedLines(description, isLongTitle ? 62 : 36));
  const specLines = specification ? countWrappedLines(specification, 36) : 0;
  // Base vertical padding (~2.0mm) + ~4.0mm per visual line at 9.5px-10px print font
  return Math.round((2.0 + (descLines + specLines) * 4.0) * 10) / 10;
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
      });
      return;
    }

    // Category heading row
    const headingText = formatDescriptionTitle(cat.name || '');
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
    });

    // Sub-item rows
    items.forEach((it: any, iIdx: number) => {
      const subItemCode = (it.itemCode || '').trim();
      const rawDesc = (it.description || '').trim();
      const isSelfSub =
        !subItemCode &&
        (rawDesc === (cat.name || '').trim() ||
          formatDescriptionTitle(rawDesc) === formatDescriptionTitle(cat.name || ''));
      const isSubSum =
        isSubtotalDesc(rawDesc) ||
        (!subItemCode && !isSelfSub && rawDesc !== '' && !/^\s*[-•]/.test(rawDesc));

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

  // Calibrated for A4 (297mm) with 10mm page margins
  // Continuation page: Header (~30) + Info (~28) + Thead (~15) + Continue bar (~7) + safety (~20) => ~176mm body
  const CONTINUATION_CAPACITY_MM = 176;
  // Last page (or single page): Header + Info + Thead + Subtotal + Totals (5 rows) + Signatures (~34) => ~112mm body
  const LAST_PAGE_CAPACITY_MM = Math.max(
    55,
    112 - (hasDiscountRow ? 5.5 : 0) - extraPaymentLines * 4.5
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
        spacerHeightMm: Math.max(6, Math.round(LAST_PAGE_CAPACITY_MM - totalHeight)),
      },
    ];
  }

  // Multi-page packing
  const rawPages: PrintableBoqRow[][] = [];
  let current: PrintableBoqRow[] = [];
  let currentHeight = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    // If adding this row exceeds continuation capacity, close current page
    if (current.length > 0 && currentHeight + row.heightMm > CONTINUATION_CAPACITY_MM) {
      // Orphan-heading protection: don't leave a category heading dangling alone at the bottom
      if (current[current.length - 1].type === 'category' && current.length > 1) {
        const orphan = current.pop()!;
        rawPages.push(current);
        current = [orphan, row];
        currentHeight = orphan.heightMm + row.heightMm;
      } else {
        rawPages.push(current);
        current = [row];
        currentHeight = row.heightMm;
      }
    } else {
      current.push(row);
      currentHeight += row.heightMm;
    }
  }

  if (current.length > 0) {
    rawPages.push(current);
  }

  // Ensure the final page has room for Subtotal + Totals + Signatures
  const lastIdx = rawPages.length - 1;
  const lastPageRows = rawPages[lastIdx];
  const lastHeight = sumHeight(lastPageRows);

  if (lastHeight > LAST_PAGE_CAPACITY_MM) {
    // Move trailing rows onto a new final page so the totals & signatures stay paired with items
    const movedToFinal: PrintableBoqRow[] = [];
    let remaining = [...lastPageRows];

    while (remaining.length > 1 && sumHeight(remaining) > CONTINUATION_CAPACITY_MM - 18) {
      const popped = remaining.pop()!;
      movedToFinal.unshift(popped);
    }

    // If nothing moved yet (because remaining fit in continuation capacity, just not last-page capacity),
    // move trailing items while keeping final page <= LAST_PAGE_CAPACITY_MM
    if (movedToFinal.length === 0) {
      while (remaining.length > 1) {
        const candidate = remaining[remaining.length - 1];
        if (sumHeight(movedToFinal) + candidate.heightMm > LAST_PAGE_CAPACITY_MM) {
          break;
        }
        movedToFinal.unshift(remaining.pop()!);
        // If we pulled the last item under a category heading, bring the heading too if it fits
        if (
          remaining.length > 1 &&
          remaining[remaining.length - 1].type === 'category' &&
          sumHeight(movedToFinal) + remaining[remaining.length - 1].heightMm <= LAST_PAGE_CAPACITY_MM
        ) {
          movedToFinal.unshift(remaining.pop()!);
        }
        // Stop once we have a clean set of rows on the final page (at least 2 items or ~35mm)
        if (movedToFinal.length >= 2 && sumHeight(movedToFinal) >= 24) {
          break;
        }
      }
    } else {
      // Prevent orphan heading at the end of remaining
      if (
        remaining.length > 1 &&
        remaining[remaining.length - 1].type === 'category' &&
        sumHeight(movedToFinal) + remaining[remaining.length - 1].heightMm <= LAST_PAGE_CAPACITY_MM
      ) {
        movedToFinal.unshift(remaining.pop()!);
      }
    }

    if (movedToFinal.length > 0 && sumHeight(movedToFinal) <= LAST_PAGE_CAPACITY_MM) {
      rawPages[lastIdx] = remaining;
      rawPages.push(movedToFinal);
    } else {
      // Fallback: place summary/signatures cleanly on its own final sheet
      rawPages.push([]);
    }
  }

  return rawPages.map((pageRows, idx) => {
    const isLast = idx === rawPages.length - 1;
    const used = sumHeight(pageRows);
    const cap = isLast ? LAST_PAGE_CAPACITY_MM : CONTINUATION_CAPACITY_MM;
    return {
      rows: pageRows,
      isLastPage: isLast,
      spacerHeightMm: Math.max(isLast ? 6 : 4, Math.round(cap - used)),
    };
  });
}
