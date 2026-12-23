'use client';

import React, { useEffect, useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Plus, Trash2, X, StickyNote, ZoomIn } from 'lucide-react';

export interface InternalRefImage {
  id: string;
  url: string;
  caption?: string;
}

export interface InternalRefNote {
  id: string;
  text: string;
}

export interface InternalRefData {
  images: InternalRefImage[];
  notes: InternalRefNote[];
}

export function parseInternalRefs(raw?: string | null): InternalRefData {
  if (!raw || typeof raw !== 'string') return { images: [], notes: [] };
  try {
    const parsed = JSON.parse(raw);
    return {
      images: Array.isArray(parsed?.images) ? parsed.images : [],
      notes: Array.isArray(parsed?.notes) ? parsed.notes : [],
    };
  } catch {
    return { images: [], notes: [] };
  }
}

export function serializeInternalRefs(data: InternalRefData): string | null {
  if (data.images.length === 0 && data.notes.length === 0) return null;
  return JSON.stringify(data);
}

export function countInternalRefs(data: InternalRefData): number {
  return data.images.length + data.notes.length;
}

interface InternalReferencePanelProps {
  value: InternalRefData;
  onChange?: (next: InternalRefData) => void;
  onClose?: () => void;
  readOnly?: boolean;
}

export function InternalReferencePanel({
  value,
  onChange,
  onClose,
  readOnly = false,
}: InternalReferencePanelProps) {
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  const uploadImageFiles = async (files: File[]) => {
    if (readOnly || !onChange || files.length === 0) return;
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    setUploading(true);
    try {
      const added: InternalRefImage[] = [];
      for (const file of imageFiles) {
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
          added.push({
            id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            url: data.url,
          });
        } else {
          alert(data.error || `อัปโหลดรูปภาพ "${file.name}" ไม่สำเร็จ`);
        }
      }
      if (added.length > 0) {
        onChange({
          ...valueRef.current,
          images: [...valueRef.current.images, ...added],
        });
      }
    } catch {
      alert('เกิดข้อผิดพลาดในการอัปโหลดรูปภาพ');
    } finally {
      setUploading(false);
    }
  };

  // Support Cmd+V / Ctrl+V pasting of LINE chat screenshots anywhere while panel is open
  useEffect(() => {
    if (readOnly) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        uploadImageFiles(files);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  const handleAddNote = () => {
    if (readOnly || !onChange) return;
    onChange({
      ...value,
      notes: [
        ...value.notes,
        { id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, text: '' },
      ],
    });
  };

  const handleUpdateNote = (id: string, text: string) => {
    if (readOnly || !onChange) return;
    onChange({
      ...value,
      notes: value.notes.map((n) => (n.id === id ? { ...n, text } : n)),
    });
  };

  const handleRemoveNote = (id: string) => {
    if (readOnly || !onChange) return;
    onChange({
      ...value,
      notes: value.notes.filter((n) => n.id !== id),
    });
  };

  const handleRemoveImage = (id: string) => {
    if (readOnly || !onChange) return;
    onChange({
      ...value,
      images: value.images.filter((img) => img.id !== id),
    });
  };

  const handleUpdateCaption = (id: string, caption: string) => {
    if (readOnly || !onChange) return;
    onChange({
      ...value,
      images: value.images.map((img) => (img.id === id ? { ...img, caption } : img)),
    });
  };

  const isEmpty = value.images.length === 0 && value.notes.length === 0;

  return (
    <div className="bg-white rounded-xl border border-slate-300 shadow-xs overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 flex items-start justify-between gap-2 bg-slate-50/70">
        <div className="flex items-start gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0 mt-0.5">
            <FileText className="w-4 h-4 text-blue-600" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900">เอกสารอ้างอิงภายใน</h3>
            <p className="text-[11px] text-slate-500">ไม่ติดออก PDF</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
            title="ปิดแผงอ้างอิงภายใน"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="p-3.5 space-y-3">
        {!readOnly && (
          <>
            {/* Paste / Drop / Upload Zone */}
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = Array.from(e.dataTransfer.files || []);
                uploadImageFiles(dropped);
              }}
              className={`block cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition ${
                isDragging
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/40'
              }`}
            >
              <ImageIcon className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
              <div className="text-xs font-semibold text-slate-700">
                {uploading ? (
                  'กำลังอัปโหลดรูป...'
                ) : (
                  <>
                    กด{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 text-[10px] font-mono shadow-2xs">
                      Cmd+V
                    </kbd>{' '}
                    วางรูปแชท LINE ได้เลย
                  </>
                )}
              </div>
              <div className="text-[10.5px] text-slate-400 mt-1">
                หรือคลิกเลือกรูป / ลากไฟล์มาวาง (ไม่เกิน 4 MB)
              </div>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={uploading}
                onChange={(e) => {
                  const selected = Array.from(e.target.files || []);
                  uploadImageFiles(selected);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>

            {/* Add Note Box Button */}
            <button
              type="button"
              onClick={handleAddNote}
              className="w-full py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>เพิ่มกล่องบันทึก</span>
            </button>
          </>
        )}

        {/* Empty State */}
        {isEmpty && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-center text-[11px] text-slate-500 leading-relaxed">
            {readOnly ? (
              'ยังไม่มีเอกสารอ้างอิงภายใน'
            ) : (
              <>
                ยังไม่มีรูปหรือกล่องบันทึก — กด <strong className="text-slate-700">Cmd+V</strong> วางรูป หรือกด{' '}
                <strong className="text-slate-700">+ เพิ่มกล่องบันทึก</strong>
              </>
            )}
          </div>
        )}

        {/* Note Boxes */}
        {value.notes.map((note, idx) => (
          <div
            key={note.id}
            className="rounded-xl border border-amber-200 bg-amber-50/60 p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between text-[11px] font-bold text-amber-900">
              <span className="inline-flex items-center gap-1">
                <StickyNote className="w-3.5 h-3.5 text-amber-600" />
                บันทึกภายใน #{idx + 1}
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => handleRemoveNote(note.id)}
                  className="p-1 rounded text-rose-500 hover:bg-rose-100 transition"
                  title="ลบบันทึกนี้"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {readOnly ? (
              <p className="text-xs text-slate-800 whitespace-pre-line">{note.text || '-'}</p>
            ) : (
              <textarea
                rows={3}
                value={note.text}
                onChange={(e) => handleUpdateNote(note.id, e.target.value)}
                placeholder="พิมพ์บันทึกภายใน / ข้อความสรุปจากลูกค้า..."
                className="w-full border border-amber-200 rounded-lg p-2 text-xs bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
              />
            )}
          </div>
        ))}

        {/* Uploaded Images */}
        {value.images.map((img, idx) => (
          <div
            key={img.id}
            className="rounded-xl border border-slate-200 bg-slate-50 p-2 space-y-2"
          >
            <div className="relative group rounded-lg overflow-hidden bg-white border border-slate-200">
              <img
                src={img.url}
                alt={img.caption || `รูปอ้างอิง #${idx + 1}`}
                onClick={() => setPreviewUrl(img.url)}
                className="w-full max-h-52 object-contain cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setPreviewUrl(img.url)}
                className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-slate-900/70 text-white opacity-0 group-hover:opacity-100 transition"
                title="ขยายดูรูป"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => handleRemoveImage(img.id)}
                  className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/95 text-rose-600 hover:bg-rose-600 hover:text-white shadow-xs transition"
                  title="ลบรูปนี้"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {readOnly ? (
              img.caption ? (
                <div className="text-[11px] text-slate-600 px-1">{img.caption}</div>
              ) : null
            ) : (
              <input
                type="text"
                value={img.caption || ''}
                onChange={(e) => handleUpdateCaption(img.id, e.target.value)}
                placeholder="คำอธิบายรูป (ไม่บังคับ)..."
                className="w-full border border-slate-200 rounded-lg px-2 py-1 text-[11px] bg-white focus:outline-none focus:border-blue-400"
              />
            )}
          </div>
        ))}
      </div>

      {/* Lightbox Preview */}
      {previewUrl && (
        <div
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setPreviewUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewUrl}
            alt="ขยายรูปอ้างอิงภายใน"
            onClick={(e) => e.stopPropagation()}
            className="max-w-[92vw] max-h-[88vh] object-contain rounded-xl shadow-2xl bg-white"
          />
        </div>
      )}
    </div>
  );
}
