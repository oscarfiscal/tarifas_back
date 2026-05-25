import { DuplicateShippingRateError } from '../../domain/shippingRateErrors.js';
import { ShippingRate, type ShippingRateAttributes } from '../../domain/shippingRate.js';
import type { ShippingRateRepository } from '../ports/shippingRateRepository.js';

export function reviseShippingRate(repository: ShippingRateRepository) {
  return async (id: number, attributes: ShippingRateAttributes) => {
    const rate = ShippingRate.register(attributes).revise(attributes);
    if (await repository.hasSameBusinessKey(rate, id)) {
      throw new DuplicateShippingRateError();
    }

    return repository.revise(id, rate);
  };
}
