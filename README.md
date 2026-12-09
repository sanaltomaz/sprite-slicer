# sprite-slicer

Slice spritesheets into individual frames with real-time grid preview — a lightweight desktop utility built with Tauri and Rust.

## Features (MVP)

- Load local spritesheets (`PNG`, `WebP`, `JPG`, `BMP`) via native file dialog or drag & drop.
- Configure slicing grid by **cell dimensions** (e.g., `64x64`) or **row/column count**.
- Adjust initial margins (`Offset X/Y`) and spacing between tiles (`Spacing X/Y`).
- Real-time crisp grid overlay (`Nearest-Neighbor` rendering) with zoom and pan controls.
- Automatic detection and optional skipping of 100% transparent frames (`alpha == 0`).
- Batch export to sequential PNG files (`{prefix}_000.png`, `{prefix}_001.png`, ...).

## Tech Stack

- **Core / Backend:** Rust (`image` crate)
- **Desktop Runtime:** Tauri v2
- **Frontend:** HTML5 Canvas, CSS, TypeScript / Vanilla JS

## Getting Started

### Prerequisites

- [Rust](https://www.rust-lang.org/tools/install) (stable)
- [Node.js](https://nodejs.org/) (LTS)
- [Tauri v2 System Dependencies](https://v2.tauri.app/start/prerequisites/) (WebKitGTK on Linux, WebView2 on Windows)

### Running Locally

```bash
git clone [https://github.com/](https://github.com/)<your-username>/sprite-slicer.git
cd sprite-slicer
npm install
npm run tauri dev
```

## Documentation

- [Project Specification](docs/SPEC.md)
- [Spec-Driven Design Workflow](docs/SDD_WORKFLOW.md)
- [Feature Specifications](docs/specs/README.md)
- [Architecture Overview](docs/ARCHITECTURE.md)
- [Architecture Decision Records (ADRs)](docs/adr/README.md)

## License
This project is licensed under the MIT License.