# ---- Build React ----
FROM node:24 AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ .
RUN npm run build


# ---- Python App + Redis ----
FROM python:3.11-slim
WORKDIR /app

# Install Redis server and system dependencies
RUN apt-get update && \
    apt-get install -y --no-install-recommends redis-server && \
    rm -rf /var/lib/apt/lists/*

# Install Python deps
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend code
COPY . .

# Copy built frontend from previous stage
COPY --from=frontend-build /app/frontend/dist ./frontend/dist

# Create a startup script to run both Redis and your app
RUN echo '#!/bin/bash\n\
redis-server --bind 127.0.0.1 --port 6379 --save "" --appendonly no &\n\
sleep 2\n\
python app.py' > /app/start.sh && chmod +x /app/start.sh

# Expose your app port (Redis stays internal)
EXPOSE 8080

# Start both processes
CMD ["/app/start.sh"]