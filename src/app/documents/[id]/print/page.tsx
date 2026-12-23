'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Printer, ArrowLeft, FileText, ExternalLink, Download } from 'lucide-react';
import Link from 'next/link';
import QuotationPaper from '@/components/QuotationPaper';

function DocumentPrintContent() {
  const { id } = useParams() as { id: string };
  const router = useRouter();
  const searchParams = useSearchParams();
  const revId = searchParams.get('revId');
  const viewParam = searchParams.get('view');

  const [document, setDocument] = useState<any>(null);
  const [settings, setSettings] = useState<any>(null);
  const [fetching, setFetching] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [printView, setPrintView] = useState<'attachment' | 'form'>('form');

  useEffect(() => {
    Promise.all([
      fetch(`/api/documents/${id}`).then(async (r) => ({ status: r.status, data: await r.json() })),
      fetch('/api/settings').then(async (r) => ({ status: r.status, data: await r.json() })),
    ])
      .then(([docRes, settsRes]) => {
        if (docRes.status === 401 || settsRes.status === 401) {
          setUnauthorized(true);
          router.replace('/login');
          return;
        }
        const doc = docRes.data?.document;
        setDocument(doc);
        setSettings(settsRes.data?.settings);

        if (doc) {
          let rev = doc.revisions?.[0];
          if (revId && doc.revisions) {
            const matched = doc.revisions.find((r: any) => r.id === revId);
            if (matched) rev = matched;
          }
          const hasAtt = Boolean(rev?.attachmentUrl);
          const hasItems = (rev?.categories || []).some((c: any) =>
            (c.items || []).some(
              (it: any) =>
                Boolean(
                  it.description &&
                    it.description !== '-' &&
                    it.description !== 'หมวดที่ 1' &&
                    it.description.trim() !== ''
                ) ||
                (Number(it.materialPrice) || 0) > 0 ||
                (Number(it.laborPrice) || 0) > 0 ||
                (Number(it.amount) || 0) > 0
            )
          );
          if (viewParam === 'form') {
            setPrintView('form');
          } else if (viewParam === 'attachment') {
            setPrintView('attachment');
          } else if (hasAtt && !hasItems) {
            setPrintView('attachment');
          } else {
            setPrintView('form');
          }
        }
      })
      .catch((err) => {
        console.error('Failed to load document for print:', err);
      })
      .finally(() => setFetching(false));
  }, [id, revId, viewParam, router]);

  const buildPdfTitle = () => {
    if (!document?.documentNumber) return '';
    const cleanTitle = (document.title || '')
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return cleanTitle ? `${document.documentNumber} ${cleanTitle}` : document.documentNumber;
  };

  useEffect(() => {
    const pdfTitle = buildPdfTitle();
    if (pdfTitle) {
      const prevTitle = window.document.title;
      window.document.title = pdfTitle;
      return () => {
        window.document.title = prevTitle;
      };
    }
  }, [document?.documentNumber, document?.title]);

  useEffect(() => {
    // Ensure parent <main> element background stays slate-200 so scrolling remains uniform
    const mainEl = window.document.querySelector('main');
    if (mainEl) {
      const prevBg = mainEl.style.backgroundColor;
      mainEl.style.backgroundColor = '#e2e8f0';
      return () => {
        mainEl.style.backgroundColor = prevBg;
      };
    }
  }, []);

  if (fetching) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-12 text-center text-slate-500">
        <div className="space-y-3">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium">กำลังเตรียมเอกสาร PDF...</p>
        </div>
      </div>
    );
  }

  if (unauthorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-center text-slate-600">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-base text-slate-800">กรุณาเข้าสู่ระบบก่อนเปิดดูเอกสาร</h3>
          <p className="text-xs text-slate-500">กำลังนำทางไปยังหน้าเข้าสู่ระบบ...</p>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            ไปหน้าเข้าสู่ระบบ
          </Link>
        </div>
      </div>
    );
  }

  if (!document) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-center text-slate-600">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-base text-slate-800">ไม่พบเอกสารนี้ในระบบ</h3>
          <p className="text-xs text-slate-500">
            เอกสารอาจถูกลบไปแล้ว หรือรหัสเอกสารไม่ถูกต้อง
          </p>
          <Link
            href="/documents"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            กลับไปหน้ารายการเอกสาร
          </Link>
        </div>
      </div>
    );
  }

  let activeRev = document.revisions?.[0];
  if (revId && document.revisions) {
    const matched = document.revisions.find((r: any) => r.id === revId);
    if (matched) activeRev = matched;
  }

  const company = settings || {
    companyNameTh: 'บริษัท ช่างพราวด์ เอ็นจิเนียริ่ง จำกัด',
    companyNameEn: 'CHANG PROUND ENGINEERING CO., LTD.',
    address: 'เลขที่ 199/4 ถนนกรุงเทพกรีฑา แขวงหัวหมาก เขตบางกะปิ กรุงเทพมหานคร 10240',
    phone: '097-5651656',
    taxId: '0105569102271',
    email: 'Changpround.en@gmail.com',
  };

  const hasAttachment = Boolean(activeRev?.attachmentUrl);
  const hasCustomItems = (activeRev?.categories || []).some((c: any) =>
    (c.items || []).some(
      (it: any) =>
        Boolean(
          it.description &&
            it.description !== '-' &&
            it.description !== 'หมวดที่ 1' &&
            it.description.trim() !== ''
        ) ||
        (Number(it.materialPrice) || 0) > 0 ||
        (Number(it.laborPrice) || 0) > 0 ||
        (Number(it.amount) || 0) > 0
    )
  );
  const isPdf = Boolean(
    activeRev?.attachmentName?.toLowerCase().endsWith('.pdf') ||
      activeRev?.attachmentUrl?.toLowerCase().includes('.pdf')
  );
  const isImage = Boolean(
    /\.(jpg|jpeg|png|webp|svg)$/i.test(activeRev?.attachmentName || activeRev?.attachmentUrl || '')
  );

  return (
    <div className="w-full flex-1 shrink-0 min-h-screen bg-slate-200 py-6 print:p-0 print:bg-white text-black font-sans text-[11px]">
      {/* Top action bar (hidden during print) */}
      <div className="no-print max-w-[210mm] lg:max-w-5xl mx-auto mb-4 flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-300 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              if (window.history.length > 1) {
                router.back();
              } else {
                router.push(`/documents/${id}`);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            กลับ
          </button>
          <span className="text-xs text-slate-600">
            เอกสาร: <strong>{document.documentNumber}</strong> ({activeRev?.revisionCode})
          </span>
        </div>

        {/* Attachment indicator if exists */}
        {hasAttachment && (
          <div className="flex items-center gap-2 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 text-xs font-bold text-emerald-800">
            <FileText className="w-3.5 h-3.5" />
            <span>📄 ไฟล์แนบต้นฉบับ ({activeRev?.attachmentName || 'ไฟล์แนบ'})</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          {/* If document has BOTH, allow switching printView */}
          {hasAttachment && hasCustomItems && (
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold mr-1">
              <button
                type="button"
                onClick={() => setPrintView('form')}
                className={`px-2.5 py-1.5 rounded-md transition ${
                  printView === 'form'
                    ? 'bg-white text-blue-700 shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                📋 ใบเสนอราคาในระบบ
              </button>
              <button
                type="button"
                onClick={() => setPrintView('attachment')}
                className={`px-2.5 py-1.5 rounded-md transition ${
                  printView === 'attachment'
                    ? 'bg-white text-emerald-700 shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                📄 ไฟล์แนบต้นฉบับ
              </button>
            </div>
          )}

          {printView === 'attachment' && hasAttachment ? (
            <>
              <a
                href={activeRev.attachmentUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition"
              >
                <Printer className="w-4 h-4" />
                <span>เปิดพิมพ์ไฟล์ต้นฉบับเต็มจอ (Print PDF)</span>
              </a>
              <a
                href={activeRev.attachmentUrl}
                download={activeRev.attachmentName}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-300"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ดาวน์โหลด</span>
              </a>
            </>
          ) : (
            <button
              onClick={() => {
                const pdfTitle = buildPdfTitle();
                if (pdfTitle) {
                  window.document.title = pdfTitle;
                }
                window.print();
              }}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md transition"
            >
              <Printer className="w-4 h-4" />
              พิมพ์ / บันทึกเป็น PDF (Print to PDF)
            </button>
          )}
        </div>
      </div>

      {/* Attachment View */}
      {printView === 'attachment' && hasAttachment && (
        <div className="max-w-[210mm] lg:max-w-5xl mx-auto space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-300 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">{activeRev.attachmentName}</h3>
                <p className="text-xs text-slate-500">เอกสารแนบต้นฉบับสัญญา / BOQ เดิมที่แนบไว้กับโครงการนี้</p>
              </div>
            </div>
            <a
              href={activeRev.attachmentUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition"
            >
              <ExternalLink className="w-4 h-4" />
              เปิดหน้าต่างใหม่เพื่อสั่งพิมพ์ (Print)
            </a>
          </div>

          {isPdf ? (
            <div className="bg-white rounded-xl border border-slate-300 shadow-xl overflow-hidden">
              <iframe
                src={activeRev.attachmentUrl}
                className="w-full h-[85vh] border-0"
                title="Attached Document Preview"
              />
            </div>
          ) : isImage ? (
            <div className="bg-white p-4 rounded-xl border border-slate-300 shadow-xl flex justify-center">
              <img
                src={activeRev.attachmentUrl}
                alt="Attached Document"
                className="max-w-full h-auto rounded-lg"
              />
            </div>
          ) : (
            <div className="bg-white p-10 rounded-xl border border-slate-300 shadow-xl text-center space-y-4">
              <FileText className="w-14 h-14 text-blue-600 mx-auto" />
              <h4 className="font-bold text-base text-slate-800">{activeRev.attachmentName}</h4>
              <p className="text-xs text-slate-500">ไฟล์แนบเป็นไฟล์เอกสารสำนักงาน (Excel / Word)</p>
              <a
                href={activeRev.attachmentUrl}
                download={activeRev.attachmentName}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md transition"
              >
                <Download className="w-4 h-4" />
                ดาวน์โหลดไฟล์ต้นฉบับ
              </a>
            </div>
          )}
        </div>
      )}

      {/* Form View (Unified Multi-Page A4 Quotation Sheet) */}
      {printView === 'form' && (
        <QuotationPaper document={document} activeRev={activeRev} company={company} />
      )}
    </div>
  );
}

export default function DocumentPrintPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">กำลังเตรียมเอกสาร PDF...</div>}>
      <DocumentPrintContent />
    </Suspense>
  );
}
