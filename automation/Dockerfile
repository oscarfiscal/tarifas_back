FROM python:3.12-alpine

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY import_rates.py ./

CMD ["python", "import_rates.py", "--help"]
