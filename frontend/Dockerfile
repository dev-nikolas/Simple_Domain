# ==============================================================================
# Simple Domain — Frontend Container (Production Multi-Stage)
# ==============================================================================

# Etapa 1: Build de TypeScript y Vite
FROM node:22-alpine AS builder

WORKDIR /app

# Vite env vars are baked at build time (not at container runtime).
ARG VITE_GATEWAY_URL=http://127.0.0.1:3001
ARG VITE_SIMPLE_DOMAIN_API_URL=
ARG VITE_CONTROL_PLANE_URL=http://127.0.0.1:4100
ENV VITE_GATEWAY_URL=$VITE_GATEWAY_URL
ENV VITE_SIMPLE_DOMAIN_API_URL=$VITE_SIMPLE_DOMAIN_API_URL
ENV VITE_CONTROL_PLANE_URL=$VITE_CONTROL_PLANE_URL

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Etapa 2: Servidor Nginx ultra-ligero
FROM nginx:alpine-slim

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 5173

CMD ["nginx", "-g", "daemon off;"]

