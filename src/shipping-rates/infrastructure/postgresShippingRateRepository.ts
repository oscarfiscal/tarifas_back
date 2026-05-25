import type { Pool, PoolClient } from 'pg';
import { ShippingRateNotFoundError } from '../domain/shippingRateErrors.js';
import type { ShippingRate, ShippingRateAttributes, ShippingRateSnapshot } from '../domain/shippingRate.js';
import type {
  ParsedShippingRates,
  SearchShippingRatesQuery,
  ShippingRateRepository
} from '../application/ports/shippingRateRepository.js';

type ShippingRateRow = {
  id: number;
  origin_city: string;
  destination_city: string;
  carrier: string;
  service_type: string;
  weight: string | number;
  base_rate: string | number;
  estimated_delivery_days: number;
  fuel_surcharge: string | number;
  is_active: boolean;
  created_at: Date | string;
  updated_at: Date | string;
};

export class PostgresShippingRateRepository implements ShippingRateRepository {
  constructor(private readonly pool: Pool) {}

  async search(query: SearchShippingRatesQuery) {
    const filter = buildSearchFilter(query);
    const offset = (query.page - 1) * query.limit;
    const countResult = await this.pool.query(
      `SELECT COUNT(*)::int AS total FROM shipping_rates ${filter.sql}`,
      filter.values
    );
    const total = Number(countResult.rows[0].total);
    const dataResult = await this.pool.query<ShippingRateRow>(
      `
        SELECT * FROM shipping_rates
        ${filter.sql}
        ORDER BY created_at DESC, id DESC
        LIMIT $${filter.values.length + 1}
        OFFSET $${filter.values.length + 2}
      `,
      [...filter.values, query.limit, offset]
    );

    return {
      items: dataResult.rows.map(toSnapshot),
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit)
    };
  }

  async hasSameBusinessKey(rate: ShippingRate, excludedId?: number) {
    const values = businessKeyValues(rate.toAttributes());
    let sql = `
      SELECT id FROM shipping_rates
      WHERE lower(origin_city) = lower($1)
        AND lower(destination_city) = lower($2)
        AND lower(carrier) = lower($3)
        AND lower(service_type) = lower($4)
        AND weight = $5
    `;

    if (excludedId) {
      values.push(excludedId);
      sql += ' AND id <> $6';
    }

    const result = await this.pool.query(sql, values);
    return (result.rowCount ?? 0) > 0;
  }

  async register(rate: ShippingRate) {
    const result = await this.pool.query<ShippingRateRow>(
      `
        INSERT INTO shipping_rates (
          origin_city, destination_city, carrier, service_type, weight,
          base_rate, estimated_delivery_days, fuel_surcharge, is_active
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        RETURNING *
      `,
      persistenceValues(rate.toAttributes())
    );

    return toSnapshot(result.rows[0]);
  }

  async revise(id: number, rate: ShippingRate) {
    const result = await this.pool.query<ShippingRateRow>(
      `
        UPDATE shipping_rates SET
          origin_city = $1,
          destination_city = $2,
          carrier = $3,
          service_type = $4,
          weight = $5,
          base_rate = $6,
          estimated_delivery_days = $7,
          fuel_surcharge = $8,
          is_active = $9
        WHERE id = $10
        RETURNING *
      `,
      [...persistenceValues(rate.toAttributes()), id]
    );

    if (result.rowCount === 0) throw new ShippingRateNotFoundError();
    return toSnapshot(result.rows[0]);
  }

  async retire(id: number) {
    const result = await this.pool.query<ShippingRateRow>(
      'UPDATE shipping_rates SET is_active = false WHERE id = $1 RETURNING *',
      [id]
    );

    if (result.rowCount === 0) throw new ShippingRateNotFoundError();
    return toSnapshot(result.rows[0]);
  }

  async importBatch(parsed: ParsedShippingRates) {
    let inserted = 0;
    let updated = 0;
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      for (const attributes of parsed.rates) {
        const outcome = await upsertImportedRate(client, attributes);
        if (outcome === 'inserted') inserted += 1;
        if (outcome === 'updated') updated += 1;
      }

      await client.query('COMMIT');
      return {
        inserted,
        updated,
        skipped: parsed.invalidRows.length,
        duplicatesInFile: parsed.duplicatesInFile,
        invalidRows: parsed.invalidRows
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

function buildSearchFilter(query: SearchShippingRatesQuery) {
  const clauses: string[] = [];
  const values: unknown[] = [];
  const append = (clause: string, value: unknown) => {
    values.push(value);
    clauses.push(clause.replace('?', `$${values.length}`));
  };

  if (query.originCity) append('origin_city ILIKE ?', `%${query.originCity}%`);
  if (query.destinationCity) append('destination_city ILIKE ?', `%${query.destinationCity}%`);
  if (query.carrier) append('carrier ILIKE ?', `%${query.carrier}%`);
  if (query.serviceType) append('service_type ILIKE ?', `%${query.serviceType}%`);
  if (typeof query.isActive === 'boolean') append('is_active = ?', query.isActive);

  return {
    sql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
    values
  };
}

function toSnapshot(row: ShippingRateRow): ShippingRateSnapshot {
  const toIso = (value: Date | string) => (value instanceof Date ? value.toISOString() : String(value));

  return {
    id: Number(row.id),
    originCity: row.origin_city,
    destinationCity: row.destination_city,
    carrier: row.carrier,
    serviceType: row.service_type,
    weight: Number(row.weight),
    baseRate: Number(row.base_rate),
    estimatedDeliveryDays: Number(row.estimated_delivery_days),
    fuelSurcharge: Number(row.fuel_surcharge),
    isActive: Boolean(row.is_active),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at)
  };
}

function persistenceValues(attributes: ShippingRateAttributes) {
  return [
    attributes.originCity,
    attributes.destinationCity,
    attributes.carrier,
    attributes.serviceType,
    attributes.weight,
    attributes.baseRate,
    attributes.estimatedDeliveryDays,
    attributes.fuelSurcharge,
    attributes.isActive
  ];
}

function businessKeyValues(attributes: ShippingRateAttributes) {
  return persistenceValues(attributes).slice(0, 5);
}

async function upsertImportedRate(client: PoolClient, attributes: ShippingRateAttributes) {
  const values = persistenceValues(attributes);
  const existing = await client.query<{ id: number }>(
    `
      SELECT id FROM shipping_rates
      WHERE lower(origin_city) = lower($1)
        AND lower(destination_city) = lower($2)
        AND lower(carrier) = lower($3)
        AND lower(service_type) = lower($4)
        AND weight = $5
    `,
    businessKeyValues(attributes)
  );

  if (!existing.rows[0]) {
    await client.query(
      `
        INSERT INTO shipping_rates (
          origin_city, destination_city, carrier, service_type, weight,
          base_rate, estimated_delivery_days, fuel_surcharge, is_active
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      `,
      values
    );
    return 'inserted';
  }

  await client.query(
    `
      UPDATE shipping_rates SET
        base_rate = $1,
        estimated_delivery_days = $2,
        fuel_surcharge = $3,
        is_active = $4
      WHERE id = $5
    `,
    [attributes.baseRate, attributes.estimatedDeliveryDays, attributes.fuelSurcharge, attributes.isActive, existing.rows[0].id]
  );
  return 'updated';
}
