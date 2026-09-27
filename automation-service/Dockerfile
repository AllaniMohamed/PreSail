FROM node:24.19-alpine
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm install

COPY server.js ./

EXPOSE 8083
CMD ["node", "server.js"]