# ==============================================================================
# Agentic Gateway — Orquestador SSE + RELIC MCP (MVC Architecture)
# ==============================================================================

FROM node:22-slim

WORKDIR /app

# Instalar dependencias del sistema mínimas
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    git \
    iputils-ping \
    python3 \
    python3-numpy \
    python3-pip \
    && rm -rf /var/lib/apt/lists/* \
    && pip3 install --no-cache-dir --break-system-packages --extra-index-url https://download.pytorch.org/whl/cpu torch \
    && pip3 install --no-cache-dir --break-system-packages transformers safetensors python-docx openpyxl reportlab

# Copiar manifiesto de dependencias
COPY package*.json ./
RUN npm install --omit=dev || true

# Copiar estructura modular completa
COPY config.mjs server.mjs mcpClient.mjs ./
COPY controllers/ ./controllers/
COPY models/ ./models/
COPY services/ ./services/
COPY utils/ ./utils/
COPY views/ ./views/
COPY routes/ ./routes/
COPY tools/ ./tools/
COPY skills/ ./skills/
COPY middleware/ ./middleware/

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0
ENV RELIC_SERVER_URL=http://relic_ai:8080

EXPOSE 3000

CMD ["node", "server.mjs"]
