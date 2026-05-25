import type { ShippingRateRepository } from '../ports/shippingRateRepository.js';

export function retireShippingRate(repository: ShippingRateRepository) {
  return async (id: number) => repository.retire(id);
}
