FROM node:24.19-alpine
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm install

COPY server.js ./
COPY templates ./templates

EXPOSE 8082
CMD ["node", "server.js"]