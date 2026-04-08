# Build stage installs Python dependencies
FROM python:3.10-slim as builder

WORKDIR /app
COPY requirements.txt .
RUN pip install --user -r requirements.txt

# Runtime stage runs the API
FROM python:3.10-slim

WORKDIR /app

# Use packages installed in builder
COPY --from=builder /root/.local /root/.local

ENV PATH=/root/.local/bin:$PATH

# Application and model files
COPY ./app ./app
COPY ./outputs ./outputs
COPY ./Addis_Ababa_city_RTA.csv .

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
