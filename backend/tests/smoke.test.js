import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5080';
let adminToken = '';

test('1. Health endpoint responds OK and MongoDB is connected', async () => {
  const res = await fetch(`${BASE}/api/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.mongoConnected, true);
});

test('2. Auth login rejects invalid credentials and accepts Admin', async () => {
  const bad = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@jts.com', password: 'WrongPassword!' }),
  });
  assert.equal(bad.status, 401);

  const ok = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@jts.com', password: 'Admin@123' }),
  });
  assert.equal(ok.status, 200);
  const data = await ok.json();
  assert.ok(data.token);
  adminToken = data.token;
});

test('3. Dashboard Summary, Analytics, Markets & Templates load dynamically', async () => {
  const headers = { Authorization: `Bearer ${adminToken}` };
  const [sumRes, anaRes, mktRes, tplRes] = await Promise.all([
    fetch(`${BASE}/api/dashboard/summary`, { headers }),
    fetch(`${BASE}/api/dashboard/analytics?days=14`, { headers }),
    fetch(`${BASE}/api/markets`, { headers }),
    fetch(`${BASE}/api/templates`, { headers }),
  ]);

  assert.equal(sumRes.status, 200);
  assert.equal(anaRes.status, 200);
  assert.equal(mktRes.status, 200);
  assert.equal(tplRes.status, 200);

  const sum = await sumRes.json();
  const ana = await anaRes.json();
  assert.ok(Array.isArray(sum.regions));
  assert.equal(ana.timeline.length, 14);
});

test('4. Inbox, Telecaller Report, Audit Logs & Unsubscribe endpoints respond 200', async () => {
  const headers = { Authorization: `Bearer ${adminToken}` };
  const [inboxRes, repRes, audRes, unsubRes] = await Promise.all([
    fetch(`${BASE}/api/inbox`, { headers }),
    fetch(`${BASE}/api/reports/telecaller?days=7`, { headers }),
    fetch(`${BASE}/api/audit-logs`, { headers }),
    fetch(`${BASE}/api/track/unsubscribe/999999`),
  ]);

  assert.equal(inboxRes.status, 200);
  assert.equal(repRes.status, 200);
  assert.equal(audRes.status, 200);
  assert.equal(unsubRes.status, 200);
});

test('5. Full CRUD + Single & Bulk Delete for Leads and Auto-Pilot Schedules', async () => {
  const headers = {
    Authorization: `Bearer ${adminToken}`,
    'Content-Type': 'application/json',
  };

  // Create 2 temporary test leads
  const l1Res = await fetch(`${BASE}/api/leads`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      business_name: '__SmokeTest Lead 1',
      region: 'India',
      city: 'Mumbai',
      phone: '+919999900001',
    }),
  });
  assert.equal(l1Res.status, 201);
  const l1 = await l1Res.json();

  const l2Res = await fetch(`${BASE}/api/leads`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      business_name: '__SmokeTest Lead 2',
      region: 'India',
      city: 'Delhi',
      phone: '+919999900002',
    }),
  });
  assert.equal(l2Res.status, 201);
  const l2 = await l2Res.json();

  // Single Delete Lead 1
  const delSingle = await fetch(`${BASE}/api/leads/${l1.id}`, { method: 'DELETE', headers });
  assert.equal(delSingle.status, 200);

  // Bulk Delete Lead 2
  const delBulk = await fetch(`${BASE}/api/leads/bulk-delete`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ ids: [l2.id] }),
  });
  assert.equal(delBulk.status, 200);
  const delBulkData = await delBulk.json();
  assert.equal(delBulkData.deletedCount, 1);

  // Create & Delete Auto-Pilot Scrape Schedule
  const schedRes = await fetch(`${BASE}/api/scraper/schedules`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      query: '__SmokeTest Clinic',
      location: 'Pune',
      region: 'India',
      cadence: 'weekly',
      auto_launch_campaign: true,
    }),
  });
  assert.equal(schedRes.status, 201);
  const sched = await schedRes.json();
  assert.equal(sched.auto_launch_campaign, true);

  const delSched = await fetch(`${BASE}/api/scraper/schedules/${sched.id}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(delSched.status, 200);
});
