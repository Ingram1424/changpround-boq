'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Building2, Check, ChevronDown } from 'lucide-react';

/**
 * Document heading typed straight into spreadsheet-style cells.
 * The layout mirrors the two heading boxes of the company quotation form
 * (left: customer / address / job / location / attention, right: number / date / contact / phone)
 * so what the user fills in here is what the printed paper shows.
 */

export type SheetHeaderField =
  | 'customerName'
  | 'customerAddress'
  | 'title'
  | 'workingLocation'
  | 'attnName'
  | 'documentNumber'
  | 'documentDate'
  | 'contactPerson'
  | 'contactPhone';

export type SheetHeaderValues = Record<SheetHeaderField, string>;

export interface SheetCustomerOption {
  id: string;
  name: string;
  code?: string | null;
  address?: string | null;
  taxId?: string | null;
}

interface SheetHeaderBlockProps {
  values: SheetHeaderValues;
  onChange: (field: SheetHeaderField, value: string) => void;
  customers?: SheetCustomerOption[];
  selectedCustomerId?: string;
  onPickCustomer?: (customerId: string) => void;
  documentNumberPlaceholder?: string;
  documentNumberReadOnly?: boolean;
}

interface CellDef {
  field: SheetHeaderField;
  label: string;
  placeholder?: string;
  type?: 'text' | 'date';
  required?: boolean;
  mono?: boolean;
}

const LEFT_CELLS: CellDef[] = [
  { field: 'customerName', label: 'ลูกค้า :', placeholder: 'พิมพ์ค้นหาชื่อลูกค้า / หน่วยงาน หรือบริษัท' },
  { field: 'customerAddress', label: 'ที่อยู่ :', placeholder: 'ที่อยู่ / สาขา / ที่ตั้ง' },
  { field: 'title', label: 'ชื่องาน', placeholder: 'เช่น งานซ่อมบำรุงเปลี่ยนวาล์วดับเพลิง ชั้น 2', required: true },
  { field: 'workingLocation', label: 'สถานที่', placeholder: 'เช่น แผนกคลังยา ชั้น 1 อาคาร PA' },
  { field: 'attnName', label: 'เรียน', placeholder: 'เช่น ผู้จัดการฝ่ายวิศวกรรม' },
];

const RIGHT_CELLS: (CellDef | null)[] = [
  { field: 'documentNumber', label: 'QUOTATION NO :', mono: true },
  { field: 'documentDate', label: 'วันที่ / DATE :', type: 'date' },
  { field: 'contactPerson', label: 'CONTACT :', placeholder: 'ผู้ประสานงาน' },
  { field: 'contactPhone', label: 'โทรศัพท์ :', placeholder: 'เช่น 08X-XXX-XXXX' },
  null, // "หน้า :" row — page number is produced at print time
];

const LABEL_CLASS =
  'px-2.5 py-1.5 bg-[#f3f6f4] text-[11px] font-bold text-slate-700 border-b border-r border-slate-300 flex items-center whitespace-nowrap';
const VALUE_CLASS = 'border-b border-r border-slate-300 bg-white flex items-stretch min-w-0';
const INPUT_CLASS =
  'w-full min-w-0 px-2.5 py-1.5 text-xs text-slate-900 bg-transparent placeholder:text-slate-400 focus:outline-none focus:bg-emerald-50/60 focus:ring-2 focus:ring-inset focus:ring-[#107c41]';

