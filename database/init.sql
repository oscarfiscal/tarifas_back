CREATE TABLE IF NOT EXISTS shipping_rates (
  id BIGSERIAL PRIMARY KEY,
  origin_city VARCHAR(120) NOT NULL,
  destination_city VARCHAR(120) NOT NULL,
  carrier VARCHAR(120) NOT NULL,
  service_type VARCHAR(120) NOT NULL,
  weight NUMERIC(12, 2) NOT NULL CHECK (weight > 0),
  base_rate NUMERIC(12, 2) NOT NULL CHECK (base_rate >= 0),
  estimated_delivery_days INTEGER NOT NULL CHECK (estimated_delivery_days >= 0),
  fuel_surcharge NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (fuel_surcharge >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS shipping_rates_unique_rate
  ON shipping_rates (
    lower(origin_city),
    lower(destination_city),
    lower(carrier),
    lower(service_type),
    weight
  );

CREATE INDEX IF NOT EXISTS shipping_rates_origin_idx ON shipping_rates (origin_city);
CREATE INDEX IF NOT EXISTS shipping_rates_destination_idx ON shipping_rates (destination_city);
CREATE INDEX IF NOT EXISTS shipping_rates_carrier_idx ON shipping_rates (carrier);
CREATE INDEX IF NOT EXISTS shipping_rates_service_idx ON shipping_rates (service_type);
CREATE INDEX IF NOT EXISTS shipping_rates_active_idx ON shipping_rates (is_active);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS shipping_rates_set_updated_at ON shipping_rates;
CREATE TRIGGER shipping_rates_set_updated_at
BEFORE UPDATE ON shipping_rates
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();
