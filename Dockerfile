
FROM node:22-bookworm

USER root

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    imagemagick \
    webp \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /allen

COPY package*.json ./

RUN npm install

COPY . .

COPY config.json.example /allen/config.json

ENV NODE_ENV=production
EXPOSE 8080

CMD ["npm", "run", "server"]
