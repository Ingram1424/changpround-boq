'use client';

import React from 'react';

/**
 * Totals shown as the closing rows of the sheet, in the same order the money is calculated
 * (subtotal -> discount -> overhead and profit -> total before VAT -> VAT -> grand total).
 * Discount and Overhead & Profit both support switching between % and Baht manual input.
 */

interface SheetTotals {
  materialTotal: number;
  laborTotal: number;
  subtotal: number;
  discountAmount: number;
  overheadAmount: number;
  internalTotalWithOverhead?: number;
  totalBeforeVat: number;
  vatAmount: number;
  grandTotal: number;
  thaiBahtText: string;
}

interface SheetTotalsBlockProps {
  totals: SheetTotals;
  overheadType: 'PERCENT' | 'AMOUNT';
  onOverheadTypeChange: (value: 'PERCENT' | 'AMOUNT') => void;
  overheadRate: number;
  onOverheadRateChange: (value: number) => void;
  vatRate: number;
  onVatRateChange: (value: number) => void;
  isVatIncluded: boolean;
  onIsVatIncludedChange: (value: boolean) => void;
  discountType: 'PERCENT' | 'AMOUNT';
  onDiscountTypeChange: (value: 'PERCENT' | 'AMOUNT') => void;
  discountValue: number;
  onDiscountValueChange: (value: number) => void;
}

const money = (n: number) => n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const LABEL = 'px-3 py-1.5 text-right text-slate-700 border-b border-r border-slate-300 flex items-center justify-end';
const CONTROL = 'px-2 py-1 border-b border-r border-slate-300 bg-white flex items-center justify-end gap-1.5';
const AMOUNT =
  'px-3 py-1.5 text-right font-mono text-slate-500 bg-[#f8faf9] border-b border-slate-300 flex items-center justify-end';
const CELL_INPUT =
  'border border-slate-300 rounded px-1.5 py-0.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#107c41]';

