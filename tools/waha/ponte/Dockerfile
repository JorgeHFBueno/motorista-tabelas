# Ponte do WhatsApp das Cotações: sobe com o docker-compose.yml da pasta de cima.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY dominio.mjs ponte.mjs ./
USER node
CMD ["node", "ponte.mjs"]
