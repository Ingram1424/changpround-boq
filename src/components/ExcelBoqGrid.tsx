'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  ClipboardPaste,
  CornerDownLeft,
  ListTree,
  ListOrdered,
  FolderPlus,
  Sparkles,
  Download,
  Calculator,
  Check,
  PaintBucket,
  GripVertical,
} from 'lucide-react';

export interface ExcelBoqRow {
  id: string;
  rowType: 'category' | 'item';
  itemCode?: string;
  description: string;
  unit: string;
  quantity: string; // keep as string while editing for natural Excel typing
  materialPrice: string;
  laborPrice: string;
  cellColors?: Record<string, { bg?: string; text?: string }>;
  internalNote?: string;
}

interface ExcelBoqGridProps {
  rows: ExcelBoqRow[];
  onChange: (rows: ExcelBoqRow[]) => void;
  showRowTypeColumn?: boolean;
  showInternalNoteColumn?: boolean;
  /** Render flush inside a parent sheet card (no own rounded border or shadow). */
  embedded?: boolean;
}

const EXCEL_THEME_COLORS: string[][] = [
  ['#ffffff', '#000000', '#e7e6e6', '#44546a', '#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'],
  ['#f2f2f2', '#7f7f7f', '#d0cece', '#d6dce4', '#d9e1f2', '#fce4d6', '#ededed', '#fff2cc', '#ddebf7', '#e2efda'],
  ['#d9d9d9', '#595959', '#aeaaaa', '#acb9ca', '#b4c6e7', '#f8cbad', '#dbdbdb', '#ffe699', '#bdd7ee', '#c6e0b4'],
  ['#bfbfbf', '#3f3f3f', '#757171', '#8497b0', '#8ea9db', '#f4b084', '#c9c9c9', '#ffd966', '#9bc2e6', '#a9d08e'],
  ['#a6a6a6', '#262626', '#3a3838', '#333f4f', '#305496', '#c65911', '#7b7b7b', '#bf8f00', '#2f75b5', '#548235'],
  ['#808080', '#0c0c0c', '#161616', '#222b35', '#203764', '#833c0c', '#525252', '#806000', '#1f4e78', '#375623'],
];

const EXCEL_STANDARD_COLORS: { hex: string; name: string }[] = [
  { hex: '#c00000', name: 'แดงเข้ม' },
  { hex: '#ff0000', name: 'แดง' },
  { hex: '#ffc000', name: 'ส้มเหลือง' },
  { hex: '#ffff00', name: 'เหลือง' },
  { hex: '#92d050', name: 'เขียวอ่อน' },
  { hex: '#00b050', name: 'เขียว' },
  { hex: '#00b0f0', name: 'ฟ้า' },
  { hex: '#0070c0', name: 'น้ำเงิน' },
  { hex: '#002060', name: 'กรมท่า' },
  { hex: '#7030a0', name: 'ม่วง' },
];

type ColKey =
  | 'items'
  | 'description'
  | 'quantity'
  | 'unit'
  | 'materialPrice'
  | 'materialAmount'
  | 'laborPrice'
  | 'laborAmount'
  | 'total';

const COLUMNS: {
  key: ColKey;
  letter: string;
  label: string;
  editable: boolean;
  align: 'left' | 'center' | 'right';
}[] = [
  { key: 'items', letter: 'A', label: 'ลำดับ', editable: true, align: 'center' },
  { key: 'description', letter: 'B', label: 'รายการ / รายละเอียด', editable: true, align: 'left' },
  { key: 'quantity', letter: 'C', label: 'จำนวน', editable: true, align: 'center' },
  { key: 'unit', letter: 'D', label: 'หน่วย', editable: true, align: 'center' },
  { key: 'materialPrice', letter: 'E', label: 'ค่าวัสดุ (ราคา/หน่วย)', editable: true, align: 'right' },
  { key: 'materialAmount', letter: 'F', label: 'รวมค่าวัสดุ', editable: false, align: 'right' },
  { key: 'laborPrice', letter: 'G', label: 'ค่าแรง (ราคา/หน่วย)', editable: true, align: 'right' },
  { key: 'laborAmount', letter: 'H', label: 'รวมค่าแรง', editable: false, align: 'right' },
  { key: 'total', letter: 'I', label: 'ราคารวม', editable: false, align: 'right' },
];

const EDITABLE_COL_INDICES = COLUMNS.map((c, idx) => (c.editable ? idx : -1)).filter((i) => i !== -1);

function isSubtotalDesc(text: string): boolean {
  const cleaned = (text || '').replace(/^[\s\-•]+/, '').trim();
  return cleaned.startsWith('รวม');
}

function isYellowSummaryRow(
  _rowType: 'category' | 'item',
  _itemCode: string | undefined,
  description: string
): boolean {
  const trimmed = (description || '').trim();
  if (!trimmed) return false;
  return isSubtotalDesc(trimmed);
}

export function createEmptyExcelRow(
  rowType: 'category' | 'item' = 'item',
  itemCode?: string
): ExcelBoqRow {
  const resolvedCode = itemCode !== undefined ? itemCode : rowType === 'category' ? '1' : '';
  return {
    id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    rowType,
    itemCode: resolvedCode,
    description: rowType === 'item' && !resolvedCode ? '- ' : '',
    unit: '',
    quantity: '',
    materialPrice: '',
    laborPrice: '',
  };
}

function parseNum(val: string): number {
  const cleaned = String(val || '').replace(/,/g, '').trim();
  const n = Number(cleaned);
  return isNaN(n) ? 0 : n;
}

function formatMoney(n: number): string {
  if (!n || n === 0) return '-';
  return n.toLocaleString('th-TH', { maximumFractionDigits: 2 });
}

