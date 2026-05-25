#!/usr/bin/env python3
import argparse
import json
import sys
import time
import unicodedata
from pathlib import Path
from typing import Any

import openpyxl
import requests


ALIASES = {
    "origin_city": ["ciudad origen", "origen", "origin", "origin city", "origin_city"],
    "destination_city": ["ciudad destino", "destino", "destination", "destination city", "destination_city"],
    "carrier": ["transportadora", "carrier", "courier"],
    "service_type": ["tipo de servicio", "servicio", "service", "service type", "service_type"],
    "weight": ["peso", "weight", "weight kg", "weight_kg"],
    "base_rate": ["tarifa base", "tarifa", "rate", "base rate", "base_rate", "base rate usd", "base_rate_usd"],
    "estimated_delivery_days": [
        "tiempo estimado de entrega",
        "dias",
        "dias de entrega",
        "days",
        "delivery days",
        "delivery_days",
    ],
    "fuel_surcharge": [
        "recargo de combustible",
        "fuel surcharge",
        "fuel_surcharge",
        "fuel surcharge percent",
        "fuel_surcharge_percent",
    ],
    "is_active": ["estado activo/inactivo", "estado", "activo", "active", "is active", "is_active"],
}


def normalize(value: Any) -> str:
    text = "" if value is None else str(value)
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return " ".join(text.replace("_", " ").replace("-", " ").lower().split())


def parse_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value == 1
    normalized = normalize(value)
    if normalized in {"true", "yes", "si", "activo", "active", "1"}:
        return True
    if normalized in {"false", "no", "inactivo", "inactive", "0"}:
        return False
    raise ValueError("estado activo/inactivo invalido")


def require_text(value: Any, label: str) -> str:
    text = "" if value is None else str(value).strip()
    if not text:
        raise ValueError(f"{label} es obligatorio")
    return text


def require_number(value: Any, label: str, minimum: float, integer: bool = False) -> float | int:
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"{label} debe ser numerico") from None
    if number < minimum:
        raise ValueError(f"{label} debe ser mayor o igual a {minimum}")
    if integer:
        if int(number) != number:
            raise ValueError(f"{label} debe ser entero")
        return int(number)
    return number


def build_header_map(headers: list[Any]) -> dict[str, int]:
    normalized_headers = [normalize(header) for header in headers]
    header_map: dict[str, int] = {}

    for field, aliases in ALIASES.items():
        normalized_aliases = {normalize(alias) for alias in aliases}
        for index, header in enumerate(normalized_headers):
            if header in normalized_aliases:
                header_map[field] = index
                break

    return header_map


def validate_excel(path: Path) -> tuple[int, list[dict[str, Any]]]:
    workbook = openpyxl.load_workbook(path, data_only=True)
    sheet = workbook.active
    rows = list(sheet.iter_rows(values_only=True))

    if not rows:
        return 0, [{"row": 1, "errors": ["El archivo esta vacio"]}]

    header_map = build_header_map(list(rows[0]))
    missing = [field for field in ALIASES if field not in header_map]
    if missing:
        return 0, [{"row": 1, "errors": [f"Faltan columnas requeridas: {', '.join(missing)}"]}]

    seen: set[str] = set()
    invalid_rows: list[dict[str, Any]] = []
    valid_count = 0

    for row_number, row in enumerate(rows[1:], start=2):
        if all(cell is None or str(cell).strip() == "" for cell in row):
            continue

        errors: list[str] = []
        try:
            origin = require_text(row[header_map["origin_city"]], "Ciudad origen")
            destination = require_text(row[header_map["destination_city"]], "Ciudad destino")
            carrier = require_text(row[header_map["carrier"]], "Transportadora")
            service = require_text(row[header_map["service_type"]], "Tipo de servicio")
            weight = require_number(row[header_map["weight"]], "Peso", 0.0000001)
            require_number(row[header_map["base_rate"]], "Tarifa base", 0)
            require_number(row[header_map["estimated_delivery_days"]], "Dias de entrega", 0, integer=True)
            require_number(row[header_map["fuel_surcharge"]], "Recargo de combustible", 0)
            parse_bool(row[header_map["is_active"]])

            key = "|".join([origin, destination, carrier, service, f"{weight:.2f}"]).lower()
            if key in seen:
                errors.append("Registro duplicado dentro del archivo")
            seen.add(key)
        except ValueError as exc:
            errors.append(str(exc))

        if errors:
            invalid_rows.append({"row": row_number, "errors": errors})
        else:
            valid_count += 1

    return valid_count, invalid_rows


def wait_for_api(api_url: str, attempts: int) -> None:
    health_url = f"{api_url.rstrip('/')}/health"
    for attempt in range(1, attempts + 1):
        try:
            response = requests.get(health_url, timeout=5)
            if response.ok:
                return
        except requests.RequestException:
            pass
        time.sleep(min(attempt, 5))
    raise RuntimeError(f"La API no respondio en {health_url}")


def import_file(path: Path, api_url: str) -> dict[str, Any]:
    with path.open("rb") as file:
        response = requests.post(
            f"{api_url.rstrip('/')}/import",
            files={"file": (path.name, file, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            timeout=60,
        )

    if response.status_code not in {200, 207}:
        raise RuntimeError(f"Error API {response.status_code}: {response.text}")

    return response.json()


def main() -> int:
    parser = argparse.ArgumentParser(description="Importa tarifas de envio desde Excel consumiendo la API REST.")
    parser.add_argument("--file", required=True, help="Ruta del archivo .xlsx")
    parser.add_argument("--api", default="http://localhost:3000/api", help="URL base de la API")
    parser.add_argument("--fail-on-invalid", action="store_true", help="No llama la API si hay filas invalidas")
    parser.add_argument("--wait", type=int, default=0, help="Intentos para esperar que la API este disponible")
    args = parser.parse_args()

    path = Path(args.file)
    if not path.exists():
        print(f"Archivo no encontrado: {path}", file=sys.stderr)
        return 1
    if path.suffix.lower() != ".xlsx":
        print("Solo se aceptan archivos .xlsx", file=sys.stderr)
        return 1

    valid_count, invalid_rows = validate_excel(path)
    print(f"Validacion local: {valid_count} filas validas, {len(invalid_rows)} filas invalidas")
    if invalid_rows:
        print(json.dumps({"invalidRows": invalid_rows[:20]}, ensure_ascii=False, indent=2))
        if args.fail_on_invalid:
            return 2

    if args.wait > 0:
        wait_for_api(args.api, args.wait)

    summary = import_file(path, args.api)
    print("Resumen API:")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0 if not summary.get("invalidRows") else 2


if __name__ == "__main__":
    raise SystemExit(main())
