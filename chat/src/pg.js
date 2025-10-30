import pkg from 'pg';
const { Pool } = pkg;

export function getPgPool() {
  const config = {
    host: process.env.PGHOST || process.env.POSTGRES_HOST || 'postgres',
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || 'appuser',
    password: process.env.PGPASSWORD || 'apppassword',
    database: process.env.PGDATABASE || 'appdb',
    max: Number(process.env.PGPOOL_MAX || 10),
    idleTimeoutMillis: 30000
  };
  return new Pool(config);
}


