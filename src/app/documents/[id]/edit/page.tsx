'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Header } from '@/components/Header';
import { calculateDocumentTotals } from '@/lib/calculations';
import { parseSitePhotos, serializeSitePhotos } from '@/lib/photoUtils';
import {
  FileText,
  Plus,
  Trash2,
  Copy,
  Layers,
  Save,
  Building,
  FolderKanban,
  MapPin,
  Calendar,
  Sparkles,
  ArrowLeft,
  X,
  AlertTriangle,
  Upload,
  Camera,
  Image as ImageIcon,
  PenTool,
  FileSpreadsheet,
  Paperclip,
  FileDown,
  ExternalLink,
  Coins,
  Eye,
} from 'lucide-react';
import Link from 'next/link';
import { SignaturePadModal } from '@/components/SignaturePadModal';
import { ExcelImportModal } from '@/components/ExcelImportModal';
import { ExcelBoqGrid, ExcelBoqRow, createEmptyExcelRow } from '@/components/ExcelBoqGrid';
import { categoriesToExcelRows, excelRowsToCategories } from '@/lib/excelBoqMapper';
import { SheetHeaderBlock, SheetHeaderField } from '@/components/SheetHeaderBlock';
import { SheetTotalsBlock } from '@/components/SheetTotalsBlock';
import QuotationPaper from '@/components/QuotationPaper';

interface BoqItemInput {
  id?: string;
  itemNo: number;
  itemCode?: string | null;
  description: string;
  specification: string;
  unit: string;
  quantity: number;
  materialPrice?: number;
  materialAmount?: number;
  laborPrice?: number;
  laborAmount?: number;
  unitPrice: number;
  amount: number;
  notes: string;
}

interface CategoryInput {
  itemCode?: string | null;
  name: string;
  items: BoqItemInput[];
}

