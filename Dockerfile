# ---------- Build stage ----------
# Pinned by exact digest (Node 24.22.3-alpine, 11 Nov 2026 security release).
# Node 20 is end-of-life (last build 20.20.2) and receives no security fixes.
# The digest is a multi-arch manifest list (amd64 + arm64 + s390x, verified
# against the Docker Hub registry API) — the same digest builds on Apple
# Silicon, no platform: pin needed.
FROM node:24.22.3-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---------- Serve stage ----------
# Pinned by exact digest (nginx 1.28.2-alpine, stable). The digest is a
# multi-arch manifest list (amd64 + arm64 + arm + 386 + ppc64le + riscv64
# + s390x, verified against the Docker Hub registry API).
# Plain HTTP on port 80 only — this image is a localhost demo; the live
# URL is served by Netlify over HTTPS. No HSTS/TLS here by design.
# Runs as root — accepted risk, not an oversight: nginx binds port 80,
# so USER nginx alone would break the bind. Moving the listen port to
# 8080 would need the compose mapping, the HEALTHCHECK URL and the CI
# curl URLs changed together; for a localhost demo image that trade is
# not worth it. Documented here so it is a decision, not a miss.
FROM nginx:1.28.2-alpine@sha256:5b4900b042ccfa8b0a73df622c3a60f2322faeb2be800cbee5aa7b44d241649e
RUN apk add --no-cache curl=8.17.0-r1
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
# curl is installed above, so the container can check itself.
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://localhost/ || exit 1
CMD ["nginx", "-g", "daemon off;"]
