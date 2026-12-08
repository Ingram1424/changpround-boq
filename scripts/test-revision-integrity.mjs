#!/usr/bin/env node
/**
 * Revision integrity test — runs against a RUNNING dev server (HTTP, same layer as the UI calls).
 *
 * Guards the rule "a revision is a frozen snapshot": updating a document (status change, approve,
 * site photo, attachment, the edit page's header save) must never wipe or recalculate the line items
 * and totals of an existing revision unless the request explicitly sends new items or pricing.
 *
 * Usage (local dev server + test database only):
 *   BOQ_TEST_USER=<username> BOQ_TEST_PASSWORD=<password> node scripts/test-revision-integrity.mjs
 * Optional: BOQ_TEST_BASE_URL (default http://127.0.0.1:3008), BOQ_TEST_KEEP=1 to keep the test documents.
 *
 * It creates its own documents (title prefix "[TEST revision-integrity]") and deletes them at the end.
 * It refuses to run against a non-local host unless BOQ_TEST_ALLOW_REMOTE=1.
 */

const BASE = (process.env.BOQ_TEST_BASE_URL || 'http://127.0.0.1:3008').replace(/\/$/, '');
const USER = process.env.BOQ_TEST_USER;
const PASS = process.env.BOQ_TEST_PASSWORD;

const host = new URL(BASE).hostname;
if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(host) && process.env.BOQ_TEST_ALLOW_REMOTE !== '1') {
  console.error(`Refusing to run against ${host}: this test creates and deletes documents. Set BOQ_TEST_ALLOW_REMOTE=1 to override.`);
  process.exit(2);
}
if (!USER || !PASS) {
  console.error('Set BOQ_TEST_USER and BOQ_TEST_PASSWORD (a local test account).');
  process.exit(2);
}

let cookie = '';
const created = [];
const results = [];

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, ok: res.ok, data, headers: res.headers };
}

async function login() {
  const res = await api('/api/auth/login', { method: 'POST', body: { username: USER, password: PASS } });
  if (!res.ok) throw new Error(`login failed: HTTP ${res.status}`);
  const setCookie = res.headers.get('set-cookie') || '';
  const m = setCookie.match(/boq_auth_token=[^;]+/);
  if (!m) throw new Error('login did not return the session cookie');
  cookie = m[0];
}

// Known-answer data: quotation CP-67-112 (27,000 / 4,500 / 31,500 / 3,150 / 34,650 / 2,425.50 / 37,075.50)
const SAMPLE_CATEGORIES = [
  {
    name: 'งานติดตั้งระบบแจ้งเตือนอุณหภูมิตู้แช่ยา แผนกคลังยา ชั้น 1 อาคาร PA',
    items: [
      { itemNo: 1, description: '- Temp&Humidity Monitor with Alarm (FX3DH-R4/Dotech)', unit: 'JOB', quantity: 1, materialPrice: 12500, laborPrice: 4500 },
      { itemNo: 2, description: '- Accessory', unit: 'SET', quantity: 1, materialPrice: 3500, laborPrice: 0 },
      { itemNo: 3, description: '- Progamming PLC&Touch Screen', unit: 'JOB', quantity: 1, materialPrice: 10000, laborPrice: 0 },
    ],
  },
  {
    name: 'งาน Protection',
    items: [{ itemNo: 1, description: '- งาน Protection', unit: 'JOB', quantity: 1, materialPrice: 1000, laborPrice: 0 }],
  },
];
const PRICING = { vatRate: 7, overheadRate: 10, isVatIncluded: false, discountType: 'PERCENT', discountValue: 0 };

