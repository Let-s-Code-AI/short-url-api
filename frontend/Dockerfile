# syntax=docker/dockerfile:1

# Dev serwer Vite (nie produkcja). Zależności siedzą w obrazie, więc kontener niczego
# nie zapisuje w katalogu hosta.
FROM node:22-alpine
RUN install -d -o node -g node /app
WORKDIR /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci
COPY --chown=node:node . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
