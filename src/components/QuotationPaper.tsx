'use client';

import React from 'react';
import { parseSitePhotos } from '@/lib/photoUtils';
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
  backgroundColor: '#ffe599',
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

  // Support both live preview (`sitePhotos`) and saved DB revisions (`sitePhotoUrl`)
  const photos = parseSitePhotos(activeRev?.sitePhotos ?? activeRev?.sitePhotoUrl);
  const photoPages: string[][] = [];
  for (let i = 0; i < photos.length; i += 2) {
    photoPages.push(photos.slice(i, i + 2));
  }

  const paymentLines = (activeRev?.paymentTerms || '').split('\n').filter(Boolean).length;
  const extraPaymentLines = Math.max(0, paymentLines - 2);

  // Paginate BOQ rows cleanly across A4 pages
  const boqPages = paginateBoqRows(flatRows, {
    extraPaymentLines,
    hasDiscountRow: false,
  });

  const totalPages = boqPages.length + photoPages.length;
  const summaryRowSpan = 5;

  const displayDocTitle =
    document.documentType === 'BOQ'
      ? 'ใบแสดงปริมาณงานและราคา / BOQ'
      : 'ใบเสนอราคา / QUOTATION';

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
          <div className="col-span-7 flex items-baseline">
            <span className="font-bold w-14 shrink-0">เรียน</span>
            <span className="font-semibold">
              {activeRev?.attnName || document.attnName || 'ผู้จัดการฝ่ายวิศวกรรม'}
            </span>
          </div>
          <div className="col-span-5 flex items-baseline justify-end gap-2 text-[9px] text-slate-600">
            {totalPages > 1 ? <span>หน้า {pageNumber} / {totalPages}</span> : null}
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
    const rowBgClass = isYellow ? 'bg-[#ffe599] font-bold border-b border-black' : 'border-b border-black';

    if (row.type === 'single') {
      return (
        <tr key={row.key} className={`align-top ${rowBgClass}`} style={rowStyle}>
          <td className="border-x border-b border-black p-1 text-center font-mono align-top font-bold">
            {row.itemCode}
          </td>
          <td className={`border-r border-b border-black p-1 ${isYellow ? 'text-center' : ''}`}>
            <div className="font-bold text-black whitespace-pre-line">{row.description}</div>
            {row.specification && (
              <div className="text-black whitespace-pre-line pl-2 text-[9px] sm:text-[9.5px] font-normal">
                {row.specification}
              </div>
            )}
          </td>
          <td className="border-r border-b border-black p-1 text-center font-mono">
            {row.quantity > 0 ? row.quantity : ''}
          </td>
          <td className="border-r border-b border-black p-1 text-center font-medium">{row.unit || ''}</td>
          <td className="border-r border-b border-black p-1 text-right font-mono">
            {row.materialPrice > 0 ? row.materialPrice.toLocaleString('th-TH') : hasNumbers ? '-' : ''}
          </td>
          <td className="border-r border-b border-black p-1 text-right font-mono">
            {row.materialAmount > 0 ? row.materialAmount.toLocaleString('th-TH') : hasNumbers || isYellow ? '-' : ''}
          </td>
          <td className="border-r border-b border-black p-1 text-right font-mono">
            {row.laborPrice > 0 ? row.laborPrice.toLocaleString('th-TH') : hasNumbers ? '-' : ''}
          </td>
          <td className="border-r border-b border-black p-1 text-right font-mono">
            {row.laborAmount > 0 ? row.laborAmount.toLocaleString('th-TH') : hasNumbers || isYellow ? '-' : ''}
          </td>
          <td className="border-r border-b border-black p-1 text-right font-mono font-bold">
            {row.rowTotal > 0 ? row.rowTotal.toLocaleString('th-TH') : hasNumbers || isYellow ? '-' : ''}
          </td>
        </tr>
      );
    }

    if (row.type === 'category') {
      return (
        <tr key={row.key} className={`font-bold align-top ${rowBgClass}`} style={rowStyle}>
          <td className="border-x border-b border-black p-1 text-center font-mono">{row.itemCode}</td>
          <td
            colSpan={row.isLongTitle ? 8 : 1}
            className={row.isLongTitle ? 'border-b border-r border-black p-1' : 'border-r border-b border-black p-1'}
          >
            <div className="font-bold text-black whitespace-pre-line">{row.description}</div>
          </td>
          {!row.isLongTitle && (
            <>
              <td className="border-r border-b border-black p-1"></td>
              <td className="border-r border-b border-black p-1"></td>
              <td className="border-r border-b border-black p-1"></td>
              <td className="border-r border-b border-black p-1"></td>
              <td className="border-r border-b border-black p-1"></td>
              <td className="border-r border-b border-black p-1"></td>
              <td className="border-r border-b border-black p-1"></td>
            </>
          )}
        </tr>
      );
    }

    const isBoldRow = Boolean(row.isBold || row.isSelfSub || row.hasSubCode || isYellow);

    return (
      <tr key={row.key} className={`align-top ${rowBgClass}`} style={rowStyle}>
        <td className={`border-x border-b border-black p-1 text-center font-mono text-black ${isBoldRow ? 'font-bold' : ''}`}>
          {row.itemCode}
        </td>
        <td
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
            className={`text-black whitespace-pre-line ${
              isBoldRow ? 'font-bold' : 'font-normal'
            }`}
          >
            {row.description}
          </div>
          {row.specification && (
            <div className="text-black whitespace-pre-line pl-3 text-[9px] sm:text-[9.5px] font-normal">
              {row.specification}
            </div>
          )}
        </td>
        <td className="border-r border-b border-black p-1 text-center font-mono">
          {row.quantity > 0 ? row.quantity : ''}
        </td>
        <td className="border-r border-b border-black p-1 text-center font-medium">{row.unit || ''}</td>
        <td className="border-r border-b border-black p-1 text-right font-mono">
          {row.materialPrice > 0 ? row.materialPrice.toLocaleString('th-TH') : hasNumbers ? '-' : ''}
        </td>
        <td className="border-r border-b border-black p-1 text-right font-mono">
          {row.materialAmount > 0 ? row.materialAmount.toLocaleString('th-TH') : hasNumbers || isYellow ? '-' : ''}
        </td>
        <td className="border-r border-b border-black p-1 text-right font-mono">
          {row.laborPrice > 0 ? row.laborPrice.toLocaleString('th-TH') : hasNumbers ? '-' : ''}
        </td>
        <td className="border-r border-b border-black p-1 text-right font-mono">
          {row.laborAmount > 0 ? row.laborAmount.toLocaleString('th-TH') : hasNumbers || isYellow ? '-' : ''}
        </td>
        <td className={`border-r border-b border-black p-1 text-right font-mono ${isBoldRow ? 'font-bold' : 'font-semibold'}`}>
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
            } w-full max-w-[210mm] mx-auto bg-white p-[8mm] sm:p-[10mm] shadow-xl border border-slate-300 print:shadow-none print:border-none print:p-[8mm] print:max-w-none print:w-full flex flex-col justify-start leading-normal text-black box-border min-h-[270mm] sm:min-h-[275mm] print:min-h-0 print:h-auto`}
          >
            <div className="flex-1 flex flex-col">
              {renderHeaderAndInfo(pageNumber)}

              {/* Table of BOQ Items */}
              <table className="w-full border-collapse border border-black text-[9.5px] sm:text-[10px] mb-0">
                {renderTableHeader()}
                <tbody>
                  {pageSlice.rows.map((row) => renderBoqRow(row))}

                  {/* Vertical-line spacer extending cleanly to bottom of A4 */}
                  <tr style={{ height: `${pageSlice.spacerHeightMm}mm` }}>
                    <td className={`border-x border-black ${!pageSlice.isLastPage ? 'border-b' : ''}`}></td>
                    <td className={`border-r border-black ${!pageSlice.isLastPage ? 'border-b' : ''}`}></td>
                    <td className={`border-r border-black ${!pageSlice.isLastPage ? 'border-b' : ''}`}></td>
                    <td className={`border-r border-black ${!pageSlice.isLastPage ? 'border-b' : ''}`}></td>
                    <td className={`border-r border-black ${!pageSlice.isLastPage ? 'border-b' : ''}`}></td>
                    <td className={`border-r border-black ${!pageSlice.isLastPage ? 'border-b' : ''}`}></td>
                    <td className={`border-r border-black ${!pageSlice.isLastPage ? 'border-b' : ''}`}></td>
                    <td className={`border-r border-black ${!pageSlice.isLastPage ? 'border-b' : ''}`}></td>
                    <td className={`border-r border-black ${!pageSlice.isLastPage ? 'border-b' : ''}`}></td>
                  </tr>

                  {/* Final BOQ page: Subtotal + Customer Totals (NO overhead row) */}
                  {pageSlice.isLastPage && (
                    <>
                      <tr
                        className="bg-[#b4c6e7] font-bold text-center border-t border-b border-black text-[9.5px] sm:text-[10px]"
                        style={BLUE_SUBTOTAL_STYLE}
                      >
                        <td
                          colSpan={4}
                          className="border-x border-black p-1 text-center font-bold"
                          style={BLUE_SUBTOTAL_STYLE}
                        >
                          สรุปหมวดค่าแรงงานและอุปกรณ์
                        </td>
                        <td
                          className="border-r border-black p-1 font-mono text-center"
                          style={BLUE_SUBTOTAL_STYLE}
                        >
                          -
                        </td>
                        <td
                          className="border-r border-black p-1 text-right font-mono font-bold"
                          style={BLUE_SUBTOTAL_STYLE}
                        >
                          {totalMaterial > 0 ? totalMaterial.toLocaleString('th-TH') : '-'}
                        </td>
                        <td
                          className="border-r border-black p-1 font-mono text-center"
                          style={BLUE_SUBTOTAL_STYLE}
                        >
                          -
                        </td>
                        <td
                          className="border-r border-black p-1 text-right font-mono font-bold"
                          style={BLUE_SUBTOTAL_STYLE}
                        >
                          {totalLabour > 0 ? totalLabour.toLocaleString('th-TH') : '-'}
                        </td>
                        <td
                          className="border-r border-black p-1 text-right font-mono font-bold"
                          style={BLUE_SUBTOTAL_STYLE}
                        >
                          {subtotal.toLocaleString('th-TH')}
                        </td>
                      </tr>

                      {/* Remarks & Financial Totals (Customer-facing: no Overhead & Profit line) */}
                      <tr>
                        <td
                          colSpan={4}
                          rowSpan={summaryRowSpan}
                          className="border-x border-b border-black p-2 sm:p-2.5 align-top"
                        >
                          <div className="space-y-1 text-[9.5px] sm:text-[10px]">
                            <div className="font-bold">
                              หมายเหตุ : {activeRev?.notes || 'ระยะเวลาในการดำเนินงาน 30 วัน'}
                            </div>
                            <div className="font-bold mt-1.5">เงื่อนไขในการชำระเงิน</div>
                            <div className="text-black whitespace-pre-line pl-2">
                              {activeRev?.paymentTerms || '- เบิกหลังส่งมอบงาน เครดิต 30 วัน'}
                            </div>
                          </div>
                        </td>

                        <td
                          colSpan={4}
                          className="border-r border-b border-black p-1 pl-2 text-left font-semibold text-[9.5px] sm:text-[10px]"
                        >
                          ค่าใช้จ่ายทั้งหมด
                        </td>
                        <td className="border-r border-b border-black p-1 text-right font-mono font-semibold text-[9.5px] sm:text-[10px]">
                          {subtotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>

                      <tr>
                        <td
                          colSpan={4}
                          className="border-r border-b border-black p-1 pl-2 text-left font-semibold text-[9.5px] sm:text-[10px]"
                        >
                          ค่าดำเนินการและผลกำไร
                        </td>
                        <td className="border-r border-b border-black p-1 text-right font-mono font-semibold text-[9.5px] sm:text-[10px]">
                          {overheadAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>

                      <tr>
                        <td
                          colSpan={4}
                          className="border-r border-b border-black p-1 pl-2 text-left font-semibold text-[9.5px] sm:text-[10px]"
                        >
                          ราคารวมทั้งหมด
                        </td>
                        <td className="border-r border-b border-black p-1 text-right font-mono font-semibold text-[9.5px] sm:text-[10px]">
                          {totalBeforeVat.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>

                      <tr>
                        <td
                          colSpan={4}
                          className="border-r border-b border-black p-1 pl-2 text-left font-semibold text-[9.5px] sm:text-[10px]"
                        >
                          ภาษีมูลค่าเพิ่ม {vatRate}%
                        </td>
                        <td className="border-r border-b border-black p-1 text-right font-mono font-semibold text-[9.5px] sm:text-[10px]">
                          {vatAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>

                      <tr>
                        <td
                          colSpan={4}
                          className="border-r border-b border-black p-1 pl-2 text-left font-bold text-[9.5px] sm:text-[10px]"
                        >
                          รวมยอดเงินทั้งหมด
                        </td>
                        <td className="border-r border-b border-black p-1 text-right font-mono font-bold text-[10.5px] sm:text-[11px] underline">
                          {grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>

              {/* 3 Authentic Signature Boxes (strictly on the final BOQ page) */}
              {pageSlice.isLastPage && (
                <>
                  <div
                    className="border-x border-b border-black grid grid-cols-3 text-center text-[9.5px] sm:text-[10px] bg-white break-inside-avoid page-break-inside-avoid"
                    style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
                  >
                    {/* Col 1: ผู้ตกลงรับราคา */}
                    <div className="p-2 sm:p-2.5 pb-2.5 border-r border-black flex flex-col justify-between min-h-[110px]">
                      <div className="font-bold text-black h-5 flex items-center justify-center">
                        ผู้ตกลงรับราคา
                      </div>
                      <div className="flex-1 flex flex-col items-center justify-end">
                        <div className="h-9 flex items-end justify-center mb-1">
                          {activeRev?.clientSignatureUrl ? (
                            <img
                              src={activeRev.clientSignatureUrl}
                              alt="Client Signature"
                              className="h-8 max-w-[150px] object-contain"
                            />
                          ) : null}
                        </div>
                        <div className="w-[160px] border-b border-dashed border-black mx-auto"></div>
                        <div className="h-4 flex items-center justify-center text-[9px] sm:text-[9.5px] text-black font-medium mt-0.5">
                          {activeRev?.clientSignerName ? `(${activeRev.clientSignerName})` : ''}
                        </div>
                      </div>
                      <div className="flex items-center justify-center gap-1.5 w-[160px] mx-auto text-[9px] sm:text-[9.5px] mt-2">
                        <span className="shrink-0 text-black">วันที่</span>
                        <div className="flex-1 border-b border-dashed border-black relative flex items-center justify-center h-4">
                          {activeRev?.clientSignedDate ? (
                            <span className="font-mono text-[9px] sm:text-[9.5px] text-black absolute bottom-0.5 text-center">
                              {new Date(activeRev.clientSignedDate).toLocaleDateString('th-TH')}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Col 2: ผู้จัดทำและเสนอราคา */}
                    <div className="p-2 sm:p-2.5 pb-2.5 border-r border-black flex flex-col justify-between min-h-[110px]">
                      <div className="font-bold text-black h-5 flex items-center justify-center">
                        ผู้จัดทำและเสนอราคา
                      </div>
                      <div className="flex-1 flex flex-col items-center justify-end">
                        <div className="h-9 flex items-end justify-center mb-1">
                          {activeRev?.preparedSignatureUrl ? (
                            <img
                              src={activeRev.preparedSignatureUrl}
                              alt="Prepared Signature"
                              className="h-8 max-w-[150px] object-contain"
                            />
                          ) : null}
                        </div>
                        <div className="w-[160px] border-b border-dashed border-black mx-auto"></div>
                        <div className="h-4 flex items-center justify-center text-[9px] sm:text-[9.5px] text-black font-medium mt-0.5">
                          ({activeRev?.preparedBy || 'ผู้จัดทำและเสนอราคา'})
                        </div>
                      </div>
                      <div className="flex items-center justify-center gap-1.5 w-[160px] mx-auto text-[9px] sm:text-[9.5px] mt-2">
                        <span className="shrink-0 text-black">วันที่</span>
                        <div className="flex-1 border-b border-dashed border-black relative flex items-center justify-center h-4">
                          {activeRev?.preparedDate || formattedDocDate ? (
                            <span className="font-mono text-[9px] sm:text-[9.5px] text-black absolute bottom-0.5 text-center">
                              {activeRev?.preparedDate
                                ? new Date(activeRev.preparedDate).toLocaleDateString('th-TH')
                                : formattedDocDate}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Col 3: บริษัท ช่างพราว เอ็นจิเนียริ่ง จำกัด */}
                    <div className="p-2 sm:p-2.5 pb-2.5 flex flex-col justify-between min-h-[110px]">
                      <div className="font-bold text-black h-5 flex items-center justify-center">
                        {company.companyNameTh}
                      </div>
                      <div className="flex-1 flex flex-col items-center justify-end">
                        <div className="h-9 flex items-end justify-center mb-1">
                          {activeRev?.approvedSignatureUrl ? (
                            <img
                              src={activeRev.approvedSignatureUrl}
                              alt="Signature"
                              className="h-8 max-w-[150px] object-contain"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                          ) : null}
                        </div>
                        <div className="w-[160px] border-b border-dashed border-black mx-auto"></div>
                        <div className="h-4 flex items-center justify-center text-[9px] sm:text-[9.5px] text-black font-medium mt-0.5">
                          ({activeRev?.approvedBy || 'ผู้มีอำนาจลงนาม / AUTHORIZED SIGNATURE'})
                        </div>
                      </div>
                      <div className="flex items-center justify-center gap-1.5 w-[160px] mx-auto text-[9px] sm:text-[9.5px] mt-2">
                        <span className="shrink-0 text-black">วันที่</span>
                        <div className="flex-1 border-b border-dashed border-black relative flex items-center justify-center h-4">
                          {activeRev?.approvedDate || formattedDocDate ? (
                            <span className="font-mono text-[9px] sm:text-[9.5px] text-black absolute bottom-0.5 text-center">
                              {activeRev?.approvedDate
                                ? new Date(activeRev.approvedDate).toLocaleDateString('th-TH')
                                : formattedDocDate}
                            </span>
                          ) : null}
                        </div>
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
                </>
              )}
            </div>
          </div>
        );
      })}

      {/* Photo Pages: Rendered sequentially without table frames; 2 photos per page */}
      {photoPages.map((pagePhotos, photoPageIdx) => {
        const pageNumber = boqPages.length + photoPageIdx + 1;
        return (
          <div
            key={`photo-page-${photoPageIdx}`}
            className="print-sheet print-break-page w-full max-w-[210mm] mx-auto bg-white p-[8mm] sm:p-[10mm] shadow-xl border border-slate-300 print:shadow-none print:border-none print:p-[8mm] print:max-w-none print:w-full flex flex-col justify-start leading-normal text-black box-border"
          >
            {renderHeaderAndInfo(pageNumber)}

            <table className="w-full border-collapse border border-black text-[9.5px] sm:text-[10px] mb-3">
              {renderTableHeader()}
            </table>

            <div className="flex-1 flex flex-col items-center justify-start py-3 gap-5">
              {pagePhotos.map((photoUrl, pIdx) => (
                <div key={pIdx} className="w-full flex items-center justify-center">
                  <img
                    src={photoUrl}
                    alt={`ภาพถ่ายประกอบที่ ${photoPageIdx * 2 + pIdx + 1}`}
                    className="max-h-[96mm] max-w-full object-contain"
                  />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
