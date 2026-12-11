# Please keep the .dockerignore in the repository root up-to-date.

FROM node:26-slim AS builder

WORKDIR /usr/src/app
COPY package.json package-lock.json ./
COPY hub-client/package.json ./hub-client/
COPY global-client/package.json ./global-client/
# The cache mount keeps the npm download cache across builds on the same machine; --prefer-offline
# then serves the tarballs from it.  --no-audit/--no-fund drop two network round-trips we ignore.
RUN --mount=type=cache,target=/root/.npm \
	npm ci --ignore-scripts --prefer-offline --no-audit --no-fund
COPY hub-client/ ./hub-client/

ARG PH_VERSION
RUN PH_VERSION=$PH_VERSION npm run build --workspace=hub-client

# Compressed once here and served by gzip_static (see nginx.conf); the wasm alone goes from 7.8 to 2.1 MB.
# Only the content-hashed bundles: client-config.js is rewritten at container start, and a stale .gz would win over it.
RUN cd hub-client/dist \
	&& find assets -type f \( -name '*.js' -o -name '*.css' -o -name '*.svg' -o -name '*.wasm' \) -exec gzip -9 -k {} + \
	&& gzip -9 -k index.*.js miniclient.*.js

FROM nginx:alpine-slim

# So `docker image inspect` reports the version without having to run the image.  Inside a running
# container, /usr/var/static/version.txt (emitted by vite.config.ts) carries the same value.
ARG PH_VERSION
LABEL org.opencontainers.image.version="$PH_VERSION"

COPY --from=builder /usr/src/app/hub-client/dist /usr/var/static
COPY hub-client/nginx.conf /etc/nginx/templates/default.conf.template
COPY --chmod=755 hub-client/start.sh .

EXPOSE 8800

ENV HUB_URL="provide_me_when_running_as_a_container"
ENV PARENT_URL="provide_me_when_running_as_a_container"

CMD ["sh", "-c", "./start.sh && /docker-entrypoint.sh nginx -g 'daemon off;'"]
