import ExcelJS from 'exceljs';
import { ShippingRate, ShippingRateValidationError, type ShippingRateAttributes } from '../domain/shippingRate.js';
import type {
  ImportInvalidRow,
  ParsedShippingRates,
  ShippingRateSheetParser
} from '../application/ports/shippingRateRepository.js';

const headerAliases: Record<keyof ShippingRateAttributes, string[]> = {
  originCity: ['ciudad origen', 'origen', 'origin', 'origin city', 'origin_city'],
  destinationCity: ['ciudad destino', 'destino', 'destination', 'destination city', 'destination_city'],
  carrier: ['transportadora', 'carrier', 'courier'],
  serviceType: ['tipo de servicio', 'servicio', 'service', 'service type', 'service_type'],
  weight: ['peso', 'weight', 'weight kg', 'weight_kg'],
  baseRate: ['tarifa base', 'tarifa', 'rate', 'base rate', 'base_rate', 'base rate usd', 'base_rate_usd'],
  estimatedDeliveryDays: [
    'tiempo estimado de entrega',
    'dias',
    'dias de entrega',
    'days',
    'delivery days',
    'delivery_days'
  ],
  fuelSurcharge: [
    'recargo de combustible',
    'fuel surcharge',
    'fuel_surcharge',
    'fuel surcharge percent',
    'fuel_surcharge_percent'
  ],
  isActive: ['estado activo/inactivo', 'estado', 'activo', 'active', 'is active', 'is_active']
};

const requiredFields = Object.keys(headerAliases) as Array<keyof ShippingRateAttributes>;

export class ExcelShippingRateSheetParser implements ShippingRateSheetParser {
  async parse(buffer: Buffer): Promise<ParsedShippingRates> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];

    if (!sheet || sheet.rowCount === 0) {
      return emptyParseResult(1, 'El archivo no contiene registros');
    }

    const headers = readHeaders(sheet.getRow(1));
    if (headers.every((header) => !header)) {
      return emptyParseResult(1, 'El archivo no tiene encabezados');
    }

    const headerMap = buildHeaderMap(headers);
    const missing = requiredFields.filter((field) => !headerMap.has(field));
    if (missing.length > 0) {
      return emptyParseResult(1, `Faltan columnas requeridas: ${missing.join(', ')}`);
    }

    return readShippingRates(sheet, headers, headerMap);
  }
}

function readShippingRates(
  sheet: ExcelJS.Worksheet,
  headers: string[],
  headerMap: Map<keyof ShippingRateAttributes, string>
): ParsedShippingRates {
  const rates: ShippingRateAttributes[] = [];
  const invalidRows: ImportInvalidRow[] = [];
  const seen = new Set<string>();
  let duplicatesInFile = 0;

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;

    const record = readRow(row, headers);
    if (Object.values(record).every((value) => String(value).trim() === '')) return;

    const parsed = parseRow(record, headerMap);
    if ('errors' in parsed) {
      invalidRows.push({ row: rowNumber, errors: parsed.errors });
      return;
    }

    const rate = ShippingRate.register(parsed);
    if (seen.has(rate.businessKey())) {
      duplicatesInFile += 1;
      invalidRows.push({ row: rowNumber, errors: ['Registro duplicado dentro del archivo'] });
      return;
    }

    seen.add(rate.businessKey());
    rates.push(rate.toAttributes());
  });

  if (rates.length === 0 && invalidRows.length === 0) {
    invalidRows.push({ row: 2, errors: ['El archivo no contiene registros'] });
  }

  return { rates, invalidRows, duplicatesInFile };
}

function parseRow(record: Record<string, unknown>, headerMap: Map<keyof ShippingRateAttributes, string>) {
  try {
    return ShippingRate.register({
      originCity: stringValue(record[headerMap.get('originCity')!]),
      destinationCity: stringValue(record[headerMap.get('destinationCity')!]),
      carrier: stringValue(record[headerMap.get('carrier')!]),
      serviceType: stringValue(record[headerMap.get('serviceType')!]),
      weight: numberValue(record[headerMap.get('weight')!]),
      baseRate: numberValue(record[headerMap.get('baseRate')!]),
      estimatedDeliveryDays: numberValue(record[headerMap.get('estimatedDeliveryDays')!]),
      fuelSurcharge: numberValue(record[headerMap.get('fuelSurcharge')!]),
      isActive: booleanValue(record[headerMap.get('isActive')!])
    }).toAttributes();
  } catch (error) {
    if (error instanceof ShippingRateValidationError) return { errors: error.errors };
    if (error instanceof Error) return { errors: [error.message] };
    return { errors: ['Registro invalido'] };
  }
}

function readHeaders(row: ExcelJS.Row) {
  const headers: string[] = [];
  for (let column = 1; column <= row.cellCount; column += 1) {
    headers.push(String(cellValue(row.getCell(column).value)).trim());
  }
  return headers;
}

function readRow(row: ExcelJS.Row, headers: string[]) {
  const record: Record<string, unknown> = {};
  headers.forEach((header, index) => {
    record[header] = cellValue(row.getCell(index + 1).value);
  });
  return record;
}

function buildHeaderMap(headers: string[]) {
  const normalizedHeaders = headers.map(normalizeHeader);
  const map = new Map<keyof ShippingRateAttributes, string>();

  for (const field of requiredFields) {
    const accepted = headerAliases[field].map(normalizeHeader);
    const index = normalizedHeaders.findIndex((header) => accepted.includes(header));
    if (index >= 0) map.set(field, headers[index]);
  }

  return map;
}

function cellValue(value: ExcelJS.CellValue) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object') return value;
  if ('text' in value) return value.text;
  if ('result' in value) return value.result ?? '';
  if ('richText' in value) return value.richText.map((part) => part.text).join('');
  return '';
}

function normalizeHeader(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function stringValue(value: unknown) {
  return value === null || value === undefined ? '' : String(value).trim();
}

function numberValue(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error('Valor numerico invalido');
  return number;
}

function booleanValue(value: unknown) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  if (typeof value !== 'string') throw new Error('Estado activo/inactivo debe ser booleano');

  const normalized = normalizeHeader(value);
  if (['true', 'yes', 'si', 'activo', 'active', '1'].includes(normalized)) return true;
  if (['false', 'no', 'inactivo', 'inactive', '0'].includes(normalized)) return false;
  throw new Error('Estado activo/inactivo debe ser booleano');
}

function emptyParseResult(row: number, message: string): ParsedShippingRates {
  return {
    rates: [],
    invalidRows: [{ row, errors: [message] }],
    duplicatesInFile: 0
  };
}
