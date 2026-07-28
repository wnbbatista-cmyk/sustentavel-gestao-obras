FROM node:22-alpine
WORKDIR /app
COPY server.js ./server.js
COPY public ./public
RUN mkdir -p /app/data/uploads
ENV PORT=8080
ENV DATA_DIR=/app/data
EXPOSE 8080
CMD ["node", "server.js"]
