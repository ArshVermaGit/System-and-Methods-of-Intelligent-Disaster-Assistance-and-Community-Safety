# NIRVYX Frontend Dashboard

React + TypeScript interactive mapping interface for flood and landslide risk assessment.

## Running Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env
   ```

3. **Start development server (port 5173):**
   ```bash
   npm run dev
   ```

The dashboard will be available at [http://localhost:5173](http://localhost:5173).

## Scripts

- `npm run dev`: Starts the Vite development server on port 5173.
- `npm run build`: Compiles TypeScript and builds production bundles.
- `npm run lint`: Runs ESLint code analysis.
- `npm run typecheck`: Runs TypeScript compiler check (`tsc -b`).
- `npm test`: Runs Vitest test suite.