async function createDoc(label) {
  const res = await api('/api/documents', {
    method: 'POST',
    body: {
      documentType: 'BOQ',
      status: 'IN_PROGRESS',
      title: `[TEST revision-integrity] ${label}`,
      customerName: 'ลูกค้าทดสอบ',
      attnName: 'ผู้จัดการฝ่ายวิศวกรรม',
      contactPerson: 'ผู้ประสานงานเดิม',
      contactPhone: '000-000-0001',
      documentDate: '2026-11-26',
      expiryDate: '2026-12-26',
      ...PRICING,
      categories: SAMPLE_CATEGORIES,
    },
  });
  if (!res.ok || !res.data?.document?.id) throw new Error(`create failed: HTTP ${res.status} ${JSON.stringify(res.data)}`);
  created.push(res.data.document.id);
  return res.data.document.id;
}

async function getDoc(id) {
  const res = await api(`/api/documents/${id}`);
  if (!res.ok) throw new Error(`GET failed: HTTP ${res.status}`);
  return res.data.document;
}

// Everything a printed revision depends on (items + money + header snapshot fields)
function snapshot(rev) {
  const items = (rev.categories || []).flatMap((c) =>
    (c.items || []).map((i) => `${c.name}|${i.description}|${i.unit}|${i.quantity}|${i.materialPrice}|${i.laborPrice}|${i.amount}`)
  );
  return {
    items,
    subtotal: rev.subtotal,
    discountAmount: rev.discountAmount,
    overheadAmount: rev.overheadAmount,
    totalBeforeVat: rev.totalBeforeVat,
    vatAmount: rev.vatAmount,
    grandTotal: rev.grandTotal,
    vatRate: rev.vatRate,
    overheadRate: rev.overheadRate,
    discountValue: rev.discountValue,
    expiryDate: rev.expiryDate,
    attnName: rev.attnName,
    contactPerson: rev.contactPerson,
    contactPhone: rev.contactPhone,
  };
}

function diffKeys(a, b) {
  return Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}

async function check(name, kind, fn) {
  try {
    const problems = await fn();
    results.push({ name, kind, ok: problems.length === 0, problems });
  } catch (err) {
    results.push({ name, kind, ok: false, problems: [`threw: ${err.message}`] });
  }
}

