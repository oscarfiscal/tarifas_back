# Tarifas Back - Shipping Rates API

Backend REST para consultar, administrar e importar tarifas de envio desde archivos Excel.

## Stack

- Node.js
- Express
- TypeScript
- PostgreSQL
- ExcelJS
- Multer
- Zod
- Python automation with `openpyxl` and `requests`

## Arquitectura

El backend esta organizado por capacidad de negocio usando una estructura DDD/hexagonal:

```text
src/
  app.ts
  server.ts
  config.ts
  db.ts
  shipping-rates/
    domain/
    application/
    infrastructure/
    http/
automation/
  import_rates.py
  requirements.txt
  Dockerfile
```

- `domain`: entidad `ShippingRate`, invariantes y errores de negocio.
- `application`: comandos, consultas y puertos.
- `infrastructure`: adaptadores PostgreSQL y Excel.
- `http`: adaptadores Express para exponer la API REST.

## Variables de entorno

```env
PORT=3000
DATABASE_URL=postgres://pronto:pronto123@localhost:5432/shipping_rates_db
CORS_ORIGIN=http://localhost:5173
```

## Instalacion local

```bash
npm install
```

## Ejecucion

Modo desarrollo:

```bash
npm run dev
```

Compilar TypeScript:

```bash
npm run build
```

Ejecutar build:

```bash
npm start
```

Validar tipos:

```bash
npm run typecheck
```

## Ejecucion con Docker

La forma recomendada para levantar backend y base de datos es Docker Compose:

```bash
docker compose up --build
```

Servicios:

- API: `http://localhost:3000/api`
- Healthcheck: `http://localhost:3000/api/health`
- PostgreSQL: `localhost:5432`

Construir imagen:

```bash
docker build -t tarifas-back .
```

Ejecutar contenedor:

```bash
docker run --rm -p 3000:3000 \
  -e DATABASE_URL="postgres://pronto:pronto123@host.docker.internal:5432/shipping_rates_db" \
  -e CORS_ORIGIN="http://localhost:5173" \
  tarifas-back
```

## Endpoints

### Healthcheck

```http
GET /api/health
```

### Listar tarifas

```http
GET /api/rates
```

Query params:

- `originCity`
- `destinationCity`
- `carrier`
- `serviceType`
- `isActive`
- `page`
- `limit`

Ejemplo:

```bash
curl "http://localhost:3000/api/rates?page=1&limit=10&carrier=FedEx&isActive=true"
```

### Crear tarifa

```http
POST /api/rates
```

```bash
curl -X POST http://localhost:3000/api/rates \
  -H "Content-Type: application/json" \
  -d '{
    "originCity": "Bogota",
    "destinationCity": "Medellin",
    "carrier": "DHL",
    "serviceType": "Express",
    "weight": 10,
    "baseRate": 120,
    "estimatedDeliveryDays": 2,
    "fuelSurcharge": 8,
    "isActive": true
  }'
```

### Actualizar tarifa

```http
PUT /api/rates/:id
```

### Desactivar tarifa

```http
DELETE /api/rates/:id
```

La eliminacion es logica: actualiza `is_active = false`.

### Importar Excel

```http
POST /api/import
```

```bash
curl -X POST http://localhost:3000/api/import \
  -F "file=@Input_Prueba_Desarrollador_FullStack.xlsx"
```

## Formato Excel

El importador soporta encabezados en ingles y español.

Encabezados soportados:

- `Origin_City` / `Ciudad origen`
- `Destination_City` / `Ciudad destino`
- `Carrier` / `Transportadora`
- `Service_Type` / `Tipo de servicio`
- `Weight_KG` / `Peso`
- `Base_Rate_USD` / `Tarifa base`
- `Delivery_Days` / `Tiempo estimado de entrega`
- `Fuel_Surcharge_Percent` / `Recargo de combustible`
- `Active` / `Estado activo/inactivo`

## Validaciones

- Campos obligatorios.
- Peso mayor a 0.
- Tarifa base no negativa.
- Dias de entrega enteros y no negativos.
- Recargo de combustible no negativo.
- Estado activo/inactivo valido.
- Duplicados por origen, destino, carrier, servicio y peso.

## Respuestas de importacion

```json
{
  "inserted": 50,
  "updated": 0,
  "skipped": 0,
  "duplicatesInFile": 0,
  "invalidRows": []
}
```

## Script Python de automatizacion

El repositorio incluye un script Python para validar un archivo Excel localmente y consumir la API del backend:

```text
automation/import_rates.py
```

### Ejecutar localmente

```bash
cd automation
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt

python import_rates.py \
  --file ../Input_Prueba_Desarrollador_FullStack.xlsx \
  --api http://localhost:3000/api
```

### Ejecutar con Docker

Desde la raiz del repo backend, usando Docker Compose:

```bash
docker compose --profile tools run --rm python-importer
```

Tambien puede ejecutarse solo el contenedor del importador desde la carpeta `automation`:

```bash
docker build -t tarifas-importer .
```

```bash
docker run --rm \
  -v "$PWD/..:/workspace:ro" \
  tarifas-importer \
  python import_rates.py \
  --file /workspace/Input_Prueba_Desarrollador_FullStack.xlsx \
  --api http://host.docker.internal:3000/api \
  --wait 10
```

### Validaciones del script

- Verifica que el archivo exista y sea `.xlsx`.
- Valida encabezados requeridos.
- Valida campos obligatorios.
- Rechaza pesos menores o iguales a 0.
- Rechaza tarifas y recargos negativos.
- Valida dias de entrega enteros y no negativos.
- Detecta duplicados dentro del archivo.
- Envia el archivo al endpoint `POST /api/import`.