export function ExcelBoqGrid({ rows, onChange, showInternalNoteColumn = false, embedded = false }: ExcelBoqGridProps) {
  const [activeCell, setActiveCell] = useState<{ row: number; col: number }>({ row: 0, col: 1 });
  const [selectionRange, setSelectionRange] = useState<{
    startRow: number;
    startCol: number;
    endRow: number;
    endCol: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [copiedSum, setCopiedSum] = useState(false);
  const [focusedNumericCell, setFocusedNumericCell] = useState<string | null>(null);
  const [dragRowIdx, setDragRowIdx] = useState<number | null>(null);
  const [dragOverRowIdx, setDragOverRowIdx] = useState<number | null>(null);
  const [openColorMenu, setOpenColorMenu] = useState<'bg' | 'text' | null>(null);
  const [lastBgColor, setLastBgColor] = useState<string>('#fef08a');
  const [lastTextColor, setLastTextColor] = useState<string>('#dc2626');
  const colorToolbarRef = useRef<HTMLDivElement | null>(null);
  const [isTopToolbarHidden, setIsTopToolbarHidden] = useState(false);
  const [isTableInView, setIsTableInView] = useState(true);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const showFloatingBar = isTopToolbarHidden && isTableInView;

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const toolbarEl = toolbarRef.current;
    const tableEl = tableContainerRef.current;

    const toolbarObserver = toolbarEl
      ? new IntersectionObserver(
          ([entry]) => {
            setIsTopToolbarHidden(!entry.isIntersecting);
          },
          { threshold: 0.1, rootMargin: '-75px 0px 0px 0px' }
        )
      : null;

    const tableObserver = tableEl
      ? new IntersectionObserver(
          ([entry]) => {
            setIsTableInView(entry.isIntersecting);
          },
          { threshold: 0, rootMargin: '-80px 0px -80px 0px' }
        )
      : null;

    if (toolbarEl && toolbarObserver) toolbarObserver.observe(toolbarEl);
    if (tableEl && tableObserver) tableObserver.observe(tableEl);

    return () => {
      toolbarObserver?.disconnect();
      tableObserver?.disconnect();
    };
  }, []);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    rowIndex: number;
  } | null>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const cellRefs = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | null>>({});
  const isDraggingRef = useRef(false);
  const skipFocusCollapseRef = useRef(false);

  // Compute display item numbers (respecting user edits/deletions) and calculated amounts per row
  const computedRows = useMemo(() => {
    let fallbackCatCounter = 0;
    let secMat = 0;
    let secLab = 0;
    let secTotal = 0;

    return rows.map((r) => {
      const itemNo =
        r.itemCode !== undefined
          ? r.itemCode
          : r.rowType === 'category'
            ? String(++fallbackCatCounter)
            : '';
      const isSubtotal = isYellowSummaryRow(r.rowType, itemNo, r.description);

      if (isSubtotal) {
        const res = {
          itemNo,
          q: 0,
          mp: 0,
          lp: 0,
          mAmt: Math.round(secMat * 100) / 100,
          lAmt: Math.round(secLab * 100) / 100,
          total: Math.round(secTotal * 100) / 100,
          isSubtotal: true,
        };
        secMat = 0;
        secLab = 0;
        secTotal = 0;
        return res;
      }

      const q = parseNum(r.quantity);
      const mp = parseNum(r.materialPrice);
      const lp = parseNum(r.laborPrice);
      const mAmt = Math.round(q * mp * 100) / 100;
      const lAmt = Math.round(q * lp * 100) / 100;
      const total = Math.round((mAmt + lAmt) * 100) / 100;
      secMat += mAmt;
      secLab += lAmt;
      secTotal += total;
      return { itemNo, q, mp, lp, mAmt, lAmt, total, isSubtotal: false };
    });
  }, [rows]);

  // Normalized selection bounds + live Excel-style Sum / Count / Average
  const selectionBounds = useMemo(() => {
    if (!selectionRange || rows.length === 0) return null;
    const minRow = Math.max(0, Math.min(selectionRange.startRow, selectionRange.endRow));
    const maxRow = Math.min(rows.length - 1, Math.max(selectionRange.startRow, selectionRange.endRow));
    const minCol = Math.max(0, Math.min(selectionRange.startCol, selectionRange.endCol));
    const maxCol = Math.min(COLUMNS.length - 1, Math.max(selectionRange.startCol, selectionRange.endCol));
    const isMulti = minRow !== maxRow || minCol !== maxCol;
    return { minRow, maxRow, minCol, maxCol, isMulti };
  }, [selectionRange, rows.length]);

  const selectionStats = useMemo(() => {
    if (!selectionBounds) {
      return {
        isMulti: false,
        rangeLabel: '',
        cellCount: 0,
        numericCount: 0,
        sum: 0,
        avg: 0,
        min: 0,
        max: 0,
      };
    }

    const { minRow, maxRow, minCol, maxCol, isMulti } = selectionBounds;
    const startColLetter = COLUMNS[minCol]?.letter || 'A';
    const endColLetter = COLUMNS[maxCol]?.letter || 'A';
    const rangeLabel = isMulti
      ? `${startColLetter}${minRow + 1}:${endColLetter}${maxRow + 1}`
      : `${startColLetter}${minRow + 1}`;

    let cellCount = 0;
    let numericCount = 0;
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;

    for (let r = minRow; r <= maxRow; r++) {
      const rowObj = rows[r];
      const comp = computedRows[r];
      if (!rowObj || !comp) continue;

      for (let c = minCol; c <= maxCol; c++) {
        cellCount++;
        const colKey = COLUMNS[c]?.key;
        let val: number | null = null;

        if (colKey === 'quantity') {
          if (rowObj.quantity.trim() !== '' && !isNaN(Number(rowObj.quantity.replace(/,/g, '')))) {
            val = comp.q;
          }
        } else if (colKey === 'materialPrice') {
          if (rowObj.materialPrice.trim() !== '' && !isNaN(Number(rowObj.materialPrice.replace(/,/g, '')))) {
            val = comp.mp;
          }
        } else if (colKey === 'materialAmount') {
          if (comp.mAmt > 0) val = comp.mAmt;
        } else if (colKey === 'laborPrice') {
          if (rowObj.laborPrice.trim() !== '' && !isNaN(Number(rowObj.laborPrice.replace(/,/g, '')))) {
            val = comp.lp;
          }
        } else if (colKey === 'laborAmount') {
          if (comp.lAmt > 0) val = comp.lAmt;
        } else if (colKey === 'total') {
          if (comp.total > 0) val = comp.total;
        }

        if (val !== null) {
          numericCount++;
          sum = Math.round((sum + val) * 100) / 100;
          if (val < min) min = val;
          if (val > max) max = val;
        }
      }
    }

    const avg = numericCount > 0 ? Math.round((sum / numericCount) * 100) / 100 : 0;
    return {
      isMulti,
      rangeLabel,
      cellCount,
      numericCount,
      sum,
      avg,
      min: numericCount > 0 ? min : 0,
      max: numericCount > 0 ? max : 0,
    };
  }, [selectionBounds, rows, computedRows]);

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    const stopDragging = () => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        setIsDragging(false);
      }
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('mouseup', stopDragging);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('mouseup', stopDragging);
    };
  }, []);

  const focusCell = (row: number, col: number, preserveSelection = false) => {
    const boundedRow = Math.max(0, Math.min(rows.length - 1, row));
    const boundedCol = Math.max(0, Math.min(COLUMNS.length - 1, col));
    setActiveCell({ row: boundedRow, col: boundedCol });
    if (!preserveSelection) {
      setSelectionRange({
        startRow: boundedRow,
        startCol: boundedCol,
        endRow: boundedRow,
        endCol: boundedCol,
      });
    } else {
      skipFocusCollapseRef.current = true;
    }

    requestAnimationFrame(() => {
      const key = `${boundedRow}-${boundedCol}`;
      const el = cellRefs.current[key];
      if (el) {
        el.focus();
      }
      skipFocusCollapseRef.current = false;
    });
  };

  const handleCellFocus = (rIdx: number, cIdx: number) => {
    setActiveCell({ row: rIdx, col: cIdx });
    if (skipFocusCollapseRef.current || isDraggingRef.current) return;
    setSelectionRange({
      startRow: rIdx,
      startCol: cIdx,
      endRow: rIdx,
      endCol: cIdx,
    });
  };

  const handleCellMouseDown = (
    e: React.MouseEvent,
    rIdx: number,
    cIdx: number,
    isReadOnlyCol: boolean
  ) => {
    if (e.button !== 0) return;

    if (e.shiftKey) {
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
      setSelectionRange({
        startRow: activeCell.row,
        startCol: activeCell.col,
        endRow: rIdx,
        endCol: cIdx,
      });
      return;
    }

    if (isReadOnlyCol) {
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
      isDraggingRef.current = true;
      setIsDragging(true);
      skipFocusCollapseRef.current = true;
      setSelectionRange({
        startRow: rIdx,
        startCol: cIdx,
        endRow: rIdx,
        endCol: cIdx,
      });
      setActiveCell({ row: rIdx, col: cIdx });
      const el = cellRefs.current[`${rIdx}-${cIdx}`];
      if (el) el.focus();
      requestAnimationFrame(() => {
        skipFocusCollapseRef.current = false;
      });
    } else {
      isDraggingRef.current = true;
      setIsDragging(true);
      setSelectionRange({
        startRow: rIdx,
        startCol: cIdx,
        endRow: rIdx,
        endCol: cIdx,
      });
    }
  };

  const handleCellMouseEnter = (rIdx: number, cIdx: number) => {
    if (!isDraggingRef.current) return;
    setSelectionRange((prev) => {
      const startRow = prev?.startRow ?? activeCell.row;
      const startCol = prev?.startCol ?? activeCell.col;
      if (prev && prev.endRow === rIdx && prev.endCol === cIdx) return prev;
      if (rIdx !== startRow || cIdx !== startCol) {
        window.getSelection()?.removeAllRanges();
        // Blur editable input when expanding across multiple cells so drag highlight looks like Excel
        const activeEl = document.activeElement as HTMLElement | null;
        if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
          activeEl.blur();
        }
      }
      return { startRow, startCol, endRow: rIdx, endCol: cIdx };
    });
  };

  const getNextMainNumber = (beforeIndex: number, list: ExcelBoqRow[] = rows) => {
    let maxMain = 0;
    const limit = Math.min(beforeIndex, list.length);
    for (let i = 0; i < limit; i++) {
      const r = list[i];
      if (r.rowType === 'category') {
        const code = (r.itemCode ?? '').trim();
        if (/^\d+$/.test(code)) {
          maxMain = Math.max(maxMain, parseInt(code, 10));
        }
      }
    }
    return String(maxMain + 1);
  };

  const getNextSubNumber = (beforeIndex: number, list: ExcelBoqRow[] = rows) => {
    const limit = Math.min(beforeIndex, list.length);
    let parentIdx = -1;
    let parentCode = '1';
    for (let i = limit - 1; i >= 0; i--) {
      const r = list[i];
      if (r.rowType === 'category') {
        const code = (r.itemCode ?? '').trim();
        if (code) {
          parentIdx = i;
          parentCode = code;
          break;
        }
      }
    }

    const escaped = parentCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const subRegex = new RegExp(`^${escaped}\\.(\\d+)$`);
    let maxSub = 0;
    for (let i = Math.max(0, parentIdx + 1); i < limit; i++) {
      const code = (list[i].itemCode ?? '').trim();
      const m = code.match(subRegex);
      if (m) {
        maxSub = Math.max(maxSub, parseInt(m[1], 10));
      }
    }
    return `${parentCode}.${maxSub + 1}`;
  };

  const updateRowField = (rowIndex: number, key: keyof ExcelBoqRow, value: any) => {
    const sanitizedValue = value;
    const next = [...rows];
    const updatedRow: ExcelBoqRow = { ...next[rowIndex], [key]: sanitizedValue };
    // When user types a number into an empty '- ' item's itemCode, remove the stray '- ' prefix
    if (key === 'itemCode' && updatedRow.rowType === 'item') {
      const codeTrim = String(sanitizedValue || '').trim();
      const descTrim = (updatedRow.description || '').trim();
      if (codeTrim && (descTrim === '-' || descTrim === '')) {
        updatedRow.description = '';
      }
    }
    next[rowIndex] = updatedRow;
    onChange(next);
  };

  const insertRowAt = (index: number, kind: 'category' | 'subitem' | 'item') => {
    const next = [...rows];
    let newRow: ExcelBoqRow;
    if (kind === 'category') {
      newRow = createEmptyExcelRow('category', getNextMainNumber(index, next));
    } else if (kind === 'subitem') {
      newRow = createEmptyExcelRow('item', getNextSubNumber(index, next));
    } else {
      newRow = createEmptyExcelRow('item', '');
    }
    next.splice(index, 0, newRow);
    onChange(next);
    requestAnimationFrame(() => focusCell(index, 1));
  };

  const duplicateRowAt = (index: number) => {
    const src = rows[index];
    if (!src) return;
    let nextCode = src.itemCode ?? '';
    const trimmedCode = nextCode.trim();
    if (src.rowType === 'category' && /^\d+$/.test(trimmedCode)) {
      nextCode = getNextMainNumber(index + 1, rows);
    } else if (src.rowType === 'item' && trimmedCode.includes('.')) {
      nextCode = getNextSubNumber(index + 1, rows);
    }
    const copy: ExcelBoqRow = {
      ...src,
      id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      itemCode: nextCode,
    };
    const next = [...rows];
    next.splice(index + 1, 0, copy);
    onChange(next);
    requestAnimationFrame(() => focusCell(index + 1, activeCell.col));
  };

  const removeRowAt = (index: number) => {
    if (rows.length <= 1) {
      onChange([createEmptyExcelRow('category', '1')]);
      return;
    }
    const next = rows.filter((_, i) => i !== index);
    onChange(next);
    focusCell(Math.min(index, next.length - 1), activeCell.col);
  };

  const moveRow = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
    focusCell(target, activeCell.col);
  };

  const toggleRowType = (index: number) => {
    const cur = rows[index];
    if (!cur) return;
    const nextType = cur.rowType === 'category' ? 'item' : 'category';
    const trimmed = (cur.description || '').trim();
    let nextDesc = cur.description;
    let nextCode = cur.itemCode ?? '';
    if (nextType === 'item') {
      nextCode = '';
    } else {
      nextDesc = cur.description.replace(/^\s*[-•]\s*/, '').trim();
      if (!nextCode.trim() || nextCode.includes('.')) {
        nextCode = getNextMainNumber(index, rows);
      }
    }
    const next = [...rows];
    next[index] = {
      ...cur,
      rowType: nextType,
      itemCode: nextCode,
      description: nextDesc,
    };
    onChange(next);
  };

  // Excel-style multi-cell paste (supports TSV copied from Excel / Google Sheets)
  const handleCellPaste = (
    e: React.ClipboardEvent,
    startRow: number,
    startCol: number
  ) => {
    const raw = e.clipboardData.getData('text/plain');
    if (!raw) return;

    const hasTabs = raw.includes('\t');
    const lines = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    // Remove trailing empty line commonly added by Excel copy
    if (lines.length > 1 && lines[lines.length - 1] === '') {
      lines.pop();
    }

    // Only hijack paste if multi-row or multi-column (tab-separated)
    if (lines.length <= 1 && !hasTabs) {
      return;
    }

    e.preventDefault();
    const next = [...rows];

    lines.forEach((line, rOffset) => {
      const targetRowIdx = startRow + rOffset;
      while (next.length <= targetRowIdx) {
        next.push(createEmptyExcelRow('item'));
      }

      const cells = line.split('\t');
      const rowObj = { ...next[targetRowIdx] };

      // Smart Excel paste: if pasting starting at column A (Items) and cell 0 looks like a number (e.g. "1", "2")
      let colCursor = startCol;
      let cellStartIndex = 0;

      if (startCol === 0 && cells.length >= 2) {
        const firstCol = cells[0].trim();
        if (/^\d+$/.test(firstCol)) {
          rowObj.rowType = 'category';
          rowObj.itemCode = firstCol;
        } else if (firstCol) {
          rowObj.rowType = 'item';
          rowObj.itemCode = firstCol;
        } else {
          rowObj.rowType = 'item';
          rowObj.itemCode = '';
        }
        colCursor = 1;
        cellStartIndex = 1;
      }

      for (let cOffset = cellStartIndex; cOffset < cells.length; cOffset++) {
        const gridColIdx = colCursor + (cOffset - cellStartIndex);
        if (gridColIdx >= COLUMNS.length) break;
        const colKey = COLUMNS[gridColIdx].key;
        const val = cells[cOffset].trim();

        if (colKey === 'items') {
          rowObj.itemCode = val;
        } else if (colKey === 'description') {
          const hasSubCode = rowObj.rowType === 'item' && Boolean((rowObj.itemCode || '').trim());
          if (rowObj.rowType === 'item' && !hasSubCode && val && !isSubtotalDesc(val)) {
            const cleaned = val.replace(/^[\s\-•]+/, '').trim();
            rowObj.description = cleaned ? `- ${cleaned}` : '';
          } else {
            rowObj.description = val;
          }
        } else if (colKey === 'unit') {
          rowObj.unit = val;
        } else if (colKey === 'quantity') {
          rowObj.quantity = val === '-' ? '' : val.replace(/,/g, '').replace(/-/g, '');
        } else if (colKey === 'materialPrice') {
          rowObj.materialPrice = val === '-' ? '' : val.replace(/,/g, '').replace(/-/g, '');
        } else if (colKey === 'laborPrice') {
          rowObj.laborPrice = val === '-' ? '' : val.replace(/,/g, '').replace(/-/g, '');
        }
      }

      next[targetRowIdx] = rowObj;
    });

    onChange(next);
    setPasteNotice(`วางข้อมูลจาก Excel สำเร็จ ${lines.length} แถว!`);
    setTimeout(() => setPasteNotice(null), 3000);
  };

  // Excel keyboard navigation inside inputs/textareas
  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
    rowIndex: number,
    colIndex: number
  ) => {
    const colDef = COLUMNS[colIndex];
    const el = e.currentTarget;
    const selStart = el.selectionStart ?? 0;
    const selEnd = el.selectionEnd ?? 0;
    const valLen = el.value.length;

    // Enter: move to next row (or Shift/Alt+Enter for newline inside description)
    if (e.key === 'Enter') {
      if (colDef.key === 'description' && (e.shiftKey || e.altKey)) {
        return; // allow newline in description
      }
      e.preventDefault();
      if (rowIndex === rows.length - 1) {
        const curRow = rows[rowIndex];
        const isNumberedSub = curRow?.rowType === 'item' && Boolean((curRow.itemCode || '').trim());
        const newRow = isNumberedSub
          ? createEmptyExcelRow('item', getNextSubNumber(rows.length, rows))
          : createEmptyExcelRow('item', '');
        const next = [...rows, newRow];
        onChange(next);
        requestAnimationFrame(() => focusCell(rowIndex + 1, colIndex));
      } else {
        focusCell(rowIndex + 1, colIndex);
      }
      return;
    }

    // Tab / Shift+Tab: jump across editable columns
    if (e.key === 'Tab') {
      e.preventDefault();
      const editablePos = EDITABLE_COL_INDICES.indexOf(colIndex);
      if (!e.shiftKey) {
        if (editablePos >= 0 && editablePos < EDITABLE_COL_INDICES.length - 1) {
          focusCell(rowIndex, EDITABLE_COL_INDICES[editablePos + 1]);
        } else if (rowIndex < rows.length - 1) {
          focusCell(rowIndex + 1, EDITABLE_COL_INDICES[0]);
        } else {
          const next = [...rows, createEmptyExcelRow('item')];
          onChange(next);
          requestAnimationFrame(() => focusCell(rowIndex + 1, EDITABLE_COL_INDICES[0]));
        }
      } else {
        if (editablePos > 0) {
          focusCell(rowIndex, EDITABLE_COL_INDICES[editablePos - 1]);
        } else if (rowIndex > 0) {
          focusCell(rowIndex - 1, EDITABLE_COL_INDICES[EDITABLE_COL_INDICES.length - 1]);
        }
      }
      return;
    }

    // ArrowUp / ArrowDown
    if (e.key === 'ArrowUp') {
      // In multiline textarea, only move row if caret is on the first line
      if (el.tagName === 'TEXTAREA') {
        const textBeforeCaret = el.value.slice(0, selStart);
        if (textBeforeCaret.includes('\n')) return;
      }
      e.preventDefault();
      focusCell(rowIndex - 1, colIndex);
      return;
    }

    if (e.key === 'ArrowDown') {
      // In multiline textarea, only move row if caret is on the last line
      if (el.tagName === 'TEXTAREA') {
        const textAfterCaret = el.value.slice(selEnd);
        if (textAfterCaret.includes('\n')) return;
      }
      e.preventDefault();
      focusCell(rowIndex + 1, colIndex);
      return;
    }

    // ArrowLeft / ArrowRight when at caret boundaries
    if (e.key === 'ArrowLeft' && selStart === 0 && selEnd === 0) {
      e.preventDefault();
      focusCell(rowIndex, colIndex - 1);
      return;
    }

    if (e.key === 'ArrowRight' && selStart === valLen && selEnd === valLen) {
      e.preventDefault();
      focusCell(rowIndex, colIndex + 1);
      return;
    }
  };

  // Export grid rows back to TSV so users can copy directly into Excel
  const handleCopyAllToClipboard = async () => {
    const tsv = rows
      .map((r, i) => {
        const comp = computedRows[i];
        return [
          comp.itemNo,
          r.description.replace(/\n/g, ' '),
          r.quantity,
          r.unit,
          r.materialPrice,
          comp.mAmt || '',
          r.laborPrice,
          comp.lAmt || '',
          comp.total || '',
        ].join('\t');
      })
      .join('\n');

    try {
      await navigator.clipboard.writeText(tsv);
      setPasteNotice('คัดลอกตารางทั้งหมดเรียบร้อย! นำไปวางใน Excel (Ctrl+V) ได้เลย');
      setTimeout(() => setPasteNotice(null), 3000);
    } catch {
      alert('ไม่สามารถคัดลอกอัตโนมัติได้');
    }
  };

  const handleCopySum = async () => {
    if (!selectionStats.numericCount) return;
    try {
      await navigator.clipboard.writeText(String(selectionStats.sum));
      setCopiedSum(true);
      setTimeout(() => setCopiedSum(false), 1800);
    } catch {
      // ignore clipboard errors silently
    }
  };

  const activeColDef = COLUMNS[activeCell.col] || COLUMNS[1];
  const activeRowObj = rows[activeCell.row];
  const activeComp = computedRows[activeCell.row];
  const activeCellRefLabel = selectionStats.isMulti
    ? selectionStats.rangeLabel
    : `${activeColDef.letter}${activeCell.row + 1}`;

  const getFormulaBarDisplay = () => {
    if (!activeRowObj || !activeComp) return '';
    switch (activeColDef.key) {
      case 'items':
        return activeComp.itemNo;
      case 'description':
        return activeRowObj.description;
      case 'unit':
        return activeRowObj.unit;
      case 'quantity':
        return activeRowObj.quantity;
      case 'materialPrice':
        return activeRowObj.materialPrice;
      case 'materialAmount':
        return `=C${activeCell.row + 1}*E${activeCell.row + 1}  (${formatMoney(activeComp.mAmt)})`;
      case 'laborPrice':
        return activeRowObj.laborPrice;
      case 'laborAmount':
        return `=C${activeCell.row + 1}*G${activeCell.row + 1}  (${formatMoney(activeComp.lAmt)})`;
      case 'total':
        return `=F${activeCell.row + 1}+H${activeCell.row + 1}  (${formatMoney(activeComp.total)})`;
    }
  };

  return (
    <div
      className={`bg-white overflow-visible select-none ${
        embedded ? 'border-t border-slate-300' : 'rounded-xl border border-slate-300 shadow-sm'
      }`}
    >
      {/* Excel Ribbon / Quick Action Toolbar */}
      <div
        ref={toolbarRef}
        className="bg-[#f3f6f4] border-b border-slate-300 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => insertRowAt(activeCell.row + 1, 'category')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#107c41] hover:bg-[#0c6132] text-white text-xs font-semibold shadow-2xs transition"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            + หัวข้อหลัก (1, 2, 3...)
          </button>

          <button
            type="button"
            onClick={() => insertRowAt(activeCell.row + 1, 'subitem')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs transition"
          >
            <ListOrdered className="w-3.5 h-3.5" />
            + ข้อย่อย (1.1, 1.2...)
          </button>

          <button
            type="button"
            onClick={() => insertRowAt(activeCell.row + 1, 'item')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold border border-slate-300 shadow-2xs transition"
          >
            <Plus className="w-3.5 h-3.5 text-[#107c41]" />
            + รายการย่อย (-)
          </button>

          <div className="h-5 w-px bg-slate-300 mx-0.5" />

          <button
            type="button"
            onClick={() => toggleRowType(activeCell.row)}
            title="สลับแถวที่เลือกเป็น หัวข้อหลัก (ตัวหนา+เลขลำดับ) หรือ รายการย่อย"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium border border-slate-300 transition"
          >
            <ListTree className="w-3.5 h-3.5 text-blue-600" />
            สลับหัวข้อ/รายการย่อย
          </button>

          <button
            type="button"
            onClick={() => duplicateRowAt(activeCell.row)}
            title="คัดลอกแถวที่เลือก"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium border border-slate-300 transition"
          >
            <Copy className="w-3.5 h-3.5 text-slate-500" />
            คัดลอกแถว
          </button>

          <button
            type="button"
            onClick={() => moveRow(activeCell.row, -1)}
            disabled={activeCell.row === 0}
            title="เลื่อนแถวขึ้น"
            className="p-1.5 rounded bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 disabled:opacity-40 transition"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => moveRow(activeCell.row, 1)}
            disabled={activeCell.row >= rows.length - 1}
            title="เลื่อนแถวลง"
            className="p-1.5 rounded bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 disabled:opacity-40 transition"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => removeRowAt(activeCell.row)}
            title="ลบแถวที่เลือก"
            className="p-1.5 rounded bg-white hover:bg-rose-50 text-rose-600 border border-slate-300 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div ref={colorToolbarRef} className="relative flex items-center gap-1.5">
          {/* Fill Color (ถังสี) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenColorMenu((prev) => (prev === 'bg' ? null : 'bg'))}
              title="สีพื้นหลัง (ไฮไลต์ช่องที่เลือก)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-300 transition"
            >
              <PaintBucket className="w-3.5 h-3.5 text-slate-700" />
              <span
                className="w-3.5 h-1.5 rounded-xs border border-slate-300"
                style={{ backgroundColor: lastBgColor }}
              />
              <span className="hidden sm:inline">ไฮไลต์</span>
            </button>
            {openColorMenu === 'bg' && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white rounded-xl border border-slate-200 shadow-2xl p-3 z-50 space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const minR = selectionBounds ? selectionBounds.minRow : activeCell.row;
                    const maxR = selectionBounds ? selectionBounds.maxRow : activeCell.row;
                    const minC = selectionBounds ? selectionBounds.minCol : activeCell.col;
                    const maxC = selectionBounds ? selectionBounds.maxCol : activeCell.col;
                    const next = rows.map((r, rI) => {
                      if (rI < minR || rI > maxR) return r;
                      const nextColors = { ...(r.cellColors || {}) };
                      for (let cI = minC; cI <= maxC; cI++) {
                        if (nextColors[String(cI)]) {
                          const { bg: _bg, ...rest } = nextColors[String(cI)];
                          if (Object.keys(rest).length === 0) delete nextColors[String(cI)];
                          else nextColors[String(cI)] = rest;
                        }
                      }
                      return { ...r, cellColors: Object.keys(nextColors).length > 0 ? nextColors : undefined };
                    });
                    onChange(next);
                    setOpenColorMenu(null);
                  }}
                  className="w-full py-1.5 px-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 flex items-center gap-2 transition"
                >
                  <span className="w-4 h-4 rounded border border-slate-300 bg-white inline-block" />
                  <span>ไม่มีสี (ล้างไฮไลต์)</span>
                </button>

                <div>
                  <div className="text-[10.5px] font-bold text-slate-500 mb-1">สีของธีม</div>
                  <div className="space-y-1">
                    {EXCEL_THEME_COLORS.map((rowColors, rowIdx) => (
                      <div key={rowIdx} className="grid grid-cols-10 gap-1">
                        {rowColors.map((hex) => (
                          <button
                            key={`${rowIdx}-${hex}`}
                            type="button"
                            onClick={() => {
                              setLastBgColor(hex);
                              const minR = selectionBounds ? selectionBounds.minRow : activeCell.row;
                              const maxR = selectionBounds ? selectionBounds.maxRow : activeCell.row;
                              const minC = selectionBounds ? selectionBounds.minCol : activeCell.col;
                              const maxC = selectionBounds ? selectionBounds.maxCol : activeCell.col;
                              const next = rows.map((r, rI) => {
                                if (rI < minR || rI > maxR) return r;
                                const nextColors = { ...(r.cellColors || {}) };
                                for (let cI = minC; cI <= maxC; cI++) {
                                  nextColors[String(cI)] = { ...(nextColors[String(cI)] || {}), bg: hex };
                                }
                                return { ...r, cellColors: nextColors };
                              });
                              onChange(next);
                              setOpenColorMenu(null);
                            }}
                            className="w-4 h-4 rounded-[2px] border border-slate-300 hover:scale-125 transition"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10.5px] font-bold text-slate-500 mb-1">สีมาตรฐาน</div>
                  <div className="grid grid-cols-10 gap-1">
                    {EXCEL_STANDARD_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.name}
                        onClick={() => {
                          setLastBgColor(c.hex);
                          const minR = selectionBounds ? selectionBounds.minRow : activeCell.row;
                          const maxR = selectionBounds ? selectionBounds.maxRow : activeCell.row;
                          const minC = selectionBounds ? selectionBounds.minCol : activeCell.col;
                          const maxC = selectionBounds ? selectionBounds.maxCol : activeCell.col;
                          const next = rows.map((r, rI) => {
                            if (rI < minR || rI > maxR) return r;
                            const nextColors = { ...(r.cellColors || {}) };
                            for (let cI = minC; cI <= maxC; cI++) {
                              nextColors[String(cI)] = { ...(nextColors[String(cI)] || {}), bg: c.hex };
                            }
                            return { ...r, cellColors: nextColors };
                          });
                          onChange(next);
                          setOpenColorMenu(null);
                        }}
                        className="w-4 h-4 rounded-[2px] border border-slate-300 hover:scale-125 transition"
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>

                <label className="w-full py-1.5 px-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 flex items-center gap-2 cursor-pointer transition">
                  <span className="w-4 h-4 rounded-full bg-gradient-to-tr from-rose-500 via-amber-400 to-blue-500 border border-slate-300 inline-block" />
                  <span>สีเพิ่มเติม...</span>
                  <input
                    type="color"
                    value={lastBgColor}
                    onChange={(e) => {
                      const hex = e.target.value;
                      setLastBgColor(hex);
                      const minR = selectionBounds ? selectionBounds.minRow : activeCell.row;
                      const maxR = selectionBounds ? selectionBounds.maxRow : activeCell.row;
                      const minC = selectionBounds ? selectionBounds.minCol : activeCell.col;
                      const maxC = selectionBounds ? selectionBounds.maxCol : activeCell.col;
                      const next = rows.map((r, rI) => {
                        if (rI < minR || rI > maxR) return r;
                        const nextColors = { ...(r.cellColors || {}) };
                        for (let cI = minC; cI <= maxC; cI++) {
                          nextColors[String(cI)] = { ...(nextColors[String(cI)] || {}), bg: hex };
                        }
                        return { ...r, cellColors: nextColors };
                      });
                      onChange(next);
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Text Color (ตัว A) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenColorMenu((prev) => (prev === 'text' ? null : 'text'))}
              title="สีตัวอักษร (ช่องที่เลือก)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-300 transition"
            >
              <span className="font-serif font-extrabold text-sm leading-none" style={{ color: lastTextColor }}>
                A
              </span>
              <span
                className="w-3.5 h-1 rounded-xs"
                style={{ backgroundColor: lastTextColor }}
              />
            </button>
            {openColorMenu === 'text' && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white rounded-xl border border-slate-200 shadow-2xl p-3 z-50 space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const minR = selectionBounds ? selectionBounds.minRow : activeCell.row;
                    const maxR = selectionBounds ? selectionBounds.maxRow : activeCell.row;
                    const minC = selectionBounds ? selectionBounds.minCol : activeCell.col;
                    const maxC = selectionBounds ? selectionBounds.maxCol : activeCell.col;
                    const next = rows.map((r, rI) => {
                      if (rI < minR || rI > maxR) return r;
                      const nextColors = { ...(r.cellColors || {}) };
                      for (let cI = minC; cI <= maxC; cI++) {
                        if (nextColors[String(cI)]) {
                          const { text: _text, ...rest } = nextColors[String(cI)];
                          if (Object.keys(rest).length === 0) delete nextColors[String(cI)];
                          else nextColors[String(cI)] = rest;
                        }
                      }
                      return { ...r, cellColors: Object.keys(nextColors).length > 0 ? nextColors : undefined };
                    });
                    onChange(next);
                    setOpenColorMenu(null);
                  }}
                  className="w-full py-1.5 px-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 flex items-center gap-2 transition"
                >
                  <span className="w-4 h-4 rounded border border-slate-300 bg-black inline-block" />
                  <span>อัตโนมัติ (สีดำปกติ)</span>
                </button>

                <div>
                  <div className="text-[10.5px] font-bold text-slate-500 mb-1">สีของธีม</div>
                  <div className="space-y-1">
                    {EXCEL_THEME_COLORS.map((rowColors, rowIdx) => (
                      <div key={rowIdx} className="grid grid-cols-10 gap-1">
                        {rowColors.map((hex) => (
                          <button
                            key={`${rowIdx}-${hex}`}
                            type="button"
                            onClick={() => {
                              setLastTextColor(hex);
                              const minR = selectionBounds ? selectionBounds.minRow : activeCell.row;
                              const maxR = selectionBounds ? selectionBounds.maxRow : activeCell.row;
                              const minC = selectionBounds ? selectionBounds.minCol : activeCell.col;
                              const maxC = selectionBounds ? selectionBounds.maxCol : activeCell.col;
                              const next = rows.map((r, rI) => {
                                if (rI < minR || rI > maxR) return r;
                                const nextColors = { ...(r.cellColors || {}) };
                                for (let cI = minC; cI <= maxC; cI++) {
                                  nextColors[String(cI)] = { ...(nextColors[String(cI)] || {}), text: hex };
                                }
                                return { ...r, cellColors: nextColors };
                              });
                              onChange(next);
                              setOpenColorMenu(null);
                            }}
                            className="w-4 h-4 rounded-[2px] border border-slate-300 hover:scale-125 transition"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10.5px] font-bold text-slate-500 mb-1">สีมาตรฐาน</div>
                  <div className="grid grid-cols-10 gap-1">
                    {EXCEL_STANDARD_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.name}
                        onClick={() => {
                          setLastTextColor(c.hex);
                          const minR = selectionBounds ? selectionBounds.minRow : activeCell.row;
                          const maxR = selectionBounds ? selectionBounds.maxRow : activeCell.row;
                          const minC = selectionBounds ? selectionBounds.minCol : activeCell.col;
                          const maxC = selectionBounds ? selectionBounds.maxCol : activeCell.col;
                          const next = rows.map((r, rI) => {
                            if (rI < minR || rI > maxR) return r;
                            const nextColors = { ...(r.cellColors || {}) };
                            for (let cI = minC; cI <= maxC; cI++) {
                              nextColors[String(cI)] = { ...(nextColors[String(cI)] || {}), text: c.hex };
                            }
                            return { ...r, cellColors: nextColors };
                          });
                          onChange(next);
                          setOpenColorMenu(null);
                        }}
                        className="w-4 h-4 rounded-[2px] border border-slate-300 hover:scale-125 transition"
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>

                <label className="w-full py-1.5 px-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 flex items-center gap-2 cursor-pointer transition">
                  <span className="w-4 h-4 rounded-full bg-gradient-to-tr from-rose-500 via-amber-400 to-blue-500 border border-slate-300 inline-block" />
                  <span>สีเพิ่มเติม...</span>
                  <input
                    type="color"
                    value={lastTextColor}
                    onChange={(e) => {
                      const hex = e.target.value;
                      setLastTextColor(hex);
                      const minR = selectionBounds ? selectionBounds.minRow : activeCell.row;
                      const maxR = selectionBounds ? selectionBounds.maxRow : activeCell.row;
                      const minC = selectionBounds ? selectionBounds.minCol : activeCell.col;
                      const maxC = selectionBounds ? selectionBounds.maxCol : activeCell.col;
                      const next = rows.map((r, rI) => {
                        if (rI < minR || rI > maxR) return r;
                        const nextColors = { ...(r.cellColors || {}) };
                        for (let cI = minC; cI <= maxC; cI++) {
                          nextColors[String(cI)] = { ...(nextColors[String(cI)] || {}), text: hex };
                        }
                        return { ...r, cellColors: nextColors };
                      });
                      onChange(next);
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Paste / Action Notification */}
      {pasteNotice && (
        <div className="bg-emerald-600 text-white text-xs font-semibold px-4 py-1.5 flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{pasteNotice}</span>
        </div>
      )}

      {/* Excel Formula Bar (Name Box + fx Input) */}
      <div className="bg-white border-b border-slate-300 px-2 py-1.5 flex flex-wrap items-center gap-2 text-xs">
        <div className="min-w-14 px-2 py-1 bg-slate-100 border border-slate-300 rounded text-center font-mono font-bold text-slate-700 shrink-0">
          {activeCellRefLabel}
        </div>
        <div className="text-slate-400 font-serif italic font-bold px-1 select-none">fx</div>
        <input
          type="text"
          readOnly={!activeColDef.editable}
          value={getFormulaBarDisplay()}
          onChange={(e) => {
            if (!activeColDef.editable || !activeRowObj) return;
            const k = (activeColDef.key === 'items' ? 'itemCode' : activeColDef.key) as keyof ExcelBoqRow;
            updateRowField(activeCell.row, k, e.target.value);
          }}
          placeholder="เลือกช่องเพื่อแก้ไข หรือ Copy จาก Excel แล้วกด Ctrl+V / Cmd+V วางลงในตารางได้เลย"
          className={`flex-1 min-w-[200px] px-2.5 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:border-[#107c41] ${
            !activeColDef.editable ? 'bg-slate-50 text-slate-500 font-mono' : 'bg-white text-slate-900'
          }`}
        />
        {selectionStats.isMulti && selectionStats.numericCount > 0 ? (
          <div className="inline-flex items-center gap-2 bg-[#edf7f0] border border-[#107c41]/35 text-[#0c6132] px-2.5 py-1 rounded-md font-medium shrink-0">
            <Calculator className="w-3.5 h-3.5 text-[#107c41]" />
            <span>
              Count: <strong className="font-mono">{selectionStats.numericCount}</strong>
            </span>
            <span className="text-slate-300">|</span>
            <span>
              Sum:{' '}
              <strong className="font-mono text-sm font-bold text-[#107c41]">
                ฿{selectionStats.sum.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
            </span>
          </div>
        ) : (
          <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-slate-400 pr-1">
            <ClipboardPaste className="w-3.5 h-3.5 text-[#107c41]" />
            ลากคลุมช่องเพื่อดู Sum | วางจาก Excel (Ctrl/Cmd+V) ได้ตรงๆ
          </span>
        )}
      </div>

      {/* Spreadsheet Grid */}
      <div
        ref={tableContainerRef}
        className={`overflow-x-auto always-scrollbar ${isDragging ? 'select-none' : ''}`}
      >
        <table className={`w-full border-collapse text-xs table-fixed ${showInternalNoteColumn ? 'min-w-[1120px]' : 'min-w-[960px]'}`}>
          <colgroup>
            <col className="w-8" />
            <col className="w-12" />
            <col className="w-[480px]" />
            <col className="w-14" />
            <col className="w-16" />
            <col className="w-20" />
            <col className="w-20" />
            <col className="w-20" />
            <col className="w-20" />
            <col className="w-24" />
            {showInternalNoteColumn && <col className="w-40" />}
          </colgroup>
          <thead>
            {/* Excel Column Letters A - I */}
            <tr className="bg-[#e9ecef] text-slate-600 text-[11px] font-semibold border-b border-slate-300">
              <th className="border-r border-slate-300 p-1 text-center bg-[#dee2e6]"></th>
              {COLUMNS.map((col, idx) => {
                const isColSelected = selectionBounds
                  ? idx >= selectionBounds.minCol && idx <= selectionBounds.maxCol
                  : activeCell.col === idx;
                return (
                  <th
                    key={col.key}
                    onClick={() => {
                      if (rows.length === 0) return;
                      setActiveCell({ row: 0, col: idx });
                      setSelectionRange({
                        startRow: 0,
                        startCol: idx,
                        endRow: rows.length - 1,
                        endCol: idx,
                      });
                    }}
                    title={`คลิกเพื่อเลือกคอลัมน์ ${col.letter} (${col.label}) ทั้งหมด`}
                    className={`border-r border-slate-300 p-1 text-center font-mono cursor-pointer transition-colors ${
                      isColSelected ? 'bg-[#d3e8da] text-[#0c6132] font-bold' : 'hover:bg-slate-200/70'
                    }`}
                  >
                    {col.letter}
                  </th>
                );
              })}
              {showInternalNoteColumn && (
                <th className="border-l border-slate-300 p-1 text-center font-mono text-[10.5px] text-slate-600 bg-[#e9ecef]">
                  J (ภายใน • ไม่พิมพ์)
                </th>
              )}
            </tr>

            {/* Thai Quotation Table Header matching Chang Pround template */}
            <tr className="bg-white text-black font-bold border-b border-slate-700 text-[11.5px]">
              <th className="border-r border-slate-300 bg-[#e9ecef] text-slate-500 font-mono text-[10px]">
                #
              </th>
              <th className="border-r border-slate-700 p-1.5 text-center">ลำดับ</th>
              <th className="border-r border-slate-700 p-1.5 text-center">รายการ / รายละเอียด</th>
              <th className="border-r border-slate-700 p-1.5 text-center">จำนวน</th>
              <th className="border-r border-slate-700 p-1.5 text-center">หน่วย</th>
              <th className="border-r border-slate-700 p-1 text-center leading-tight">
                <div>ค่าวัสดุ</div>
                <div className="text-[10px] font-semibold">ราคา/หน่วย</div>
              </th>
              <th className="border-r border-slate-700 p-1 text-center leading-tight">
                <div>รวมค่าวัสดุ</div>
                <div className="text-[10px] font-semibold">จำนวนเงิน</div>
              </th>
              <th className="border-r border-slate-700 p-1 text-center leading-tight">
                <div>ค่าแรง</div>
                <div className="text-[10px] font-semibold">ราคา/หน่วย</div>
              </th>
              <th className="border-r border-slate-700 p-1 text-center leading-tight">
                <div>รวมค่าแรง</div>
                <div className="text-[10px] font-semibold">จำนวนเงิน</div>
              </th>
              <th
                onClick={() => {
                  if (rows.length === 0) return;
                  setActiveCell({ row: 0, col: 8 });
                  setSelectionRange({
                    startRow: 0,
                    startCol: 8,
                    endRow: rows.length - 1,
                    endCol: 8,
                  });
                }}
                title="คลิกเพื่อเลือก ราคารวม ทั้งคอลัมน์"
                className="p-1.5 text-center cursor-pointer hover:bg-slate-100 transition-colors"
              >
                ราคารวม
              </th>
              {showInternalNoteColumn && (
                <th className="border-l border-slate-700 p-1.5 text-center bg-slate-100 text-slate-700">
                  โน้ต / ต้นทุนภายใน
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {rows.map((row, rIdx) => {
              const comp = computedRows[rIdx];
              const isCat = row.rowType === 'category';
              const isRowActive = selectionBounds
                ? rIdx >= selectionBounds.minRow && rIdx <= selectionBounds.maxRow
                : activeCell.row === rIdx;

              const isInRange = (cIdx: number) =>
                Boolean(
                  selectionBounds &&
                    rIdx >= selectionBounds.minRow &&
                    rIdx <= selectionBounds.maxRow &&
                    cIdx >= selectionBounds.minCol &&
                    cIdx <= selectionBounds.maxCol
                );

              const cellRing = (cIdx: number) => {
                const isAnchor = activeCell.row === rIdx && activeCell.col === cIdx;
                const inRange = isInRange(cIdx);
                if (selectionBounds?.isMulti && inRange) {
                  return isAnchor ? 'bg-[#edf7f0]' : 'bg-[#d3e8da]/45';
                }
                return isAnchor ? 'ring-2 ring-inset ring-[#107c41] bg-[#edf7f0]' : '';
              };

              const cellSelectionStyle = (cIdx: number): React.CSSProperties | undefined => {
                const c = row.cellColors?.[String(cIdx)];
                const base: React.CSSProperties = {};
                if (c?.bg) base.backgroundColor = c.bg;
                if (c?.text) base.color = c.text;
                if (selectionBounds?.isMulti && isInRange(cIdx)) {
                  const shadows: string[] = [];
                  if (rIdx === selectionBounds.minRow) shadows.push('inset 0 2px 0 0 #107c41');
                  if (rIdx === selectionBounds.maxRow) shadows.push('inset 0 -2px 0 0 #107c41');
                  if (cIdx === selectionBounds.minCol) shadows.push('inset 2px 0 0 0 #107c41');
                  if (cIdx === selectionBounds.maxCol) shadows.push('inset -2px 0 0 0 #107c41');
                  if (shadows.length > 0) base.boxShadow = shadows.join(', ');
                }
                return Object.keys(base).length > 0 ? base : undefined;
              };

              const cellTextStyle = (cIdx: number): React.CSSProperties | undefined => {
                const t = row.cellColors?.[String(cIdx)]?.text;
                return t ? { color: t } : undefined;
              };

              const isYellow = comp.isSubtotal;
              const isBoldRow = isCat || Boolean(comp.itemNo.trim()) || isYellow;
              const hasAnyRowValue =
                comp.q > 0 || comp.mp > 0 || comp.lp > 0 || comp.mAmt > 0 || comp.lAmt > 0 || comp.total > 0;

              const isDragTarget = dragOverRowIdx === rIdx && dragRowIdx !== null && dragRowIdx !== rIdx;
              const dragBorderClass = isDragTarget
                ? dragRowIdx! < rIdx
                  ? 'border-b-2 border-b-[#107c41]'
                  : 'border-t-2 border-t-[#107c41]'
                : '';

              return (
                <tr
                  key={row.id}
                  onDragOver={(e) => {
                    if (dragRowIdx === null) return;
                    e.preventDefault();
                    setDragOverRowIdx(rIdx);
                  }}
                  onDrop={(e) => {
                    if (dragRowIdx === null) return;
                    e.preventDefault();
                    if (dragRowIdx !== rIdx) {
                      const next = [...rows];
                      const [moved] = next.splice(dragRowIdx, 1);
                      next.splice(rIdx, 0, moved);
                      onChange(next);
                      setActiveCell({ row: rIdx, col: activeCell.col });
                    }
                    setDragRowIdx(null);
                    setDragOverRowIdx(null);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setActiveCell({ row: rIdx, col: activeCell.col });
                    setContextMenu({ x: e.clientX, y: e.clientY, rowIndex: rIdx });
                  }}
                  className={`border-b border-slate-200 ${dragBorderClass} ${
                    dragRowIdx === rIdx ? 'opacity-50' : ''
                  } ${
                    isYellow
                      ? 'bg-[#fff2cc] font-bold'
                      : isCat
                        ? 'bg-slate-50/70'
                        : 'bg-white'
                  } hover:bg-blue-50/20`}
                >
                  {/* Excel Row Number Header (Draggable handle + click to select row) */}
                  <td
                    draggable
                    onDragStart={(e) => {
                      setDragRowIdx(rIdx);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(rIdx));
                    }}
                    onDragEnd={() => {
                      setDragRowIdx(null);
                      setDragOverRowIdx(null);
                    }}
                    onClick={() => {
                      setActiveCell({ row: rIdx, col: 0 });
                      setSelectionRange({ startRow: rIdx, startCol: 0, endRow: rIdx, endCol: 8 });
                    }}
                    title="ลากเพื่อสลับตำแหน่งแถว | คลิกเพื่อเลือกทั้งแถว | คลิกขวาเพื่อแทรก/ลบ"
                    className={`border-r border-slate-300 text-center font-mono text-[11px] cursor-grab active:cursor-grabbing select-none ${
                      isRowActive
                        ? 'bg-[#d3e8da] text-[#0c6132] font-bold'
                        : 'bg-[#f1f3f5] text-slate-500'
                    }`}
                  >
                    <span className="inline-flex items-center justify-center gap-0.5">
                      <GripVertical className="w-2.5 h-2.5 opacity-45 shrink-0" />
                      <span>{rIdx + 1}</span>
                    </span>
                  </td>

                  {/* Col A: Items (Editable/Deletable Item Number e.g. 1, 1.1, 1.2, or blank) */}
                  <td
                    onMouseDown={(e) => handleCellMouseDown(e, rIdx, 0, false)}
                    onMouseEnter={() => handleCellMouseEnter(rIdx, 0)}
                    style={cellSelectionStyle(0)}
                    className={`border-r border-slate-200 p-0 text-center font-mono ${
                      isCat
                        ? 'font-bold text-slate-900'
                        : comp.itemNo.trim()
                          ? 'font-semibold text-slate-700'
                          : 'text-slate-400'
                    } ${cellRing(0)}`}
                  >
                    <input
                      ref={(el) => {
                        cellRefs.current[`${rIdx}-0`] = el;
                      }}
                      type="text"
                      value={comp.itemNo}
                      onFocus={() => handleCellFocus(rIdx, 0)}
                      onChange={(e) => updateRowField(rIdx, 'itemCode', e.target.value)}
                      onKeyDown={(e) => handleKeyDown(e, rIdx, 0)}
                      onPaste={(e) => handleCellPaste(e, rIdx, 0)}
                      style={cellTextStyle(0)}
                      placeholder=""
                      className={`w-full h-full px-1 py-1.5 text-center bg-transparent outline-none text-xs ${
                        isCat ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
                      }`}
                    />
                  </td>

                  {/* Col B: Description */}
                  <td
                    onMouseDown={(e) => handleCellMouseDown(e, rIdx, 1, false)}
                    onMouseEnter={() => handleCellMouseEnter(rIdx, 1)}
                    style={cellSelectionStyle(1)}
                    className={`border-r border-slate-200 p-0 align-top ${cellRing(1)}`}
                  >
                    <textarea
                      ref={(el) => {
                        cellRefs.current[`${rIdx}-1`] = el;
                      }}
                      rows={Math.max(1, (row.description || '').split('\n').length)}
                      value={row.description}
                      onFocus={() => handleCellFocus(rIdx, 1)}
                      onChange={(e) => updateRowField(rIdx, 'description', e.target.value)}
                      onKeyDown={(e) => handleKeyDown(e, rIdx, 1)}
                      onPaste={(e) => handleCellPaste(e, rIdx, 1)}
                      style={cellTextStyle(1)}
                      placeholder={
                        isCat
                          ? 'พิมพ์ชื่อหัวข้อหลัก...'
                          : comp.itemNo.trim()
                            ? 'พิมพ์รายละเอียดข้อย่อย (Shift+Enter ขึ้นบรรทัดใหม่)'
                            : 'พิมพ์รายการ (ขึ้นต้นด้วย "รวม..." เพื่อทำแถบสีเหลือง)'
                      }
                      className={`w-full px-2 py-1.5 bg-transparent outline-none resize-none leading-snug text-xs ${
                        isYellow
                          ? 'font-bold text-slate-950 text-center'
                          : isBoldRow
                            ? 'font-bold text-slate-950'
                            : 'font-normal text-slate-800 pl-3'
                      }`}
                    />
                  </td>

                  {/* Col C: Quantity (index 2) */}
                  <td
                    onMouseDown={(e) => handleCellMouseDown(e, rIdx, 2, false)}
                    onMouseEnter={() => handleCellMouseEnter(rIdx, 2)}
                    style={cellSelectionStyle(2)}
                    className={`border-r border-slate-200 p-0 ${cellRing(2)}`}
                  >
                    <input
                      ref={(el) => {
                        cellRefs.current[`${rIdx}-2`] = el;
                      }}
                      type="text"
                      inputMode="decimal"
                      value={row.quantity}
                      onFocus={() => handleCellFocus(rIdx, 2)}
                      onChange={(e) => updateRowField(rIdx, 'quantity', e.target.value)}
                      onKeyDown={(e) => handleKeyDown(e, rIdx, 2)}
                      onPaste={(e) => handleCellPaste(e, rIdx, 2)}
                      style={cellTextStyle(2)}
                      className="w-full h-full px-1.5 py-1.5 text-center font-mono bg-transparent outline-none text-xs"
                    />
                  </td>

                  {/* Col D: Unit (index 3) */}
                  <td
                    onMouseDown={(e) => handleCellMouseDown(e, rIdx, 3, false)}
                    onMouseEnter={() => handleCellMouseEnter(rIdx, 3)}
                    style={cellSelectionStyle(3)}
                    className={`border-r border-slate-200 p-0 ${cellRing(3)}`}
                  >
                    <input
                      ref={(el) => {
                        cellRefs.current[`${rIdx}-3`] = el;
                      }}
                      type="text"
                      value={row.unit}
                      onFocus={() => handleCellFocus(rIdx, 3)}
                      onChange={(e) => updateRowField(rIdx, 'unit', e.target.value)}
                      onKeyDown={(e) => handleKeyDown(e, rIdx, 3)}
                      onPaste={(e) => handleCellPaste(e, rIdx, 3)}
                      style={cellTextStyle(3)}
                      placeholder=""
                      className="w-full h-full px-1.5 py-1.5 text-center bg-transparent outline-none text-xs"
                    />
                  </td>

                  {/* Col E: Material Price */}
                  <td
                    onMouseDown={(e) => handleCellMouseDown(e, rIdx, 4, false)}
                    onMouseEnter={() => handleCellMouseEnter(rIdx, 4)}
                    style={cellSelectionStyle(4)}
                    className={`border-r border-slate-200 p-0 ${cellRing(4)}`}
                  >
                    <input
                      ref={(el) => {
                        cellRefs.current[`${rIdx}-4`] = el;
                      }}
                      type="text"
                      inputMode="decimal"
                      value={
                        focusedNumericCell === `${rIdx}-4`
                          ? row.materialPrice
                          : comp.mp > 0
                          ? formatMoney(comp.mp)
                          : row.materialPrice
                      }
                      onFocus={() => {
                        handleCellFocus(rIdx, 4);
                        setFocusedNumericCell(`${rIdx}-4`);
                      }}
                      onBlur={() => setFocusedNumericCell(null)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        updateRowField(
                          rIdx,
                          'materialPrice',
                          /^[\d,.\s]+$/.test(raw) ? raw.replace(/,/g, '') : raw
                        );
                      }}
                      onKeyDown={(e) => handleKeyDown(e, rIdx, 4)}
                      onPaste={(e) => handleCellPaste(e, rIdx, 4)}
                      placeholder=""
                      style={cellTextStyle(4)}
                      className="w-full h-full px-1.5 py-1.5 text-right font-mono bg-transparent outline-none text-xs"
                    />
                  </td>

                  {/* Col F: Material Amount (Formula) */}
                  <td
                    onMouseDown={(e) => handleCellMouseDown(e, rIdx, 5, true)}
                    onMouseEnter={() => handleCellMouseEnter(rIdx, 5)}
                    style={cellSelectionStyle(5)}
                    className={`border-r border-slate-200 p-0 ${isYellow ? 'bg-[#fff2cc]' : 'bg-emerald-50/25'} cursor-cell ${cellRing(
                      5
                    )}`}
                  >
                    <input
                      ref={(el) => {
                        cellRefs.current[`${rIdx}-5`] = el;
                      }}
                      type="text"
                      readOnly
                      value={comp.mAmt > 0 ? formatMoney(comp.mAmt) : hasAnyRowValue || isYellow ? '-' : ''}
                      onFocus={() => handleCellFocus(rIdx, 5)}
                      onKeyDown={(e) => handleKeyDown(e, rIdx, 5)}
                      style={cellTextStyle(5)}
                      className={`w-full h-full px-1.5 py-1.5 text-right font-mono text-slate-700 bg-transparent outline-none cursor-cell text-xs select-none ${isYellow ? 'font-bold text-slate-950' : ''}`}
                    />
                  </td>

                  {/* Col G: Labour Price */}
                  <td
                    onMouseDown={(e) => handleCellMouseDown(e, rIdx, 6, false)}
                    onMouseEnter={() => handleCellMouseEnter(rIdx, 6)}
                    style={cellSelectionStyle(6)}
                    className={`border-r border-slate-200 p-0 ${cellRing(6)}`}
                  >
                    <input
                      ref={(el) => {
                        cellRefs.current[`${rIdx}-6`] = el;
                      }}
                      type="text"
                      inputMode="decimal"
                      value={
                        focusedNumericCell === `${rIdx}-6`
                          ? row.laborPrice
                          : comp.lp > 0
                          ? formatMoney(comp.lp)
                          : row.laborPrice
                      }
                      onFocus={() => {
                        handleCellFocus(rIdx, 6);
                        setFocusedNumericCell(`${rIdx}-6`);
                      }}
                      onBlur={() => setFocusedNumericCell(null)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        updateRowField(
                          rIdx,
                          'laborPrice',
                          /^[\d,.\s]+$/.test(raw) ? raw.replace(/,/g, '') : raw
                        );
                      }}
                      onKeyDown={(e) => handleKeyDown(e, rIdx, 6)}
                      onPaste={(e) => handleCellPaste(e, rIdx, 6)}
                      placeholder=""
                      style={cellTextStyle(6)}
                      className="w-full h-full px-1.5 py-1.5 text-right font-mono bg-transparent outline-none text-xs"
                    />
                  </td>

                  {/* Col H: Labour Amount (Formula) */}
                  <td
                    onMouseDown={(e) => handleCellMouseDown(e, rIdx, 7, true)}
                    onMouseEnter={() => handleCellMouseEnter(rIdx, 7)}
                    style={cellSelectionStyle(7)}
                    className={`border-r border-slate-200 p-0 ${isYellow ? 'bg-[#fff2cc]' : 'bg-emerald-50/25'} cursor-cell ${cellRing(
                      7
                    )}`}
                  >
                    <input
                      ref={(el) => {
                        cellRefs.current[`${rIdx}-7`] = el;
                      }}
                      type="text"
                      readOnly
                      value={comp.lAmt > 0 ? formatMoney(comp.lAmt) : hasAnyRowValue || isYellow ? '-' : ''}
                      onFocus={() => handleCellFocus(rIdx, 7)}
                      onKeyDown={(e) => handleKeyDown(e, rIdx, 7)}
                      style={cellTextStyle(7)}
                      className={`w-full h-full px-1.5 py-1.5 text-right font-mono text-slate-700 bg-transparent outline-none cursor-cell text-xs select-none ${isYellow ? 'font-bold text-slate-950' : ''}`}
                    />
                  </td>

                  {/* Col I: Row Total (Formula) */}
                  <td
                    onMouseDown={(e) => handleCellMouseDown(e, rIdx, 8, true)}
                    onMouseEnter={() => handleCellMouseEnter(rIdx, 8)}
                    style={cellSelectionStyle(8)}
                    className={`p-0 ${isYellow ? 'bg-[#fff2cc]' : 'bg-slate-50/60'} cursor-cell ${cellRing(8)}`}
                  >
                    <input
                      ref={(el) => {
                        cellRefs.current[`${rIdx}-8`] = el;
                      }}
                      type="text"
                      readOnly
                      value={comp.total > 0 ? formatMoney(comp.total) : hasAnyRowValue || isYellow ? '-' : ''}
                      onFocus={() => handleCellFocus(rIdx, 8)}
                      onKeyDown={(e) => handleKeyDown(e, rIdx, 8)}
                      style={cellTextStyle(8)}
                      className="w-full h-full px-2 py-1.5 text-right font-mono font-bold text-slate-900 bg-transparent outline-none cursor-cell text-xs select-none"
                    />
                  </td>
                  {showInternalNoteColumn && (
                    <td className="border-l border-slate-200 bg-slate-50/80 p-0">
                      <input
                        type="text"
                        value={row.internalNote || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          const next = rows.map((r, i) => (i === rIdx ? { ...r, internalNote: val } : r));
                          onChange(next);
                        }}
                        placeholder="โน้ต / เลขจด..."
                        className="w-full h-full px-2 py-1.5 text-xs text-slate-700 bg-transparent outline-none placeholder:text-slate-400"
                      />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Excel-style Status Bar (appears when multi-selecting cells) */}
      {selectionStats.isMulti && (
        <div className="bg-[#e8f5ec] border-t border-[#107c41]/30 px-3 py-1.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#0c6132]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Calculator className="w-3.5 h-3.5 text-[#107c41]" />
              ช่วงที่เลือก: <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-[#107c41]/25">{selectionStats.rangeLabel}</span>
            </span>
            {selectionStats.numericCount > 0 ? (
              <>
                <span className="text-slate-600">
                  Average:{' '}
                  <strong className="font-mono text-slate-900">
                    ฿{selectionStats.avg.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </strong>
                </span>
                <span className="text-slate-600">
                  Count: <strong className="font-mono text-slate-900">{selectionStats.numericCount}</strong>
                </span>
                <span className="bg-[#107c41] text-white px-2.5 py-0.5 rounded font-semibold shadow-2xs">
                  Sum:{' '}
                  <span className="font-mono font-bold">
                    ฿{selectionStats.sum.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </span>
              </>
            ) : (
              <span className="text-slate-500">เลือก {selectionStats.cellCount} ช่อง (ไม่มีค่าตัวเลข)</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {selectionStats.numericCount > 0 && (
              <button
                type="button"
                onClick={handleCopySum}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-emerald-50 text-[#0c6132] border border-[#107c41]/30 text-[11px] font-semibold transition"
              >
                {copiedSum ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                {copiedSum ? 'คัดลอกยอดแล้ว' : 'คัดลอกยอด Sum'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectionRange(null)}
              className="text-[11px] text-slate-500 hover:text-slate-800 underline"
            >
              ล้างการเลือก
            </button>
          </div>
        </div>
      )}

      {/* Floating Excel Quick-Sum Badge (always visible even when table is long) */}
      {selectionStats.isMulti && selectionStats.numericCount > 0 && (
        <div className="fixed bottom-5 right-6 z-40 flex items-center gap-3 bg-white border-2 border-[#107c41] shadow-xl rounded-xl px-4 py-2.5 text-xs">
          <div className="w-8 h-8 rounded-lg bg-[#107c41] text-white flex items-center justify-center shrink-0">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[11px] text-slate-500 flex items-center gap-2">
              <span className="font-mono font-bold text-[#0c6132]">{selectionStats.rangeLabel}</span>
              <span>•</span>
              <span>Count: <strong className="text-slate-800">{selectionStats.numericCount}</strong></span>
              <span>•</span>
              <span>Avg: <strong className="font-mono text-slate-800">฿{selectionStats.avg.toLocaleString('th-TH', { maximumFractionDigits: 2 })}</strong></span>
            </div>
            <div className="text-sm font-bold text-slate-900">
              Sum:{' '}
              <span className="font-mono text-base text-[#107c41]">
                ฿{selectionStats.sum.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopySum}
            title="คัดลอกยอดรวม Sum"
            className="ml-1 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#edf7f0] hover:bg-[#d3e8da] text-[#0c6132] font-semibold transition"
          >
            {copiedSum ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedSum ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}

      {/* Floating Quick-Insert Bar (appears automatically when scrolled down past the top toolbar) */}
      {showFloatingBar && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex flex-wrap items-center gap-1.5 bg-white/95 backdrop-blur-sm border border-slate-300 shadow-2xl rounded-xl px-2.5 py-2 text-xs max-w-[95vw]">
          <span className="px-2 py-1 rounded bg-slate-100 text-slate-600 font-mono text-[11px] font-semibold">
            แถว {activeCell.row + 1}
          </span>
          <button
            type="button"
            onClick={() => insertRowAt(activeCell.row + 1, 'category')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#107c41] hover:bg-[#0c6132] text-white font-semibold shadow-2xs transition"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            + หัวข้อหลัก
          </button>
          <button
            type="button"
            onClick={() => insertRowAt(activeCell.row + 1, 'subitem')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-2xs transition"
          >
            <ListOrdered className="w-3.5 h-3.5" />
            + ข้อย่อย (1.1)
          </button>
          <button
            type="button"
            onClick={() => insertRowAt(activeCell.row + 1, 'item')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 font-semibold border border-slate-300 shadow-2xs transition"
          >
            <Plus className="w-3.5 h-3.5 text-[#107c41]" />
            + รายการย่อย (-)
          </button>
          <button
            type="button"
            onClick={() => toggleRowType(activeCell.row)}
            title="สลับหัวข้อ/รายการย่อย"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 font-medium border border-slate-300 transition"
          >
            <ListTree className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden sm:inline">สลับหัวข้อ</span>
          </button>
          <button
            type="button"
            onClick={() => removeRowAt(activeCell.row)}
            title="ลบแถวที่เลือก"
            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bottom Quick Add Row Hint */}
      <div className="bg-[#f8fafc] border-t border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            💡 <strong>คีย์ลัดแบบ Excel:</strong> ลูกศร ⬆️⬇️⬅️➡️ ย้ายช่อง | <strong>Tab</strong> ไปช่องกรอกถัดไป |{' '}
            <strong>Enter</strong> ลงแถวใหม่ | <strong>ลากเมาส์คลุม</strong> เพื่อรวมยอด Sum
          </span>
          <span>
            • <strong>คลิกขวา</strong> ที่แถวเพื่อ แทรก/สลับหัวข้อ/ลบแถว
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => insertRowAt(rows.length, 'category')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#107c41] hover:bg-[#0c6132] text-white text-[11px] font-semibold transition"
          >
            <FolderPlus className="w-3 h-3" />
            + หัวข้อหลัก
          </button>
          <button
            type="button"
            onClick={() => insertRowAt(rows.length, 'subitem')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold transition"
          >
            <ListOrdered className="w-3 h-3" />
            + ข้อย่อย (1.1)
          </button>
          <button
            type="button"
            onClick={() => insertRowAt(rows.length, 'item')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white hover:bg-slate-100 text-[#107c41] text-[11px] font-semibold border border-[#107c41]/40 transition"
          >
            <Plus className="w-3 h-3" />
            + รายการย่อย (-)
          </button>
        </div>
      </div>

      {/* Right-click Context Menu (Excel Style) */}
      {contextMenu && (
        <div
          style={{ top: contextMenu.y, left: contextMenu.x }}
          className="fixed z-50 w-56 bg-white rounded-lg shadow-xl border border-slate-200 py-1 text-xs text-slate-700"
        >
          <button
            type="button"
            onClick={() => insertRowAt(contextMenu.rowIndex, 'category')}
            className="w-full px-3 py-1.5 text-left hover:bg-emerald-50 hover:text-emerald-800 flex items-center gap-2"
          >
            <FolderPlus className="w-3.5 h-3.5 text-[#107c41]" />
            แทรกหัวข้อหลักด้านบน
          </button>
          <button
            type="button"
            onClick={() => insertRowAt(contextMenu.rowIndex + 1, 'subitem')}
            className="w-full px-3 py-1.5 text-left hover:bg-blue-50 hover:text-blue-800 flex items-center gap-2"
          >
            <ListOrdered className="w-3.5 h-3.5 text-blue-600" />
            แทรกข้อย่อย (1.1, 1.2...) ด้านล่าง
          </button>
          <button
            type="button"
            onClick={() => insertRowAt(contextMenu.rowIndex + 1, 'item')}
            className="w-full px-3 py-1.5 text-left hover:bg-emerald-50 hover:text-emerald-800 flex items-center gap-2"
          >
            <Plus className="w-3.5 h-3.5 text-[#107c41]" />
            แทรกรายการย่อย (-) ด้านล่าง
          </button>
          <button
            type="button"
            onClick={() => toggleRowType(contextMenu.rowIndex)}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2"
          >
            <ListTree className="w-3.5 h-3.5 text-indigo-600" />
            สลับ หัวข้อหลัก ↔ รายการย่อย
          </button>
          <button
            type="button"
            onClick={() => duplicateRowAt(contextMenu.rowIndex)}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2"
          >
            <Copy className="w-3.5 h-3.5 text-slate-500" />
            ทำสำเนาแถวนี้
          </button>
          <div className="my-1 border-t border-slate-100" />
          <button
            type="button"
            onClick={() => removeRowAt(contextMenu.rowIndex)}
            className="w-full px-3 py-1.5 text-left hover:bg-rose-50 text-rose-600 flex items-center gap-2"
          >
            <Trash2 className="w-3.5 h-3.5" />
            ลบแถวนี้
          </button>
        </div>
      )}
    </div>
  );
}
