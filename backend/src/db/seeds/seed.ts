import pg from 'pg';
import { env } from '../../config/env.js';
import { buildSeedGuidelines, buildSeedHazardZones, buildSeedUsers } from './seedData.js';

export async function runPostgresSeed(): Promise<void> {
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    for (const user of buildSeedUsers()) {
      await client.query(
        `INSERT INTO users (id, email, password_hash, full_name, role, agency_name)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (email) DO UPDATE SET
           full_name = EXCLUDED.full_name,
           role = EXCLUDED.role,
           agency_name = EXCLUDED.agency_name`,
        [user.id, user.email, user.passwordHash, user.fullName, user.role, user.agencyName],
      );
    }

    for (const g of buildSeedGuidelines()) {
      await client.query(
        `INSERT INTO safety_guidelines (id, hazard_type, title_id, title_en, dos_id, donts_id, dos_en, donts_en, source_label)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9)
         ON CONFLICT (id) DO UPDATE SET
           title_id = EXCLUDED.title_id,
           title_en = EXCLUDED.title_en,
           dos_id = EXCLUDED.dos_id,
           donts_id = EXCLUDED.donts_id,
           dos_en = EXCLUDED.dos_en,
           donts_en = EXCLUDED.donts_en`,
        [
          g.id,
          g.hazardType,
          g.titleId,
          g.titleEn,
          JSON.stringify(g.dosId),
          JSON.stringify(g.dontsId),
          JSON.stringify(g.dosEn),
          JSON.stringify(g.dontsEn),
          g.sourceLabel,
        ],
      );
    }

    for (const z of buildSeedHazardZones()) {
      await client.query(
        `INSERT INTO hazard_zones (
           id, source, hazard_type, name, alert_level, alert_tier,
           center_point, default_radius_m, override_radius_m,
           official_summary, rekomendasi_id, rekomendasi_en, is_active, event_occurred_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           ST_SetSRID(ST_MakePoint($7, $8), 4326)::geography,
           $9, $10, $11, $12, $13, $14, $15
         )
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           alert_level = EXCLUDED.alert_level,
           alert_tier = EXCLUDED.alert_tier,
           default_radius_m = EXCLUDED.default_radius_m,
           official_summary = EXCLUDED.official_summary,
           rekomendasi_id = EXCLUDED.rekomendasi_id,
           rekomendasi_en = EXCLUDED.rekomendasi_en,
           updated_at = NOW()`,
        [
          z.id,
          z.source,
          z.hazardType,
          z.name,
          z.alertLevel,
          z.alertTier,
          z.lng,
          z.lat,
          z.defaultRadiusM,
          z.overrideRadiusM,
          z.officialSummary,
          z.rekomendasiId,
          z.rekomendasiEn,
          z.isActive,
          z.eventOccurredAt,
        ],
      );
    }

    await client.query('COMMIT');
    console.log('Seed completed successfully (users, safety_guidelines, hazard_zones).');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPostgresSeed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}
