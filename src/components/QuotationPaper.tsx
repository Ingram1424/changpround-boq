'use client';

import React from 'react';
import { parsePhotoBoard } from '@/lib/photoUtils';
import { flattenBoqCategories, paginateBoqRows, PrintableBoqRow } from '@/lib/boqPagination';

interface QuotationPaperProps {
  document: any;
  activeRev: any;
  company?: any;
}

const GREEN_HEADER_STYLE: React.CSSProperties = {
  backgroundColor: '#a9d18e',
  WebkitPrintColorAdjust: 'exact',
  printColorAdjust: 'exact',
};

const BLUE_SUBTOTAL_STYLE: React.CSSProperties = {
  backgroundColor: '#b4c6e7',
  WebkitPrintColorAdjust: 'exact',
  printColorAdjust: 'exact',
};

const YELLOW_SUBTOTAL_STYLE: React.CSSProperties = {
  backgroundColor: '#fff2cc',
  WebkitPrintColorAdjust: 'exact',
  printColorAdjust: 'exact',
};

export default function QuotationPaper({
  document,
  activeRev,
  company: customCompany,
}: QuotationPaperProps) {
  if (!document || !activeRev) return null;

  const company = customCompany || {
    companyNameTh: 'บริษัท ช่างพราวด์ เอ็นจิเนียริ่ง จำกัด',
    companyNameEn: 'CHANG PROUND ENGINEERING CO., LTD.',
    address: 'เลขที่ 199/4 ถนนกรุงเทพกรีฑา แขวงหัวหมาก เขตบางกะปิ กรุงเทพมหานคร 10240',
    phone: '097-5651656',
    taxId: '0105569102271',
    email: 'Changpround.en@gmail.com',
  };

  // Flatten categories/items and compute totals (Overhead & Profit included; label shown cleanly without % / rate)
  const { rows: flatRows, totalMaterial, totalLabour, itemsSubtotal } = flattenBoqCategories(
    activeRev?.categories || []
  );

  const subtotal = itemsSubtotal > 0 ? itemsSubtotal : Number(activeRev?.subtotal) || 0;
  const discountAmount = Math.max(0, Number(activeRev?.discountAmount) || 0);
  const afterDiscount = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
  const overheadType = activeRev?.overheadType === 'AMOUNT' ? 'AMOUNT' : 'PERCENT';
  const overheadRate = activeRev?.overheadRate !== undefined ? Math.max(0, Number(activeRev.overheadRate) || 0) : 10.0;
  const overheadAmount =
    overheadType === 'AMOUNT'
      ? Math.round(overheadRate * 100) / 100
      : Math.round(((afterDiscount * overheadRate) / 100) * 100) / 100;
  const baseForTax = Math.round((afterDiscount + overheadAmount) * 100) / 100;
  const vatRate = activeRev?.vatRate !== undefined ? Number(activeRev.vatRate) : 7.0;
  const isVatIncluded = Boolean(activeRev?.isVatIncluded);

  let totalBeforeVat = baseForTax;
  let vatAmount = 0;
  let grandTotal = baseForTax;

  if (itemsSubtotal === 0 && Number(activeRev?.grandTotal) > 0 && subtotal === 0) {
    grandTotal = Number(activeRev.grandTotal);
    totalBeforeVat = grandTotal;
    vatAmount = 0;
  } else if (vatRate <= 0) {
    totalBeforeVat = baseForTax;
    vatAmount = 0;
    grandTotal = baseForTax;
  } else if (isVatIncluded) {
    grandTotal = baseForTax;
    totalBeforeVat = Math.round((grandTotal / (1 + vatRate / 100)) * 100) / 100;
    vatAmount = Math.round((grandTotal - totalBeforeVat) * 100) / 100;
  } else {
    totalBeforeVat = baseForTax;
    vatAmount = Math.round(((totalBeforeVat * vatRate) / 100) * 100) / 100;
    grandTotal = Math.round((totalBeforeVat + vatAmount) * 100) / 100;
  }

  const docDateObj = activeRev?.documentDate ? new Date(activeRev.documentDate) : new Date();
  const formattedDocDate = docDateObj.toLocaleDateString('th-TH');
  const formattedSlashDate = `${docDateObj.getDate()} / ${docDateObj.getMonth() + 1} / ${docDateObj.getFullYear() + 543}`;
  const validityDays = (() => {
    if (!activeRev?.expiryDate) return '';
    const baseMs = activeRev?.documentDate ? new Date(activeRev.documentDate).getTime() : docDateObj.getTime();
    const expMs = new Date(activeRev.expiryDate).getTime();
    const diff = Math.round((expMs - baseMs) / (1000 * 60 * 60 * 24));
    return diff > 0 ? String(diff) : '';
  })();

  // Support both live preview (`sitePhotos`) and saved DB revisions (`sitePhotoUrl`)
  const photoBoard = parsePhotoBoard(activeRev?.sitePhotos ?? activeRev?.sitePhotoUrl);
  const photoPages = photoBoard.pages;

  const paymentLines = (activeRev?.paymentTerms || '').split('\n').filter(Boolean).length;
  const extraPaymentLines = Math.max(0, paymentLines - 2);

  // Paginate BOQ rows cleanly across A4 pages
  const boqPages = paginateBoqRows(flatRows, {
    extraPaymentLines,
    hasDiscountRow: false,
  });

  const totalPages = boqPages.length + photoPages.length;

  const displayDocTitle = 'ใบเสนอราคา / QUOTATION';

  const displayDocNo =
    activeRev?.revisionNumber > 0
      ? `${document.documentNumber} R.${activeRev.revisionNumber}`
      : document.documentNumber;

  const renderHeaderAndInfo = (pageNumber: number) => (
    <>
      {/* Top Company Header & Full Logo */}
      <div className="flex items-center gap-4 pb-2">
        <div className="relative w-44 sm:w-52 h-14 shrink-0">
          <img
            src={company.logoUrl || '/cp-logo.png'}
            alt="Chang Pround Engineering Logo"
            className="w-full h-full object-contain object-left"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
        </div>

        <div className="flex-1 space-y-0.5 text-black">
          <h1 className="text-base sm:text-lg font-bold leading-tight">
            {company.companyNameTh || 'บริษัท ช่างพราวด์ เอ็นจิเนียริ่ง จำกัด'}
          </h1>
          {company.address ? (
            <p className="text-[10px] sm:text-[10.5px] leading-snug">
              {company.address}
            </p>
          ) : null}
          {(company.phone || company.taxId) ? (
            <p className="text-[10px] sm:text-[10.5px] leading-snug">
              {company.phone ? (
                <>
                  โทร.{' '}
                  <span className="underline decoration-black/70 underline-offset-2 px-1">
                    {company.phone.includes(',')
                      ? company.phone.split(',')[0].trim()
                      : company.phone}
                  </span>
                </>
              ) : null}
              {company.phone && company.taxId ? '  |  ' : null}
              {company.taxId ? (
                <>
                  เลขประจำตัวผู้เสียภาษี{' '}
                  <span className="underline decoration-black/70 underline-offset-2 px-1 font-mono">
                    {company.taxId}
                  </span>
                </>
              ) : null}
            </p>
          ) : null}
          {company.email ? (
            <p className="text-[10px] sm:text-[10.5px] leading-snug">
              Email : {company.email}
            </p>
          ) : null}
        </div>
      </div>

      {/* Full-width Document Title Bar */}
      <div className="border-y border-black py-1 text-center font-bold text-xs sm:text-sm tracking-wide text-black">
        {displayDocTitle}
      </div>

      {/* Info Block (5-row layout matching company form) */}
      <div className="border-b border-black py-1.5 px-1 text-[9.5px] sm:text-[10px] text-black mb-2 space-y-0.5">
        {/* Row 1: เลขที่ & วันที่ */}
        <div className="grid grid-cols-12 items-baseline">
          <div className="col-span-7 flex items-baseline">
            <span className="font-bold w-14 shrink-0">เลขที่</span>
            <span className="font-bold font-mono">{displayDocNo}</span>
          </div>
          <div className="col-span-5 flex items-baseline justify-end gap-2">
            <span className="font-bold shrink-0">วันที่</span>
            <span className="border-b border-black/60 px-3 font-mono text-center min-w-[110px]">
              {formattedSlashDate}
            </span>
          </div>
        </div>

        {/* Row 2: เรียน */}
        <div className="grid grid-cols-12 items-baseline">
          <div className="col-span-12 flex items-baseline">
            <span className="font-bold w-14 shrink-0">เรียน</span>
            <span className="font-semibold">
              {activeRev?.attnName || document.attnName || 'ผู้จัดการฝ่ายวิศวกรรม'}
            </span>
          </div>
        </div>

        {/* Row 3: ลูกค้า & ผู้เสนอราคา */}
        <div className="grid grid-cols-12 items-baseline">
          <div className="col-span-7 flex items-baseline">
            <span className="font-bold w-14 shrink-0">ลูกค้า</span>
            <span className="font-semibold">
              {document.customerName || document.customer?.name || '-'}
            </span>
          </div>
          <div className="col-span-5 flex items-baseline justify-end gap-2">
            <span className="font-bold shrink-0">ผู้เสนอราคา</span>
            <span className="border-b border-black/60 px-3 text-center min-w-[110px] truncate">
              {activeRev?.preparedBy || '-'}
            </span>
          </div>
        </div>

        {/* Row 4: ที่อยู่ */}
        <div className="flex items-start">
          <span className="font-bold w-14 shrink-0">ที่อยู่</span>
          <span>{document.customerAddress || document.customer?.address || '-'}</span>
        </div>

        {/* Row 5: ชื่องาน & สถานที่ */}
        <div className="grid grid-cols-12 items-baseline">
          <div className="col-span-7 flex items-baseline pr-2">
            <span className="font-bold w-14 shrink-0">ชื่องาน</span>
            <span className="font-semibold">{document.title}</span>
          </div>
          <div className="col-span-5 flex items-baseline gap-2">
            <span className="font-bold shrink-0">สถานที่</span>
            <span className="font-semibold">{document.workingLocation || document.location?.name || '-'}</span>
          </div>
        </div>
      </div>
    </>
  );

  const renderTableHeader = () => (
    <thead>
      <tr className="bg-white text-black font-bold text-center border-b border-black text-[9.5px] sm:text-[10px]">
        <th className="border border-black p-1 w-7 sm:w-8 align-middle">
          ลำดับ
        </th>
        <th className="border border-black p-1 text-center align-middle">
          รายการ / รายละเอียด
        </th>
        <th className="border border-black p-1 w-9 sm:w-10 text-center align-middle">
          จำนวน
        </th>
        <th className="border border-black p-1 w-8 sm:w-9 text-center align-middle">
          หน่วย
        </th>
        <th className="border border-black p-1 w-11 sm:w-12 text-center align-middle leading-tight">
          <div>ค่าวัสดุ</div>
          <div className="text-[8px] font-semibold">ราคา/หน่วย</div>
        </th>
        <th className="border border-black p-1 w-11 sm:w-12 text-center align-middle leading-tight">
          <div>รวมค่าวัสดุ</div>
          <div className="text-[8px] font-semibold">จำนวนเงิน</div>
        </th>
        <th className="border border-black p-1 w-11 sm:w-12 text-center align-middle leading-tight">
          <div>ค่าแรง</div>
          <div className="text-[8px] font-semibold">ราคา/หน่วย</div>
        </th>
        <th className="border border-black p-1 w-11 sm:w-12 text-center align-middle leading-tight">
          <div>รวมค่าแรง</div>
          <div className="text-[8px] font-semibold">จำนวนเงิน</div>
        </th>
        <th className="border border-black p-1 w-12 sm:w-14 text-center align-middle">
          ราคารวม
        </th>
      </tr>
    </thead>
  );

  const renderBoqRow = (row: PrintableBoqRow) => {
    const isYellow = Boolean(row.isSubtotal);
    const hasNumbers =
      row.quantity > 0 ||
      row.materialPrice > 0 ||
      row.laborPrice > 0 ||
      row.materialAmount > 0 ||
      row.laborAmount > 0 ||
      row.rowTotal > 0;
    const rowStyle = isYellow ? YELLOW_SUBTOTAL_STYLE : undefined;
    const rowBgClass = isYellow ? 'bg-[#fff2cc] font-bold border-b border-black' : 'border-b border-black';
    const getCellColorStyle = (colIdx: number): React.CSSProperties | undefined => {
      const c = row.cellColors?.[String(colIdx)];
      if (!c || (!c.bg && !c.text)) return undefined;
      return {
        ...(c.bg ? { backgroundColor: c.bg, WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } : {}),
        ...(c.text ? { color: c.text } : {}),
      };
    };

    if (row.type === 'single') {
      return (
        <tr key={row.key} className={`align-top ${rowBgClass}`} style={rowStyle}>
          <td style={getCellColorStyle(0)} className="border-x border-b border-black p-1 text-center font-mono align-top font-bold">
            {row.itemCode}
          </td>
          <td style={getCellColorStyle(1)} className={`border-r border-b border-black p-1 ${isYellow ? 'text-center' : ''}`}>
            <div className={`font-bold whitespace-pre-line ${row.cellColors?.['1']?.text ? '' : 'text-black'}`}>{row.description}</div>
            {row.specification && (
              <div className="text-black whitespace-pre-line pl-2 text-[9px] sm:text-[9.5px] font-normal">
                {row.specification}
              </div>
            )}
          </td>
          <td style={getCellColorStyle(2)} className="border-r border-b border-black p-1 text-center font-mono">
            {row.quantity > 0 ? row.quantity : ''}
          </td>
          <td style={getCellColorStyle(3)} className="border-r border-b border-black p-1 text-center font-medium">{row.unit || ''}</td>
          <td style={getCellColorStyle(4)} className="border-r border-b border-black p-1 text-right font-mono">
            {row.materialPrice > 0 ? row.materialPrice.toLocaleString('th-TH') : !isYellow && hasNumbers ? '-' : ''}
          </td>
          <td style={getCellColorStyle(5)} className="border-r border-b border-black p-1 text-right font-mono">
            {row.materialAmount > 0 ? row.materialAmount.toLocaleString('th-TH') : hasNumbers || isYellow ? '-' : ''}
          </td>
          <td style={getCellColorStyle(6)} className="border-r border-b border-black p-1 text-right font-mono">
            {row.laborPrice > 0 ? row.laborPrice.toLocaleString('th-TH') : !isYellow && hasNumbers ? '-' : ''}
          </td>
          <td style={getCellColorStyle(7)} className="border-r border-b border-black p-1 text-right font-mono">
            {row.laborAmount > 0 ? row.laborAmount.toLocaleString('th-TH') : hasNumbers || isYellow ? '-' : ''}
          </td>
          <td style={getCellColorStyle(8)} className="border-r border-b border-black p-1 text-right font-mono font-bold">
            {row.rowTotal > 0 ? row.rowTotal.toLocaleString('th-TH') : hasNumbers || isYellow ? '-' : ''}
          </td>
        </tr>
      );
    }

    if (row.type === 'category') {
      return (
        <tr key={row.key} className={`font-bold align-top ${rowBgClass}`} style={rowStyle}>
          <td style={getCellColorStyle(0)} className="border-x border-b border-black p-1 text-center font-mono">{row.itemCode}</td>
          <td
            style={getCellColorStyle(1)}
            colSpan={row.isLongTitle ? 8 : 1}
            className={row.isLongTitle ? 'border-b border-r border-black p-1' : 'border-r border-b border-black p-1'}
          >
            <div className={`font-bold whitespace-pre-line ${row.cellColors?.['1']?.text ? '' : 'text-black'}`}>{row.description}</div>
          </td>
          {!row.isLongTitle && (
            <>
              <td style={getCellColorStyle(2)} className="border-r border-b border-black p-1"></td>
              <td style={getCellColorStyle(3)} className="border-r border-b border-black p-1"></td>
              <td style={getCellColorStyle(4)} className="border-r border-b border-black p-1"></td>
              <td style={getCellColorStyle(5)} className="border-r border-b border-black p-1"></td>
              <td style={getCellColorStyle(6)} className="border-r border-b border-black p-1"></td>
              <td style={getCellColorStyle(7)} className="border-r border-b border-black p-1"></td>
              <td style={getCellColorStyle(8)} className="border-r border-b border-black p-1"></td>
            </>
          )}
        </tr>
      );
    }

    const isBoldRow = Boolean(row.isBold || row.isSelfSub || row.hasSubCode || isYellow);

    return (
      <tr key={row.key} className={`align-top ${rowBgClass}`} style={rowStyle}>
        <td style={getCellColorStyle(0)} className={`border-x border-b border-black p-1 text-center font-mono ${row.cellColors?.['0']?.text ? '' : 'text-black'} ${isBoldRow ? 'font-bold' : ''}`}>
          {row.itemCode}
        </td>
        <td
          style={getCellColorStyle(1)}
          className={`border-r border-b border-black p-1 ${
            isYellow
              ? 'text-center font-bold'
              : row.isSelfSub
                ? ''
                : row.hasSubCode
                  ? 'pl-1.5'
                  : 'pl-3'
          }`}
        >
          <div
            className={`whitespace-pre-line ${row.cellColors?.['1']?.text ? '' : 'text-black'} ${
              isBoldRow ? 'font-bold' : 'font-normal'
            }`}
          >
            {row.description || '\u00A0'}
          </div>
          {row.specification && (
            <div className="text-black whitespace-pre-line pl-3 text-[9px] sm:text-[9.5px] font-normal">
              {row.specification}
            </div>
          )}
        </td>
        <td style={getCellColorStyle(2)} className="border-r border-b border-black p-1 text-center font-mono">
          {row.quantity > 0 ? row.quantity : ''}
        </td>
        <td style={getCellColorStyle(3)} className="border-r border-b border-black p-1 text-center font-medium">{row.unit || ''}</td>
        <td style={getCellColorStyle(4)} className="border-r border-b border-black p-1 text-right font-mono">
          {row.materialPrice > 0 ? row.materialPrice.toLocaleString('th-TH') : !isYellow && hasNumbers ? '-' : ''}
        </td>
        <td style={getCellColorStyle(5)} className="border-r border-b border-black p-1 text-right font-mono">
          {row.materialAmount > 0 ? row.materialAmount.toLocaleString('th-TH') : hasNumbers || isYellow ? '-' : ''}
        </td>
        <td style={getCellColorStyle(6)} className="border-r border-b border-black p-1 text-right font-mono">
          {row.laborPrice > 0 ? row.laborPrice.toLocaleString('th-TH') : !isYellow && hasNumbers ? '-' : ''}
        </td>
        <td style={getCellColorStyle(7)} className="border-r border-b border-black p-1 text-right font-mono">
          {row.laborAmount > 0 ? row.laborAmount.toLocaleString('th-TH') : hasNumbers || isYellow ? '-' : ''}
        </td>
        <td style={getCellColorStyle(8)} className={`border-r border-b border-black p-1 text-right font-mono ${isBoldRow ? 'font-bold' : 'font-semibold'}`}>
          {row.rowTotal > 0 ? row.rowTotal.toLocaleString('th-TH') : hasNumbers || isYellow ? '-' : ''}
        </td>
      </tr>
    );
  };

  return (
    <div className="w-full flex flex-col items-center gap-6 print:gap-0">
      {/* BOQ Quotation Pages (auto-paginated across 1 or more A4 sheets) */}
      {boqPages.map((pageSlice, pageIdx) => {
        const pageNumber = pageIdx + 1;
        return (
          <div
            key={`boq-page-${pageIdx}`}
            className={`print-sheet ${
              pageIdx > 0 ? 'print-break-page' : ''
            } w-full max-w-[210mm] mx-auto bg-white p-[8mm] sm:p-[10mm] shadow-xl border border-slate-300 print:shadow-none print:border-none print:p-[8mm] print:max-w-none print:w-full flex flex-col justify-start leading-normal text-black box-border min-h-[275mm] print:min-h-[295mm] print:h-[295mm]`}
          >
            <div className="flex-1 flex flex-col">
              {renderHeaderAndInfo(pageNumber)}

              {/* Table of BOQ Items */}
              <table className="w-full flex-1 border-collapse text-[9.5px] sm:text-[10px] mb-0">
                {renderTableHeader()}
                <tbody>
                  {pageSlice.rows.map((row) => renderBoqRow(row))}

                  {/* Vertical-line spacer on final page only when there is meaningful space (>= 10mm) */}
                  {pageSlice.isLastPage && pageSlice.spacerHeightMm >= 10 && (
                    <tr className="h-full" style={{ height: `${pageSlice.spacerHeightMm}mm` }}>
                      <td className="border-x border-black"></td>
                      <td className="border-r border-black"></td>
                      <td className="border-r border-black"></td>
                      <td className="border-r border-black"></td>
                      <td className="border-r border-black"></td>
                      <td className="border-r border-black"></td>
                      <td className="border-r border-black"></td>
                      <td className="border-r border-black"></td>
                      <td className="border-r border-black"></td>
                    </tr>
                  )}

                  {/* Final BOQ page: Material/Labour/Total row + 4 Financial Summary Rows */}
                  {pageSlice.isLastPage && (
                    <>
                      <tr className="bg-white font-bold border-t border-b border-black text-[9.5px] sm:text-[10px]">
                        <td className="border-x border-black p-1"></td>
                        <td className="border-r border-black p-1"></td>
                        <td className="border-r border-black p-1"></td>
                        <td className="border-r border-black p-1"></td>
                        <td className="border-r border-black p-1"></td>
                        <td className="border-r border-black p-1 text-right font-mono font-bold">
                          {totalMaterial > 0 ? totalMaterial.toLocaleString('th-TH') : '-'}
                        </td>
                        <td className="border-r border-black p-1"></td>
                        <td className="border-r border-black p-1 text-right font-mono font-bold">
                          {totalLabour > 0 ? totalLabour.toLocaleString('th-TH') : '-'}
                        </td>
                        <td className="border-r border-black p-1 text-right font-mono font-bold">
                          {subtotal.toLocaleString('th-TH')}
                        </td>
                      </tr>

                      {/* Financial Totals (Full-width colSpan=8 right-aligned labels + col 9 values, matching Excel) */}
                      <tr>
                        <td
                          colSpan={8}
                          className="border-x border-b border-black p-1 pr-2 text-right font-bold text-[9.5px] sm:text-[10px]"
                        >
                          ค่าดำเนินการและผลกำไร
                        </td>
                        <td className="border-r border-b border-black p-1 text-right font-mono font-bold text-[9.5px] sm:text-[10px]">
                          {overheadAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>

                      <tr>
                        <td
                          colSpan={8}
                          className="border-x border-b border-black p-1 pr-2 text-right font-bold text-[9.5px] sm:text-[10px]"
                        >
                          รวมเป็นเงิน (Subtotal)
                        </td>
                        <td className="border-r border-b border-black p-1 text-right font-mono font-bold text-[9.5px] sm:text-[10px]">
                          {totalBeforeVat.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>

                      <tr>
                        <td
                          colSpan={8}
                          className="border-x border-b border-black p-1 pr-2 text-right font-bold text-[9.5px] sm:text-[10px]"
                        >
                          ภาษีมูลค่าเพิ่ม (VAT {vatRate}%)
                        </td>
                        <td className="border-r border-b border-black p-1 text-right font-mono font-bold text-[9.5px] sm:text-[10px]">
                          {vatAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>

                      <tr>
                        <td
                          colSpan={8}
                          className="border-x border-b border-black p-1 pr-2 text-right font-bold text-[9.5px] sm:text-[10px]"
                        >
                          จำนวนเงินรวมทั้งสิ้น (Grand Total)
                        </td>
                        <td className="border-r border-b border-black p-1 text-right font-mono font-bold text-[10px] sm:text-[10.5px]">
                          {grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>

              {/* Remarks & 2 Signature Boxes (outside table, strictly on the final BOQ page) */}
              {pageSlice.isLastPage && (
                <div
                  className="mt-2.5 text-[9.5px] sm:text-[10px] text-black bg-white break-inside-avoid page-break-inside-avoid space-y-3"
                  style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
                >
                  {/* Remarks / Commercial Terms outside the table */}
                  <div className="space-y-1 px-0.5">
                    <div className="font-bold underline decoration-black underline-offset-2">
                      เงื่อนไขการเสนอราคา / หมายเหตุ
                    </div>
                    <div className="text-black">
                      1. ระยะเวลายืนราคา :{' '}
                      <span className="inline-block border-b border-black/70 px-2 min-w-[28px] text-center font-mono">
                        {validityDays || ''}
                      </span>{' '}
                      วัน | ระยะเวลาในการดำเนินงาน :{' '}
                      <span className="inline-block border-b border-black/70 px-2 min-w-[28px] text-center">
                        {activeRev?.executionDuration
                          ? activeRev.executionDuration.replace(/\s*วัน\s*$/, '')
                          : ''}
                      </span>{' '}
                      วัน
                    </div>
                    <div>
                      <span className="font-semibold">2. เงื่อนไขการชำระเงิน</span>
                      <div className="text-black whitespace-pre-line pl-3 mt-0.5">
                        {activeRev?.paymentTerms || '- เบิกหลังส่งมอบงาน เครดิต 30 วัน'}
                      </div>
                    </div>
                    {activeRev?.notes &&
                    activeRev.notes.trim() &&
                    activeRev.notes.trim() !== 'ระยะเวลาในการดำเนินงาน 30 วัน' ? (
                      <div className="text-black whitespace-pre-line">
                        <span className="font-semibold">3. หมายเหตุ :</span> {activeRev.notes}
                      </div>
                    ) : null}
                  </div>

                  {/* 2 Signature Boxes outside the table */}
                  <div className="grid grid-cols-2 gap-3 text-center pt-1">
                    {/* Left: ผู้มีอำนาจลงนาม */}
                    <div className="px-1 py-1.5 flex flex-col justify-between min-h-[78px]">
                      <div className="flex items-end justify-center gap-1.5 flex-nowrap pt-1">
                        <span className="font-bold text-black shrink-0 whitespace-nowrap">ผู้มีอำนาจลงนาม</span>
                        <div className="flex flex-col items-center shrink-0">
                          <div className="h-9 flex items-end justify-center">
                            {activeRev?.approvedSignatureUrl || activeRev?.preparedSignatureUrl ? (
                              <img
                                src={activeRev.approvedSignatureUrl || activeRev.preparedSignatureUrl}
                                alt="Authorized Signature"
                                className="h-8 max-w-[100px] object-contain"
                                onError={(e) => {
                                  (e.target as HTMLElement).style.display = 'none';
                                }}
                              />
                            ) : null}
                          </div>
                          <div className="w-[82px] sm:w-[95px] border-b border-black"></div>
                        </div>
                        <span className="text-[9px] sm:text-[9.5px] text-black font-medium whitespace-nowrap">
                          (
                          {activeRev?.approvedBy &&
                          activeRev.approvedBy !== 'ผู้มีอำนาจลงนาม / AUTHORIZED SIGNATURE'
                            ? activeRev.approvedBy
                            : activeRev?.preparedBy || '................................'}
                          )
                        </span>
                      </div>
                      <div className="flex items-center justify-center gap-1.5 text-[9.5px] text-black mt-2">
                        <span>วันที่</span>
                        <span className="border-b border-black px-3 font-mono min-w-[85px] text-center">
                          {activeRev?.approvedDate
                            ? new Date(activeRev.approvedDate).toLocaleDateString('th-TH')
                            : activeRev?.preparedDate
                              ? new Date(activeRev.preparedDate).toLocaleDateString('th-TH')
                              : formattedSlashDate}
                        </span>
                      </div>
                    </div>

                    {/* Right: ผู้อนุมัติการสั่งซื้อ */}
                    <div className="px-1 py-1.5 flex flex-col justify-between min-h-[78px]">
                      <div className="flex items-end justify-center gap-1.5 flex-nowrap pt-1">
                        <span className="font-bold text-black shrink-0 whitespace-nowrap">ผู้อนุมัติการสั่งซื้อ</span>
                        <div className="flex flex-col items-center shrink-0">
                          <div className="h-9 flex items-end justify-center">
                            {activeRev?.clientSignatureUrl ? (
                              <img
                                src={activeRev.clientSignatureUrl}
                                alt="Client Signature"
                                className="h-8 max-w-[100px] object-contain"
                              />
                            ) : null}
                          </div>
                          <div className="w-[82px] sm:w-[95px] border-b border-black"></div>
                        </div>
                        {activeRev?.clientSignerName ? (
                          <span className="text-[9px] sm:text-[9.5px] text-black font-medium whitespace-nowrap">
                            ({activeRev.clientSignerName})
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center justify-center gap-1.5 text-[9.5px] text-black mt-2">
                        <span>วันที่</span>
                        <span className="border-b border-black px-3 font-mono min-w-[105px] text-center">
                          {activeRev?.clientSignedDate
                            ? new Date(activeRev.clientSignedDate).toLocaleDateString('th-TH')
                            : '\u00A0\u00A0\u00A0\u00A0/\u00A0\u00A0\u00A0\u00A0/\u00A0\u00A0\u00A0\u00A0'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Attached Document Reference Note if exists */}
                  {activeRev?.attachmentName && (
                    <div className="mt-2 text-[10px] sm:text-[10.5px] text-slate-700 bg-blue-50 border border-blue-200 p-2 rounded-lg flex items-center justify-between print:bg-white print:border-none print:p-0 print:text-[9px]">
                      <div>
                        * เอกสารแนบอ้างอิงในระบบ: <strong>{activeRev.attachmentName}</strong>
                      </div>
                      {activeRev.attachmentUrl && (
                        <a
                          href={activeRev.attachmentUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="no-print text-blue-700 font-bold hover:underline ml-2"
                        >
                          (คลิกดู/พิมพ์ไฟล์แนบต้นฉบับ ↗)
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Photo Pages: Rendered using Photo Page Board layout (1 / 2 / 3 / 4 / 6 per page) */}
      {photoPages.map((photoPage, photoPageIdx) => {
        const pageNumber = boqPages.length + photoPageIdx + 1;
        const perPage = photoPage.perPage || 2;
        const gridClass =
          perPage === 1 || perPage === 2
            ? 'grid-cols-1'
            : perPage === 6
              ? 'grid-cols-3'
              : 'grid-cols-2';
        const maxImgHeightClass =
          perPage === 1
            ? 'max-h-[195mm]'
            : perPage === 2
              ? 'max-h-[92mm]'
              : perPage === 3 || perPage === 4
                ? 'max-h-[82mm]'
                : 'max-h-[56mm]';
        return (
          <div
            key={photoPage.id || `photo-page-${photoPageIdx}`}
            className="print-sheet print-break-page w-full max-w-[210mm] mx-auto bg-white p-[8mm] sm:p-[10mm] shadow-xl border border-slate-300 print:shadow-none print:border-none print:p-[8mm] print:max-w-none print:w-full flex flex-col justify-start leading-normal text-black box-border min-h-[275mm] print:min-h-[295mm] print:h-[295mm]"
          >
            {renderHeaderAndInfo(pageNumber)}

            <table className="w-full border-collapse border border-black text-[9.5px] sm:text-[10px] mb-3">
              {renderTableHeader()}
            </table>

            <div className={`flex-1 grid ${gridClass} gap-3 py-2 content-start items-start`}>
              {photoPage.items.map((item, pIdx) => (
                <div key={item.id || pIdx} className="w-full flex flex-col items-center justify-start gap-1">
                  <img
                    src={item.url}
                    alt={item.caption?.trim() || `ภาพถ่ายประกอบที่ ${pIdx + 1}`}
                    className={`${maxImgHeightClass} max-w-full object-contain`}
                  />
                  {item.caption && item.caption.trim() ? (
                    <div className="text-[9.5px] sm:text-[10px] text-black text-center font-medium leading-snug">
                      {item.caption.trim()}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
