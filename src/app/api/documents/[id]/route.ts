import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { calculateDocumentTotals } from '@/lib/calculations';
import { thaiBahtText } from '@/lib/bahttext';
import { recordAuditLog } from '@/lib/audit';
import { parseOptionalDate } from '@/lib/dateUtils';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = params;
    const document = await prisma.document.findUnique({
      where: { id },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            projectCode: true,
            workingLocation: true,
            projectAddress: true,
            coordinatorName: true,
            coordinatorPhone: true,
          },
        },
        customer: true,
        location: true,
        createdBy: { select: { id: true, name: true, username: true } },
        updatedBy: { select: { id: true, name: true, username: true } },
        copiedFrom: { select: { id: true, documentNumber: true, title: true } },
        revisions: {
          orderBy: { revisionNumber: 'desc' },
          include: {
            createdBy: { select: { id: true, name: true, username: true } },
            categories: {
              orderBy: { orderIndex: 'asc' },
              include: {
                items: {
                  orderBy: { orderIndex: 'asc' },
                },
              },
            },
          },
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            user: { select: { id: true, name: true, username: true } },
          },
        },
      },
    });

    if (!document) {
      return NextResponse.json({ error: 'ไม่พบเอกสารนี้ในระบบ' }, { status: 404 });
    }

    return NextResponse.json({ document });
  } catch (error) {
    console.error('Get document detail error:', error);
    return NextResponse.json({ error: 'เกิดข้อผิดพลาดในการโหลดข้อมูลเอกสาร' }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = params;
    const body = await request.json();
    const {
      expectedVersion,
      status,
      statusNote,
      documentNumber,
      title,
      projectId,
      customerId,
      locationId,
      customerName,
      customerAddress,
      customerTaxId,
      workingLocation,
      attnName,
      contactPerson,
      contactPhone,
      sitePhotoUrl,
      internalRefs,
      attachmentUrl,
      attachmentName,
      attachmentSize,
      revisionId,
      documentDate,
      expiryDate,
      preparedBy,
      preparedSignatureUrl,
      preparedDate,
      checkedBy,
      checkedSignatureUrl,
      checkedDate,
      approvedBy,
      approvedSignatureUrl,
      approvedDate,
      clientSignerName,
      clientSignatureUrl,
      clientSignedDate,
      notes,
      paymentTerms,
      executionDuration,
      warrantyDuration,
      overheadType,
      overheadRate,
      vatRate,
      isVatIncluded,
      discountType,
      discountValue,
      categories,
    } = body;

    const existingDoc = await prisma.document.findUnique({
      where: { id },
      include: {
        updatedBy: { select: { name: true, username: true } },
      },
    });

    if (!existingDoc) {
      return NextResponse.json({ error: 'ไม่พบเอกสาร' }, { status: 404 });
    }

    // Optimistic Concurrency Control check
    if (typeof expectedVersion === 'number' && existingDoc.version !== expectedVersion) {
      return NextResponse.json(
        {
          error: 'CONFLICT',
          message: `ข้อมูลถูกแก้ไขโดย ${existingDoc.updatedBy.name} เมื่อ ${new Date(
            existingDoc.updatedAt
          ).toLocaleString('th-TH')} แล้ว กรุณารีเฟรชเพื่อโหลดข้อมูลล่าสุดก่อนทำการบันทึกเพื่อป้องกันการบันทึกทับ`,
          currentVersion: existingDoc.version,
        },
        { status: 409 }
      );
    }

    // A revision is a frozen snapshot. This endpoint is also used for partial updates (status,
    // approve, site photo, attachment, the edit page's header save), so items and money are touched
    // ONLY when the request sends new items (categories), new pricing, or an attachment grand total.
    // Anything not sent stays exactly as stored.
    const hasItems = Array.isArray(categories);
    const hasPricing = [overheadType, overheadRate, vatRate, isVatIncluded, discountType, discountValue].some(
      (v) => v !== undefined
    );
    const hasGrandTotal = body.grandTotal !== undefined && body.grandTotal !== null;
    const itemsInput: any[] = hasItems ? categories : [];

    // Target revision: the given revisionId (must belong to this document) or the latest one
    const targetRev = revisionId
      ? await prisma.documentRevision.findFirst({ where: { id: revisionId, documentId: id } })
      : await prisma.documentRevision.findFirst({
          where: { documentId: id },
          orderBy: { revisionNumber: 'desc' },
        });
    if (revisionId && !targetRev) {
      return NextResponse.json({ error: 'ไม่พบ Revision นี้ในเอกสาร' }, { status: 400 });
    }

    // Pricing: what was sent, otherwise what the revision already has
    const pricing = {
      vatRate: vatRate !== undefined ? Number(vatRate) || 0 : targetRev?.vatRate ?? 7.0,
      isVatIncluded: isVatIncluded !== undefined ? Boolean(isVatIncluded) : targetRev?.isVatIncluded ?? false,
      discountType: (discountType !== undefined ? discountType : targetRev?.discountType) === 'AMOUNT' ? 'AMOUNT' : 'PERCENT',
      discountValue: discountValue !== undefined ? Number(discountValue) || 0 : targetRev?.discountValue ?? 0,
      overheadType: (overheadType !== undefined ? overheadType : targetRev?.overheadType) === 'AMOUNT' ? 'AMOUNT' : 'PERCENT',
      overheadRate: overheadRate !== undefined ? Number(overheadRate) || 0 : targetRev?.overheadRate ?? 10.0,
    } as const;

    // Validate discounts and items (only what was sent)
    if (pricing.discountValue < 0) {
      return NextResponse.json({ error: 'ส่วนลดต้องไม่เป็นค่าติดลบ' }, { status: 400 });
    }
    if (pricing.discountType === 'PERCENT' && pricing.discountValue > 100) {
      return NextResponse.json({ error: 'ส่วนลดเปอร์เซ็นต์ต้องไม่เกิน 100%' }, { status: 400 });
    }
    for (const cat of itemsInput) {
      for (const item of (cat.items || [])) {
        if (
          Number(item.quantity) < 0 ||
          Number(item.materialPrice) < 0 ||
          Number(item.laborPrice) < 0 ||
          Number(item.unitPrice) < 0
        ) {
          return NextResponse.json({ error: 'จำนวนและราคาในรายการ BOQ ต้องไม่เป็นค่าติดลบ' }, { status: 400 });
        }
      }
    }

    const attachmentTotals = (g: number) => ({
      overheadAmount: 0,
      subtotal: g,
      discountAmount: 0,
      totalBeforeVat: g,
      vatAmount: 0,
      grandTotal: g,
      thaiBahtText: thaiBahtText(g),
    });

    // Totals: recalculated only when items or pricing were sent (or an attachment grand total)
    let totals: ReturnType<typeof attachmentTotals> | null = null;
    if (hasItems || hasPricing) {
      const pricedItems = hasItems
        ? itemsInput.flatMap((cat: any) =>
            (cat.items || []).map((item: any) => ({
              quantity: Number(item.quantity) || 0,
              unitPrice: Number(item.unitPrice) || 0,
              materialPrice: Number(item.materialPrice) || 0,
              laborPrice: Number(item.laborPrice) || 0,
            }))
          )
        : targetRev
          ? await prisma.boqItem.findMany({
              where: { revisionId: targetRev.id },
              select: { quantity: true, unitPrice: true, materialPrice: true, laborPrice: true },
            })
          : [];

      if (pricedItems.length === 0 && hasGrandTotal) {
        totals = attachmentTotals(Number(body.grandTotal) || 0);
      } else if (pricedItems.length > 0 || hasItems) {
        const t = calculateDocumentTotals({ items: pricedItems, ...pricing });
        totals = {
          overheadAmount: t.overheadAmount,
          subtotal: t.subtotal,
          discountAmount: t.discountAmount,
          totalBeforeVat: t.totalBeforeVat,
          vatAmount: t.vatAmount,
          grandTotal: t.grandTotal,
          thaiBahtText: t.thaiBahtText,
        };
      }
      // pricing sent for a revision without items (attachment document): keep its stored totals
    } else if (hasGrandTotal) {
      totals = attachmentTotals(Number(body.grandTotal) || 0);
    }


    // Validate optional dates before writing
    const parsedDocDate = parseOptionalDate(documentDate, 'วันที่เอกสาร');
    const parsedExpiryDate = parseOptionalDate(expiryDate, 'วันหมดอายุ');
    const parsedPreparedDate = parseOptionalDate(preparedDate, 'วันที่จัดทำ');
    const parsedCheckedDate = parseOptionalDate(checkedDate, 'วันที่ตรวจสอบ');
    const parsedApprovedDate = parseOptionalDate(approvedDate, 'วันที่อนุมัติ');
    const parsedClientSignedDate = parseOptionalDate(clientSignedDate, 'วันที่ลูกค้าลงนาม');
    const dateError =
      parsedDocDate.error ||
      parsedExpiryDate.error ||
      parsedPreparedDate.error ||
      parsedCheckedDate.error ||
      parsedApprovedDate.error ||
      parsedClientSignedDate.error;
    if (dateError) {
      return NextResponse.json({ error: dateError }, { status: 400 });
    }

    // Check if new documentNumber is unique if changed
    let newDocNumber = existingDoc.documentNumber;
    if (documentNumber && documentNumber.trim() !== existingDoc.documentNumber) {
      const duplicate = await prisma.document.findUnique({
        where: { documentNumber: documentNumber.trim() },
      });
      if (duplicate) {
        return NextResponse.json(
          { error: `เลขที่เอกสาร "${documentNumber.trim()}" มีอยู่ในระบบแล้ว` },
          { status: 400 }
        );
      }
      newDocNumber = documentNumber.trim();
    }

    // Execute atomic update
    const updated = await prisma.$transaction(async (tx) => {
      // Update parent document
      const doc = await tx.document.update({
        where: { id },
        data: {
          documentNumber: newDocNumber,
          title: title ? title.trim() : existingDoc.title,
          status: status || existingDoc.status,
          projectId: projectId !== undefined ? projectId : existingDoc.projectId,
          customerId: customerId !== undefined ? customerId : existingDoc.customerId,
          locationId: locationId !== undefined ? locationId : existingDoc.locationId,
          customerName: customerName !== undefined ? customerName : existingDoc.customerName,
          customerAddress: customerAddress !== undefined ? customerAddress : existingDoc.customerAddress,
          customerTaxId: customerTaxId !== undefined ? customerTaxId : existingDoc.customerTaxId,
          workingLocation: workingLocation !== undefined ? workingLocation : existingDoc.workingLocation,
          attnName: attnName !== undefined ? attnName : existingDoc.attnName,
          contactPerson: contactPerson !== undefined ? contactPerson : existingDoc.contactPerson,
          contactPhone: contactPhone !== undefined ? contactPhone : existingDoc.contactPhone,
          version: { increment: 1 },
          updatedById: currentUser.userId,
        },
      });

      // Update the target revision with ONLY the fields this request sent
      if (targetRev) {
        const revData: Prisma.DocumentRevisionUncheckedUpdateInput = {};
        if (parsedDocDate.date) revData.documentDate = parsedDocDate.date;
        if (parsedExpiryDate.date !== undefined) revData.expiryDate = parsedExpiryDate.date;
        if (parsedPreparedDate.date !== undefined) revData.preparedDate = parsedPreparedDate.date;
        if (parsedCheckedDate.date !== undefined) revData.checkedDate = parsedCheckedDate.date;
        if (parsedApprovedDate.date !== undefined) revData.approvedDate = parsedApprovedDate.date;
        if (parsedClientSignedDate.date !== undefined) revData.clientSignedDate = parsedClientSignedDate.date;
        if (preparedBy !== undefined) revData.preparedBy = preparedBy;
        if (preparedSignatureUrl !== undefined) revData.preparedSignatureUrl = preparedSignatureUrl;
        if (checkedBy !== undefined) revData.checkedBy = checkedBy;
        if (checkedSignatureUrl !== undefined) revData.checkedSignatureUrl = checkedSignatureUrl;
        if (approvedBy !== undefined) revData.approvedBy = approvedBy;
        if (approvedSignatureUrl !== undefined) revData.approvedSignatureUrl = approvedSignatureUrl;
        if (clientSignerName !== undefined) revData.clientSignerName = clientSignerName;
        if (clientSignatureUrl !== undefined) revData.clientSignatureUrl = clientSignatureUrl;
        if (attnName !== undefined) revData.attnName = attnName;
        if (contactPerson !== undefined) revData.contactPerson = contactPerson;
        if (contactPhone !== undefined) revData.contactPhone = contactPhone;
        if (sitePhotoUrl !== undefined) revData.sitePhotoUrl = sitePhotoUrl;
        if (internalRefs !== undefined) revData.internalRefs = internalRefs;
        if (attachmentUrl !== undefined) revData.attachmentUrl = attachmentUrl || null;
        if (attachmentName !== undefined) revData.attachmentName = attachmentName || null;
        if (attachmentSize !== undefined) revData.attachmentSize = attachmentSize ? Number(attachmentSize) : null;
        if (notes !== undefined) revData.notes = notes;
        if (paymentTerms !== undefined) revData.paymentTerms = paymentTerms;
        if (executionDuration !== undefined) revData.executionDuration = executionDuration;
        if (warrantyDuration !== undefined) revData.warrantyDuration = warrantyDuration;
        if (hasItems || hasPricing) Object.assign(revData, pricing);
        if (totals) Object.assign(revData, totals);

        if (Object.keys(revData).length > 0) {
          await tx.documentRevision.update({ where: { id: targetRev.id }, data: revData });
        }

        // Replace categories and items only when new items were sent
        if (hasItems) {
          await tx.boqCategory.deleteMany({ where: { revisionId: targetRev.id } });

          for (let cIdx = 0; cIdx < itemsInput.length; cIdx++) {
            const catData = itemsInput[cIdx];
            const catItems = catData.items || [];
            let catSubtotal = 0;

            const category = await tx.boqCategory.create({
              data: {
                revisionId: targetRev.id,
                itemCode: catData.itemCode !== undefined ? catData.itemCode : null,
                name: catData.name || `หมวดงานที่ ${cIdx + 1}`,
                orderIndex: cIdx,
                subtotal: 0,
              },
            });

            for (let iIdx = 0; iIdx < catItems.length; iIdx++) {
              const item = catItems[iIdx];
              const qty = Number(item.quantity) || 0;
              const matPrice = Number(item.materialPrice) || 0;
              const labPrice = Number(item.laborPrice) || 0;
              const matAmt = Math.round(qty * matPrice * 100) / 100;
              const labAmt = Math.round(qty * labPrice * 100) / 100;

              let unitPrice = matPrice + labPrice;
              let amt = matAmt + labAmt;
              if (amt === 0 && item.unitPrice) {
                unitPrice = Number(item.unitPrice) || 0;
                amt = Math.round(qty * unitPrice * 100) / 100;
              }

              catSubtotal += amt;

              await tx.boqItem.create({
                data: {
                  revisionId: targetRev.id,
                  categoryId: category.id,
                  itemNo: item.itemNo || iIdx + 1,
                  itemCode: item.itemCode !== undefined ? item.itemCode : null,
                  description: item.description || '',
                  specification: item.specification || null,
                  unit: item.unit ?? '',
                  quantity: qty,
                  materialPrice: matPrice,
                  materialAmount: matAmt,
                  laborPrice: labPrice,
                  laborAmount: labAmt,
                  unitPrice: unitPrice,
                  amount: amt,
                  notes: item.notes || null,
                  orderIndex: iIdx,
                },
              });
            }

            await tx.boqCategory.update({
              where: { id: category.id },
              data: { subtotal: Math.round(catSubtotal * 100) / 100 },
            });
          }
        }
      }


      return doc;
    });

    const trimmedStatusNote = typeof statusNote === 'string' ? statusNote.trim() : '';
    const isReturnAction = status === 'RETURNED';
    const isPureStatusChange = Boolean(status && status !== existingDoc.status && !totals);

    await recordAuditLog({
      documentId: id,
      userId: currentUser.userId,
      action: isReturnAction || isPureStatusChange ? 'CHANGE_STATUS' : 'EDIT_DOCUMENT',
      details: isReturnAction
        ? trimmedStatusNote
          ? `ส่งกลับแก้ไข — หมายเหตุ: ${trimmedStatusNote}`
          : 'ส่งกลับแก้ไข'
        : isPureStatusChange
          ? `เปลี่ยนสถานะเป็น ${status}`
          : totals
            ? `แก้ไขเอกสาร ${updated.documentNumber} (ยอดรวมสุทธิ ${totals.grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท)`
            : `แก้ไขเอกสาร ${updated.documentNumber} (ไม่เปลี่ยนรายการและยอดเงิน)`,
    });

    return NextResponse.json({ success: true, document: updated });
  } catch (error) {
    console.error('Update document error:', error);
    return NextResponse.json({ error: 'เกิดข้อผิดพลาดในการบันทึกเอกสาร' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = params;
    const document = await prisma.document.findUnique({
      where: { id },
      select: { id: true, documentNumber: true, status: true },
    });

    if (!document) {
      return NextResponse.json({ error: 'ไม่พบเอกสาร' }, { status: 404 });
    }

    if (!['DRAFT', 'IN_PROGRESS'].includes(document.status)) {
      return NextResponse.json(
        { error: 'ไม่อนุญาตให้ลบเอกสารที่ส่งรออนุมัติ อนุมัติแล้ว หรือส่งกลับแก้ไข' },
        { status: 403 }
      );
    }

    // Delete document permanently so its sequence number is released and recycled
    await prisma.document.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: `ลบเอกสาร ${document.documentNumber} เรียบร้อยแล้ว` });
  } catch (error) {
    console.error('Delete document error:', error);
    return NextResponse.json({ error: 'เกิดข้อผิดพลาดในการยกเลิกเอกสาร' }, { status: 500 });
  }
}
