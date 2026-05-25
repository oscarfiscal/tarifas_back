import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://pronto:pronto123@localhost:5432/shipping_rates_db',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173'
};
