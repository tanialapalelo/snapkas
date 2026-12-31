# syntax=docker/dockerfile:1.7
#
# One image for the whole app: the built pages, and the Go server that sends
# them. No secret is a build argument; they reach the container through its
# environment. docs/deploy.md explains the settings.

FROM node:24.22.3-bookworm-slim AS web
RUN npm install --global pnpm@10.17.1
WORKDIR /src/apps/web
COPY apps/web/package.json apps/web/pnpm-lock.yaml ./
RUN --mount=type=cache,target=/pnpm/store pnpm config set store-dir /pnpm/store && pnpm install --frozen-lockfile
COPY docs/design/tokens.css /src/docs/design/tokens.css
COPY apps/web/ ./
RUN pnpm build

FROM golang:1.27.5-bookworm AS api
WORKDIR /src
COPY apps/api/go.mod apps/api/go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY apps/api/ ./
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/snapkas .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=api /out/snapkas /snapkas
COPY --from=web /src/apps/web/dist /web
ENV HOST=0.0.0.0 PORT=8080 WEB_DIR=/web
USER nonroot:nonroot
EXPOSE 8080
ENTRYPOINT ["/snapkas"]