export default function EditDocumentPage() {
  const { id } = useParams() as { id: string };
  const { user, loading } = useAuth();
  const router = useRouter();

  const [document, setDocument] = useState<any>(null);
  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);

  // Form states
  const [documentNumber, setDocumentNumber] = useState('');
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState('IN_PROGRESS');
  const [revisionReason, setRevisionReason] = useState('');
  const [nextRevCode, setNextRevCode] = useState('Rev.01');
  const [documentDate, setDocumentDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [preparedBy, setPreparedBy] = useState('');
  const [preparedSignatureUrl, setPreparedSignatureUrl] = useState('');
  const [preparedDate, setPreparedDate] = useState('');

  const [checkedBy, setCheckedBy] = useState('');
  const [checkedSignatureUrl, setCheckedSignatureUrl] = useState('');
  const [checkedDate, setCheckedDate] = useState('');

  const [approvedBy, setApprovedBy] = useState('');
  const [approvedSignatureUrl, setApprovedSignatureUrl] = useState('');
  const [approvedDate, setApprovedDate] = useState('');

  const [clientSignerName, setClientSignerName] = useState('');
  const [clientSignatureUrl, setClientSignatureUrl] = useState('');
  const [clientSignedDate, setClientSignedDate] = useState('');

  const [signModalConfig, setSignModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    onSave: (url: string) => void;
  }>({
    isOpen: false,
    title: '',
    onSave: () => {},
  });

  const handleUploadSignature = async (
    file: File,
    onSuccess: (url: string) => void
  ) => {
    if (file.size > 4 * 1024 * 1024) {
      alert(`ไฟล์ "${file.name}" มีขนาดเกิน 4 MB กรุณาเลือกไฟล์ที่มีขนาดไม่เกิน 4 MB`);
      return;
    }
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      if (res.status === 413) {
        alert('ไฟล์มีขนาดใหญ่เกินกว่าที่เซิร์ฟเวอร์รองรับ (ขนาดสูงสุดไม่เกิน 4 MB)');
        return;
      }
      const data = await res.json();
      if (res.ok && data.url) {
        onSuccess(data.url);
      } else {
        alert(data.error || 'อัปโหลดรูปลายเซ็นไม่สำเร็จ');
      }
    } catch {
      alert('เกิดข้อผิดพลาดในการอัปโหลดรูปลายเซ็น');
    }
  };

  // Project, Customer, Location
  const [projects, setProjects] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);

  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [isProjectJob, setIsProjectJob] = useState(false);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectCode, setNewProjectCode] = useState('');
  const [savingProject, setSavingProject] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerTaxId, setCustomerTaxId] = useState('');
  const [workingLocation, setWorkingLocation] = useState('');
  const [attnName, setAttnName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [sitePhotos, setSitePhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [overheadType, setOverheadType] = useState<'PERCENT' | 'AMOUNT'>('PERCENT');
  const [overheadRate, setOverheadRate] = useState(10.0);

  // File Attachment State (PDF, Excel, Scan, etc.)
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentSize, setAttachmentSize] = useState<number | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [creationMode, setCreationMode] = useState<'attachment' | 'table'>('table');
  const [attachmentGrandTotal, setAttachmentGrandTotal] = useState<number | ''>('');

  // Excel Import Modal State
  const [showExcelModal, setShowExcelModal] = useState(false);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    for (const file of files) {
      if (file.size > 4 * 1024 * 1024) {
        alert(`ไฟล์รูปภาพ "${file.name}" มีขนาดเกิน 4 MB กรุณาเลือกรูปภาพขนาดไม่เกิน 4 MB`);
        e.target.value = '';
        return;
      }
    }

    setUploadingPhoto(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });
        if (res.status === 413) {
          alert(`ไฟล์ "${file.name}" มีขนาดใหญ่เกินกว่าที่เซิร์ฟเวอร์รองรับ (ไม่เกิน 4 MB)`);
          continue;
        }
        const data = await res.json();
        if (res.ok && data.url) {
          uploadedUrls.push(data.url);
        } else {
          alert(data.error || `อัปโหลดรูป "${file.name}" ไม่สำเร็จ`);
        }
      }

      if (uploadedUrls.length > 0) {
        setSitePhotos((prev) => [...prev, ...uploadedUrls]);
      } else {
        alert('อัปโหลดรูปภาพล้มเหลว');
      }
    } catch {
      alert('เกิดข้อผิดพลาดในการอัปโหลดรูปภาพ');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const removePhoto = (idxToRemove: number) => {
    setSitePhotos((prev) => prev.filter((_, idx) => idx !== idxToRemove));
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 4 * 1024 * 1024) {
      alert(`ไฟล์ "${file.name}" มีขนาดเกิน 4 MB กรุณาเลือกไฟล์ที่มีขนาดไม่เกิน 4 MB`);
      e.target.value = '';
      return;
    }

    setUploadingAttachment(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      if (res.status === 413) {
        alert('ไฟล์มีขนาดใหญ่เกินกว่าที่เซิร์ฟเวอร์รองรับ (ขนาดสูงสุดไม่เกิน 4 MB)');
        return;
      }
      const data = await res.json();
      if (res.ok && data.url) {
        setAttachmentUrl(data.url);
        setAttachmentName(data.name || file.name);
        setAttachmentSize(data.size || file.size);
        setCreationMode('attachment');
      } else {
        alert(data.error || 'อัปโหลดไฟล์ไม่สำเร็จ');
      }
    } catch {
      alert('เกิดข้อผิดพลาดในการอัปโหลดไฟล์');
    } finally {
      setUploadingAttachment(false);
      e.target.value = '';
    }
  };

  // Commercial terms
  const [paymentTerms, setPaymentTerms] = useState('');
  const [executionDuration, setExecutionDuration] = useState('');
  const [warrantyDuration, setWarrantyDuration] = useState('');
  const [notes, setNotes] = useState('');

  // VAT & Pricing
  const [vatRate, setVatRate] = useState(7.0);
  const [isVatIncluded, setIsVatIncluded] = useState(false);
  const [discountType, setDiscountType] = useState<'PERCENT' | 'AMOUNT'>('PERCENT');
  const [discountValue, setDiscountValue] = useState(0);

  // Categories & Items
  const [categories, setCategories] = useState<CategoryInput[]>([]);
  const [excelRows, setExcelRows] = useState<ExcelBoqRow[]>(() => [
    createEmptyExcelRow('category'),
    createEmptyExcelRow('item'),
  ]);

  const handleExcelRowsChange = (nextRows: ExcelBoqRow[]) => {
    setExcelRows(nextRows);
    setCategories(excelRowsToCategories(nextRows));
  };

  // Modals
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [newLocationName, setNewLocationName] = useState('');
  const [newLocationAddress, setNewLocationAddress] = useState('');
  const [newLocationNotes, setNewLocationNotes] = useState('');
  const [showTemplateModal, setShowTemplateModal] = useState(false);

  // Sheet view: spreadsheet entry vs. company-format paper preview
  const [sheetView, setSheetView] = useState<'edit' | 'preview'>('edit');
  const [companySettings, setCompanySettings] = useState<any>(null);

  // Company heading for the paper preview (falls back to the component's built-in default)
  useEffect(() => {
    if (!user) return;
    fetch('/api/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.settings) setCompanySettings(data.settings);
      })
      .catch(() => {});
  }, [user]);

  const fetchDocument = async () => {
    setFetching(true);
    try {
      const res = await fetch(`/api/documents/${id}`);
      if (res.ok) {
        const data = await res.json();
        const doc = data.document;
        setDocument(doc);

        setDocumentNumber(doc.documentNumber || '');
        setTitle(doc.title);
        const normalizedStatus =
          doc.status === 'PENDING_REVIEW'
            ? 'PENDING_REVIEW'
            : ['APPROVED', 'SENT', 'ACCEPTED'].includes(doc.status)
              ? 'APPROVED'
              : 'IN_PROGRESS';
        setStatus(normalizedStatus);
        setSelectedProjectId(doc.projectId || '');
        setIsProjectJob(!!doc.projectId);
        setSelectedCustomerId(doc.customerId || '');
        setSelectedLocationId(doc.locationId || '');
        setCustomerName(doc.customerName || doc.customer?.name || '');
        setCustomerAddress(doc.customerAddress || doc.customer?.address || '');
        setCustomerTaxId(doc.customerTaxId || doc.customer?.taxId || '');
        setWorkingLocation(doc.workingLocation || doc.location?.name || '');
        setAttnName(doc.attnName || '');
        setContactPerson(doc.contactPerson || '');
        setContactPhone(doc.contactPhone || '');

        const rev = doc.revisions?.[0]; // latest revision
        const maxRevNum = (doc.revisions || []).reduce(
          (max: number, r: any) => Math.max(max, r.revisionNumber),
          -1
        );
        const nextNum = maxRevNum + 1;
        const nextCode = `Rev.${String(nextNum).padStart(2, '0')}`;
        setNextRevCode(nextCode);

        if (rev) {
          if (rev.attnName) setAttnName(rev.attnName);
          if (rev.contactPerson) setContactPerson(rev.contactPerson);
          if (rev.contactPhone) setContactPhone(rev.contactPhone);
          if (rev.sitePhotoUrl) setSitePhotos(parseSitePhotos(rev.sitePhotoUrl));
          if (rev.attachmentUrl) setAttachmentUrl(rev.attachmentUrl);
          if (rev.attachmentName) setAttachmentName(rev.attachmentName);
          if (rev.attachmentSize) setAttachmentSize(rev.attachmentSize);
          if (rev.overheadType) setOverheadType(rev.overheadType === 'AMOUNT' ? 'AMOUNT' : 'PERCENT');
          if (rev.overheadRate !== undefined) setOverheadRate(rev.overheadRate);

          setDocumentDate(new Date(rev.documentDate).toISOString().slice(0, 10));
          setExpiryDate(
            rev.expiryDate ? new Date(rev.expiryDate).toISOString().slice(0, 10) : ''
          );
          setPreparedBy(rev.preparedBy || '');
          setPreparedSignatureUrl(rev.preparedSignatureUrl || '');
          setPreparedDate(
            rev.preparedDate
              ? new Date(rev.preparedDate).toISOString().slice(0, 10)
              : new Date(rev.documentDate).toISOString().slice(0, 10)
          );

          setCheckedBy(rev.checkedBy || '');
          setCheckedSignatureUrl(rev.checkedSignatureUrl || '');
          setCheckedDate(
            rev.checkedDate ? new Date(rev.checkedDate).toISOString().slice(0, 10) : ''
          );

          setApprovedBy(rev.approvedBy || '');
          setApprovedSignatureUrl(rev.approvedSignatureUrl || '');
          setApprovedDate(
            rev.approvedDate
              ? new Date(rev.approvedDate).toISOString().slice(0, 10)
              : new Date(rev.documentDate).toISOString().slice(0, 10)
          );

          setClientSignerName(rev.clientSignerName || '');
          setClientSignatureUrl(rev.clientSignatureUrl || '');
          setClientSignedDate(
            rev.clientSignedDate ? new Date(rev.clientSignedDate).toISOString().slice(0, 10) : ''
          );
          setPaymentTerms(rev.paymentTerms || '');
          setExecutionDuration(rev.executionDuration || '');
          setWarrantyDuration(rev.warrantyDuration || '');
          setNotes(rev.notes || '');
          setVatRate(rev.vatRate);
          setIsVatIncluded(rev.isVatIncluded);
          setDiscountType(rev.discountType as any);
          setDiscountValue(rev.discountValue);

          const formattedCats = (rev.categories || []).map((c: any) => ({
            itemCode: c.itemCode,
            name: c.name,
            items: (c.items || []).map((it: any) => ({
              id: it.id,
              itemNo: it.itemNo,
              itemCode: it.itemCode,
              description: it.description,
              specification: it.specification || '',
              unit: it.unit || 'JOB',
              quantity: it.quantity,
              materialPrice: it.materialPrice || 0,
              materialAmount: it.materialAmount !== undefined ? it.materialAmount : ((it.quantity || 1) * (it.materialPrice || 0)),
              laborPrice: it.laborPrice || 0,
              laborAmount: it.laborAmount !== undefined ? it.laborAmount : ((it.quantity || 1) * (it.laborPrice || 0)),
              unitPrice: it.unitPrice || 0,
              amount: it.amount,
              notes: it.notes || '',
            })),
          }));
          setCategories(formattedCats);
          setExcelRows(categoriesToExcelRows(formattedCats));

          const hasCustom = (rev.categories || []).some((c: any) =>
            (c.items || []).some((it: any) =>
              Boolean(it.description && it.description !== '-' && it.description !== 'หมวดที่ 1' && it.description.trim() !== '') ||
              (Number(it.materialPrice) || 0) > 0 ||
              (Number(it.laborPrice) || 0) > 0 ||
              (Number(it.amount) || 0) > 0
            )
          );
          if (rev.attachmentUrl && !hasCustom) {
            setCreationMode('attachment');
            setAttachmentGrandTotal(rev.grandTotal || '');
          }
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (!loading && !user) router.push('/login');
    if (user && id) {
      fetchDocument();
      Promise.all([
        fetch('/api/projects').then((r) => r.json()),
        fetch('/api/customers').then((r) => r.json()),
        fetch('/api/locations').then((r) => r.json()),
        fetch('/api/templates').then((r) => r.json()),
      ]).then(([p, c, l, t]) => {
        setProjects(p.projects || []);
        setCustomers(c.customers || []);
        setLocations(l.locations || []);
        setTemplates(t.templates || []);
      });
    }
  }, [user, loading, id]);

  // Project change handler
  const handleProjectChange = (projId: string) => {
    setSelectedProjectId(projId);
    const p = projects.find((x) => x.id === projId);
    if (p) {
      if (p.workingLocation) setWorkingLocation(p.workingLocation);
      if (p.customerId) {
        setSelectedCustomerId(p.customerId);
        const c = customers.find((x) => x.id === p.customerId);
        if (c) {
          setCustomerName(c.name);
          setCustomerAddress(c.address || '');
          setCustomerTaxId(c.taxId || '');
        }
      }
    }
  };

  // Customer change handler
  const handleCustomerChange = (custId: string) => {
    setSelectedCustomerId(custId);
    const c = customers.find((x) => x.id === custId);
    if (c) {
      setCustomerName(c.name);
      setCustomerAddress(c.address || '');
      setCustomerTaxId(c.taxId || '');
    }
  };

  // Quick Add Project Handler
  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) {
      alert('กรุณากรอกชื่อโครงการ');
      return;
    }
    setSavingProject(true);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newProjectName.trim(),
          projectCode: newProjectCode.trim() || undefined,
          customerId: selectedCustomerId || undefined,
          workingLocation: workingLocation.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.project) {
        setProjects((prev) => [data.project, ...prev]);
        setSelectedProjectId(data.project.id);
        setIsProjectJob(true);
        setShowNewProjectModal(false);
        setNewProjectName('');
        setNewProjectCode('');
      } else {
        alert(data.error || 'ไม่สามารถสร้างโครงการได้');
      }
    } catch {
      alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');
    } finally {
      setSavingProject(false);
    }
  };

  // Add Location
  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocationName.trim()) return;
    try {
      const res = await fetch('/api/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newLocationName.trim(),
          address: newLocationAddress.trim() || null,
          notes: newLocationNotes.trim() || null,
          projectId: selectedProjectId || null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLocations((prev) => [data.location, ...prev]);
        setSelectedLocationId(data.location.id);
        setWorkingLocation(data.location.name);
        setShowLocationModal(false);
        setNewLocationName('');
        setNewLocationAddress('');
        setNewLocationNotes('');
      }
    } catch {
      alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');
    }
  };

  // Template Loader
  const handleApplyTemplate = (tpl: any) => {
    try {
      const parsed =
        typeof tpl.defaultItemsJson === 'string'
          ? JSON.parse(tpl.defaultItemsJson)
          : tpl.defaultItemsJson;
      if (Array.isArray(parsed) && parsed.length > 0) {
        const formatted = parsed.map((cat: any, cIdx: number) => ({
          name: cat.name || `หมวดงานที่ ${cIdx + 1}`,
          items: (cat.items || []).map((it: any, iIdx: number) => ({
            itemNo: iIdx + 1,
            description: it.description || '',
            specification: it.specification || '',
            unit: it.unit || 'งาน',
            quantity: Number(it.quantity) || 1,
            unitPrice: Number(it.unitPrice) || 0,
            amount: (Number(it.quantity) || 1) * (Number(it.unitPrice) || 0),
            notes: it.notes || '',
          })),
        }));
        const nextCats = [...categories, ...formatted];
        setCategories(nextCats);
        setExcelRows(categoriesToExcelRows(nextCats));
        setShowTemplateModal(false);
      }
    } catch {
      alert('ไม่สามารถโหลด Template ได้');
    }
  };

  // Category & Item operations
  const addCategory = () => {
    setCategories([
      ...categories,
      {
        name: 'หมวดงานใหม่',
        items: [
          {
            itemNo: 1,
            description: '',
            specification: '',
            unit: 'งาน',
            quantity: 1,
            unitPrice: 0,
            amount: 0,
            notes: '',
          },
        ],
      },
    ]);
  };

  const removeCategory = (cIdx: number) => {
    if (categories.length <= 1) {
      alert('ต้องมีอย่างน้อย 1 หมวดงาน');
      return;
    }
    setCategories(categories.filter((_, idx) => idx !== cIdx));
  };

  const updateCategoryName = (cIdx: number, name: string) => {
    const copy = [...categories];
    copy[cIdx].name = name;
    setCategories(copy);
  };

  const addItem = (cIdx: number) => {
    const copy = [...categories];
    copy[cIdx].items.push({
      itemNo: copy[cIdx].items.length + 1,
      description: '',
      specification: '',
      unit: 'JOB',
      quantity: 1,
      materialPrice: 0,
      materialAmount: 0,
      laborPrice: 0,
      laborAmount: 0,
      unitPrice: 0,
      amount: 0,
      notes: '',
    });
    setCategories(copy);
  };

  const duplicateItem = (cIdx: number, iIdx: number) => {
    const copy = [...categories];
    const source = copy[cIdx].items[iIdx];
    copy[cIdx].items.splice(iIdx + 1, 0, {
      ...source,
      itemNo: copy[cIdx].items.length + 1,
      description: `${source.description} (สำเนา)`,
    });
    setCategories(copy);
  };

  const removeItem = (cIdx: number, iIdx: number) => {
    const copy = [...categories];
    if (copy[cIdx].items.length <= 1) {
      alert('ต้องมีอย่างน้อย 1 รายการ');
      return;
    }
    copy[cIdx].items = copy[cIdx].items.filter((_, idx) => idx !== iIdx);
    copy[cIdx].items.forEach((it, idx) => {
      it.itemNo = idx + 1;
    });
    setCategories(copy);
  };

  const updateItemField = (
    cIdx: number,
    iIdx: number,
    field: keyof BoqItemInput,
    val: any
  ) => {
    const copy = [...categories];
    const target = { ...copy[cIdx].items[iIdx], [field]: val };
    if (
      field === 'quantity' ||
      field === 'materialPrice' ||
      field === 'laborPrice' ||
      field === 'unitPrice'
    ) {
      const q = field === 'quantity' ? Number(val) || 0 : Number(target.quantity) || 0;
      const m = field === 'materialPrice' ? Number(val) || 0 : Number(target.materialPrice) || 0;
      const l = field === 'laborPrice' ? Number(val) || 0 : Number(target.laborPrice) || 0;
      target.materialPrice = m;
      target.laborPrice = l;
      target.materialAmount = Math.round(q * m * 100) / 100;
      target.laborAmount = Math.round(q * l * 100) / 100;
      target.unitPrice = m + l > 0 ? m + l : (field === 'unitPrice' ? Number(val) || 0 : Number(target.unitPrice) || 0);
      target.amount =
        target.materialAmount + target.laborAmount > 0
          ? Math.round((target.materialAmount + target.laborAmount) * 100) / 100
          : Math.round(q * target.unitPrice * 100) / 100;
    }
    copy[cIdx].items[iIdx] = target;
    setCategories(copy);
  };

  const handleImportExcelItems = (
    importedItems: any[],
    targetCategoryIdx: number,
    newCatTitle?: string
  ) => {
    let nextCategories: CategoryInput[];
    if (targetCategoryIdx === -1) {
      nextCategories = [
        ...categories,
        {
          name: (newCatTitle || '').trim() || `หมวดงานนำเข้าจาก Excel (${new Date().toLocaleDateString('th-TH')})`,
          items: importedItems.map((it, idx) => ({ ...it, itemNo: idx + 1 })),
        },
      ];
    } else {
      const copy = [...categories];
      const curCat = copy[targetCategoryIdx];
      if (!curCat) return;

      const isCurCatEmpty =
        curCat.items.length === 1 &&
        !curCat.items[0].description.trim() &&
        curCat.items[0].unitPrice === 0;

      if (isCurCatEmpty) {
        curCat.items = importedItems.map((it, idx) => ({ ...it, itemNo: idx + 1 }));
      } else {
        const startNo = curCat.items.length + 1;
        const renumbered = importedItems.map((it, idx) => ({ ...it, itemNo: startNo + idx }));
        curCat.items = [...curCat.items, ...renumbered];
      }
      nextCategories = copy;
    }

    setCategories(nextCategories);
    setExcelRows(categoriesToExcelRows(nextCategories));
  };

  // Live calculation
  const allFlat = categories.flatMap((c) =>
    c.items.map((i) => ({
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      materialPrice: i.materialPrice,
      laborPrice: i.laborPrice,
    }))
  );
  const totals = calculateDocumentTotals({
    items: allFlat,
    vatRate,
    isVatIncluded,
    discountType,
    discountValue,
    overheadType,
    overheadRate,
  });

  // Sheet heading cells -> existing form state (the save payload is unchanged)
  const handleSheetHeaderChange = (field: SheetHeaderField, value: string) => {
    switch (field) {
      case 'customerName':
        setCustomerName(value);
        if (selectedCustomerId) {
          const currentCust = customers.find((x) => x.id === selectedCustomerId);
          if (!currentCust || currentCust.name !== value) {
            setSelectedCustomerId('');
          }
        }
        break;
      case 'customerAddress':
        setCustomerAddress(value);
        break;
      case 'title':
        setTitle(value);
        break;
      case 'workingLocation':
        setWorkingLocation(value);
        break;
      case 'attnName':
        setAttnName(value);
        break;
      case 'documentNumber':
        setDocumentNumber(value);
        break;
      case 'documentDate':
        setDocumentDate(value);
        break;
      case 'contactPerson':
        setContactPerson(value);
        break;
      case 'contactPhone':
        setContactPhone(value);
        break;
    }
  };

  // Unsaved revision in the shape the company-format paper reads, for the "paper" tab
  const previewDocument = {
    documentNumber,
    title,
    customerName,
    customerAddress,
    workingLocation,
    attnName,
    contactPerson,
    contactPhone,
  };
  const previewRevision = {
    documentDate,
    attnName,
    contactPerson,
    contactPhone,
    preparedBy,
    preparedSignatureUrl,
    preparedDate,
    approvedBy,
    approvedSignatureUrl,
    approvedDate,
    clientSignerName,
    clientSignatureUrl,
    clientSignedDate,
    notes,
    paymentTerms,
    overheadType,
    overheadRate,
    overheadAmount: totals.overheadAmount,
    discountAmount: totals.discountAmount,
    vatRate,
    isVatIncluded,
    subtotal: totals.subtotal,
    totalBeforeVat: totals.totalBeforeVat,
    vatAmount: totals.vatAmount,
    grandTotal: totals.grandTotal,
    sitePhotos: serializeSitePhotos(sitePhotos),
    categories: categories.map((cat, catIdx) => ({
      id: `preview-cat-${catIdx}`,
      itemCode: cat.itemCode,
      name: cat.name,
      items: cat.items.map((item, itemIdx) => ({ ...item, id: `preview-item-${catIdx}-${itemIdx}` })),
    })),
  };

  const isDraftEdit = ['DRAFT', 'IN_PROGRESS'].includes(document?.status || '');
  const currentRevCode = document?.latestRevisionCode || 'Rev.00';
  const targetRevCode = isDraftEdit ? currentRevCode : nextRevCode;

  // Save Handler:
  // - If document is still in Draft / In Progress, update current revision IN-PLACE (no Rev bump!)
  // - Once document has been sent for approval or approved, create the next Revision cleanly.
  const handleSaveAction = async (targetStatus: 'IN_PROGRESS' | 'PENDING_REVIEW' | 'APPROVED' = 'PENDING_REVIEW') => {
    if (!title.trim()) {
      alert('กรุณากรอกชื่องาน');
      return;
    }
    if (discountValue < 0) {
      alert('ส่วนลดไม่สามารถเป็นค่าติดลบได้');
      return;
    }
    if (discountType === 'PERCENT' && discountValue > 100) {
      alert('ส่วนลดเปอร์เซ็นต์ต้องไม่เกิน 100%');
      return;
    }
    if (discountType === 'AMOUNT' && totals.subtotal > 0 && discountValue > totals.subtotal) {
      alert('ส่วนลดต้องไม่เกินยอดรวมค่าใช้จ่าย (Subtotal)');
      return;
    }

    setConflictError(null);
    setSaving(true);

    try {
      const statusSuccessLabel =
        targetStatus === 'APPROVED'
          ? 'อนุมัติเรียบร้อย'
          : targetStatus === 'PENDING_REVIEW'
            ? 'ส่งเข้าแท็บรออนุมัติ'
            : 'บันทึกร่างเรียบร้อย';

      if (isDraftEdit) {
        // Still a draft: save in-place on the current revision (do NOT create a new Revision yet)
        const currentRevId = document.revisions?.[0]?.id;
        const putRes = await fetch(`/api/documents/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            revisionId: currentRevId,
            documentNumber: documentNumber.trim() || undefined,
            title: title.trim(),
            status: targetStatus,
            projectId: isProjectJob ? (selectedProjectId || null) : null,
            customerId: selectedCustomerId || null,
            locationId: selectedLocationId || null,
            customerName: customerName.trim() || null,
            customerAddress: customerAddress.trim() || null,
            customerTaxId: customerTaxId.trim() || null,
            workingLocation: workingLocation.trim() || null,
            attnName: attnName.trim() || null,
            contactPerson: contactPerson.trim() || null,
            contactPhone: contactPhone.trim() || null,
            documentDate,
            expiryDate: expiryDate || null,
            preparedBy,
            preparedSignatureUrl,
            preparedDate: preparedDate || null,
            checkedBy,
            checkedSignatureUrl,
            checkedDate: checkedDate || null,
            approvedBy,
            approvedSignatureUrl,
            approvedDate: approvedDate || null,
            clientSignerName,
            clientSignatureUrl,
            clientSignedDate: clientSignedDate || null,
            notes,
            paymentTerms: creationMode === 'attachment' ? null : paymentTerms,
            executionDuration: creationMode === 'attachment' ? null : executionDuration,
            warrantyDuration: creationMode === 'attachment' ? null : warrantyDuration,
            overheadType: creationMode === 'attachment' ? 'PERCENT' : overheadType,
            overheadRate: creationMode === 'attachment' ? 0 : overheadRate,
            vatRate: creationMode === 'attachment' ? 0 : vatRate,
            isVatIncluded,
            discountType,
            discountValue,
            categories: creationMode === 'attachment' ? [] : categories,
            attachmentUrl: attachmentUrl.trim() || null,
            attachmentName: attachmentName.trim() || null,
            attachmentSize: attachmentSize || null,
            grandTotal: creationMode === 'attachment' ? (Number(attachmentGrandTotal) || 0) : undefined,
            sitePhotoUrl: serializeSitePhotos(sitePhotos),
          }),
        });

        const putData = await putRes.json().catch(() => null);
        if (!putRes.ok || !putData?.success) {
          if (putRes.status === 409 && putData?.message) {
            setConflictError(putData.message);
          } else {
            alert(putData?.error || 'เกิดข้อผิดพลาดในการบันทึกร่างเอกสาร');
          }
          return;
        }

        alert(`บันทึกเอกสาร (${currentRevCode}) เรียบร้อยแล้ว (${statusSuccessLabel})`);
        router.push(`/documents`);
        return;
      }

      // Already submitted/approved: create the next Revision FIRST so the old snapshot stays frozen.
      const revPayload = {
        revisionReason: revisionReason.trim() || `ปรับปรุงข้อมูล (${nextRevCode})`,
        status: targetStatus,
        sourceRevisionId: document.revisions?.[0]?.id,
        documentDate,
        expiryDate: expiryDate || null,
        preparedBy,
        preparedSignatureUrl,
        preparedDate: preparedDate || null,
        checkedBy,
        checkedSignatureUrl,
        checkedDate: checkedDate || null,
        approvedBy,
        approvedSignatureUrl,
        approvedDate: approvedDate || null,
        clientSignerName,
        clientSignatureUrl,
        clientSignedDate: clientSignedDate || null,
        notes,
        paymentTerms: creationMode === 'attachment' ? null : paymentTerms,
        executionDuration: creationMode === 'attachment' ? null : executionDuration,
        warrantyDuration: creationMode === 'attachment' ? null : warrantyDuration,
        overheadType: creationMode === 'attachment' ? 'PERCENT' : overheadType,
        overheadRate: creationMode === 'attachment' ? 0 : overheadRate,
        vatRate: creationMode === 'attachment' ? 0 : vatRate,
        isVatIncluded,
        discountType,
        discountValue,
        categories: creationMode === 'attachment' ? [] : categories,
        attachmentUrl: attachmentUrl.trim() || null,
        attachmentName: attachmentName.trim() || null,
        attachmentSize: attachmentSize || null,
        grandTotal: creationMode === 'attachment' ? (Number(attachmentGrandTotal) || 0) : undefined,
        sitePhotoUrl: serializeSitePhotos(sitePhotos),
        attnName: attnName.trim() || null,
        contactPerson: contactPerson.trim() || null,
        contactPhone: contactPhone.trim() || null,
      };

      const res = await fetch(`/api/documents/${id}/revisions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(revPayload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'เกิดข้อผิดพลาดในการบันทึก Revision');
        return;
      }

      // 2. Update the master document attributes, on the revision just created
      const headerRes = await fetch(`/api/documents/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          revisionId: data.revision?.id,
          title: title.trim(),
          status: targetStatus,
          customerId: selectedCustomerId || null,
          locationId: selectedLocationId || null,
          customerName: customerName.trim() || null,
          customerAddress: customerAddress.trim() || null,
          customerTaxId: customerTaxId.trim() || null,
          workingLocation: workingLocation.trim() || null,
          attnName: attnName.trim() || null,
          contactPerson: contactPerson.trim() || null,
          contactPhone: contactPhone.trim() || null,
        }),
      });

      if (!headerRes.ok) {
        const headerData = await headerRes.json().catch(() => null);
        alert(
          `บันทึก ${nextRevCode} แล้ว แต่บันทึกข้อมูลหัวเอกสารไม่สำเร็จ (${
            headerData?.error || `HTTP ${headerRes.status}`
          }) กรุณาเปิดแก้ไขอีกครั้งเพื่อตรวจสอบ`
        );
        router.push(`/documents/${id}`);
      } else {
        alert(`บันทึก ${nextRevCode} เรียบร้อยแล้ว (${statusSuccessLabel})`);
        router.push(`/documents`);
      }
    } catch {
      alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    handleSaveAction('PENDING_REVIEW');
  };

  const filteredProjects = selectedCustomerId
    ? projects.filter((p) => !p.customerId || p.customerId === selectedCustomerId)
    : projects;

  const isFormDirty = Boolean(
    title.trim() !== (document?.title || '').trim() ||
    revisionReason.trim() ||
    sitePhotos.length > 0 ||
    attachmentUrl !== (document?.revisions?.[0]?.attachmentUrl || '')
  );

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isFormDirty && !saving) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    const handleAnchorClick = (e: MouseEvent) => {
      if (!isFormDirty || saving) return;

      const target = (e.target as HTMLElement).closest('a');
      if (!target || !target.href) return;

      if (target.target === '_blank' || target.hasAttribute('download')) return;

      try {
        const targetUrl = new URL(target.href, window.location.origin);
        const currentUrl = new URL(window.location.href);

        if (targetUrl.pathname !== currentUrl.pathname || targetUrl.search !== currentUrl.search) {
          const confirmed = window.confirm('คุณมีข้อมูลที่ยังไม่ได้บันทึก ต้องการออกจากหน้านี้ใช่หรือไม่?');
          if (!confirmed) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
          }
        }
      } catch {
        // ignore invalid url
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.document.addEventListener('click', handleAnchorClick, true);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.document.removeEventListener('click', handleAnchorClick, true);
    };
  }, [isFormDirty, saving]);

  if (loading || fetching || !document) {
    return <div className="p-12 text-center text-slate-400">กำลังโหลดข้อมูล...</div>;
  }

  return (
    <div className="flex-1 flex flex-col pb-24">
      <Header
        title={
          isDraftEdit
            ? `แก้ไขร่างเอกสาร: ${document.documentNumber} (${currentRevCode})`
            : `แก้ไขเอกสาร: ${document.documentNumber} (ระบบจะรันเป็น ${nextRevCode} อัตโนมัติ)`
        }
        subtitle={
          isDraftEdit
            ? `กำลังทำต่อจากฉบับร่าง (${currentRevCode}) — ระบบจะเซฟทับร่างเดิมและยังไม่รัน Revision ใหม่จนกว่าจะส่งรออนุมัติ/อนุมัติแล้ว`
            : `แก้ไขข้อมูลจาก ${currentRevCode} และบันทึกเป็น ${nextRevCode} ให้อัตโนมัติ`
        }
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (isFormDirty && !confirm('คุณมีข้อมูลที่ยังไม่ได้บันทึก ต้องการออกจากหน้านี้ใช่หรือไม่?')) return;
                router.push(`/documents`);
              }}
              className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              ยกเลิก
            </button>
            <button
              onClick={() => handleSaveAction('IN_PROGRESS')}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-slate-300 shadow-xs disabled:opacity-50"
              title="บันทึกร่าง กำลังจัดทำ ราคายังไม่เสร็จ"
            >
              <span>💾</span>
              {saving ? 'กำลังบันทึก...' : isDraftEdit ? 'บันทึกร่าง' : `บันทึกร่าง (${targetRevCode})`}
            </button>
            <button
              onClick={() => handleSaveAction('PENDING_REVIEW')}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-xs disabled:opacity-50"
              title="ส่งรออนุมัติ (พร้อมตรวจ)"
            >
              <span>📨</span>
              {saving ? 'กำลังบันทึก...' : `ส่งรออนุมัติ (${targetRevCode})`}
            </button>
            <button
              onClick={() => handleSaveAction('APPROVED')}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs disabled:opacity-50"
              title="อนุมัติทันที"
            >
              <Save className="w-4 h-4" />
              {saving ? 'กำลังบันทึก...' : `อนุมัติทันที (${targetRevCode})`}
            </button>
          </div>
        }
      />

      <div className="p-6 max-w-7xl mx-auto w-full space-y-6">
        {/* Draft vs Auto-Revision Notice Banner */}
        {isDraftEdit ? (
          <div className="bg-slate-50 border border-slate-200 px-4 py-3 rounded-xl shadow-xs flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-md bg-slate-700 text-white font-mono text-xs font-bold">
              {currentRevCode} (ฉบับร่าง)
            </span>
            <span className="text-xs text-slate-700">
              เอกสารนี้ยังอยู่ในสถานะ <strong>กำลังจัดทำ</strong> — การกดบันทึกจะอัปเดตลงใน <strong>{currentRevCode}</strong> เดิม ยังไม่รัน Revision ใหม่จนกว่าจะส่งรออนุมัติหรืออนุมัติแล้ว
            </span>
          </div>
        ) : (
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 p-4 rounded-xl shadow-xs space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-md bg-blue-600 text-white font-mono text-xs font-bold shadow-2xs">
                {nextRevCode} (อัตโนมัติ)
              </span>
              <span className="text-xs font-bold text-slate-800">
                การกดแก้ไขและบันทึกครั้งนี้ ระบบจะรันเป็น {nextRevCode} ต่อจาก {currentRevCode} ให้อัตโนมัติ
              </span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                หมายเหตุการแก้ไข ({nextRevCode}) <span className="text-slate-400 font-normal">(บันทึกในประวัติ Revision)</span>
              </label>
              <input
                type="text"
                value={revisionReason}
                onChange={(e) => setRevisionReason(e.target.value)}
                placeholder="เช่น ปรับลดราคาตามตกลงกับลูกค้า, แก้ไขปริมาณงานตามหน้างานจริง"
                className="w-full border border-blue-200 bg-white rounded-lg px-3 py-2 text-xs md:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          </div>
        )}
        {/* Conflict Error Notification */}
        {conflictError && (
          <div className="p-4 bg-rose-50 border-2 border-rose-400 rounded-xl text-rose-900 text-xs shadow-md flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h4 className="font-bold text-sm text-rose-800">
                ตรวจพบการแก้ไขข้อมูลพร้อมกัน (Concurrency Conflict)
              </h4>
              <p className="mt-1">{conflictError}</p>
              <div className="mt-3">
                <button
                  type="button"
                  onClick={fetchDocument}
                  className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded text-xs shadow-xs"
                >
                  โหลดข้อมูลล่าสุดเพื่อดำเนินการต่อ
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ONE SHEET: heading cells -> BOQ grid -> totals rows, in a single continuous card (same as the create page) */}
        <div className="bg-white rounded-xl border border-slate-300 shadow-xs overflow-visible" data-testid="boq-sheet">
          {/* Sheet bar: view tabs on the left, document method + import on the right */}
          <div className="flex flex-wrap items-stretch justify-between gap-x-3 bg-[#f3f6f4] border-b border-slate-300 rounded-t-xl">
            <div className="flex items-stretch">
              <span className="inline-flex items-center gap-1.5 px-3 text-xs font-bold text-blue-800 border-r border-slate-300 font-mono">
                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                {targetRevCode}
              </span>
              {creationMode === 'table' && (
                <>
                  <button
                    type="button"
                    onClick={() => setSheetView('edit')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition ${
                      sheetView === 'edit'
                        ? 'border-[#107c41] text-[#107c41] bg-white'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    แก้ไขข้อมูล
                  </button>
                  <button
                    type="button"
                    onClick={() => setSheetView('preview')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition ${
                      sheetView === 'preview'
                        ? 'border-blue-600 text-blue-600 bg-white'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    ดูหน้ากระดาษก่อนพิมพ์
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 px-2 py-1.5">
              {creationMode === 'table' && sheetView === 'edit' && (
                <button
                  type="button"
                  onClick={() => setShowExcelModal(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white hover:bg-emerald-50 text-emerald-800 text-[11px] font-semibold border border-emerald-300 transition"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  นำเข้าจาก Excel
                </button>
              )}
              <div className="flex items-center bg-white p-0.5 rounded border border-slate-300 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setCreationMode('table')}
                  title="พิมพ์รายการและคำนวณราคาในตาราง"
                  className={`px-2.5 py-1 rounded-sm flex items-center gap-1 transition ${
                    creationMode === 'table' ? 'bg-[#107c41] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  ทำตารางในระบบ
                </button>
                <button
                  type="button"
                  onClick={() => setCreationMode('attachment')}
                  title="สำหรับงานที่มีไฟล์ BOQ / สัญญาเดิมอยู่แล้ว"
                  className={`px-2.5 py-1 rounded-sm flex items-center gap-1 transition ${
                    creationMode === 'attachment' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Paperclip className="w-3 h-3" />
                  แนบไฟล์เอกสารเดิม
                </button>
              </div>
              {creationMode === 'table' && (
                <span className="text-[11px] text-slate-500 pl-1">
                  ยอดสุทธิ{' '}
                  <span className="font-mono font-bold text-slate-900">
                    ฿{totals.grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* Heading cells + grid + totals stay mounted while the paper tab is open so nothing typed is lost */}
          <div className={creationMode === 'table' && sheetView === 'preview' ? 'hidden' : ''}>
            <SheetHeaderBlock
              values={{
                customerName,
                customerAddress,
                title,
                workingLocation,
                attnName,
                documentNumber,
                documentDate,
                contactPerson,
                contactPhone,
              }}
              onChange={handleSheetHeaderChange}
              customers={customers}
              selectedCustomerId={selectedCustomerId}
              onPickCustomer={handleCustomerChange}
              documentNumberPlaceholder="เช่น CPE-69001"
            />

            {creationMode === 'table' && (
              <>
                <ExcelBoqGrid rows={excelRows} onChange={handleExcelRowsChange} embedded />
                <SheetTotalsBlock
                  totals={totals}
                  overheadType={overheadType}
                  onOverheadTypeChange={setOverheadType}
                  overheadRate={overheadRate}
                  onOverheadRateChange={setOverheadRate}
                  vatRate={vatRate}
                  onVatRateChange={setVatRate}
                  isVatIncluded={isVatIncluded}
                  onIsVatIncludedChange={setIsVatIncluded}
                  discountType={discountType}
                  onDiscountTypeChange={setDiscountType}
                  discountValue={discountValue}
                  onDiscountValueChange={setDiscountValue}
                />
              </>
            )}
          </div>

          {creationMode === 'table' && sheetView === 'preview' && (
            <div className="bg-slate-200/70 p-4 overflow-x-auto" data-testid="sheet-paper-preview">
              <QuotationPaper
                document={previewDocument}
                activeRev={previewRevision}
                company={companySettings || undefined}
              />
            </div>
          )}
        </div>

        {/* Method 1: Original Document Attachment (Attachment Mode Only) */}
        {creationMode === 'attachment' && (
        <div className="bg-white p-5 rounded-xl border-2 border-blue-200/80 shadow-xs space-y-3 bg-gradient-to-r from-blue-50/50 via-white to-slate-50/40">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Paperclip className="w-4 h-4 text-white" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  แนบไฟล์เอกสารต้นฉบับ / สัญญาเดิม (PDF, Excel, ภาพสแกน)
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                    สำหรับลง BOQ เก่า
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  แนบไฟล์สัญญาเดิม ใบเสนอราคาเก่า หรือสเปกอ้างอิง เพื่อเก็บเป็นหลักฐานคู่กับเอกสารนี้ (ขนาดไฟล์ไม่เกิน 4 MB)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingAttachment
                    ? 'กำลังอัปโหลด...'
                    : attachmentUrl
                    ? 'เปลี่ยนไฟล์แนบ'
                    : '+ แนบไฟล์ต้นฉบับ (PDF / Excel / Word / ภาพ ขนาดไม่เกิน 4 MB)'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.xlsx,.xls,.csv,.doc,.docx,.png,.jpg,.jpeg,.webp"
                  disabled={uploadingAttachment}
                  onChange={handleAttachmentUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {attachmentUrl ? (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-blue-50 rounded-xl border border-blue-200">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {attachmentName || 'ไฟล์เอกสารต้นฉบับแนบ'}
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                    {attachmentSize ? (
                      <span>
                        {(attachmentSize / 1024 > 1024
                          ? (attachmentSize / (1024 * 1024)).toFixed(2) + ' MB'
                          : (attachmentSize / 1024).toFixed(1) + ' KB')}
                      </span>
                    ) : null}
                    <span>• อัปโหลดเรียบร้อยแล้ว</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-blue-700 border border-blue-200 text-xs font-semibold shadow-2xs transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  เปิดดูไฟล์
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setAttachmentUrl('');
                    setAttachmentName('');
                    setAttachmentSize(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-semibold transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ลบไฟล์
                </button>
              </div>
            </div>
          ) : (
            <div className="border border-dashed border-blue-300 rounded-xl p-4 bg-white/80 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Paperclip className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-800">
                    ยังไม่ได้แนบไฟล์ต้นฉบับ (Optional)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    รองรับไฟล์ PDF, Excel (.xlsx, .xls), Word (.docx), หรือรูปภาพสแกนสัญญาเดิม
                  </div>
                </div>
              </div>
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold shadow-2xs transition">
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                <span>{uploadingAttachment ? 'กำลังอัปโหลด...' : '+ เลือกไฟล์จากเครื่อง'}</span>
                <input
                  type="file"
                  accept=".pdf,.xlsx,.xls,.csv,.doc,.docx,.zip,.png,.jpg,.jpeg"
                  disabled={uploadingAttachment}
                  onChange={handleAttachmentUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>
        )}

        {/* Section: Grand Total Input for Attached Document */}
        {creationMode === 'attachment' && (
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Coins className="w-4 h-4 text-emerald-600" />
                ยอดเงินรวมมูลค่าโครงการตามเอกสารแนบ (Grand Total)
              </h3>
              <span className="text-xs text-slate-400">ระบุเพื่อใช้คำนวณในรายงานและ Dashboard</span>
            </div>
            <div className="max-w-md space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                ยอดเงินรวมทั้งสิ้น (บาท):
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="any"
                  value={attachmentGrandTotal}
                  onChange={(e) => setAttachmentGrandTotal(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="เช่น 150000 (หรือเว้นว่างไว้หากยังไม่สรุปยอด)"
                  className="w-full border-2 border-slate-300 rounded-lg pl-8 pr-4 py-2 text-sm font-mono font-bold focus:border-blue-600 focus:outline-none bg-white"
                />
                <span className="absolute left-3 top-2.5 font-bold text-slate-400">฿</span>
              </div>
              <p className="text-[11px] text-slate-500">
                * เมื่อบันทึก ระบบจะบันทึกเอกสารแนบพร้อมยอดเงินนี้ทันที โดยไม่ต้องกรอกตารางรายการซ้ำซ้อน
              </p>
            </div>
          </div>
        )}

        {/* Extra document details that are not part of the sheet heading (both document methods) */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
            <Building className="w-4 h-4 text-blue-600" />
            ข้อมูลเพิ่มเติมของเอกสาร
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">สถานะเอกสาร</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white font-medium"
              >
                <option value="IN_PROGRESS">กำลังจัดทำ</option>
                <option value="PENDING_REVIEW">รออนุมัติ</option>
                <option value="APPROVED">อนุมัติแล้ว</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                เลขประจำตัวผู้เสียภาษีของลูกค้า
              </label>
              <input
                type="text"
                value={customerTaxId}
                onChange={(e) => setCustomerTaxId(e.target.value)}
                placeholder="ถ้ามี..."
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">ยืนราคาถึงวันที่</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">ผู้จัดทำ</label>
              <input
                type="text"
                value={preparedBy}
                onChange={(e) => setPreparedBy(e.target.value)}
                className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">ผู้ตรวจสอบ</label>
              <input
                type="text"
                value={checkedBy}
                onChange={(e) => setCheckedBy(e.target.value)}
                className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white"
              />
            </div>
          </div>
        </div>

        {/* Sections for Table Mode Only */}
        {creationMode === 'table' && (
          <>


        {/* Commercial Terms */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
            เงื่อนไขทางการค้าและหมายเหตุท้ายเอกสาร
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ระยะเวลายืนราคา (วัน)
              </label>
              <input
                type="number"
                min={0}
                value={(() => {
                  if (!expiryDate || !documentDate) return '';
                  const diff = Math.round(
                    (new Date(expiryDate).getTime() - new Date(documentDate).getTime()) /
                      (1000 * 60 * 60 * 24)
                  );
                  return diff > 0 ? String(diff) : '';
                })()}
                onChange={(e) => {
                  const days = parseInt(e.target.value, 10);
                  if (!isNaN(days) && days > 0) {
                    const base = documentDate ? new Date(documentDate) : new Date();
                    base.setDate(base.getDate() + days);
                    setExpiryDate(base.toISOString().slice(0, 10));
                  } else {
                    setExpiryDate('');
                  }
                }}
                placeholder="เช่น 30"
                className="w-full border border-slate-300 rounded px-2.5 py-2 text-xs bg-white font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ระยะเวลาดำเนินงาน
              </label>
              <input
                type="text"
                value={executionDuration}
                onChange={(e) => setExecutionDuration(e.target.value)}
                placeholder="เช่น 30 วัน"
                className="w-full border border-slate-300 rounded px-2.5 py-2 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ระยะเวลารับประกันงาน
              </label>
              <input
                type="text"
                value={warrantyDuration}
                onChange={(e) => setWarrantyDuration(e.target.value)}
                placeholder="เช่น 1 ปี นับจากวันส่งมอบงาน"
                className="w-full border border-slate-300 rounded px-2.5 py-2 text-xs bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              เงื่อนไขการชำระเงิน <span className="text-slate-400 font-normal">(สามารถพิมพ์หลายบรรทัด ระบุแบ่งจ่ายงวด 1, งวด 2, งวด 3 ได้)</span>
            </label>
            <textarea
              rows={3}
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              placeholder={"เช่น\n- งวดที่ 1: มัดจำ 30% เมื่อลงนามสัญญา\n- งวดที่ 2: ชำระ 40% เมื่องานคืบหน้า 50%\n- งวดที่ 3: ชำระ 30% หลังส่งมอบงานเสร็จสมบูรณ์"}
              className="w-full border border-slate-300 rounded-lg p-2.5 text-xs bg-white font-sans leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-y"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">หมายเหตุเพิ่มเติม</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ระบุข้อกำหนดเพิ่มเติม..."
              className="w-full border border-slate-300 rounded-lg p-2.5 text-xs bg-white font-sans leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-y"
            />
          </div>
        </div>

        {/* Signatures & Attached Photo */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-6">
          <div>
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <Camera className="w-4 h-4 text-blue-600" />
              ลายเซ็นดิจิทัลและผู้ลงนาม (Signatures & Approvals)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              สามารถกรอกชื่อ กำหนดวันที่ และแนบรูปภาพลายเซ็นดิจิทัลสำหรับแต่ละคน เพื่อแสดงผลท้ายเอกสารและ PDF
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. ผู้ตกลงรับราคา */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">1. ผู้ตกลงรับราคา</span>
                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-semibold">Customer / Client</span>
              </div>
              <p className="text-[11px] text-slate-500">สามารถเขียนชื่อ หรือแนบรูปลายเซ็น (หรือเว้นไว้เซ็นสด)</p>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">ชื่อ-นามสกุล ผู้ตกลงรับราคา</label>
                <input
                  type="text"
                  value={clientSignerName}
                  onChange={(e) => setClientSignerName(e.target.value)}
                  placeholder="เช่น นายสมชาย ใจดี หรือเว้นว่างหากเซ็นสด"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">วันที่ตกลงรับราคา</label>
                <input
                  type="date"
                  value={clientSignedDate}
                  onChange={(e) => setClientSignedDate(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white font-mono focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">รูปลายเซ็นดิจิทัล (ถ้ามี)</label>
                {clientSignatureUrl ? (
                  <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex flex-col gap-2">
                    <div className="flex items-center justify-center bg-slate-50/60 rounded p-1.5 min-h-[50px]">
                      <img src={clientSignatureUrl} alt="ลายเซ็นลูกค้า" className="h-10 max-w-[140px] object-contain" />
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSignModalConfig({
                              isOpen: true,
                              title: 'เซ็นลายเซ็นผู้ตกลงรับราคา',
                              onSave: (url) => setClientSignatureUrl(url),
                            })
                          }
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium inline-flex items-center gap-1"
                        >
                          <PenTool className="w-3 h-3 text-slate-600" />
                          <span>เซ็นใหม่</span>
                        </button>
                        <label className="cursor-pointer px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium inline-flex items-center gap-1">
                          <Upload className="w-3 h-3 text-slate-600" />
                          <span>แนบไฟล์ใหม่</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadSignature(f, setClientSignatureUrl);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => setClientSignatureUrl('')}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        title="ลบลายเซ็น"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSignModalConfig({
                          isOpen: true,
                          title: 'เซ็นลายเซ็นผู้ตกลงรับราคา',
                          onSave: (url) => setClientSignatureUrl(url),
                        })
                      }
                      className="flex items-center justify-center gap-1.5 p-2 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 text-[11px] font-semibold transition shadow-2xs"
                    >
                      <PenTool className="w-3.5 h-3.5 text-emerald-600" />
                      <span>เซ็นสด</span>
                    </button>
                    <label className="cursor-pointer flex items-center justify-center gap-1.5 p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition shadow-2xs">
                      <Upload className="w-3.5 h-3.5 text-slate-500" />
                      <span>แนบไฟล์</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadSignature(f, setClientSignatureUrl);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* 2. ผู้จัดทำและเสนอราคา */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">2. ผู้จัดทำและเสนอราคา</span>
                <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-semibold">Prepared By</span>
              </div>
              <p className="text-[11px] text-slate-500">เลือกพิมพ์ชื่อลงในช่อง หรือแนบรูปลายเซ็นดิจิทัล</p>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">ชื่อ-นามสกุล ผู้จัดทำ</label>
                <input
                  type="text"
                  value={preparedBy}
                  onChange={(e) => setPreparedBy(e.target.value)}
                  placeholder="เช่น ชื่อผู้จัดทำเอกสาร"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">วันที่เสนอราคา</label>
                <input
                  type="date"
                  value={preparedDate}
                  onChange={(e) => setPreparedDate(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white font-mono focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">รูปลายเซ็นดิจิทัล (ถ้ามี)</label>
                {preparedSignatureUrl ? (
                  <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex flex-col gap-2">
                    <div className="flex items-center justify-center bg-slate-50/60 rounded p-1.5 min-h-[50px]">
                      <img src={preparedSignatureUrl} alt="ลายเซ็น" className="h-10 max-w-[140px] object-contain" />
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSignModalConfig({
                              isOpen: true,
                              title: 'เซ็นลายเซ็นผู้จัดทำและเสนอราคา',
                              onSave: (url) => setPreparedSignatureUrl(url),
                            })
                          }
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium inline-flex items-center gap-1"
                        >
                          <PenTool className="w-3 h-3 text-slate-600" />
                          <span>เซ็นใหม่</span>
                        </button>
                        <label className="cursor-pointer px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium inline-flex items-center gap-1">
                          <Upload className="w-3 h-3 text-slate-600" />
                          <span>แนบไฟล์ใหม่</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadSignature(f, setPreparedSignatureUrl);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreparedSignatureUrl('')}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        title="ลบลายเซ็น"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSignModalConfig({
                          isOpen: true,
                          title: 'เซ็นลายเซ็นผู้จัดทำและเสนอราคา',
                          onSave: (url) => setPreparedSignatureUrl(url),
                        })
                      }
                      className="flex items-center justify-center gap-1.5 p-2 rounded-lg border border-blue-300 bg-white hover:bg-blue-50 text-blue-800 text-[11px] font-semibold transition shadow-2xs"
                    >
                      <PenTool className="w-3.5 h-3.5 text-blue-600" />
                      <span>เซ็นสด</span>
                    </button>
                    <label className="cursor-pointer flex items-center justify-center gap-1.5 p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition shadow-2xs">
                      <Upload className="w-3.5 h-3.5 text-slate-500" />
                      <span>แนบไฟล์</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadSignature(f, setPreparedSignatureUrl);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* 3. บริษัท ช่างพราว เอ็นจิเนียริ่ง จำกัด */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">3. บริษัท ช่างพราว เอ็นจิเนียริ่ง จำกัด</span>
                <span className="text-[10px] bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded font-semibold">Authorized</span>
              </div>
              <p className="text-[11px] text-slate-500">ผู้มีอำนาจลงนาม พร้อมลายเซ็นและตราประทับบริษัท</p>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">ชื่อ / ตำแหน่ง</label>
                <input
                  type="text"
                  value={approvedBy}
                  onChange={(e) => setApprovedBy(e.target.value)}
                  placeholder="เช่น ผู้มีอำนาจลงนาม / AUTHORIZED SIGNATURE"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">วันที่อนุมัติ</label>
                <input
                  type="date"
                  value={approvedDate}
                  onChange={(e) => setApprovedDate(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white font-mono focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">รูปลายเซ็น + ตราประทับ</label>
                {approvedSignatureUrl ? (
                  <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex flex-col gap-2">
                    <div className="flex items-center justify-center bg-slate-50/60 rounded p-1.5 min-h-[50px]">
                      <img src={approvedSignatureUrl} alt="ลายเซ็น" className="h-10 max-w-[140px] object-contain" />
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSignModalConfig({
                              isOpen: true,
                              title: 'เซ็นลายเซ็นผู้มีอำนาจลงนาม',
                              onSave: (url) => setApprovedSignatureUrl(url),
                            })
                          }
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium inline-flex items-center gap-1"
                        >
                          <PenTool className="w-3 h-3 text-slate-600" />
                          <span>เซ็นใหม่</span>
                        </button>
                        <label className="cursor-pointer px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium inline-flex items-center gap-1">
                          <Upload className="w-3 h-3 text-slate-600" />
                          <span>แนบไฟล์ใหม่</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadSignature(f, setApprovedSignatureUrl);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => setApprovedSignatureUrl('')}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        title="ลบลายเซ็น"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSignModalConfig({
                          isOpen: true,
                          title: 'เซ็นลายเซ็นผู้มีอำนาจลงนาม',
                          onSave: (url) => setApprovedSignatureUrl(url),
                        })
                      }
                      className="flex items-center justify-center gap-1.5 p-2 rounded-lg border border-purple-300 bg-white hover:bg-purple-50 text-purple-800 text-[11px] font-semibold transition shadow-2xs"
                    >
                      <PenTool className="w-3.5 h-3.5 text-purple-600" />
                      <span>เซ็นสด</span>
                    </button>
                    <label className="cursor-pointer flex items-center justify-center gap-1.5 p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition shadow-2xs">
                      <Upload className="w-3.5 h-3.5 text-slate-500" />
                      <span>แนบไฟล์</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadSignature(f, setApprovedSignatureUrl);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Photo attachment section */}
          <div className="pt-4 border-t border-slate-100">
            <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-blue-600" />
                รูปภาพประกอบหน้างาน / อุปกรณ์ (แนบได้หลายรูป)
              </span>
              {sitePhotos.length > 0 && (
                <span className="text-[11px] font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                  แนบแล้ว {sitePhotos.length} รูป
                </span>
              )}
            </h4>
            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingPhoto ? 'กำลังอัปโหลด...' : '+ เลือกรูปภาพจากเครื่อง (เลือกได้หลายรูป)'}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhoto}
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>

              {sitePhotos.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSitePhotos([])}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-semibold transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ลบรูปทั้งหมด</span>
                </button>
              )}

              <span className="text-[11px] text-slate-400">
                รองรับไฟล์ JPG, PNG, WebP แนบได้หลายรูปพร้อมกัน (ขนาดไฟล์ละไม่เกิน 4 MB) เพื่อแสดงในใบเสนอราคาและเอกสารแนบ
              </span>
            </div>

            {sitePhotos.length > 0 && (
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {sitePhotos.map((url, idx) => (
                  <div key={idx} className="relative group bg-slate-50 p-2 rounded-xl border border-slate-200 shadow-2xs hover:shadow-sm transition">
                    <div className="w-full h-28 rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                      <img
                        src={url}
                        alt={`รูปภาพประกอบ ${idx + 1}`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600 px-0.5">
                      <span className="font-semibold text-slate-700">รูปที่ {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        title="ลบรูปนี้"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        </>
        )}

        {/* Actions & Decision: Submit for Approval vs Direct Save */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
                เลือกปลายทางของการบันทึก ({targetRevCode})
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {isDraftEdit
                  ? `ยังเป็นฉบับร่าง — จะอัปเดตลงใน ${currentRevCode} เดิม (ไม่รัน Rev ใหม่)`
                  : 'สามารถส่งเข้ากระบวนการรออนุมัติ (ไปแท็บรอ Approve) หรือบันทึกเก็บเป็นเอกสารที่อนุมัติแล้วทันที'}
              </p>
            </div>
            {attachmentUrl && (
              <div className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                <span>📎 มีไฟล์แนบ BOQ: แนะนำให้เลือก "บันทึกส่งรออนุมัติ"</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <Link
              href={`/documents`}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              ยกเลิก
            </Link>

            <button
              type="button"
              onClick={() => handleSaveAction('IN_PROGRESS')}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs md:text-sm font-bold border border-slate-300 shadow-sm disabled:opacity-50 transition cursor-pointer"
            >
              <span>💾</span>
              {saving ? 'กำลังบันทึก...' : isDraftEdit ? 'บันทึกร่าง' : `บันทึกร่าง (${targetRevCode})`}
            </button>

            <button
              type="button"
              onClick={() => handleSaveAction('PENDING_REVIEW')}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs md:text-sm font-bold shadow-md disabled:opacity-50 transition cursor-pointer"
            >
              <span>📨</span>
              {saving ? 'กำลังบันทึก...' : `บันทึกส่งรออนุมัติ (${targetRevCode})`}
            </button>

            <button
              type="button"
              onClick={() => handleSaveAction('APPROVED')}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs md:text-sm font-bold shadow-md disabled:opacity-50 transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'กำลังบันทึก...' : `บันทึกและอนุมัติทันที (${targetRevCode})`}
            </button>
          </div>
        </div>
      </div>

      {/* Location Modal */}
      {showLocationModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-sm text-slate-900">เพิ่มสถานที่ใหม่</h3>
              <button
                onClick={() => setShowLocationModal(false)}
                className="p-1 rounded text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLocation} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">ชื่อสถานที่ *</label>
                <input
                  type="text"
                  required
                  value={newLocationName}
                  onChange={(e) => setNewLocationName(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowLocationModal(false)}
                  className="px-3 py-1.5 rounded bg-slate-100 text-slate-700 font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded bg-blue-600 text-white font-semibold"
                >
                  บันทึก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Template Modal */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full p-6 border border-slate-200 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-sm text-slate-900">เพิ่มรายการจาก Template</h3>
              <button
                onClick={() => setShowTemplateModal(false)}
                className="p-1 rounded text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-4 rounded-lg border border-slate-200 hover:border-indigo-400 flex items-center justify-between gap-4"
                >
                  <div>
                    <span className="font-bold text-xs text-slate-900">{tpl.name}</span>
                    <p className="text-xs text-slate-500 mt-1">{tpl.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyTemplate(tpl)}
                    className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
                  >
                    เพิ่มหมวดนี้
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* Quick Add Project Modal */}
      {showNewProjectModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-indigo-600" />
                สร้างโครงการใหม่สำหรับลูกค้า / หน่วยงานนี้
              </h3>
              <button
                type="button"
                onClick={() => setShowNewProjectModal(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ชื่อโครงการ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="เช่น โครงการระบบปรับอากาศตึกอุบัติเหตุ"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  รหัสโครงการ (ถ้ามี)
                </label>
                <input
                  type="text"
                  value={newProjectCode}
                  onChange={(e) => setNewProjectCode(e.target.value)}
                  placeholder="เช่น PJ-67-005"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              {customerName && (
                <div className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                  ลูกค้า / หน่วยงาน: <strong className="text-slate-800">{customerName}</strong>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewProjectModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingProject}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white shadow-xs disabled:opacity-50"
                >
                  {savingProject ? 'กำลังสร้าง...' : 'สร้างและเลือกโครงการ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Signature Pad Modal */}
      <SignaturePadModal
        isOpen={signModalConfig.isOpen}
        title={signModalConfig.title}
        onClose={() => setSignModalConfig((prev) => ({ ...prev, isOpen: false }))}
        onSave={signModalConfig.onSave}
      />

      {/* Excel Import Modal */}
      <ExcelImportModal
        isOpen={showExcelModal}
        onClose={() => setShowExcelModal(false)}
        onImport={handleImportExcelItems}
        categories={categories.map((c) => ({ name: c.name }))}
      />
    </div>
  );
}
