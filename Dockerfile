# Build-only Dockerfile for sprite-slicer (Linux binary + .deb package)
#
# Extract artifacts directly with BuildKit:
#   docker build --target artifacts --output type=local,dest=./docker-out .
#
# Or build the image and copy artifacts:
#   docker build -t sprite-slicer-builder .
#   docker create --name ss-tmp sprite-slicer-builder
#   docker cp ss-tmp:/out ./docker-out
#   docker rm ss-tmp

FROM ubuntu:24.04 AS builder

ENV DEBIAN_FRONTEND=noninteractive \
    CARGO_HOME=/root/.cargo \
    RUSTUP_HOME=/root/.rustup \
    PATH="/root/.cargo/bin:${PATH}"

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    ca-certificates \
    curl \
    file \
    libayatana-appindicator3-dev \
    libgtk-3-dev \
    libjavascriptcoregtk-4.1-dev \
    librsvg2-dev \
    libsoup-3.0-dev \
    libssl-dev \
    libwebkit2gtk-4.1-dev \
    nodejs \
    npm \
    pkg-config \
    && rm -rf /var/lib/apt/lists/*

RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY src-tauri ./src-tauri

RUN npm run tauri build -- --bundles deb

RUN mkdir -p /out \
    && cp src-tauri/target/release/sprite-slicer /out/ \
    && cp src-tauri/target/release/bundle/deb/*.deb /out/

FROM scratch AS artifacts
COPY --from=builder /out/ /

FROM builder AS final
CMD ["ls", "-lh", "/out"]
