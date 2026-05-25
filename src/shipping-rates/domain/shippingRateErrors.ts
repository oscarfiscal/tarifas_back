export class DuplicateShippingRateError extends Error {
  readonly statusCode = 409;

  constructor() {
    super('Ya existe una tarifa para la misma ruta, carrier, servicio y peso');
  }
}

export class ShippingRateNotFoundError extends Error {
  readonly statusCode = 404;

  constructor() {
    super('Tarifa no encontrada');
  }
}
