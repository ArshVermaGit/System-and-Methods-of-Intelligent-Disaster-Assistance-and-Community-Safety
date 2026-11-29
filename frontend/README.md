# NIRVYX Frontend Dashboard

Interactive React 19 + TypeScript single-page application and GIS map dashboard for flood inundation and landslide susceptibility assessment.

---

## 1. Directory Structure

```
frontend/
├── src/
│   ├── components/         # Reusable UI components
│   │   ├── Navbar.tsx      # Global header with live API connection indicator
│   │   ├── Footer.tsx      # Global footer with mandatory disaster disclaimer
│   │   ├── Layout.tsx      # App shell wrapper
│   │   ├── MockBadge.tsx   # Amber badge displayed whenever is_mock=True
│   │   ├── ErrorAlert.tsx  # Standardized error banner displaying error envelopes
│   │   └── AssessmentResultView.tsx # Assessment metrics, visual overlay preview, asset links
│   ├── pages/              # Core application views
│   │   ├── Dashboard.tsx   # Operational overview with live health status and statistics
│   │   ├── MapPage.tsx     # Full-featured Leaflet GIS map with overlays and layer controls
│   │   ├── FloodPage.tsx   # Sentinel-1 SAR upload form and processing pipeline
│   │   ├── LandslidePage.tsx # 14-band GeoTIFF / HDF5 landslide susceptibility form
│   │   ├── HistoryPage.tsx # Historical assessments table with hazard and status filters
│   │   ├── AssessmentDetailPage.tsx # Deep inspection of assessment records and exposure
│   │   ├── ExposurePage.tsx # Geospatial exposure calculation and layer summary cards
│   │   ├── SystemInfoPage.tsx # Runtime limits, model statuses, and input specifications
│   │   └── NotFoundPage.tsx# 404 page
│   ├── lib/
│   │   └── api.ts          # Axios API client with standardized error parsing
│   ├── types/
│   │   └── api.ts          # TypeScript interfaces matching CONTRACTS.md and OpenAPI schemas
│   ├── styles/
│   │   └── theme.css       # Clean, modern, accessible design system
│   └── test/               # Vitest component test suites
│       ├── App.test.tsx    # Navigation and health connection tests
│       ├── DashboardPages.test.tsx # Form submission, exposure, and history page tests
│       └── MapPage.test.tsx# Interactive Leaflet map rendering and overlay tests
├── package.json            # Node dependencies (React 19, Leaflet 1.9, React-Leaflet 5)
├── tsconfig.json           # TypeScript configuration (strict mode)
└── vite.config.ts          # Vite configuration on port 5173
```

---

## 2. Running Locally

### Prerequisites
- Node.js >= 24.15.0 LTS
- Running NIRVYX backend API on port 8000

```bash
# Install dependencies
npm install

# Configure environment
cp .env.example .env

# Start Vite development server (port 5173)
npm run dev
```

Visit [http://localhost:5173](http://localhost:5173).

---

## 3. Scripts

- `npm run dev`: Starts the Vite development server on port 5173.
- `npm run build`: Compiles TypeScript (`tsc -b`) and bundles production assets into `dist/`.
- `npm run lint`: Runs ESLint code quality analysis.
- `npm run typecheck`: Runs strict TypeScript typechecking.
- `npm test`: Runs Vitest component test suites in JSDOM environment.

---

## 4. Key Capabilities & GIS Features

- **Exact ImageOverlay Rendering:** Passes `assessment.overlay_bounds` (`[[south, west], [north, east]]`) directly to Leaflet's `ImageOverlay` for distortion-free map alignment.
- **Layer Controls:** Interactive toggles for base OSM tiles, raster hazard overlay with opacity slider (10% to 100%), vector hazard polygons (`mask.geojson`), and highlighted exposed infrastructure features.
- **Coordinate Inspector:** Click on the map or enter manual latitude/longitude coordinates to place markers and inspect locations.
- **Honest Mock Indicators:** Prominent amber `MockBadge` rendered whenever `is_mock=True` to ensure mock outputs are never confused with certified models.
- **Mandatory Disclaimer:** Visible callouts ensuring geographical overlap is understood as *potential exposure* rather than confirmed physical damage.
