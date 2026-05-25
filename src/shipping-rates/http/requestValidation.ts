import { z } from 'zod';
import type { ShippingRateAttributes } from '../domain/shippingRate.js';

const textField = (label: string) =>
  z
    .string({ required_error: `${label} es obligatorio` })
    .trim()
    .min(1, `${label} es obligatorio`);

const numericField = (label: string) =>
  z.coerce.number({ invalid_type_error: `${label} debe ser numerico` });

const booleanField = z.preprocess((value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  if (typeof value !== 'string') return value;

  const normalized = value.trim().toLowerCase();
  if (['true', 'yes', 'si', 'sí', 'activo', 'active', '1'].includes(normalized)) return true;
  if (['false', 'no', 'inactivo', 'inactive', '0'].includes(normalized)) return false;
  return value;
}, z.boolean({ invalid_type_error: 'Estado activo/inactivo debe ser booleano' }));

export const shippingRatePayloadSchema = z.object({
  originCity: textField('Ciudad origen'),
  destinationCity: textField('Ciudad destino'),
  carrier: textField('Transportadora'),
  serviceType: textField('Tipo de servicio'),
  weight: numericField('Peso').positive('Peso debe ser mayor a 0'),
  baseRate: numericField('Tarifa base').nonnegative('Tarifa base no puede ser negativa'),
  estimatedDeliveryDays: z.coerce
    .number({ invalid_type_error: 'Tiempo estimado de entrega debe ser numerico' })
    .int('Tiempo estimado de entrega debe ser entero')
    .nonnegative('Tiempo estimado de entrega no puede ser negativo'),
  fuelSurcharge: numericField('Recargo de combustible').nonnegative('Recargo de combustible no puede ser negativo'),
  isActive: booleanField.default(true)
});

export const searchShippingRatesSchema = z.object({
  originCity: z.string().optional(),
  destinationCity: z.string().optional(),
  carrier: z.string().optional(),
  serviceType: z.string().optional(),
  isActive: z
    .string()
    .optional()
    .transform((value) => {
      if (value === undefined || value === '') return undefined;
      return ['true', '1', 'yes', 'si', 'activo'].includes(value.toLowerCase());
    }),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10)
});

export const idSchema = z.coerce.number().int().positive();

export function parseShippingRatePayload(payload: unknown): ShippingRateAttributes {
  return shippingRatePayloadSchema.parse(payload);
}

export function formatZodErrors(error: z.ZodError) {
  return error.issues.map((issue) => issue.message);
}
