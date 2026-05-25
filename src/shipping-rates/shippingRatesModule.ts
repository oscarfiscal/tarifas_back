import { pool } from '../db.js';
import { ExcelShippingRateSheetParser } from './infrastructure/excelShippingRateSheetParser.js';
import { PostgresShippingRateRepository } from './infrastructure/postgresShippingRateRepository.js';
import { createImportShippingRatesRouter } from './http/importShippingRatesRoute.js';
import { createShippingRateRouter } from './http/shippingRateRoutes.js';

const repository = new PostgresShippingRateRepository(pool);
const sheetParser = new ExcelShippingRateSheetParser();

export const shippingRatesModule = {
  rateRouter: createShippingRateRouter(repository),
  importRouter: createImportShippingRatesRouter(sheetParser, repository)
};
