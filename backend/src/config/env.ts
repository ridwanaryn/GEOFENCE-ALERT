import 'dotenv/config';

export interface AppEnv {
  PORT: number;
  NODE_ENV: string;
  DATABASE_URL: string;
  USE_MEMORY_DB: boolean;
  JWT_SECRET: string;
  MAGMA_BASE_URL: string;
  MAGMA_APP_ID: string;
  MAGMA_SECRET_KEY: string;
  MAGMA_MAX_CALLS_PER_HOUR: number;
  BMKG_BASE_URL: string;
  DEMO_MODE: boolean;
  FIREBASE_SERVICE_ACCOUNT_PATH: string;
}

export const env: AppEnv = {
  PORT: Number(process.env.PORT ?? 4000),
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  DATABASE_URL:
    process.env.DATABASE_URL ??
    'postgresql://geofence:geofence_dev_pass@localhost:5432/geofence_alert',
  USE_MEMORY_DB: (process.env.USE_MEMORY_DB ?? 'false').toLowerCase() === 'true',
  JWT_SECRET: process.env.JWT_SECRET ?? 'change_me_to_a_long_random_secret_for_dev',
  MAGMA_BASE_URL: process.env.MAGMA_BASE_URL ?? 'https://vsi.esdm.go.id/data',
  MAGMA_APP_ID: process.env.MAGMA_APP_ID ?? '',
  MAGMA_SECRET_KEY: process.env.MAGMA_SECRET_KEY ?? '',
  MAGMA_MAX_CALLS_PER_HOUR: Number(process.env.MAGMA_MAX_CALLS_PER_HOUR ?? 30),
  BMKG_BASE_URL: process.env.BMKG_BASE_URL ?? 'https://data.bmkg.go.id/DataMKG/TEWS',
  DEMO_MODE: (process.env.DEMO_MODE ?? 'true').toLowerCase() === 'true',
  FIREBASE_SERVICE_ACCOUNT_PATH: process.env.FIREBASE_SERVICE_ACCOUNT_PATH ?? '',
};
