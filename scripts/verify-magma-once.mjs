import fs from 'node:fs';
import path from 'node:path';

function loadRootEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadRootEnv();

const baseUrl = process.env.MAGMA_BASE_URL || 'https://vsi.esdm.go.id/data';
const appId = process.env.MAGMA_APP_ID || '';
const secretKey = process.env.MAGMA_SECRET_KEY || '';

if (!appId || !secretKey) {
  console.error('Missing MAGMA_APP_ID or MAGMA_SECRET_KEY in .env');
  process.exit(1);
}

// Strictly max 2 HTTP calls: 1 login + 1 volcano/list
const loginUrl = `${baseUrl}/api/login/stakeholder?app_id=${encodeURIComponent(appId)}&secret_key=${encodeURIComponent(secretKey)}`;
const loginRes = await fetch(loginUrl, { method: 'POST' });
console.log('1) Stakeholder Login HTTP:', loginRes.status);
if (!loginRes.ok) {
  console.error('Login body:', await loginRes.text());
  process.exit(1);
}
const loginJson = await loginRes.json();
console.log('   Token issued, expires:', loginJson.expired_at ?? 'unknown', 'days_remaining:', loginJson.days_remaining ?? 'unknown');

const listRes = await fetch(`${baseUrl}/api/v2/volcano/list`, {
  headers: { Authorization: `Bearer ${loginJson.token}`, Accept: 'application/json' },
});
console.log('2) Volcano List HTTP:', listRes.status);
if (!listRes.ok) {
  console.error('Volcano list body:', await listRes.text());
  process.exit(1);
}
const volcanoes = await listRes.json();
const alertPlus = Array.isArray(volcanoes) ? volcanoes.filter((v) => Number(v.ga_status) >= 2) : [];
console.log(`   Total volcanoes: ${Array.isArray(volcanoes) ? volcanoes.length : 0}, Level >= II (Waspada+): ${alertPlus.length}`);