export function SheetHeaderBlock({
  values,
  onChange,
  customers,
  selectedCustomerId,
  onPickCustomer,
  documentNumberPlaceholder,
  documentNumberReadOnly,
}: SheetHeaderBlockProps) {
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const customerBoxRef = useRef<HTMLDivElement | null>(null);
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);

  const hasCustomers = Boolean(customers && customers.length > 0 && onPickCustomer);
  const customerQuery = values.customerName.trim().toLowerCase();
  const filteredCustomers = (customers || []).filter((c) => {
    if (!customerQuery) return true;
    return (
      c.name.toLowerCase().includes(customerQuery) ||
      (c.address || '').toLowerCase().includes(customerQuery) ||
      (c.code || '').toLowerCase().includes(customerQuery)
    );
  });

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (customerBoxRef.current && !customerBoxRef.current.contains(e.target as Node)) {
        setCustomerDropdownOpen(false);
        setHighlightIdx(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const focusCell = (side: 'L' | 'R', rowIdx: number) => {
    const el = inputRefs.current[`${side}-${rowIdx}`];
    if (el) {
      el.focus();
      if (el.type !== 'date') el.select();
      return true;
    }
    return false;
  };

  const handleSelectCustomer = (customer: SheetCustomerOption) => {
    onPickCustomer?.(customer.id);
    setCustomerDropdownOpen(false);
    setHighlightIdx(-1);
    // If address was auto-filled, jump straight to job title (row 2); otherwise jump to address (row 1)
    setTimeout(() => {
      focusCell('L', customer.address ? 2 : 1);
    }, 0);
  };

  // Excel-like movement: Enter / ArrowDown goes one row down in the same column,
  // ArrowUp one row up. Date cells keep the arrow keys for changing the date.
  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    side: 'L' | 'R',
    rowIdx: number,
    isDate: boolean,
    isCustomerField: boolean
  ) => {
    if (isCustomerField && hasCustomers) {
      if (e.key === 'Escape') {
        if (customerDropdownOpen) {
          e.preventDefault();
          setCustomerDropdownOpen(false);
          setHighlightIdx(-1);
        }
        return;
      }

      if (e.key === 'Tab') {
        setCustomerDropdownOpen(false);
        setHighlightIdx(-1);
        return;
      }

      if (customerDropdownOpen && filteredCustomers.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setHighlightIdx((prev) => (prev < filteredCustomers.length - 1 ? prev + 1 : 0));
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setHighlightIdx((prev) => (prev > 0 ? prev - 1 : filteredCustomers.length - 1));
          return;
        }
        if (e.key === 'Enter' && highlightIdx >= 0 && highlightIdx < filteredCustomers.length) {
          e.preventDefault();
          handleSelectCustomer(filteredCustomers[highlightIdx]);
          return;
        }
      }
    }

    const goDown = e.key === 'Enter' || (!isDate && e.key === 'ArrowDown');
    const goUp = !isDate && e.key === 'ArrowUp';
    if (!goDown && !goUp) return;
    e.preventDefault();
    if (isCustomerField) {
      setCustomerDropdownOpen(false);
      setHighlightIdx(-1);
    }
    if (goDown) {
      if (!focusCell(side, rowIdx + 1) && side === 'L') focusCell('R', 0);
    } else if (!focusCell(side, rowIdx - 1) && side === 'R') {
      focusCell('L', LEFT_CELLS.length - 1);
    }
  };

  const renderInput = (cell: CellDef, side: 'L' | 'R', rowIdx: number) => {
    const isDate = cell.type === 'date';
    const isCustomerField = cell.field === 'customerName';
    const readOnly = cell.field === 'documentNumber' && documentNumberReadOnly;
    return (
      <input
        ref={(el) => {
          inputRefs.current[`${side}-${rowIdx}`] = el;
        }}
        type={isDate ? 'date' : 'text'}
        value={values[cell.field]}
        required={cell.required}
        readOnly={readOnly}
        autoComplete="off"
        aria-label={cell.label.replace(' :', '')}
        data-sheet-header-field={cell.field}
        placeholder={
          cell.field === 'documentNumber' ? documentNumberPlaceholder || 'ระบบออกเลขให้' : cell.placeholder
        }
        onFocus={() => {
          if (isCustomerField && hasCustomers) {
            setCustomerDropdownOpen(true);
            setHighlightIdx(-1);
          }
        }}
        onChange={(e) => {
          const val = e.target.value;
          onChange(cell.field, val);
          if (isCustomerField && hasCustomers) {
            setCustomerDropdownOpen(true);
            setHighlightIdx(val.trim() ? 0 : -1);
          }
        }}
        onKeyDown={(e) => handleKeyDown(e, side, rowIdx, isDate, isCustomerField)}
        className={`${INPUT_CLASS} ${cell.mono ? 'font-mono font-bold text-blue-900' : ''} ${
          readOnly ? 'bg-slate-50 text-slate-600 cursor-not-allowed' : ''
        }`}
      />
    );
  };

  return (
    <div
      className="grid grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-[auto_minmax(0,1fr)_auto_minmax(180px,260px)] border-t border-l border-slate-300 text-xs"
      data-testid="sheet-header-block"
    >
      {LEFT_CELLS.map((left, rowIdx) => {
        const right = RIGHT_CELLS[rowIdx];
        const isCustomerRow = left.field === 'customerName';
        return (
          <React.Fragment key={left.field}>
            <div className={LABEL_CLASS}>
              {left.label}
              {left.required && <span className="text-rose-500 ml-0.5">*</span>}
            </div>
            <div
              ref={isCustomerRow ? customerBoxRef : undefined}
              className={`${VALUE_CLASS} ${isCustomerRow ? 'relative' : ''}`}
            >
              {renderInput(left, 'L', rowIdx)}
              {isCustomerRow && hasCustomers && (
                <>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      setCustomerDropdownOpen((prev) => !prev);
                      inputRefs.current['L-0']?.focus();
                    }}
                    title="เลือกลูกค้า / หน่วยงานจากรายชื่อ"
                    aria-label="เลือกลูกค้าจากรายชื่อ"
                    className="shrink-0 px-2 border-l border-slate-200 bg-[#f3f6f4] hover:bg-emerald-50 text-slate-500 hover:text-[#107c41] flex items-center justify-center transition"
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${customerDropdownOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {customerDropdownOpen && (
                    <div
                      className="absolute left-0 right-0 top-full z-50 mt-0.5 bg-white border border-slate-300 rounded-lg shadow-lg max-h-64 overflow-y-auto"
                      role="listbox"
                      aria-label="รายชื่อลูกค้าและหน่วยงาน"
                    >
                      <div className="sticky top-0 bg-slate-50 border-b border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-500 flex items-center justify-between">
                        <span>รายชื่อลูกค้า / หน่วยงาน</span>
                        <span>พบ {filteredCustomers.length} รายการ</span>
                      </div>

                      {filteredCustomers.length === 0 ? (
                        <div className="px-3 py-2.5 text-[11px] text-slate-500">
                          ไม่พบ &quot;{values.customerName}&quot; ในรายชื่อ — สามารถพิมพ์ชื่อใหม่ต่อได้เลย
                        </div>
                      ) : (
                        filteredCustomers.map((c, idx) => {
                          const isSelected = selectedCustomerId === c.id;
                          const isHighlighted = idx === highlightIdx;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleSelectCustomer(c);
                              }}
                              onMouseEnter={() => setHighlightIdx(idx)}
                              className={`w-full text-left px-2.5 py-2 border-b border-slate-100 last:border-b-0 flex items-start gap-2 transition ${
                                isHighlighted
                                  ? 'bg-emerald-50 text-emerald-950'
                                  : isSelected
                                    ? 'bg-blue-50/70 text-blue-950'
                                    : 'hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <Building2 className="w-3.5 h-3.5 text-[#107c41] shrink-0 mt-0.5" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-semibold truncate">{c.name}</span>
                                  {c.code && (
                                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{c.code}</span>
                                  )}
                                </div>
                                {c.address && (
                                  <p className="text-[11px] text-slate-500 truncate mt-0.5">{c.address}</p>
                                )}
                              </div>
                              {isSelected && <Check className="w-3.5 h-3.5 text-[#107c41] shrink-0 mt-0.5" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {right ? (
              <>
                <div className={LABEL_CLASS}>{right.label}</div>
                <div className={VALUE_CLASS}>{renderInput(right, 'R', rowIdx)}</div>
              </>
            ) : (
              <>
                <div className={LABEL_CLASS}>หน้า :</div>
                <div className={`${VALUE_CLASS} px-2.5 py-1.5 text-slate-400`}>ระบบใส่ให้ตอนพิมพ์</div>
              </>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