export function SheetTotalsBlock({
  totals,
  overheadType,
  onOverheadTypeChange,
  overheadRate,
  onOverheadRateChange,
  vatRate,
  onVatRateChange,
  isVatIncluded,
  onIsVatIncludedChange,
  discountType,
  onDiscountTypeChange,
  discountValue,
  onDiscountValueChange,
}: SheetTotalsBlockProps) {
  const vatMode = vatRate <= 0 ? 'NONE' : isVatIncluded ? 'INCLUDED' : 'EXCLUDED';

  const handleVatModeChange = (mode: string) => {
    if (mode === 'NONE') {
      onVatRateChange(0);
      return;
    }
    onVatRateChange(7.0);
    onIsVatIncludedChange(mode === 'INCLUDED');
  };

  const discountError =
    discountValue < 0
      ? 'ส่วนลดต้องไม่ติดลบ'
      : discountType === 'PERCENT' && discountValue > 100
        ? 'ส่วนลดเปอร์เซ็นต์ต้องไม่เกิน 100%'
        : discountType === 'AMOUNT' && totals.subtotal > 0 && discountValue > totals.subtotal
          ? 'ส่วนลดเกินค่าใช้จ่ายทั้งหมด'
          : null;

  return (
    <div className="border-t border-slate-300 text-xs" data-testid="sheet-totals-block">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(170px,230px)_minmax(110px,150px)]">
        <div className={LABEL}>รวมค่าวัสดุและอุปกรณ์ (Material)</div>
        <div className={CONTROL} />
        <div className={AMOUNT} data-total="materialTotal">
          {money(totals.materialTotal)}
        </div>

        <div className={LABEL}>รวมค่าแรงงาน (Labour)</div>
        <div className={CONTROL} />
        <div className={AMOUNT} data-total="laborTotal">
          {money(totals.laborTotal)}
        </div>

        <div className={`${LABEL} font-bold`}>ค่าใช้จ่ายทั้งหมด</div>
        <div className={CONTROL} />
        <div className={`${AMOUNT} font-bold text-slate-800`} data-total="subtotal">
          {money(totals.subtotal)}
        </div>

        <div className={LABEL}>ส่วนลด</div>
        <div className={CONTROL}>
          <select
            value={discountType}
            onChange={(e) => onDiscountTypeChange(e.target.value as 'PERCENT' | 'AMOUNT')}
            aria-label="ชนิดส่วนลด"
            className={CELL_INPUT}
          >
            <option value="PERCENT">%</option>
            <option value="AMOUNT">บาท</option>
          </select>
          <input
            type="number"
            step="any"
            min="0"
            max={discountType === 'PERCENT' ? 100 : totals.subtotal > 0 ? totals.subtotal : undefined}
            value={discountValue}
            onChange={(e) => {
              const v = Number(e.target.value) || 0;
              onDiscountValueChange(v < 0 ? 0 : v);
            }}
            aria-label="ส่วนลด"
            className={`${CELL_INPUT} w-20 text-right font-mono`}
          />
        </div>
        <div className={AMOUNT} data-total="discountAmount">
          {totals.discountAmount > 0 ? `-${money(totals.discountAmount)}` : money(0)}
        </div>

        <div className={LABEL}>ค่าดำเนินการและผลกำไร</div>
        <div className={CONTROL}>
          <select
            value={overheadType}
            onChange={(e) => onOverheadTypeChange(e.target.value as 'PERCENT' | 'AMOUNT')}
            aria-label="ชนิดค่าดำเนินการและผลกำไร"
            className={CELL_INPUT}
          >
            <option value="PERCENT">%</option>
            <option value="AMOUNT">บาท</option>
          </select>
          <input
            type="number"
            step="any"
            min="0"
            value={overheadRate}
            onChange={(e) => {
              const v = Number(e.target.value);
              onOverheadRateChange(isNaN(v) || v < 0 ? 0 : v);
            }}
            aria-label="ค่าดำเนินการและผลกำไร"
            placeholder={overheadType === 'PERCENT' ? 'เช่น 10' : 'เช่น 5000'}
            className={`${CELL_INPUT} w-20 text-right font-mono`}
          />
        </div>
        <div className={AMOUNT} data-total="overheadAmount">
          {money(totals.overheadAmount)}
        </div>

        <div className={LABEL}>ราคารวมทั้งหมด</div>
        <div className={CONTROL} />
        <div className={AMOUNT} data-total="totalBeforeVat">
          {money(totals.totalBeforeVat)}
        </div>

        <div className={LABEL}>ภาษีมูลค่าเพิ่ม</div>
        <div className={CONTROL}>
          <select
            value={vatMode}
            onChange={(e) => handleVatModeChange(e.target.value)}
            aria-label="การคิดภาษีมูลค่าเพิ่ม"
            className={`${CELL_INPUT} max-w-full`}
          >
            <option value="EXCLUDED">7% (ราคายังไม่รวม VAT)</option>
            <option value="INCLUDED">7% (ราคารวม VAT แล้ว)</option>
            <option value="NONE">ไม่คิด VAT</option>
          </select>
        </div>
        <div className={AMOUNT} data-total="vatAmount">
          {money(totals.vatAmount)}
        </div>

        <div className={`${LABEL} font-bold text-slate-900 border-b-0 bg-[#f3f6f4]`}>รวมยอดเงินทั้งหมด</div>
        <div className={`${CONTROL} border-b-0 bg-[#f3f6f4] justify-center text-[11px] text-slate-600`}>
          ({totals.thaiBahtText})
        </div>
        <div
          className={`${AMOUNT} border-b-0 bg-[#f3f6f4] font-extrabold text-blue-900 text-sm`}
          data-total="grandTotal"
        >
          {money(totals.grandTotal)}
        </div>
      </div>

      {discountError && (
        <p className="px-3 py-1.5 text-[11px] text-rose-600 font-semibold border-t border-slate-300 bg-rose-50">
          {discountError}
        </p>
      )}
    </div>
  );
}
