import type { SearchShippingRatesQuery, ShippingRateRepository } from '../ports/shippingRateRepository.js';

export function searchShippingRates(repository: ShippingRateRepository) {
  return async (query: SearchShippingRatesQuery) => repository.search(query);
}
