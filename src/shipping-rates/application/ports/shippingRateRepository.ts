import type { ShippingRate, ShippingRateAttributes, ShippingRateSnapshot } from '../../domain/shippingRate.js';

export type SearchShippingRatesQuery = {
  originCity?: string;
  destinationCity?: string;
  carrier?: string;
  serviceType?: string;
  isActive?: boolean;
  page: number;
  limit: number;
};

export type PagedShippingRates = {
  items: ShippingRateSnapshot[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type ImportInvalidRow = {
  row: number;
  errors: string[];
};

export type ShippingRateImportSummary = {
  inserted: number;
  updated: number;
  skipped: number;
  duplicatesInFile: number;
  invalidRows: ImportInvalidRow[];
};

export type ParsedShippingRates = {
  rates: ShippingRateAttributes[];
  invalidRows: ImportInvalidRow[];
  duplicatesInFile: number;
};

export interface ShippingRateRepository {
  search(query: SearchShippingRatesQuery): Promise<PagedShippingRates>;
  hasSameBusinessKey(rate: ShippingRate, excludedId?: number): Promise<boolean>;
  register(rate: ShippingRate): Promise<ShippingRateSnapshot>;
  revise(id: number, rate: ShippingRate): Promise<ShippingRateSnapshot>;
  retire(id: number): Promise<ShippingRateSnapshot>;
  importBatch(parsed: ParsedShippingRates): Promise<ShippingRateImportSummary>;
}

export interface ShippingRateSheetParser {
  parse(buffer: Buffer): Promise<ParsedShippingRates>;
}
