import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { isAdminRole } from '@/lib/roles';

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
    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        customer: true,
        locations: true,
        documents: {
          orderBy: { updatedAt: 'desc' },
          include: {
            createdBy: { select: { name: true } },
            revisions: {
              orderBy: { revisionNumber: 'desc' },
              take: 1,
              select: {
                revisionCode: true,
                grandTotal: true,
                documentDate: true,
              },
            },
          },
        },
      },
    });

    if (!project) {
      return NextResponse.json({ error: 'ไม่พบโครงการ' }, { status: 404 });
    }

    return NextResponse.json({ project });
  } catch (error) {
    console.error('Get project error:', error);
    return NextResponse.json({ error: 'เกิดข้อผิดพลาดในการโหลดข้อมูลโครงการ' }, { status: 500 });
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

    const project = await prisma.project.update({
      where: { id },
      data: {
        projectCode: body.projectCode !== undefined ? body.projectCode.trim() : undefined,
        name: body.name ? body.name.trim() : undefined,
        customerId: body.customerId !== undefined ? body.customerId : undefined,
        workingLocation: body.workingLocation !== undefined ? body.workingLocation : undefined,
        projectAddress: body.projectAddress !== undefined ? body.projectAddress : undefined,
        coordinatorName: body.coordinatorName !== undefined ? body.coordinatorName : undefined,
        coordinatorPhone: body.coordinatorPhone !== undefined ? body.coordinatorPhone : undefined,
        notes: body.notes !== undefined ? body.notes : undefined,
        status: body.status !== undefined ? body.status : undefined,
      },
    });

    return NextResponse.json({ success: true, project });
  } catch (error) {
    console.error('Update project error:', error);
    return NextResponse.json({ error: 'เกิดข้อผิดพลาดในการบันทึกโครงการ' }, { status: 500 });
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
    if (!isAdminRole(currentUser.role)) {
      return NextResponse.json({ error: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถลบโครงการได้' }, { status: 403 });
    }

    const { id } = params;
    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        _count: {
          select: { documents: true },
        },
      },
    });

    if (!project) {
      return NextResponse.json({ error: 'ไม่พบโครงการนี้' }, { status: 404 });
    }

    if (project._count.documents > 0) {
      return NextResponse.json(
        { error: `ไม่สามารถลบโครงการนี้ได้ เนื่องจากมีเอกสารผูกอยู่ ${project._count.documents} ฉบับ` },
        { status: 400 }
      );
    }

    // Set location references to null before deleting
    await prisma.location.updateMany({
      where: { projectId: id },
      data: { projectId: null },
    });

    await prisma.project.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: `ลบโครงการ ${project.name} เรียบร้อยแล้ว` });
  } catch (error) {
    console.error('Delete project error:', error);
    return NextResponse.json({ error: 'เกิดข้อผิดพลาดในการลบโครงการ' }, { status: 500 });
  }
}
