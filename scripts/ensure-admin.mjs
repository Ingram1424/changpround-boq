import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // Always ensure default company settings exist if table is empty
  const settingsCount = await prisma.companySettings.count();
  if (settingsCount === 0) {
    await prisma.companySettings.create({
      data: {
        id: 'default',
        companyNameTh: 'บริษัท ช่างพราว เอ็นจิเนียริ่ง จำกัด',
        companyNameEn: 'CHANG PROUND ENGINEERING CO., LTD.',
        taxId: '',
        address: '',
        phone: '',
        email: '',
        website: '',
        quotationPrefix: 'CPE',
        boqPrefix: 'CPE',
        defaultVatRate: 7.0,
        defaultPaymentTerms: '- เบิกหลังส่งมอบงาน เครดิต 30 วัน',
        defaultWarrantyDuration: '1 ปี',
      },
    });
    console.log('Company settings created.');
  }

  // Only create initial admin if none exists and ADMIN_PASSWORD is provided
  const adminCount = await prisma.user.count({ where: { role: 'admin' } });
  if (adminCount > 0) {
    console.log(`Admin user already exists (${adminCount}); skipping bootstrap.`);
    return;
  }

  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  if (!adminPassword) {
    console.log('No admin exists and ADMIN_PASSWORD is not set; skipping admin creation.');
    return;
  }

  const username = process.env.ADMIN_USERNAME?.trim() || 'admin';
  const name = process.env.ADMIN_NAME?.trim() || 'ผู้ดูแลระบบ (Admin)';
  const email = process.env.ADMIN_EMAIL?.trim() || 'admin@changpround.com';

  const passwordHash = await bcrypt.hash(adminPassword, 10);
  const user = await prisma.user.upsert({
    where: { username },
    update: {},
    create: {
      username,
      name,
      email,
      passwordHash,
      role: 'admin',
      isActive: true,
    },
  });
  console.log('Initial admin user ready:', user.username);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
