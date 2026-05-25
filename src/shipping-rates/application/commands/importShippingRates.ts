import type { ShippingRateRepository, ShippingRateSheetParser } from '../ports/shippingRateRepository.js';

export function importShippingRates(parser: ShippingRateSheetParser, repository: ShippingRateRepository) {
  return async (buffer: Buffer) => {
    const parsed = await parser.parse(buffer);
    return repository.importBatch(parsed);
  };
}
