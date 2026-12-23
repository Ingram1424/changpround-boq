'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Circle,
  Eraser,
  MousePointer,
  Pen,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';

type ToolMode = 'select' | 'arrow' | 'pen' | 'circle' | 'rect' | 'text';
type TextSizeKey = 'sm' | 'md' | 'lg';

interface DrawStroke {
  tool: 'arrow' | 'pen' | 'circle' | 'rect';
  color: string;
  lineWidth: number;
  points: { x: number; y: number }[];
}

interface TextItem {
  id: string;
  x: number; // normalized 0..1 relative to canvas width
  y: number; // normalized 0..1 relative to canvas height
  text: string;
  color: string;
  size: TextSizeKey;
}

interface PhotoMarkupModalProps {
  imageUrl: string;
  onClose: () => void;
  onSave: (newUrl: string) => void;
}

const COLORS = ['#ef4444', '#2563eb', '#eab308', '#16a34a', '#ffffff', '#000000'];
const STROKE_SIZES = [
  { label: 'เล็ก', width: 3 },
  { label: 'กลาง', width: 6 },
  { label: 'ใหญ่', width: 10 },
];

function getFontPx(size: TextSizeKey, canvasWidth: number): number {
  const scale = Math.max(0.7, canvasWidth / 900);
  if (size === 'sm') return Math.round(18 * scale);
  if (size === 'lg') return Math.round(34 * scale);
  return Math.round(25 * scale);
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  lineWidth: number
) {
  const headLen = Math.max(12, lineWidth * 3.5);
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  ctx.beginPath();
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - headLen * Math.cos(angle - Math.PI / 6), to.y - headLen * Math.sin(angle - Math.PI / 6));
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - headLen * Math.cos(angle + Math.PI / 6), to.y - headLen * Math.sin(angle + Math.PI / 6));
  ctx.stroke();
}

