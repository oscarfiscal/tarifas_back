export type ShippingRateAttributes = {
  originCity: string;
  destinationCity: string;
  carrier: string;
  serviceType: string;
  weight: number;
  baseRate: number;
  estimatedDeliveryDays: number;
  fuelSurcharge: number;
  isActive: boolean;
};

export type ShippingRateSnapshot = ShippingRateAttributes & {
  id: number;
  createdAt: string;
  updatedAt: string;
};

export class ShippingRate {
  private constructor(private readonly attributes: ShippingRateAttributes) {}

  static register(attributes: ShippingRateAttributes) {
    ShippingRate.assertValid(attributes);
    return new ShippingRate(ShippingRate.normalize(attributes));
  }

  static reconstitute(snapshot: ShippingRateSnapshot) {
    ShippingRate.assertValid(snapshot);
    return {
      ...new ShippingRate(ShippingRate.normalize(snapshot)).toAttributes(),
      id: snapshot.id,
      createdAt: snapshot.createdAt,
      updatedAt: snapshot.updatedAt
    };
  }

  revise(attributes: ShippingRateAttributes) {
    return ShippingRate.register(attributes);
  }

  retire() {
    return new ShippingRate({
      ...this.attributes,
      isActive: false
    });
  }

  toAttributes() {
    return { ...this.attributes };
  }

  businessKey() {
    return [
      this.attributes.originCity,
      this.attributes.destinationCity,
      this.attributes.carrier,
      this.attributes.serviceType,
      this.attributes.weight.toFixed(2)
    ]
      .map((value) => value.trim().toLowerCase())
      .join('|');
  }

  private static normalize(attributes: ShippingRateAttributes): ShippingRateAttributes {
    return {
      originCity: attributes.originCity.trim(),
      destinationCity: attributes.destinationCity.trim(),
      carrier: attributes.carrier.trim(),
      serviceType: attributes.serviceType.trim(),
      weight: Number(attributes.weight),
      baseRate: Number(attributes.baseRate),
      estimatedDeliveryDays: Number(attributes.estimatedDeliveryDays),
      fuelSurcharge: Number(attributes.fuelSurcharge),
      isActive: Boolean(attributes.isActive)
    };
  }

  private static assertValid(attributes: ShippingRateAttributes) {
    const errors: string[] = [];

    if (!attributes.originCity?.trim()) errors.push('Ciudad origen es obligatorio');
    if (!attributes.destinationCity?.trim()) errors.push('Ciudad destino es obligatorio');
    if (!attributes.carrier?.trim()) errors.push('Transportadora es obligatorio');
    if (!attributes.serviceType?.trim()) errors.push('Tipo de servicio es obligatorio');
    if (!Number.isFinite(Number(attributes.weight)) || Number(attributes.weight) <= 0) {
      errors.push('Peso debe ser mayor a 0');
    }
    if (!Number.isFinite(Number(attributes.baseRate)) || Number(attributes.baseRate) < 0) {
      errors.push('Tarifa base no puede ser negativa');
    }
    if (!Number.isInteger(Number(attributes.estimatedDeliveryDays)) || Number(attributes.estimatedDeliveryDays) < 0) {
      errors.push('Tiempo estimado de entrega debe ser entero y no negativo');
    }
    if (!Number.isFinite(Number(attributes.fuelSurcharge)) || Number(attributes.fuelSurcharge) < 0) {
      errors.push('Recargo de combustible no puede ser negativo');
    }

    if (errors.length > 0) {
      throw new ShippingRateValidationError(errors);
    }
  }
}

export class ShippingRateValidationError extends Error {
  constructor(readonly errors: string[]) {
    super('Datos invalidos');
  }
}
