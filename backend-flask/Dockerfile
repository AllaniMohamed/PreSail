FROM python:3.11-alpine

WORKDIR /app

# Upgrade pip to ensure it can use modern musllinux wheels if needed.
RUN pip install --no-cache-dir --upgrade pip

# Install your pure-Python dependencies.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code (including your .sqlite file).
COPY . .

EXPOSE 8080

CMD ["gunicorn", "--bind", "0.0.0.0:8080", "--workers", "4", "app:app"]