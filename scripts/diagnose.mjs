#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

function loadEnvFile() {
  const envPath = path.join(repoRoot, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

const useColor = process.stdout.isTTY !== false && !process.env.NO_COLOR;
const c = {
  reset: useColor ? '\x1b[0m' : '',
  bold: useColor ? '\x1b[1m' : '',
  dim: useColor ? '\x1b[2m' : '',
  green: useColor ? '\x1b[32m' : '',
  yellow: useColor ? '\x1b[33m' : '',
  red: useColor ? '\x1b[31m' : '',
  cyan: useColor ? '\x1b[36m' : '',
};

const badge = {
  ok: `${c.green}[OK]${c.reset}`,
  warn: `${c.yellow}[WARN]${c.reset}`,
  crit: `${c.red}[CRIT]${c.reset}`,
};

function fmtAge(dateVal) {
  if (!dateVal) return 'never';
  const sec = Math.max(0, Math.round((Date.now() - new Date(dateVal).getTime()) / 1000));
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s ago`;
  const hrs = Math.floor(sec / 3600);
  return `${hrs}h ${Math.floor((sec % 3600) / 60)}m ago`;
}

async function checkHttp(url, timeoutMs = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const res = await fetch(url, { signal: controller.signal });
    const ms = Date.now() - started;
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, ms, json };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      ms: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
      json: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const apiUrl = (process.env.API_URL || process.env.RESID_API_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
  const adminUrl = (process.env.ADMIN_ORIGIN || 'http://127.0.0.1:3000').replace(/\/$/, '');
  const dbUrl =
    process.env.DATABASE_URL || 'postgresql://resid:resid_dev_password@127.0.0.1:5433/resid';
  const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

  let hasCritical = false;
  let hasWarn = false;

  console.log(`${c.bold}${c.cyan}=== RESID GATEWAY ONE-SCREEN DIAGNOSE ===${c.reset} ${c.dim}${new Date().toISOString()}${c.reset}`);

  // 1. Core HTTP Services
  const [readyRes, adminRes] = await Promise.all([
    checkHttp(`${apiUrl}/readyz`),
    checkHttp(`${adminUrl}/login`),
  ]);

  if (readyRes.ok && (readyRes.json?.status === 'ready' || readyRes.json?.status === 'ok')) {
    const dbState = readyRes.json?.postgres || readyRes.json?.checks?.db || 'up';
    const redisState = readyRes.json?.redis || readyRes.json?.checks?.redis || 'up';
    console.log(`${badge.ok} API (${apiUrl}/readyz) ${readyRes.ms}ms | db=${dbState} redis=${redisState}`);
  } else {
    hasCritical = true;
    console.log(
      `${badge.crit} API (${apiUrl}/readyz) status=${readyRes.status} err=${readyRes.error || JSON.stringify(readyRes.json)}`,
    );
  }

  if (adminRes.status >= 200 && adminRes.status < 500) {
    console.log(`${badge.ok} Admin UI (${adminUrl}/login) HTTP ${adminRes.status} (${adminRes.ms}ms)`);
  } else {
    hasWarn = true;
    console.log(`${badge.warn} Admin UI (${adminUrl}/login) unreachable (${adminRes.error || adminRes.status})`);
  }

  // 2. Direct Redis + PostgreSQL Diagnostics
  const requireDb = createRequire(path.join(repoRoot, 'packages', 'db', 'package.json'));
  const requireApi = createRequire(path.join(repoRoot, 'apps', 'api', 'package.json'));
  const { Pool } = requireDb('pg');
  const Redis = requireApi('ioredis');

  const redis = new Redis(redisUrl, {
    lazyConnect: true,
    connectTimeout: 2500,
    maxRetriesPerRequest: 1,
    retryStrategy: () => null,
  });
  redis.on('error', () => undefined);
  try {
    await redis.connect();
    const pong = await redis.ping();
    console.log(`${badge.ok} Redis (${redisUrl}) -> ${pong}`);
  } catch (err) {
    hasCritical = true;
    console.log(
      `${badge.crit} Redis (${redisUrl}) failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  } finally {
    await redis.quit().catch(() => redis.disconnect());
  }

  const pool = new Pool({ connectionString: dbUrl, connectionTimeoutMillis: 3000 });
  try {
    const devRows = (
      await pool.query(`
        SELECT d.id, d.label, d.status, d.last_heartbeat_at, d.notif_access,
               d.battery_optimized, d.exact_alarm, d.dev_override, d.battery, d.network,
               c.bank_code, c.card_number_masked
        FROM devices d
        LEFT JOIN cards c ON c.id = d.card_id
        ORDER BY d.created_at DESC
      `)
    ).rows;

    console.log(`\n${c.bold}Devices (${devRows.length}):${c.reset}`);
    if (devRows.length === 0) {
      hasWarn = true;
      console.log(`  ${badge.warn} No devices registered`);
    }
    for (const d of devRows) {
      const hbAgeSec = d.last_heartbeat_at
        ? Math.floor((Date.now() - new Date(d.last_heartbeat_at).getTime()) / 1000)
        : null;
      let devBadge = badge.ok;
      let healthLabel = d.status;
      if (d.status === 'active') {
        if (hbAgeSec === null || hbAgeSec > 300 || !d.notif_access) {
          devBadge = badge.crit;
          hasCritical = true;
          healthLabel = !d.notif_access ? 'notif_off' : 'offline';
        } else if (hbAgeSec > 120 || d.battery_optimized === true || d.exact_alarm === false || d.dev_override) {
          devBadge = badge.warn;
          hasWarn = true;
          healthLabel = hbAgeSec > 120 ? 'stale' : 'degraded';
        } else {
          healthLabel = 'online';
        }
      } else if (d.status === 'pending') {
        devBadge = badge.warn;
        hasWarn = true;
      }

      const flags = [
        `hb=${fmtAge(d.last_heartbeat_at)}`,
        `notif=${d.notif_access ? 'on' : 'OFF'}`,
        d.battery !== null ? `bat=${d.battery}%` : null,
        d.network ? `net=${d.network}` : null,
        d.battery_optimized === true ? 'BAT_OPT!' : null,
        d.exact_alarm === false ? 'NO_EXACT_ALARM!' : null,
        d.dev_override ? 'DEV_OVERRIDE(HTTP)!' : null,
      ]
        .filter(Boolean)
        .join(' ');

      console.log(
        `  ${devBadge} ${d.label} (${d.bank_code || '-'} ${d.card_number_masked || ''}) [${healthLabel}] | ${flags}`,
      );
    }

    const inboundStats = (
      await pool.query(`
        SELECT match_status, COUNT(*)::int AS cnt
        FROM inbound_messages
        WHERE received_at >= now() - interval '24 hours'
        GROUP BY match_status
      `)
    ).rows;
    const statMap = { matched: 0, unmatched: 0, ignored: 0, invalid: 0, new: 0 };
    for (const row of inboundStats) {
      statMap[row.match_status] = row.cnt;
    }

    const waitingUnmatched = (
      await pool.query(`
        SELECT COUNT(*)::int AS cnt
        FROM inbound_messages
        WHERE match_status = 'unmatched'
      `)
    ).rows[0]?.cnt ?? 0;

    const webhookStats = (
      await pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_total,
          COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_total
        FROM webhook_deliveries
      `)
    ).rows[0];

    const alerts = (
      await pool.query(`
        SELECT severity, rule, title, created_at
        FROM alerts
        WHERE read_at IS NULL
        ORDER BY created_at DESC
        LIMIT 5
      `)
    ).rows;

    console.log(`\n${c.bold}Pipeline (24h):${c.reset}`);
    console.log(
      `  Inbound 24h : matched=${statMap.matched} | unmatched=${statMap.unmatched} | ignored=${statMap.ignored} | invalid=${statMap.invalid}`,
    );

    const unmatchedBadge = waitingUnmatched > 0 ? badge.warn : badge.ok;
    if (waitingUnmatched > 0) hasWarn = true;
    console.log(`  ${unmatchedBadge} Unmatched awaiting review: ${waitingUnmatched}`);

    const whFailed = webhookStats?.failed_total ?? 0;
    const whPending = webhookStats?.pending_total ?? 0;
    const whBadge = whFailed > 0 ? badge.warn : badge.ok;
    if (whFailed > 0) hasWarn = true;
    console.log(`  ${whBadge} Webhooks: failed=${whFailed}, pending=${whPending}`);

    console.log(`\n${c.bold}Unread Alerts (${alerts.length}):${c.reset}`);
    if (alerts.length === 0) {
      console.log(`  ${badge.ok} None`);
    } else {
      for (const a of alerts) {
        const ab = a.severity === 'critical' ? badge.crit : badge.warn;
        if (a.severity === 'critical') hasCritical = true;
        else hasWarn = true;
        console.log(`  ${ab} [${a.rule}] ${a.title} (${fmtAge(a.created_at)})`);
      }
    }
  } catch (err) {
    hasCritical = true;
    console.log(
      `${badge.crit} PostgreSQL check failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  } finally {
    await pool.end().catch(() => undefined);
  }

  console.log('');
  if (hasCritical) {
    console.log(`${c.red}${c.bold}SUMMARY: CRITICAL issues detected (exit 1)${c.reset}`);
    process.exit(1);
  } else if (hasWarn) {
    console.log(`${c.yellow}${c.bold}SUMMARY: Healthy with warnings (exit 0)${c.reset}`);
    process.exit(0);
  } else {
    console.log(`${c.green}${c.bold}SUMMARY: ALL SYSTEMS HEALTHY (exit 0)${c.reset}`);
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal diagnose error:', err);
  process.exit(1);
});
