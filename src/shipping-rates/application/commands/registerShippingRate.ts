import { DuplicateShippingRateError } from '../../domain/shippingRateErrors.js';
import { ShippingRate, type ShippingRateAttributes } from '../../domain/shippingRate.js';
import type { ShippingRateRepository } from '../ports/shippingRateRepository.js';

export function registerShippingRate(repository: ShippingRateRepository) {
  return async (attributes: ShippingRateAttributes) => {
    const rate = ShippingRate.register(attributes);
    if (await repository.hasSameBusinessKey(rate)) {
      throw new DuplicateShippingRateError();
    }

    return repository.register(rate);
  };
}