function renderStroke(ctx: CanvasRenderingContext2D, stroke: DrawStroke, w: number, h: number) {
  if (stroke.points.length === 0) return;
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const pts = stroke.points.map((p) => ({ x: p.x * w, y: p.y * h }));
  const start = pts[0];
  const end = pts[pts.length - 1];

  if (stroke.tool === 'pen') {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
  } else if (stroke.tool === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    drawArrowHead(ctx, start, end, stroke.lineWidth);
  } else if (stroke.tool === 'rect') {
    ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
  } else if (stroke.tool === 'circle') {
    const rx = Math.abs(end.x - start.x) / 2;
    const ry = Math.abs(end.y - start.y) / 2;
    const cx = (start.x + end.x) / 2;
    const cy = (start.y + end.y) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(2, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function PhotoMarkupModal({ imageUrl, onClose, onSave }: PhotoMarkupModalProps) {
  const [tool, setTool] = useState<ToolMode>('arrow');
  const [color, setColor] = useState('#ef4444');
  const [strokeWidth, setStrokeWidth] = useState(6);
  const [strokes, setStrokes] = useState<DrawStroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<DrawStroke | null>(null);
  const [texts, setTexts] = useState<TextItem[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [draggingTextId, setDraggingTextId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Load image
  useEffect(() => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = img.naturalWidth || 900;
        canvas.height = img.naturalHeight || 650;
      }
      redraw();
    };
    img.src = imageUrl;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUrl]);

  const redraw = () => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    strokes.forEach((s) => renderStroke(ctx, s, canvas.width, canvas.height));
    if (activeStroke) renderStroke(ctx, activeStroke, canvas.width, canvas.height);
  };

  useEffect(() => {
    redraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strokes, activeStroke]);

  // Delete selected text via Delete/Backspace key when not typing inside input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedTextId && !editingTextId) {
        e.preventDefault();
        setTexts((prev) => prev.filter((t) => t.id !== selectedTextId));
        setSelectedTextId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedTextId, editingTextId]);

  const getNormalizedPoint = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (editingTextId) {
      setEditingTextId(null);
      return;
    }
    const pt = getNormalizedPoint(e);

    if (tool === 'text') {
      const id = `txt_${Date.now()}`;
      setTexts((prev) => [
        ...prev,
        { id, x: pt.x, y: pt.y, text: 'ข้อความ', color, size: 'md' },
      ]);
      setSelectedTextId(id);
      setEditingTextId(id);
      setTool('select');
      return;
    }

    if (tool === 'select') {
      setSelectedTextId(null);
      return;
    }

    setSelectedTextId(null);
    setActiveStroke({
      tool,
      color,
      lineWidth: strokeWidth,
      points: [pt],
    });
  };

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    const pt = getNormalizedPoint(e);
    if (draggingTextId) {
      setTexts((prev) =>
        prev.map((t) => (t.id === draggingTextId ? { ...t, x: pt.x, y: pt.y } : t))
      );
      return;
    }
    if (!activeStroke) return;
    if (activeStroke.tool === 'pen') {
      setActiveStroke({ ...activeStroke, points: [...activeStroke.points, pt] });
    } else {
      setActiveStroke({ ...activeStroke, points: [activeStroke.points[0], pt] });
    }
  };

  const handleCanvasMouseUp = () => {
    if (draggingTextId) {
      setDraggingTextId(null);
    }
    if (activeStroke) {
      setStrokes((prev) => [...prev, activeStroke]);
      setActiveStroke(null);
    }
  };

  const selectedText = texts.find((t) => t.id === selectedTextId) || null;

  const handleSave = async () => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;

    setSaving(true);
    try {
      const out = document.createElement('canvas');
      out.width = canvas.width;
      out.height = canvas.height;
      const ctx = out.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(img, 0, 0, out.width, out.height);
      strokes.forEach((s) => renderStroke(ctx, s, out.width, out.height));

      // Bake text overlays cleanly without selection border
      texts.forEach((t) => {
        if (!t.text.trim()) return;
        const px = getFontPx(t.size, out.width);
        ctx.font = `bold ${px}px "Prompt", "Sarabun", sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        const lines = t.text.split('\n');
        lines.forEach((line, i) => {
          const yOffset = (i - (lines.length - 1) / 2) * px * 1.2;
          // Subtle contrast outline for legibility
          ctx.lineWidth = Math.max(2, Math.round(px / 7));
          ctx.strokeStyle = t.color === '#ffffff' ? 'rgba(0,0,0,0.75)' : 'rgba(255,255,255,0.85)';
          ctx.strokeText(line, t.x * out.width, t.y * out.height + yOffset);
          ctx.fillStyle = t.color;
          ctx.fillText(line, t.x * out.width, t.y * out.height + yOffset);
        });
      });

      const blob: Blob | null = await new Promise((resolve) => out.toBlob(resolve, 'image/png', 0.92));
      if (!blob) throw new Error('ไม่สามารถสร้างไฟล์รูปภาพได้');

      const file = new File([blob], `markup_${Date.now()}.png`, { type: 'image/png' });
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      const data = await res.json();
      if (res.ok && data.url) {
        onSave(data.url);
      } else {
        alert(data.error || 'อัปโหลดรูปภาพไม่สำเร็จ');
      }
    } catch {
      alert('เกิดข้อผิดพลาดในการบันทึกรูปภาพ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex flex-col p-3 sm:p-5">
      {/* Top Toolbar */}
      <div className="bg-white rounded-t-2xl border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'select' as ToolMode, label: 'เลือก/ย้ายข้อความ', icon: MousePointer },
            { id: 'arrow' as ToolMode, label: 'ลูกศร', icon: ArrowUpRight },
            { id: 'pen' as ToolMode, label: 'ปากกา', icon: Pen },
            { id: 'circle' as ToolMode, label: 'วงกลม', icon: Circle },
            { id: 'rect' as ToolMode, label: 'สี่เหลี่ยม', icon: Square },
            { id: 'text' as ToolMode, label: 'ข้อความ', icon: Type },
          ].map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="h-5 w-px bg-slate-200 mx-1" />

          {/* Colors */}
          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setColor(c);
                  if (selectedTextId) {
                    setTexts((prev) =>
                      prev.map((t) => (t.id === selectedTextId ? { ...t, color: c } : t))
                    );
                  }
                }}
                className={`w-6 h-6 rounded-full border-2 transition ${
                  color === c ? 'border-slate-900 scale-110' : 'border-slate-300'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>

          <div className="h-5 w-px bg-slate-200 mx-1" />

          {/* Stroke Sizes */}
          <div className="flex items-center gap-1">
            {STROKE_SIZES.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setStrokeWidth(s.width)}
                className={`px-2 py-1 rounded text-[11px] font-semibold border ${
                  strokeWidth === s.width
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {selectedText && (
            <>
              <div className="h-5 w-px bg-slate-200 mx-1" />
              <div className="flex items-center gap-1 bg-blue-50 px-2 py-1 rounded-lg border border-blue-200">
                <span className="text-[11px] font-bold text-blue-800">ขนาดข้อความ:</span>
                {(['sm', 'md', 'lg'] as TextSizeKey[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() =>
                      setTexts((prev) =>
                        prev.map((t) => (t.id === selectedText.id ? { ...t, size: sz } : t))
                      )
                    }
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      selectedText.size === sz
                        ? 'bg-blue-600 text-white'
                        : 'bg-white text-blue-700 border border-blue-200'
                    }`}
                  >
                    {sz === 'sm' ? 'เล็ก' : sz === 'md' ? 'กลาง' : 'ใหญ่'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setTexts((prev) => prev.filter((t) => t.id !== selectedText.id));
                    setSelectedTextId(null);
                  }}
                  className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-semibold"
                >
                  <Trash2 className="w-3 h-3" />
                  ลบข้อความที่เลือก
                </button>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={strokes.length === 0}
            onClick={() => setStrokes((prev) => prev.slice(0, -1))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" />
            ย้อนกลับ
          </button>
          <button
            type="button"
            onClick={() => {
              setStrokes([]);
              setTexts([]);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
          >
            <Eraser className="w-3.5 h-3.5" />
            ล้างเส้น
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold"
          >
            <X className="w-3.5 h-3.5" />
            ยกเลิก
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            {saving ? 'กำลังบันทึก...' : 'บันทึกรูปนี้'}
          </button>
        </div>
      </div>

      {/* Canvas Workspace */}
      <div className="flex-1 bg-slate-900 rounded-b-2xl overflow-auto flex items-center justify-center p-4">
        <div
          ref={containerRef}
          className="relative inline-block select-none shadow-2xl"
          onMouseMove={handleCanvasMouseMove}
          onMouseUp={handleCanvasMouseUp}
          onMouseLeave={handleCanvasMouseUp}
        >
          <canvas
            ref={canvasRef}
            onMouseDown={handleCanvasMouseDown}
            className="max-w-full max-h-[75vh] object-contain bg-white rounded cursor-crosshair block"
          />

          {/* Draggable/Editable Text Boxes Overlay */}
          {texts.map((t) => {
            const isSelected = selectedTextId === t.id;
            const isEditing = editingTextId === t.id;
            const fontSizeClass =
              t.size === 'sm' ? 'text-sm' : t.size === 'lg' ? 'text-2xl' : 'text-lg';
            return (
              <div
                key={t.id}
                style={{
                  left: `${t.x * 100}%`,
                  top: `${t.y * 100}%`,
                  transform: 'translate(-50%, -50%)',
                  color: t.color,
                  textShadow:
                    t.color === '#ffffff'
                      ? '0 1px 3px rgba(0,0,0,0.9)'
                      : '0 1px 3px rgba(255,255,255,0.9)',
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setSelectedTextId(t.id);
                  if (!isEditing) {
                    setDraggingTextId(t.id);
                  }
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setSelectedTextId(t.id);
                  setEditingTextId(t.id);
                }}
                className={`absolute px-2 py-0.5 font-bold cursor-move whitespace-pre ${fontSizeClass} ${
                  isSelected
                    ? 'border-2 border-dashed border-blue-500 bg-blue-500/10 rounded'
                    : ''
                }`}
              >
                {isEditing ? (
                  <input
                    autoFocus
                    type="text"
                    value={t.text}
                    onChange={(e) =>
                      setTexts((prev) =>
                        prev.map((item) => (item.id === t.id ? { ...item, text: e.target.value } : item))
                      )
                    }
                    onBlur={() => setEditingTextId(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setEditingTextId(null);
                    }}
                    className="bg-white/95 text-slate-900 px-2 py-0.5 rounded border border-blue-500 outline-none text-sm font-bold min-w-[120px]"
                  />
                ) : (
                  t.text || 'ข้อความ'
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