function expectEq(problems, label, actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    problems.push(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

async function main() {
  await login();

  // --- FIX assertions: partial updates must not touch a revision's items or money ---------------

  await check('PUT {status} (quick approve from the list) keeps items and totals', 'fix', async () => {
    const id = await createDoc('status only');
    const before = snapshot((await getDoc(id)).revisions[0]);
    const res = await api(`/api/documents/${id}`, { method: 'PUT', body: { status: 'APPROVED' } });
    const doc = await getDoc(id);
    const p = [];
    expectEq(p, 'HTTP', res.status, 200);
    expectEq(p, 'document status', doc.status, 'APPROVED');
    const changed = diffKeys(before, snapshot(doc.revisions[0]));
    if (changed.length) p.push(`revision changed: ${changed.join(', ')}`);
    return p;
  });

  await check('PUT {revisionId, sitePhotoUrl} (add site photo) keeps items and totals', 'fix', async () => {
    const id = await createDoc('site photo');
    const doc0 = await getDoc(id);
    const before = snapshot(doc0.revisions[0]);
    const photos = JSON.stringify(['/uploads/test-photo.jpg']);
    await api(`/api/documents/${id}`, { method: 'PUT', body: { revisionId: doc0.revisions[0].id, sitePhotoUrl: photos } });
    const rev = (await getDoc(id)).revisions[0];
    const p = [];
    expectEq(p, 'sitePhotoUrl', rev.sitePhotoUrl, photos);
    const changed = diffKeys(before, snapshot(rev));
    if (changed.length) p.push(`revision changed: ${changed.join(', ')}`);
    return p;
  });

  await check('PUT approve (status + approvedBy/approvedDate + expectedVersion) keeps items, totals and expiry', 'fix', async () => {
    const id = await createDoc('approve');
    const doc0 = await getDoc(id);
    const before = snapshot(doc0.revisions[0]);
    await api(`/api/documents/${id}`, {
      method: 'PUT',
      body: { status: 'APPROVED', expectedVersion: doc0.version, approvedBy: 'ผู้อนุมัติทดสอบ', approvedDate: '2026-11-27T00:00:00.000Z' },
    });
    const rev = (await getDoc(id)).revisions[0];
    const p = [];
    expectEq(p, 'approvedBy', rev.approvedBy, 'ผู้อนุมัติทดสอบ');
    const changed = diffKeys(before, snapshot(rev));
    if (changed.length) p.push(`revision changed: ${changed.join(', ')}`);
    return p;
  });

  await check('Edit page, old order (PUT header then POST revision) keeps Rev.00 items and totals', 'fix', async () => {
    const id = await createDoc('edit old order');
    const doc0 = await getDoc(id);
    const rev0Before = snapshot(doc0.revisions[0]);
    await api(`/api/documents/${id}`, {
      method: 'PUT',
      body: { title: '[TEST revision-integrity] edit old order v2', status: 'IN_PROGRESS', attnName: 'ผู้จัดการฝ่ายวิศวกรรม', contactPerson: 'ผู้ประสานงานใหม่', contactPhone: '000-000-0002' },
    });
    await api(`/api/documents/${id}/revisions`, {
      method: 'POST',
      body: { revisionReason: 'test', status: 'IN_PROGRESS', sourceRevisionId: doc0.revisions[0].id, documentDate: '2026-11-26', ...PRICING, discountValue: 5, attnName: 'ผู้จัดการฝ่ายวิศวกรรม', contactPerson: 'ผู้ประสานงานใหม่', contactPhone: '000-000-0002', categories: SAMPLE_CATEGORIES },
    });
    const revs = (await getDoc(id)).revisions;
    const rev0 = revs.find((r) => r.revisionNumber === 0);
    const p = [];
    expectEq(p, 'revision count', revs.length, 2);
    const after = snapshot(rev0);
    for (const k of ['items', 'subtotal', 'discountAmount', 'overheadAmount', 'totalBeforeVat', 'vatAmount', 'grandTotal', 'vatRate', 'overheadRate', 'discountValue', 'expiryDate']) {
      if (JSON.stringify(after[k]) !== JSON.stringify(rev0Before[k])) p.push(`Rev.00 ${k} changed`);
    }
    return p;
  });

  await check('Edit page, new order (POST revision then PUT header on the new revision) leaves Rev.00 identical', 'fix', async () => {
    const id = await createDoc('edit new order');
    const doc0 = await getDoc(id);
    const rev0Before = snapshot(doc0.revisions[0]);
    const post = await api(`/api/documents/${id}/revisions`, {
      method: 'POST',
      body: { revisionReason: 'test', status: 'IN_PROGRESS', sourceRevisionId: doc0.revisions[0].id, documentDate: '2026-11-26', ...PRICING, discountValue: 5, attnName: 'ผู้จัดการฝ่ายวิศวกรรม', contactPerson: 'ผู้ประสานงานใหม่', contactPhone: '000-000-0002', categories: SAMPLE_CATEGORIES },
    });
    const newRevId = post.data?.revision?.id;
    await api(`/api/documents/${id}`, {
      method: 'PUT',
      body: { revisionId: newRevId, title: '[TEST revision-integrity] edit new order v2', status: 'IN_PROGRESS', attnName: 'ผู้จัดการฝ่ายวิศวกรรม', contactPerson: 'ผู้ประสานงานใหม่', contactPhone: '000-000-0002' },
    });
    const doc = await getDoc(id);
    const rev0 = doc.revisions.find((r) => r.revisionNumber === 0);
    const rev1 = doc.revisions.find((r) => r.revisionNumber === 1);
    const p = [];
    if (!newRevId) p.push('POST /revisions did not return revision.id');
    const changed = diffKeys(rev0Before, snapshot(rev0));
    if (changed.length) p.push(`Rev.00 changed: ${changed.join(', ')}`);
    expectEq(p, 'Rev.01 item count', snapshot(rev1 || {}).items.length, 4);
    expectEq(p, 'Rev.01 grandTotal (5% discount)', rev1?.grandTotal, 35221.73);
    expectEq(p, 'Rev.01 contactPhone', rev1?.contactPhone, '000-000-0002');
    expectEq(p, 'document title', doc.title, '[TEST revision-integrity] edit new order v2');
    return p;
  });

  await check('PUT pricing only (discount 5%) recalculates from the stored items', 'fix', async () => {
    const id = await createDoc('pricing only');
    await api(`/api/documents/${id}`, { method: 'PUT', body: { discountType: 'PERCENT', discountValue: 5 } });
    const rev = (await getDoc(id)).revisions[0];
    const p = [];
    expectEq(p, 'item count', snapshot(rev).items.length, 4);
    expectEq(p, 'discountAmount', rev.discountAmount, 1575);
    expectEq(p, 'grandTotal', rev.grandTotal, 35221.73);
    return p;
  });

  // --- CONTROL: behaviour that must stay the same before and after the fix -------------------

  await check('CONTROL: create stores the known-answer totals (CP-67-112)', 'control', async () => {
    const id = await createDoc('create control');
    const rev = (await getDoc(id)).revisions[0];
    const p = [];
    expectEq(p, 'item count', snapshot(rev).items.length, 4);
    expectEq(p, 'subtotal', rev.subtotal, 31500);
    expectEq(p, 'overheadAmount', rev.overheadAmount, 3150);
    expectEq(p, 'totalBeforeVat', rev.totalBeforeVat, 34650);
    expectEq(p, 'vatAmount', rev.vatAmount, 2425.5);
    expectEq(p, 'grandTotal', rev.grandTotal, 37075.5);
    return p;
  });

  await check('CONTROL: PUT with categories replaces the items and recalculates', 'control', async () => {
    const id = await createDoc('categories control');
    const doc0 = await getDoc(id);
    const twoUnits = JSON.parse(JSON.stringify(SAMPLE_CATEGORIES));
    twoUnits[1].items[0].quantity = 2; // งาน Protection x2 -> subtotal 32,500
    await api(`/api/documents/${id}`, { method: 'PUT', body: { revisionId: doc0.revisions[0].id, ...PRICING, categories: twoUnits } });
    const rev = (await getDoc(id)).revisions[0];
    const p = [];
    expectEq(p, 'item count', snapshot(rev).items.length, 4);
    expectEq(p, 'subtotal', rev.subtotal, 32500);
    expectEq(p, 'grandTotal', rev.grandTotal, 38252.5);
    return p;
  });

  await check('CONTROL: PUT with a stale expectedVersion is refused (409) and changes nothing', 'control', async () => {
    const id = await createDoc('conflict control');
    const doc0 = await getDoc(id);
    const before = snapshot(doc0.revisions[0]);
    const res = await api(`/api/documents/${id}`, { method: 'PUT', body: { status: 'APPROVED', expectedVersion: doc0.version - 1 } });
    const doc = await getDoc(id);
    const p = [];
    expectEq(p, 'HTTP', res.status, 409);
    expectEq(p, 'status', doc.status, 'IN_PROGRESS');
    const changed = diffKeys(before, snapshot(doc.revisions[0]));
    if (changed.length) p.push(`revision changed: ${changed.join(', ')}`);
    return p;
  });
}

async function cleanup() {
  if (process.env.BOQ_TEST_KEEP === '1') return;
  for (const id of created) {
    await api(`/api/documents/${id}`, { method: 'DELETE' }).catch(() => null);
  }
}

try {
  await main();
} catch (err) {
  results.push({ name: 'setup', kind: 'setup', ok: false, problems: [err.message] });
} finally {
  await cleanup();
}

for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  [${r.kind}] ${r.name}`);
  for (const pr of r.problems) console.log(`        - ${pr}`);
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
