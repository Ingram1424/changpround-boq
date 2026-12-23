'use client';

import React, { useState } from 'react';
import { Camera, GripVertical, LayoutGrid, PenTool, Plus, Trash2, Upload, X } from 'lucide-react';
import { PhotoBoardData, PhotoBoardItem, PhotoBoardPage, PhotoPageLayout } from '@/lib/photoUtils';
import { PhotoMarkupModal } from './PhotoMarkupModal';

interface PhotoPageBoardProps {
  value: PhotoBoardData;
  onChange: (next: PhotoBoardData) => void;
}

const LAYOUT_OPTIONS: { value: PhotoPageLayout; label: string }[] = [
  { value: 1, label: '1 รูป/หน้า' },
  { value: 2, label: '2 รูป (บน-ล่าง)' },
  { value: 3, label: '3 รูป' },
  { value: 4, label: '4 รูป (2×2)' },
  { value: 6, label: '6 รูป (2×3)' },
];

export function PhotoPageBoard({ value, onChange }: PhotoPageBoardProps) {
  const [uploading, setUploading] = useState(false);
  const [dragInfo, setDragInfo] = useState<{ pageIdx: number; itemIdx: number } | null>(null);
  const [markupTarget, setMarkupTarget] = useState<{
    pageIdx: number;
    itemIdx: number;
    url: string;
  } | null>(null);

  const totalPhotos = value.pages.reduce((sum, p) => sum + p.items.length, 0);

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    try {
      const uploadedItems: PhotoBoardItem[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > 4 * 1024 * 1024) {
          alert(`ไฟล์ "${file.name}" มีขนาดใหญ่เกิน 4 MB`);
          continue;
        }
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        if (res.status === 413) {
          alert(`ไฟล์ "${file.name}" มีขนาดใหญ่เกินกว่าที่เซิร์ฟเวอร์รองรับ (ไม่เกิน 4 MB)`);
          continue;
        }
        const data = await res.json();
        if (res.ok && data.url) {
          uploadedItems.push({
            id: `photo_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
            url: data.url,
            caption: '',
          });
        } else {
          alert(data.error || `อัปโหลดรูปภาพ "${file.name}" ไม่สำเร็จ`);
        }
      }

      if (uploadedItems.length > 0) {
        const nextPages = value.pages.map((p) => ({ ...p, items: [...p.items] }));
        if (nextPages.length === 0) {
          for (let i = 0; i < uploadedItems.length; i += 2) {
            nextPages.push({
              id: `page_${Date.now()}_${i}`,
              perPage: 2,
              items: uploadedItems.slice(i, i + 2),
            });
          }
        } else {
          let remaining = [...uploadedItems];
          // Fill any open slots in existing pages first
          for (const page of nextPages) {
            while (page.items.length < page.perPage && remaining.length > 0) {
              page.items.push(remaining.shift()!);
            }
          }
          // Create new pages for remaining photos using the last page's layout
          const fallbackLayout = nextPages[nextPages.length - 1]?.perPage || 2;
          while (remaining.length > 0) {
            nextPages.push({
              id: `page_${Date.now()}_${nextPages.length}`,
              perPage: fallbackLayout,
              items: remaining.splice(0, fallbackLayout),
            });
          }
        }
        onChange({ pages: nextPages });
      }
    } catch {
      alert('เกิดข้อผิดพลาดในการอัปโหลดรูปภาพ');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAutoArrange = (perPage: PhotoPageLayout) => {
    const allItems = value.pages.flatMap((p) => p.items);
    if (allItems.length === 0) return;
    const nextPages: PhotoBoardPage[] = [];
    for (let i = 0; i < allItems.length; i += perPage) {
      nextPages.push({
        id: `page_auto_${Date.now()}_${i}`,
        perPage,
        items: allItems.slice(i, i + perPage),
      });
    }
    onChange({ pages: nextPages });
  };

  const handleAddPage = () => {
    onChange({
      pages: [
        ...value.pages,
        { id: `page_${Date.now()}`, perPage: 2, items: [] },
      ],
    });
  };

  const handleRemovePage = (pageIdx: number) => {
    const next = value.pages.filter((_, idx) => idx !== pageIdx);
    onChange({ pages: next });
  };

  const handleChangePageLayout = (pageIdx: number, perPage: PhotoPageLayout) => {
    onChange({
      pages: value.pages.map((p, idx) => (idx === pageIdx ? { ...p, perPage } : p)),
    });
  };

  const handleRemovePhoto = (pageIdx: number, itemIdx: number) => {
    onChange({
      pages: value.pages.map((p, pI) =>
        pI === pageIdx ? { ...p, items: p.items.filter((_, iI) => iI !== itemIdx) } : p
      ),
    });
  };

  const handleUpdateCaption = (pageIdx: number, itemIdx: number, caption: string) => {
    onChange({
      pages: value.pages.map((p, pI) =>
        pI === pageIdx
          ? {
              ...p,
              items: p.items.map((it, iI) => (iI === itemIdx ? { ...it, caption } : it)),
            }
          : p
      ),
    });
  };

  const handleDropOnItem = (targetPageIdx: number, targetItemIdx: number) => {
    if (!dragInfo) return;
    if (dragInfo.pageIdx === targetPageIdx && dragInfo.itemIdx === targetItemIdx) {
      setDragInfo(null);
      return;
    }

    const nextPages = value.pages.map((p) => ({ ...p, items: [...p.items] }));
    const [moved] = nextPages[dragInfo.pageIdx].items.splice(dragInfo.itemIdx, 1);
    if (!moved) {
      setDragInfo(null);
      return;
    }
    nextPages[targetPageIdx].items.splice(targetItemIdx, 0, moved);
    onChange({ pages: nextPages });
    setDragInfo(null);
  };

  const handleDropOnPageEnd = (targetPageIdx: number) => {
    if (!dragInfo) return;
    const nextPages = value.pages.map((p) => ({ ...p, items: [...p.items] }));
    const [moved] = nextPages[dragInfo.pageIdx].items.splice(dragInfo.itemIdx, 1);
    if (!moved) {
      setDragInfo(null);
      return;
    }
    nextPages[targetPageIdx].items.push(moved);
    onChange({ pages: nextPages });
    setDragInfo(null);
  };

  return (
    <div className="pt-4 border-t border-slate-100 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
          <Camera className="w-3.5 h-3.5 text-blue-600" />
          บอร์ดจัดหน้ากระดาษรูปภาพ / อุปกรณ์ (Photo Page Board)
          {totalPhotos > 0 && (
            <span className="text-[11px] font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200 normal-case">
              {totalPhotos} รูป • {value.pages.length} หน้า
            </span>
          )}
        </h4>
      </div>

      {/* Top Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition">
          <Upload className="w-3.5 h-3.5" />
          <span>{uploading ? 'กำลังอัปโหลด...' : '+ เลือกรูปภาพจากเครื่อง (เลือกได้หลายรูป)'}</span>
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={uploading}
            onChange={handleUploadPhotos}
            className="hidden"
          />
        </label>

        <button
          type="button"
          onClick={handleAddPage}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold transition"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>เพิ่มหน้าใหม่</span>
        </button>

        {totalPhotos > 0 && (
          <>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-[11px]">
              <span className="px-1.5 font-semibold text-slate-600 inline-flex items-center gap-1">
                <LayoutGrid className="w-3 h-3" />
                จัดทั้งหมดอัตโนมัติ:
              </span>
              {([1, 2, 3, 4, 6] as PhotoPageLayout[]).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => handleAutoArrange(n)}
                  className="px-2 py-1 rounded bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-semibold border border-slate-200 transition"
                >
                  {n} รูป
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onChange({ pages: [] })}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-semibold transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>ลบรูปทั้งหมด</span>
            </button>
          </>
        )}
      </div>

      {/* A4 Page Frames */}
      {value.pages.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {value.pages.map((page, pageIdx) => {
            const gridCols =
              page.perPage === 1 || page.perPage === 2
                ? 'grid-cols-1'
                : page.perPage === 6
                  ? 'grid-cols-2 sm:grid-cols-3'
                  : 'grid-cols-2';
            return (
              <div
                key={page.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnPageEnd(pageIdx);
                }}
                className="bg-slate-50 rounded-xl border-2 border-slate-300 p-3.5 space-y-3"
              >
                {/* Page Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-blue-600 text-white text-[11px] font-bold">
                      หน้าแนบ {pageIdx + 1}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      ({page.items.length} รูป)
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={page.perPage}
                      onChange={(e) =>
                        handleChangePageLayout(pageIdx, Number(e.target.value) as PhotoPageLayout)
                      }
                      className="border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-semibold bg-white text-slate-700"
                    >
                      {LAYOUT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleRemovePage(pageIdx)}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                      title="ลบหน้านี้"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Page Photos Grid */}
                {page.items.length === 0 ? (
                  <div className="h-32 rounded-lg border-2 border-dashed border-slate-300 bg-white/70 flex items-center justify-center text-xs text-slate-400">
                    ลากรูปมาวางในหน้านี้ได้เลย
                  </div>
                ) : (
                  <div className={`grid ${gridCols} gap-2.5`}>
                    {page.items.map((item, itemIdx) => (
                      <div
                        key={item.id}
                        draggable
                        onDragStart={(e) => {
                          e.stopPropagation();
                          setDragInfo({ pageIdx, itemIdx });
                        }}
                        onDragEnd={() => setDragInfo(null)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDropOnItem(pageIdx, itemIdx);
                        }}
                        className="bg-white rounded-lg border border-slate-200 p-2 space-y-1.5 shadow-2xs cursor-grab active:cursor-grabbing"
                      >
                        <div className="relative group">
                          <div className="w-full h-32 bg-slate-50 rounded border border-slate-100 flex items-center justify-center overflow-hidden">
                            <img
                              src={item.url}
                              alt={item.caption || `รูปที่ ${itemIdx + 1}`}
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-900/65 text-white text-[10px] font-mono inline-flex items-center gap-0.5">
                            <GripVertical className="w-2.5 h-2.5" />
                            #{itemIdx + 1}
                          </div>
                          <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setMarkupTarget({ pageIdx, itemIdx, url: item.url })
                              }
                              className="px-2 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold shadow-xs inline-flex items-center gap-1"
                              title="วาด / พิมพ์ข้อความลงบนรูป"
                            >
                              <PenTool className="w-2.5 h-2.5" />
                              วาด
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(pageIdx, itemIdx)}
                              className="p-1 rounded bg-white/95 hover:bg-rose-600 hover:text-white text-rose-600 shadow-xs transition"
                              title="ลบรูปนี้"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={item.caption || ''}
                          onChange={(e) => handleUpdateCaption(pageIdx, itemIdx, e.target.value)}
                          placeholder={`รูปที่ ${itemIdx + 1} (คลิกพิมพ์คำอธิบาย...)`}
                          className="w-full border border-slate-200 rounded px-2 py-1 text-[11px] bg-slate-50/70 focus:bg-white focus:outline-none focus:border-blue-400"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {markupTarget && (
        <PhotoMarkupModal
          imageUrl={markupTarget.url}
          onClose={() => setMarkupTarget(null)}
          onSave={(newUrl) => {
            onChange({
              pages: value.pages.map((p, pI) =>
                pI === markupTarget.pageIdx
                  ? {
                      ...p,
                      items: p.items.map((it, iI) =>
                        iI === markupTarget.itemIdx ? { ...it, url: newUrl } : it
                      ),
                    }
                  : p
              ),
            });
            setMarkupTarget(null);
          }}
        />
      )}
    </div>
  );
}
