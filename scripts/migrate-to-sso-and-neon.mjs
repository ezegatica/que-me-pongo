#!/usr/bin/env node
/**
 * Idempotent migration script: QMP (Supabase) -> Gati SSO (D1 user-sso) + Neon Postgres.
 *
 * Zero PII is stored in this file or committed to git. All user data is read live from
 * SOURCE_DATABASE_URL, matched/inserted into D1 (via temporary SQL file deleted immediately),
 * and written into TARGET_DATABASE_URL using SSO UUIDs.
 *
 * Prerequisites:
 *   1. Target Neon database must already have the Prisma schema migrated:
 *      DATABASE_URL="<TARGET_DATABASE_URL>" DIRECT_URL="<TARGET_DATABASE_URL>" npx prisma migrate deploy
 *   2. Wrangler must be authenticated for D1 (`user-sso`) in AUTH2_DIR.
 *
 * Usage:
 *   SOURCE_DATABASE_URL="postgresql://..." TARGET_DATABASE_URL="postgresql://..." node scripts/migrate-to-sso-and-neon.mjs --dry-run
 *   SOURCE_DATABASE_URL="postgresql://..." TARGET_DATABASE_URL="postgresql://..." node scripts/migrate-to-sso-and-neon.mjs --apply
 *
 * Optional env vars:
 *   AUTH2_DIR   Path to cloudflare-workers/auth-2 (default: ../cloudflare-workers/auth-2)
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const args = new Set(process.argv.slice(2));
const apply = args.has('--apply');
const dryRun = !apply;

const sourceUrl = process.env.SOURCE_DATABASE_URL;
const targetUrl = process.env.TARGET_DATABASE_URL;
const auth2Dir = path.resolve(
  process.cwd(),
  process.env.AUTH2_DIR || '../cloudflare-workers/auth-2'
);

if (!sourceUrl || !targetUrl) {
  console.error(
    'Missing required env vars: SOURCE_DATABASE_URL and TARGET_DATABASE_URL'
  );
  process.exit(1);
}

if (!fs.existsSync(path.join(auth2Dir, 'wrangler.toml'))) {
  console.error(`AUTH2_DIR does not contain wrangler.toml: ${auth2Dir}`);
  process.exit(1);
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function runWranglerD1(extraArgs) {
  const isWin = process.platform === 'win32';
  const cmd = isWin ? 'cmd.exe' : 'npx';
  const cmdArgs = isWin
    ? ['/c', 'npx', 'wrangler', 'd1', 'execute', 'user-sso', '--remote', ...extraArgs]
    : ['wrangler', 'd1', 'execute', 'user-sso', '--remote', ...extraArgs];

  return execFileSync(cmd, cmdArgs, {
    cwd: auth2Dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

async function main() {
  console.log(`Mode: ${dryRun ? 'DRY-RUN (no writes)' : 'APPLY (writing to D1 + Neon)'}`);

  const sourcePrisma = new PrismaClient({
    datasources: { db: { url: sourceUrl } }
  });
  const targetPrisma = new PrismaClient({
    datasources: { db: { url: targetUrl } }
  });

  try {
    // 1. Read source users + Google accounts, RawReports, and Reports
    const sourceUsers = await sourcePrisma.$queryRawUnsafe(`
      SELECT
        u.id,
        lower(u.email) AS email,
        u.name,
        u.image,
        u."cityLat",
        u."cityLon",
        u."cityName",
        u."cityCountry",
        u.onboarded,
        a."providerAccountId" AS google_id
      FROM public."User" u
      LEFT JOIN public."Account" a
        ON a."userId" = u.id AND a.provider = 'google'
      ORDER BY u.id ASC
    `);

    const sourceRawReports = await sourcePrisma.$queryRawUnsafe(`
      SELECT id, temp, temp_min, temp_max, pressure, humidity, wind_speed, wind_deg,
             city_id, city, country, lon, lat, weather_code, weather_icon
      FROM public."RawReport"
      ORDER BY id ASC
    `);

    const sourceReports = await sourcePrisma.$queryRawUnsafe(`
      SELECT id, day, upper, lower, temp, "userId", date, "rawReportId", "dateTz"
      FROM public."Report"
      ORDER BY id ASC
    `);

    // 2. Read existing SSO users from D1
    const d1Raw = runWranglerD1([
      '--json',
      '--command',
      'SELECT id, lower(email) AS email, google_id, google_picture FROM users;'
    ]);
    const d1Parsed = JSON.parse(d1Raw);
    const ssoUsers = d1Parsed?.[0]?.results ?? [];

    const ssoByEmail = new Map();
    const ssoByGoogleId = new Map();
    for (const row of ssoUsers) {
      if (row.email) ssoByEmail.set(String(row.email).toLowerCase(), row);
      if (row.google_id) ssoByGoogleId.set(String(row.google_id), row);
    }

    // 3. Plan SSO D1 inserts/updates and oldId -> ssoUuid mapping
    const idMap = new Map();
    const d1Statements = [];
    let matchedCount = 0;
    let updatedGoogleCount = 0;
    let createdCount = 0;
    const nowSec = Math.floor(Date.now() / 1000);

    for (const u of sourceUsers) {
      const email = u.email ? String(u.email).toLowerCase() : null;
      const googleId = u.google_id ? String(u.google_id) : null;
      const existing =
        (googleId && ssoByGoogleId.get(googleId)) ||
        (email && ssoByEmail.get(email)) ||
        null;

      if (existing) {
        matchedCount += 1;
        idMap.set(u.id, existing.id);

        if (googleId && !existing.google_id) {
          updatedGoogleCount += 1;
          d1Statements.push(
            `UPDATE users SET google_id = ${sqlLiteral(googleId)}, google_picture = COALESCE(google_picture, ${sqlLiteral(u.image || null)}) WHERE id = ${sqlLiteral(existing.id)};`
          );
        }
      } else {
        if (!email) {
          throw new Error(`Source user ${u.id} has no email and cannot be created in SSO.`);
        }
        createdCount += 1;
        const newUuid = crypto.randomUUID();
        idMap.set(u.id, newUuid);
        const avatarType = u.image ? 'google' : 'gravatar';

        d1Statements.push(
          `INSERT INTO users (id, email, password, google_id, google_picture, role, email_verified, email_verified_at, display_name, avatar_type, avatar_value, is_disabled, created_at) VALUES (${sqlLiteral(newUuid)}, ${sqlLiteral(email)}, NULL, ${sqlLiteral(googleId)}, ${sqlLiteral(u.image || null)}, 'user', 1, ${nowSec}, ${sqlLiteral(u.name || null)}, ${sqlLiteral(avatarType)}, NULL, 0, ${nowSec}) ON CONFLICT(email) DO NOTHING;`
        );
      }
    }

    console.log('\n--- Migration Summary ---');
    console.log(`Source users:       ${sourceUsers.length}`);
    console.log(`  Matched in SSO:   ${matchedCount} (google_id backfill: ${updatedGoogleCount})`);
    console.log(`  New in SSO:       ${createdCount}`);
    console.log(`Source RawReports:  ${sourceRawReports.length}`);
    console.log(`Source Reports:     ${sourceReports.length}`);

    if (dryRun) {
      console.log('\nDry-run complete. Re-run with --apply to execute.');
      return;
    }

    // 4. Apply D1 changes via temporary file (deleted immediately after)
    if (d1Statements.length > 0) {
      const tmpFile = path.join(os.tmpdir(), `qmp-sso-mig-${Date.now()}.sql`);
      try {
        fs.writeFileSync(tmpFile, d1Statements.join('\n'), 'utf8');
        runWranglerD1(['--file', tmpFile]);
        console.log(`Applied ${d1Statements.length} statement(s) to D1 user-sso.`);
      } finally {
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    } else {
      console.log('No D1 user-sso changes needed.');
    }

    // 5. Apply target Neon data in a single atomic transaction
    await targetPrisma.$transaction(async (tx) => {
      for (const u of sourceUsers) {
        const ssoId = idMap.get(u.id);
        await tx.$executeRawUnsafe(
          `INSERT INTO "User" (id, email, "cityLat", "cityLon", "cityName", "cityCountry", onboarded)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO UPDATE SET
             email = COALESCE("User".email, EXCLUDED.email),
             "cityLat" = EXCLUDED."cityLat",
             "cityLon" = EXCLUDED."cityLon",
             "cityName" = EXCLUDED."cityName",
             "cityCountry" = EXCLUDED."cityCountry",
             onboarded = EXCLUDED.onboarded`,
          ssoId,
          u.email || null,
          Number(u.cityLat),
          Number(u.cityLon),
          u.cityName,
          u.cityCountry,
          Boolean(u.onboarded)
        );
      }

      for (const rr of sourceRawReports) {
        await tx.$executeRawUnsafe(
          `INSERT INTO "RawReport" (id, temp, temp_min, temp_max, pressure, humidity, wind_speed, wind_deg, city_id, city, country, lon, lat, weather_code, weather_icon)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
           ON CONFLICT (id) DO NOTHING`,
          Number(rr.id),
          Number(rr.temp),
          Number(rr.temp_min),
          Number(rr.temp_max),
          Number(rr.pressure),
          Number(rr.humidity),
          Number(rr.wind_speed),
          Number(rr.wind_deg),
          Number(rr.city_id),
          rr.city,
          rr.country,
          Number(rr.lon),
          Number(rr.lat),
          Number(rr.weather_code),
          rr.weather_icon
        );
      }

      for (const r of sourceReports) {
        const targetUserId = idMap.get(r.userId);
        if (!targetUserId) {
          throw new Error(`Missing mapped UUID for report ${r.id} (old userId: ${r.userId})`);
        }
        await tx.$executeRawUnsafe(
          `INSERT INTO "Report" (id, day, upper, lower, temp, "userId", date, "rawReportId", "dateTz")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT (id) DO NOTHING`,
          Number(r.id),
          Number(r.day),
          r.upper,
          r.lower,
          Number(r.temp),
          targetUserId,
          r.date,
          Number(r.rawReportId),
          Number(r.dateTz)
        );
      }

      // Sync serial sequences
      await tx.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('"RawReport"', 'id'), COALESCE((SELECT MAX(id) FROM "RawReport"), 1), true)`
      );
      await tx.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('"Report"', 'id'), COALESCE((SELECT MAX(id) FROM "Report"), 1), true)`
      );

      // Verify counts inside transaction
      const [{ count: targetUsersCount }] = await tx.$queryRawUnsafe(
        `SELECT COUNT(*)::int AS count FROM "User"`
      );
      const [{ count: targetReportsCount }] = await tx.$queryRawUnsafe(
        `SELECT COUNT(*)::int AS count FROM "Report"`
      );
      const [{ count: orphanReportsCount }] = await tx.$queryRawUnsafe(
        `SELECT COUNT(*)::int AS count FROM "Report" r LEFT JOIN "User" u ON u.id = r."userId" WHERE u.id IS NULL`
      );

      if (
        targetUsersCount < sourceUsers.length ||
        targetReportsCount < sourceReports.length ||
        orphanReportsCount > 0
      ) {
        throw new Error(
          `Integrity check failed: targetUsers=${targetUsersCount}, targetReports=${targetReportsCount}, orphans=${orphanReportsCount}`
        );
      }

      console.log(
        `Neon target verified: users=${targetUsersCount}, reports=${targetReportsCount}, orphans=${orphanReportsCount}`
      );
    }, { maxWait: 15000, timeout: 60000 });

    console.log('\nMigration applied successfully!');
  } finally {
    await sourcePrisma.$disconnect();
    await targetPrisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});

