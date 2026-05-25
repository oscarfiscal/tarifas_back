import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { shippingRatesModule } from './shipping-rates/shippingRatesModule.js';

export const app = express();

app.use(helmet());
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/rates', shippingRatesModule.rateRouter);
app.use('/api/import', shippingRatesModule.importRouter);

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const maybeError = error as { message?: string; statusCode?: number };
  const statusCode = maybeError.statusCode ?? 500;
  const message = statusCode === 500 ? 'Error interno del servidor' : maybeError.message ?? 'Error';

  if (statusCode === 500) {
    console.error(error);
  }

  res.status(statusCode).json({ message });
});
