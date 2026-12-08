#!/usr/bin/env node
/**
 * Create the FIRST admin account on a fresh database — safe to run on the production server.
 *
 *   npm run create-admin
 *
 * Asks for username, display name, email and password (the password is not shown while typing).
 * For scripted use the same values can come from ADMIN_USERNAME, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD.
 *
 * - Refuses if an admin already exists (add further users from the "จัดการผู้ใช้งาน" page instead).
 * - Touches nothing else: no sample data, no deletes. (scripts/seed.mjs is the opposite — it wipes the
 *   database and creates accounts with publicly known passwords; never run it on a real server.)
 * - The password is only stored as a bcrypt hash and is never printed.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import readline from 'node:readline';

const prisma = new PrismaClient();

// One readline for the whole run. Lines are queued so answers piped in all at once are not lost,
// and input that ends before every question is answered is an error, never a silent no-op.
let rl = null;
const queuedLines = [];
const waiters = [];
let inputClosed = false;
let muted = false;

function openInput() {
  if (rl) return rl;
  rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: Boolean(process.stdin.isTTY),
  });
  const write = rl._writeToOutput.bind(rl);
  rl._writeToOutput = (text) => {
    if (!muted) write(text); // hidden answers: typed characters are not echoed
  };
  rl.on('line', (line) => {
    const waiter = waiters.shift();
    if (waiter) waiter.resolve(line);
    else queuedLines.push(line);
  });
  rl.on('close', () => {
    inputClosed = true;
    while (waiters.length) waiters.shift().reject(new Error('ไม่ได้รับคำตอบครบ (input ปิดก่อน)'));
  });
  return rl;
}

function ask(question, { hidden = false } = {}) {
  const input = openInput();
  input.setPrompt(question);
  input.prompt();
  if (hidden && process.stdin.isTTY) muted = true;
  return new Promise((resolve, reject) => {
    const done = (answer) => {
      if (muted) {
        muted = false;
        process.stdout.write('\n');
      }
      resolve(String(answer || '').trim());
    };
    if (queuedLines.length) return done(queuedLines.shift());
    if (inputClosed) return reject(new Error('ไม่ได้รับคำตอบครบ (input ปิดก่อน)'));
    waiters.push({ resolve: done, reject });
  });
}

async function value(envName, question, opts) {
  const fromEnv = process.env[envName];
  if (fromEnv !== undefined && fromEnv !== '') return fromEnv.trim();
  return ask(question, opts);
}

function fail(message) {
  console.error(`✗ ${message}`);
  process.exitCode = 1;
}

async function main() {
  const adminCount = await prisma.user.count({ where: { role: 'admin' } });
  if (adminCount > 0) {
    return fail(
      `มีผู้ดูแลระบบ (admin) อยู่แล้ว ${adminCount} บัญชี — สคริปต์นี้ใช้สร้างบัญชีแรกเท่านั้น ` +
        'เพิ่มผู้ใช้คนอื่นจากหน้า "จัดการผู้ใช้งาน" ในเว็บ'
    );
  }

  const username = await value('ADMIN_USERNAME', 'ชื่อผู้ใช้ (username) สำหรับเข้าสู่ระบบ: ');
  if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) {
    return fail('ชื่อผู้ใช้ต้องเป็นตัวอังกฤษ/ตัวเลข/_ . - ยาว 3–32 ตัว');
  }

  const name = await value('ADMIN_NAME', 'ชื่อที่แสดงในระบบ: ');
  if (!name) return fail('ต้องใส่ชื่อที่แสดงในระบบ');

  const email = await value('ADMIN_EMAIL', 'อีเมล: ');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('รูปแบบอีเมลไม่ถูกต้อง');

  const password = await value('ADMIN_PASSWORD', 'รหัสผ่าน (อย่างน้อย 12 ตัว, ไม่แสดงขณะพิมพ์): ', { hidden: true });
  if (password.length < 12) return fail('รหัสผ่านต้องยาวอย่างน้อย 12 ตัวอักษร');
  if (!process.env.ADMIN_PASSWORD) {
    const again = await ask('พิมพ์รหัสผ่านอีกครั้ง: ', { hidden: true });
    if (again !== password) return fail('รหัสผ่านสองครั้งไม่ตรงกัน');
  }

  const taken = await prisma.user.findFirst({
    where: { OR: [{ username }, { email }] },
    select: { username: true, email: true },
  });
  if (taken) {
    return fail(taken.username === username ? `ชื่อผู้ใช้ "${username}" มีอยู่แล้ว` : `อีเมล "${email}" มีอยู่แล้ว`);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.user.create({
    data: { username, name, email, passwordHash, role: 'admin', isActive: true },
  });
  console.log(`✓ สร้างบัญชีผู้ดูแลระบบ "${username}" แล้ว — เข้าสู่ระบบที่หน้าเว็บได้เลย`);
}

main()
  .catch((err) => {
    console.error(`✗ สร้างบัญชีไม่สำเร็จ: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (rl) rl.close();
    await prisma.$disconnect();
  });
