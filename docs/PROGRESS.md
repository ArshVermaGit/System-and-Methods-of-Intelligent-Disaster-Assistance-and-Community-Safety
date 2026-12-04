# Project Progress — NIRVYX

Tracks progress across implementation steps per `AGENTS.md`.

| Step | Branch | Status | Date | Description |
|---|---|---|---|---|
| 1 | `chore/step-1-foundation` | `done` | 2026-11-28 | CI, tooling, ruff/pytest config, .gitignore, .env.example, structure docs |
| 2 | `feat/step-2-backend` | `done` | 2026-11-28 | FastAPI backend architecture, settings, error hierarchy, health endpoints |
| 3 | `feat/step-3-frontend` | `done` | 2026-11-29 | React frontend connected to backend (first milestone) |
| 4 | `feat/step-4-database` | `done` | 2026-11-29 | PostgreSQL + PostGIS database, Alembic migrations, and assessment history API |
| 5 | `feat/step-5-model-integration` | `done` | 2026-11-29 | Flood and landslide prediction pipelines, raster validation, and model contracts |
| 6 | `feat/step-6-exposure` | `done` | 2026-11-29 | Geospatial exposure analysis, reference layers, and OpenStreetMap integration |
| 7 | `feat/step-7-dashboard` | `done` | 2026-11-29 | Dashboard pages (flood/landslide forms, history, exposure, system info) |
| 8 | `feat/step-8-map` | `done` | 2026-11-29 | Interactive map (Leaflet, raster overlays, vector masks, layer controls) |
| 9 | `test/step-9-system` | `done` | 2026-11-29 | System testing, smoke test, traceability matrix, and audit report |
| 10 | `docs/step-10-deliverables` | `done` | 2026-11-29 | System documentation, OpenAPI specs, architecture, database & deliverables reports |
| 11 | `model/step-11-flood` | `done` | 2026-11-30 | Flood model integration (Ayush U-Net architecture, loader, preprocessing) |
| 12 | `refactor/step-12-ui-cleanup` | `done` | 2026-11-30 | Plain, professional engineering interface cleanup, removing marketing decoration and false metrics |
| 13 | `fix/step-13-integration` | `done` | 2026-11-30 | Full stack connection, real flood model integration & bug fixes, removal of hard-coded data |
| P2 | `feat/phase-2-remove-mocks` | `done` | 2026-12-01 | Phase 2: Complete mock elimination, DB purge, schema migration, landslide unavailable status |
| P3 | `feat/phase-3-flood-model` | `done` | 2026-12-01 | Phase 3: Flood model correctness, input validation, JRC permanent water baseline, per-scene UTM area |
| P4 | `feat/phase-4-real-satellite-data` | `partial` | 2026-12-02 | Phase 4: Real Copernicus Sentinel-1 pipeline, team auth, publication review workflow (live CDSE parity verification pending credentials) |
| P5 | `feat/phase-5-real-osm-exposure` | `done` | 2026-12-02 | Phase 5: Real OSM extracts (Bhopal & Narmadapuram), inundation-only exposure overlap, ODbL & tile policy compliance |
| P6 | `feat/phase-6-official-info` | `done` | 2026-12-02 | Phase 6: NDMA SACHET CAP/RSS integration (ETag caching + explicit failure status), official portal links, offline safety & verified helplines, IST formatting & student disclaimer |
| P7 | `feat/phase-7-public-admin-hardening` | `done` | 2026-12-02 | Phase 7: Public vs team `/admin` separation, auth & rate-limit hardening, internal path scrubbing, accessibility/text summaries & unpublished Hindi draft guard |
| R2 | `refactor/prompt-02-remove-features` | `partial` | 2026-12-04 | Redesign Prompt 2: Removed 112 banner, Dashboard, Alerts/Map/Exposure/History/Safety/Helplines/About/Admin/System pages, connection status, Hindi/EN toggle, HTTP mutations; added `scripts/publish_observation.py` and Alembic migration `c4e8f2a19b07` (migration awaiting DB startup & approval) |
| R3 | `fix/prompt-03-backend-reliability` | `partial` | 2026-12-04 | Redesign Prompt 3: Diagnosed SACHET `mismatched tag` root cause & live HTML XSLT feed, added safe HTML/XML parsing & server-side logging without parser leaks, enforced real cache fetch timestamps & expiry dropping, uniform `{available, data, source, updatedAt}` envelope across all public endpoints, graceful DB/SACHET degradation, `README.md` DB docs, and reliability tests (live PostGIS tests skipped because Docker Desktop is stopped) |
| R4 | `feat/prompt-04-design-system` | `done` | 2026-12-04 | Redesign Prompt 4: Implemented exact `designstyle.md` colour/font/776px/rule tokens, self-hosted Comic Neue (`@fontsource/comic-neue`), 10 reusable components (`Header`, `SingleRule`, `DoubleRule`, `PhotoPair`, `ColourBlocks`, `ImageTextRow`, `CitySearch`, `MapView`, `Placeholder`, `ContactFooter`), `/` + `/flood` + `/landslide` page shells with 10s timeouts, verified 375px/768px/1190px screenshots with backend off |
| R5 | `feat/prompt-05-city-and-helpline-data` | `done` | 2026-12-04 | Redesign Prompt 5: Built static India locations (`4,990` places across 36 states/UTs and 761 GeoNames districts, 672 directly matched against LGD) with GeoNames CC BY 4.0 attribution in `CREDITS.md`; re-verified existing 6 numbers and collected 131 verified official `.gov.in`/`.nic.in`/SDMA helplines across 13 states and 88 districts in `helplines.json`; documented exact coverage in `HELPLINE_COVERAGE.md`; wired fast type-ahead search and tiered district/state/national helpline fallback into UI |
| R6 | `feat/prompt-06-home-page` | `done` | 2026-12-04 | Redesign Prompt 6: Built Home page in exact `prompt-06-home-page.md` order with double rules (Header, expandable SACHET alerts with area/severity/times, credited Wikimedia Commons Flood & Landslide `PhotoPair` saved locally and documented in `CREDITS.md`, City+Disaster Map selectors limited to published data or disabled with "Map data is not available.", 3-block Before/During/After cross-hazard guidelines, 112 prominent + State/City/Search Helplines, `git remote get-url origin` Contact link verified public HTTP 200 with missing-remote fallback, and `designstyle.md` Footer) |
| R7 | `feat/prompt-07-flood-page` | `done` | 2026-12-04 | Redesign Prompt 7: Rebuilt Flood page in exact order (Header, All-India city search + geometrically filtered radar coverage map + observation date/source/legend, 4-block NDMA/IMD flood safety guidance, flood-prioritized District/State/National helplines, Contact and footer) with "Search for a city." initial prompt, base-map + `"Flood data is not available for <city>. This does not mean the area is safe."` fallback, and coverage/no-data/backend-off tests |
| R8 | `feat/prompt-08-landslide-page` | `done` | 2026-12-04 | Redesign Prompt 8: Rebuilt Landslide page in exact order (Header, All-India city search + map centred on city with disconnected model left untouched, 4-block NDMA landslide safety guidance, District/State/National landslide helplines, Contact and footer) with "Search for a city." prompt, `"Landslide data is not available for <city>. This does not mean the area is safe."` + GSI Bhusanket fallback, and no-data/backend-off tests |
| R9 | `fix-map` | `done` | 2026-12-04 | Redesign Prompt 9: Full browser check (`375px`/`768px`/`1190px`, backend off & on), grep audit, unified Home Map (`CitySearch` + `Flood`/`Landslide`) & removed `"Search for a city."` box, expanded verified official helplines to `244` entries across all `36` States/UTs (`113` districts) with `designstyle.md` borderless helpline blocks & zero `"not available"` boxes, updated `README.md` + `HELPLINE_COVERAGE.md`, and wrote `docs/FINAL_CHECK_REPORT.md` |
| C1 | `main` (uncommitted) | `done` | 2026-12-04 | Single launcher `./start.sh`, GitHub icon Contact update, and safe cleanup of unused `.md` docs, `prompts/prompt-*.md` (keeping `prompts/designstyle.md`), stale `.venv`/caches/OSM extracts/old results, and duplicate root `public/` |

---

## Redesign Prompt 9 Details (Final Check)

- **Date:** 2026-12-04
- **Status:** `done`
- **What changed:**
  - **Map & Search UX (`frontend/src/pages/HomePage.tsx`, `FloodPage.tsx`, `LandslidePage.tsx`):**
    - Updated Home page Section 4 (`Map`) to match Flood & Landslide pages with full `CitySearch` across `4,990` India locations plus an active `Disaster` selector (`Flood` / `Landslide`).
    - Made `MapView` render immediately centred on India (`[22.5, 79.0]`, zoom `5`) on `/`, `/flood`, and `/landslide` and re-centre on the selected city at zoom `11`, removing the redundant `"Search for a city."` placeholder box below the map.
  - **Helpline Coverage & `designstyle.md` Layout (`HelplineLookupSection.tsx`, `helplines.json`, `HELPLINE_COVERAGE.md`, `theme.css`):**
    - Added live HTTP-200 verified official `.gov.in`/`.nic.in` helplines for all `23` previously missing States/UTs and additional districts (`244` total entries across all `36` States/UTs + National `India`, covering `113` districts).
    - Replaced the bordered `.helpline-primary-box` card with `designstyle.md` borderless 3-column alternating grey/cream/grey colour blocks (`Emergency` `112`, `NDMA Control` `+91-11-26701728`, `Core Services` `100` / `101` / `108`) and removed `"District/State helplines are not available."` boxes so every city in every state always shows verified State + Main Emergency helplines plus any district-specific helplines.
  - **Documentation & Verification (`README.md`, `docs/FINAL_CHECK_REPORT.md`):**
    - Updated `README.md` component/data file listing and fallback wording, updated `HELPLINE_COVERAGE.md`, and wrote `docs/FINAL_CHECK_REPORT.md` with PASS/FAIL evidence and `48` spot-checked official numbers for manual review.
  - **Tests (`frontend/src/test/App.test.tsx`, `DesignSystem.test.tsx`, `HazardPages.test.tsx`):**
    - Updated assertions for immediate base map visibility, Home `CitySearch` + `Flood`/`Landslide` map switching, removal of `"Search for a city."` and `"helplines are not available."`, and always-visible main/state helplines.
- **Checks run:**
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (`eslint`, `tsc -b`, `18/18` Vitest tests across 3 files, Vite build).
  - `venv/bin/ruff check . && venv/bin/ruff format --check . && venv/bin/pytest -q`: `ruff` passed (`0` errors, `79` files formatted); `pytest` `76` passed, `16` skipped (`@pytest.mark.db` tests skipped because Docker Desktop / PostGIS is not running).
  - Live headless Chrome (`backend_off` at `http://127.0.0.1:4174` & `backend_on` at `http://localhost:5173`): Verified `375px`/`768px`/`1190px` zero horizontal overflow, all 10 route redirects, live SACHET alerts + expand control, zero leaked DB/traceback text, immediate Leaflet base map, 3-block borderless helplines, and interactive city selection.
- **Open items:**
  - Do not merge `fix-map` into `main` until approved by Arsh. When running with live PostGIS observations, start Docker PostGIS and run `REQUIRE_DB=1 venv/bin/pytest`.

---

## Redesign Prompt 8 Details (Landslide Page)

- **Date:** 2026-12-04
- **Status:** `done`
- **What changed:**
  - **Landslide Page Flow & Disconnected Model Boundary (`frontend/src/pages/LandslidePage.tsx`):**
    - Follows exact order: Header -> City Search & Map -> Landslide Safety Guidance -> Landslide Helplines -> Contact & Footer.
    - Kept `landslide/` and backend model disconnected (never connected, run, or fabricated).
    - Shows `"Search for a city."` before selection; centres Leaflet base map on the selected city and renders only verified published georeferenced records if present, otherwise `"Landslide data is not available for <city>. This does not mean the area is safe."` with official GSI Bhusanket link (`https://bhusanket.gsi.gov.in/`).
    - Renders 4 NDMA Landslide safety colour blocks (`Prepare`, `Warning signs`, `During`, `After`) from `officialInfo.json` with clickable source link (`NDMA landslides`), followed by verified District -> State -> National helplines (`HelplineLookupSection` with `prioritizeCategory="landslide"`).
  - **Tests (`frontend/src/test/HazardPages.test.tsx`):**
    - Added tests verifying `"Search for a city."`, 4 safety colour blocks, no-data fallback (`Shimla`), and backend-off offline fallback (`Wayanad`) with verified District/State/National numbers and zero leaked errors.
- **Checks run:**
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (`eslint`, `tsc -b`, `18/18` Vitest tests across 3 files, Vite build).
  - `venv/bin/ruff check . && venv/bin/ruff format --check . && venv/bin/pytest -q`: `ruff` passed (`0` errors, `79` files formatted); `pytest` `76` passed, `16` skipped (`@pytest.mark.db` tests skipped because Docker Desktop / PostGIS is not running).

---

## Redesign Prompt 7 Details (Flood Page)

- **Date:** 2026-12-04
- **Status:** `done`
- **What changed:**
  - **Geometric Radar Coverage Filter & Map Centering (`frontend/src/lib/locations.ts`, `frontend/src/components/MapView.tsx`):**
    - Added `observationCoversCity(obs, city)` verifying published status, georeferenced `bounds`, and exact ray-casting GeoJSON `Polygon`/`MultiPolygon` containment so another city's observation is never displayed.
    - Updated `MapView.tsx` to re-centre the Leaflet base map (`map.setView`) dynamically when switching cities even with zero hazard overlays.
  - **Flood Page Flow & Colour-Block Safety (`frontend/src/pages/FloodPage.tsx`, `ColourBlocks.tsx`, `HelplineLookupSection.tsx`, `styles/theme.css`):**
    - Follows exact order: Header -> City Search & Map -> Flood Safety Guidance -> Flood Helplines -> Contact & Footer.
    - Displays `"Search for a city."` before selection; centres Leaflet base map on the chosen city once selected and shows matching radar observations (`observation date`, `source`, legend including `"No data" is never counted as dry.`, and `"Past satellite observation. Not a forecast or live warning."`) or `"Flood data is not available for <city>. This does not mean the area is safe."`.
    - Added 4-block responsive NDMA/IMD flood safety colour blocks (`Prepare`, `When likely`, `Evacuating`, `After`) and flood-prioritized District -> State -> National helplines.
  - **Tests (`frontend/src/test/HazardPages.test.tsx`):**
    - Added tests covering initial `"Search for a city."` state, strict city/polygon filtering (`Bhopal` vs `Patna`), no-data and backend-off fallbacks (`Damoh`), flood colour blocks, and flood helpline prioritization.
- **Checks run:**
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (`eslint`, `tsc -b`, `16/16` Vitest tests across 3 files, Vite build).
  - `venv/bin/ruff check . && venv/bin/ruff format --check . && venv/bin/pytest -q`: `ruff` passed (`0` errors, `79` files formatted); `pytest` `76` passed, `16` skipped (`@pytest.mark.db` tests skipped because Docker Desktop / PostGIS is not running).

---

## Redesign Prompt 6 Details (Home Page)

- **Date:** 2026-12-04
- **Status:** `done`
- **What changed:**
  - **Credited Local Disaster Photos (`frontend/public/images/flood.jpg`, `frontend/public/images/landslide.jpg`, `CREDITS.md`):**
    - Saved Wikimedia Commons monsoon river flood (`Sundaram Perumal`, CC BY-SA 4.0) and Himalaya landslide (`A. J. T. Johnsingh, WWF-India and NCF`, CC BY-SA 4.0) photographs locally, rendered visible credits beneath each photo, and updated `CREDITS.md`.
  - **Home Page 8-Section Order (`frontend/src/pages/HomePage.tsx`):**
    - **1. Header** -> **2. Official alerts** (All-India SACHET alerts with headline, area, severity, issued/expiry IST times, CAP link, and inline expand/collapse button; explicit unavailable/empty fallbacks) -> **3. Disasters** (`PhotoPair` with credited Flood & Landslide photos + factual summary line) -> **4. Map** (`City` & `Disaster` selectors strictly scoped to real published observations, or both disabled with `"Map data is not available."` when backend/data is absent; shows observation date & source when populated) -> **5. Basic safety guidelines** (Before / During / After 3-column `ColourBlocks` derived exclusively from `officialInfo.json` NDMA/IMD sources) -> **6. Helplines** -> **7. Contact** -> **8. Footer**.
  - **Helplines & Contact (`frontend/src/components/HelplineLookupSection.tsx`, `ContactFooter.tsx`, `frontend/vite.config.ts`, `frontend/src/lib/locations.ts`, `frontend/src/styles/theme.css`):**
    - Added prominent `112` callout box above State/UT `<select>`, City `<select>`, and City type-ahead search (`HelplineLookupSection.tsx`), keeping offline District -> State -> National tap-to-call lookup functional without backend.
    - Normalized `git remote get-url origin` at build time in `vite.config.ts`, verified public GitHub repository HTTP `200`, and implemented `"Repository link is not available."` fallback in `ContactFooter.tsx`.
  - **Tests (`frontend/src/test/App.test.tsx`, `frontend/src/test/DesignSystem.test.tsx`):**
    - Added tests verifying exact Home section ordering, credited photos, alert expand toggle, Map selector filtering & disabled fallback, Before/During/After blocks, prominent `112` + State/City controls, and Contact missing-remote fallback + URL normalization.
- **Checks run:**
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (`eslint`, `tsc -b`, `14/14` Vitest tests across 3 files, Vite build).
  - `venv/bin/ruff check . && venv/bin/ruff format --check . && venv/bin/pytest -q`: `ruff` passed (`0` errors, `79` files formatted); `pytest` `76` passed, `16` skipped (`@pytest.mark.db` tests skipped because Docker Desktop / PostGIS is not running).

---

## Redesign Prompt 5 Details (All-India City List & Verified Helplines)

- **Date:** 2026-12-04
- **Status:** `done`
- **What changed:**
  - **Static India Location Dataset (`frontend/src/data/indiaLocations.json`, `CREDITS.md`):**
    - Sourced `4,990` Indian cities and towns (capitals, district headquarters, populated places with population >= 10,000, and primary settlement per district) from GeoNames (`IN.zip`, `admin1CodesASCII.txt`, `admin2Codes.txt`, CC BY 4.0) across all `36` States/UTs and `761` districts (`672` directly matched against LGD `lgd_districts.csv`; explicit notice that villages and unmapped towns are excluded).
    - Recorded source URL, licence (`CC BY 4.0`), download date (`2026-12-04`), and coverage summary in `CREDITS.md` and `indiaLocations.json`.
  - **Official Helpline Collection & Coverage Report (`frontend/src/data/helplines.json`, `HELPLINE_COVERAGE.md`):**
    - Re-checked the 6 existing numbers (`112` via HTTP-200 MHA ERSS `mha.gov.in`, `+91-11-26701728` via SACHET `/About`, `1079` via `narsinghpur.nic.in`/`neemuch.nic.in`/`barwani.nic.in`, and `108`/`101`/`100` via `barwani.nic.in`). Note `112.gov.in` failed TLS verification and `mpsdma.mp.gov.in` timed out on `2026-12-04`.
    - Verified `131` total helpline entries exclusively from live HTTP-200 `.gov.in`, `.nic.in`, `gsdma.org`, and `osdma.org` portals across National (India), 13 state-level SDMAs (Madhya Pradesh, Gujarat, Uttarakhand, Himachal Pradesh, Kerala, Bihar, Maharashtra, Andhra Pradesh, Karnataka, Odisha, Rajasthan, Sikkim, Uttar Pradesh), and 88 districts, storing `{ state, district, service, number, tel_href, category, source_url, date_checked }`.
    - Documented covered, missing, and unreachable districts honestly in `HELPLINE_COVERAGE.md` without claiming full India coverage.
  - **Type-Ahead City Search & Tiered UI Resolution (`frontend/src/lib/locations.ts`, `frontend/src/components/CitySearch.tsx`, `HelplineLookupSection.tsx`, `HomePage.tsx`, `FloodPage.tsx`, `LandslidePage.tsx`, `frontend/src/types/api.ts`):**
    - Implemented fast accent-insensitive type-ahead search displaying `city — district, state` to separate homonymous cities across states.
    - Resolved searched cities to `District -> State -> National` helplines cleanly without a backend, showing `"District helplines are not available."` plus verified state and national numbers when a district has no verified record.
  - **Tests (`frontend/src/test/DesignSystem.test.tsx`, `tests/backend/test_phase6_official_info.py`):**
    - Added tests verifying GeoNames CC BY 4.0 dataset completeness, valid coordinates, multi-state homonym resolution (`Aurangabad` in Bihar & Maharashtra), `.gov.in`/`.nic.in`/SDMA source URL checks, `Barwani` vs `Bhopal` tiered helpline resolution, and honest coverage wording.
- **Checks run:**
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (`eslint`, `tsc -b`, `13/13` Vitest tests across 3 files, Vite build).
  - `venv/bin/ruff check . && venv/bin/ruff format --check . && venv/bin/pytest -q`: `ruff` passed (`0` errors, `79` files formatted); `pytest` `76` passed, `16` skipped (`@pytest.mark.db` tests skipped because Docker Desktop / PostGIS is not running).

---

## Redesign Prompt 4 Details (Design System & Page Shell)

- **Date:** 2026-12-04
- **Status:** `done`
- **What changed:**
  - **Tokens, Layout & Self-Hosted Display Font (`frontend/src/styles/theme.css`, `frontend/src/main.tsx`, `frontend/package.json`, `frontend/package-lock.json`):**
    - Installed `@fontsource/comic-neue` (SIL OFL) so `--font-display` has a self-hosted fallback when Comic Sans MS is unavailable.
    - Replaced legacy UI tokens/card styles with exact `designstyle.md` tokens (`--page: #FFFFFF`, `--ink: #000000`, `--block-grey: #DCDCDC`, `--block-cream: #FFF8DC`, `--rule-dark: #333333`, `--rule-light: #CCCCCC`, `--link: #0000EE`), `776px` centred paper column, square corners (`border-radius: 0`), native controls (`>= 40px` touch targets), and single-column responsive stacking below `700px`.
  - **Reusable Components (`frontend/src/components/`):**
    - Added `SingleRule.tsx`, `DoubleRule.tsx`, `Header.tsx` (`NIRVYX` link to `/` + bold active `Flood | Landslide`), `PhotoPair.tsx`, `ColourBlocks.tsx`, `ImageTextRow.tsx`, `CitySearch.tsx` (keyboard ArrowUp/ArrowDown/Enter/Escape navigation), `MapView.tsx` (`420px`/`320px` square Leaflet map falling back cleanly to `Placeholder`), `Placeholder.tsx` (empty `#DCDCDC` box while loading, automatic `10000ms` timeout resolution, non-blocking unavailable state with official links and safety disclaimer), and `ContactFooter.tsx` (`Contact`, `VIT Bhopal University student project`, GitHub repo link, `112` & non-government notice, real data credits).
    - Removed superseded `Navbar.tsx`, `Footer.tsx`, and `HazardMap.tsx`, and updated `Layout.tsx` and `AssessmentResultView.tsx`.
  - **Page Shells & Routing (`frontend/src/App.tsx`, `HomePage.tsx`, `FloodPage.tsx`, `LandslidePage.tsx`):**
    - Built clean page shells for `/`, `/flood`, and `/landslide` with all section placeholders, offline safety/helpline data intact, and redirect from unknown routes to `/`.
  - **Tests & Responsive Screenshots (`frontend/src/test/App.test.tsx`, `HazardPages.test.tsx`, `DesignSystem.test.tsx`):**
    - Updated navigation/page tests and added unit coverage for `SingleRule`, `DoubleRule`, `Placeholder` 10-second timeout, keyboard `CitySearch`, `PhotoPair`, `ColourBlocks`, and `ImageTextRow`.
    - Verified full-page headless Chrome screenshots (`375px`, `768px`, `1190px`) with backend port `8000` off, confirming zero horizontal overflow (`scrollWidth === clientWidth`).
- **Checks run:**
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (`eslint`, `tsc -b`, `11/11` Vitest tests across `3` files, Vite production build bundling `@fontsource/comic-neue` `.woff2`).
  - `venv/bin/ruff check . && venv/bin/ruff format --check . && venv/bin/pytest -q`: `ruff` passed (`0` errors, `79` files formatted); `pytest` `74` passed, `16` skipped (`@pytest.mark.db` tests skipped because Docker Desktop / PostGIS is not running).

---

## Redesign Prompt 3 Details (Backend Reliability & Consistent Public Envelope)

- **Date:** 2026-12-04
- **Status:** `partial` (All code, schema, frontend, documentation, OpenAPI, and non-DB test changes complete and passing; `@pytest.mark.db` tests remain skipped until Docker Desktop is started and `alembic upgrade head` is executed)
- **What changed:**
  - **Consistent Public Response Envelope (`backend/app/schemas/public.py`, `official.py`, `routes/health.py`, `routes/satellite.py`, `routes/assessments.py`, `routes/official.py`, `docs/openapi.json`):**
    - All public JSON endpoints (`/`, `/health`, `/api/health`, `/api/satellite/areas`, `/api/official/alerts`, `/api/assessments`, `/api/assessments/{assessment_id}`) now return `{ available, data, source, updatedAt }`, cleanly distinguishing empty results (`available=true`) from upstream or database failures (`available=false`, `updatedAt=null`).
  - **NDMA SACHET Reliability (`backend/app/services/official/sachet.py`):**
    - Confirmed official URL `https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml` against SACHET's `/CapFeed` bundle and diagnosed `mismatched tag: line 10, column 2`: live `rss_india.xml` returns HTTP 200 with `Content-Type: text/html;charset=UTF-8` (XSLT-rendered HTML with unclosed `<META>`).
    - Added server-side logging of HTTP `status`, `Content-Type`, and truncated response preview on feed fetches; stopped HTML from entering `defusedxml`; safely extracted official `FetchXMLFile?identifier=` CAP links via `html.parser` when SACHET's XSLT HTML index is served, while returning `available=false` and generic `"Official alerts are not available."` on arbitrary HTML, timeouts, HTTP errors, or malformed XML (never exposing parser errors or stack traces).
    - Tracked real upstream fetch time separately (`_fetched_at`) so TTL cache hits and HTTP `304` responses preserve the true fetch timestamp in `updatedAt`, while `resolve_active_alerts` drops expired alerts on every call.
  - **Graceful Database Degradation & Setup Docs (`backend/app/database/session.py`, `backend/app/routes/assessments.py`, `README.md`):**
    - Added `get_optional_db` so FastAPI starts and keeps serving `/api/health`, `/api/satellite/areas`, `/api/official/alerts`, and clean `available=false` payloads on `/api/assessments*` when PostgreSQL is stopped.
    - Diagnosed local "database unavailable" state (Docker Desktop / `nirvyx-postgis` container not running on port `5432`) and documented exact startup, verification (`docker compose ps`, `alembic current`, `alembic upgrade head`), and envelope behavior in `README.md`.
  - **Frontend & Tests (`frontend/src/types/api.ts`, `lib/api.ts`, `pages/HomePage.tsx`, `pages/FloodPage.tsx`, `test/App.test.tsx`, `test/HazardPages.test.tsx`, `scripts/smoke_test.py`, `tests/backend/test_api.py`, `test_phase6_official_info.py`, `test_database.py`, `test_phase4_satellite_and_auth.py`):**
    - Updated frontend API client, pages, smoke test, and tests for the new envelope and added backend tests covering HTML error feed responses, SACHET XSLT HTML CAP links, timeouts, real cache timestamps + expiry eviction, database down, and empty results distinct from failures.
- **Checks run:**
  - `venv/bin/ruff check .`: Passed (`All checks passed!`).
  - `venv/bin/ruff format --check .`: Passed (`79 files already formatted`).
  - `venv/bin/pytest -v`: `74` passed, `16` skipped (`@pytest.mark.db` tests skipped because Docker Desktop / PostGIS is not running).
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (`eslint`, `tsc -b`, `6/6` Vitest tests, Vite build in `125ms`).
  - Live SACHET verification (`get_sachet_cache().get_alerts(area_id='bhopal', scope='all', force_refresh=True)`): `available=True`, `active_count=11`, real UTC `updatedAt`, HTTP `200`/`text/html;charset=UTF-8`/preview logged cleanly.
- **Open items / Hand-off:**
  - Start Docker Desktop, run `docker compose up -d db && alembic upgrade head`, and run `REQUIRE_DB=1 pytest`.

---

## Redesign Prompt 2 Details (Remove Features)

- **Date:** 2026-12-04
- **Status:** `partial` (All frontend/backend removals, static safety/helpline preservation, reusable `HazardMap` extraction, `scripts/publish_observation.py`, test updates, and Alembic migration `c4e8f2a19b07` complete; live DB migration not executed yet per Prompt 2 approval rule and because Docker Desktop is stopped)
- **What changed:**
  - **Removed Frontend Features & Routes:** Deleted `AdminPage.tsx`, `Dashboard.tsx`, `AlertsPage.tsx`, `MapPage.tsx`, `ExposurePage.tsx`, `HistoryPage.tsx`, `AssessmentDetailPage.tsx`, `SafetyPage.tsx`, `HelplinesPage.tsx`, `AboutPage.tsx`, `SystemInfoPage.tsx`, `NotFoundPage.tsx`, `ErrorAlert.tsx`, `SystemStatusContext.tsx`, and `i18n.tsx`. Removed 112 banner, Dashboard link, connection status badge, and EN/हिन्दी toggle. Kept `/` (`HomePage.tsx`), `/flood` (`FloodPage.tsx` with extracted `HazardMap.tsx`), `/landslide` (`LandslidePage.tsx` reading static `officialInfo.json`), and redirected all other routes to `/`.
  - **Removed Backend Features & Mutations:** Deleted `admin.py`, `system.py`, `predict.py`, `layers.py` routes; `admin.py`, `system.py`, `exposure.py`, `layer.py` schemas; `auth.py`, `exposure.py`, `layers.py`, `osm_extract.py`, `translations.py`, `storage.py`, `translations.json`, `safety_helplines.json`; and `fetch_osm.py`, `import_layers.py`, `make_sample_osm.py`. Kept read-only endpoints (`/api/health`, `/api/assessments*`, `/api/satellite/areas`, `/api/official/alerts`) and regenerated `docs/openapi.json`.
  - **Database Migration & Local CLI:** Created `database/migrations/versions/c4e8f2a19b07_remove_exposure_history_and_team_columns.py` dropping `exposure_results`, `exposure_layer_summaries`, `geo_features`, `assessment_events`, and team-reviewer columns on `assessments`. Added local CLI `scripts/publish_observation.py` and documented it in `README.md`.
- **Checks run:**
  - `venv/bin/ruff check . && venv/bin/ruff format --check .`: Passed (`0` errors, `78` files formatted).
  - `venv/bin/pytest`: `69` passed, `16` skipped (`@pytest.mark.db` tests skipped because local PostGIS container is stopped).
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (`eslint`, `tsc -b`, `6/6` Vitest tests, Vite build in `125ms`).
  - `alembic upgrade 7384f0f9b0bf:c4e8f2a19b07 --sql` & `python -m compileall -q .`: Passed.
- **Open items / Hand-off:**
  - Review Alembic migration `c4e8f2a19b07` and start Docker Desktop (`docker compose up -d db && alembic upgrade head` on both `disaster_db` and `disaster_test_db`), then run `REQUIRE_DB=1 pytest`.

---

## Phase 7 Details (Public/Team Separation, Security, Accessibility & Bilingual Readiness)

- **Date:** 2026-12-02
- **Status:** `done`
- **What changed:**
  - **Server Security, Auth Hardening & Rate Limiting (`backend/app/core/rate_limit.py`, `backend/app/core/config.py`, `backend/app/main.py`, `backend/app/routes/predict.py`, `backend/app/routes/assessments.py`, `backend/app/routes/system.py`, `backend/app/services/flood_service.py`, `backend/app/services/landslide_service.py`, `.env.example`):**
    - Protected `POST /api/landslide/predict`, `POST /api/assessments/{id}/exposure`, and `GET /api/system/info` with `verify_team_member` (`401 Unauthorized` when unauthenticated).
    - Added thread-safe sliding-window `RateLimitMiddleware` enforcing separate public (`RATE_LIMIT_PUBLIC_RPM=120`) and mutation (`RATE_LIMIT_MUTATION_RPM=20`) limits with standard `429 RATE_LIMIT_EXCEEDED` and `Retry-After` responses.
    - Scrubbed `result_path`, `published_by`, `withdrawn_by`, internal file paths, and device/checkpoint paths from unauthenticated API responses; added safe `GET /api/public/config` for non-sensitive public configuration.
    - Regenerated `docs/openapi.json`.
  - **Team Admin Area & Bilingual Hindi Human-Review State (`backend/app/routes/admin.py`, `backend/app/schemas/admin.py`, `backend/app/services/official/translations.py`, `backend/app/content/translations.json`):**
    - Added `POST /api/admin/auth/verify`, `GET /api/admin/overview` (database/model diagnostics, workflow counts, external source health, server event logs), `GET /api/admin/translations/hi`, and `POST /api/admin/translations/hi/approve`.
    - Stored machine-drafted Hindi UI copy marked `review_status="needs_human_review"` and `published=false`, keeping it unpublished on public UI until explicitly approved by a team reviewer.
  - **Public Page Separation, Accessibility & Team Portal UI (`frontend/src/App.tsx`, `Layout.tsx`, `Navbar.tsx`, `Footer.tsx`, `Dashboard.tsx`, `FloodPage.tsx`, `HistoryPage.tsx`, `MapPage.tsx`, `SystemInfoPage.tsx`, `AdminPage.tsx`, `AssessmentResultView.tsx`, `SystemStatusContext.tsx`, `lib/i18n.tsx`, `styles/theme.css`):**
    - Removed upload forms, backend/DB status, and assessment counts from public `/` and `/flood`.
    - Updated `Dashboard.tsx` to enforce `OBSERVATION_STALENESS_DAYS` warning (`"No recent observation for this area. This does not mean the area is safe."`), display published water & exposure figures, and include a text summary alongside the map overlay.
    - Updated `FloodPage.tsx` to render published observations, non-color-alone legend swatches, GeoJSON downloads prominently with GeoTIFF rasters under `<details>Advanced downloads</details>`, and NDMA/IMD flood safety guidance.
    - Added `/admin` (`AdminPage.tsx`) with server-verified login, flood upload, Copernicus Sentinel-1 fetch, OSM sync, review/publish queue, source health, logs, and Hindi review controls.
    - Added `EN | हिन्दी` toggle, skip-to-content link, `:focus-visible` outlines, mobile-first stacking CSS, and a map text summary panel on `MapPage.tsx`.
- **Checks run:**
  - `REQUIRE_DB=1 venv/bin/pytest`: Passed (`113` of `113` tests passed, including 5 new Phase 7 tests in `tests/backend/test_phase7_security_and_admin.py` and `tests/test_api_docs.py`).
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (`eslint`, `tsc -b`, `31/31` Vitest tests across `6` files including `Phase7PublicAdmin.test.tsx`, and clean Vite build).
  - `venv/bin/ruff check . && venv/bin/ruff format --check .`: Passed (`0` errors across `96` Python files).

---

## Phase 6 Details (Official Information, Safety & Verified Helplines)

- **Date:** 2026-12-02
- **Status:** `done`
- **What changed:**
  - **Server-Side NDMA SACHET CAP/RSS Integration (`backend/app/services/official/sachet.py`, `backend/app/routes/official.py`, `backend/app/schemas/official.py`, `backend/app/core/config.py`, `backend/app/core/areas.py`, `requirements.txt`):**
    - Added `defusedxml>=0.7.1` for safe XML parsing of NDMA SACHET RSS (`https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml`) and CAP 1.2 documents (`FetchXMLFile?identifier=...`).
    - Implemented thread-safe `SachetFeedCache` with mandatory `If-None-Match` ETag header support and `304 Not Modified` handling, expiry filtering, CAP `Update`/`Cancel` reference supersession, and monitored-area matching (keyword + CAP `<polygon>`/`<circle>` bbox overlap).
    - Kept official CAP headline, description, and instruction wording verbatim, and ensured feed failures explicitly return `feed_status="unavailable"` with diagnostic error + official link (never `"No alerts"`).
    - Mounted `GET /api/official/alerts` and `GET /api/official/info` in `backend/app/main.py` and regenerated `docs/openapi.json`.
  - **Verified Helplines, Portal Links & Offline Safety Guides (`backend/app/content/safety_helplines.json`, `frontend/src/data/officialInfo.json`):**
    - Added versioned official content with `source_url`, `last_checked` (`2026-11-30`), and `review_status` covering only verified helplines (`112`, `1079`, `108`, `101`, `100`, `+91-11-26701728`; unverified pending numbers `1070`, `1077`, `1078` omitted), link-only official portals (IMD APIs, CWC FloodWatch India Android/iOS apps, GSI Bhusanket), and NDMA/IMD safety summaries (`Floods`, `Urban floods`, `Landslides`) labeled `"Summarised from ..."`.
  - **Frontend Emergency UI, Offline Pages & Date Formatting (`frontend/src/components/Layout.tsx`, `Navbar.tsx`, `Footer.tsx`, `Dashboard.tsx`, `AlertsPage.tsx`, `SafetyPage.tsx`, `HelplinesPage.tsx`, `AboutPage.tsx`, `App.tsx`, `lib/formatDate.ts`, `styles/theme.css`):**
    - Added persistent red top bar (`Emergency? Call 112. NIRVYX is not an official warning service.`) on every route and student non-government disclaimer in footer and About page.
    - Added `/alerts`, `/safety`, `/helplines`, and `/about` routes; `/safety` and `/helplines` read local bundled `officialInfo.json` so they render cleanly offline without backend, DB, or map connectivity.
    - Updated `Dashboard.tsx` to lead with the Official alerts card and format timestamps in IST (`Asia/Kolkata`, e.g., `"30 Nov 2026, 1:50 PM IST"`).
- **Checks run:**
  - `REQUIRE_DB=1 venv/bin/pytest`: Passed (`108` of `108` tests passed, including 5 new Phase 6 tests in `tests/backend/test_phase6_official_info.py` and OpenAPI contract test `tests/test_api_docs.py`).
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (`28` of `28` Vitest tests passed across 5 files, including 4 new tests in `frontend/src/test/Phase6OfficialInfo.test.tsx`, plus clean ESLint, `tsc -b`, and Vite production build).
  - `venv/bin/ruff check . && venv/bin/ruff format --check .`: Passed (`0` errors across 90 Python files).
- **Notes / Open items:**
  - Branch `feat/phase-6-official-info` was branched from unmerged `feat/phase-5-real-osm-exposure` (`bc2ab30`, open PR #18).

---

## Phase 5 Details (Exposure from Real Map Data)

- **Date:** 2026-12-02
- **Status:** `done`
- **What changed:**
  - **Database Schema & Migration:**
    - Added `extract_date` and `extract_provider` columns to `GeoFeatureModel` and `ExposureLayerSummaryModel` (`backend/app/database/models.py`).
    - Created and applied Alembic migration `7384f0f9b0bf_add_osm_extract_metadata.py` to both `disaster_db` and `disaster_test_db`, and regenerated `database/schema/schema.sql`.
  - **Real OpenStreetMap Extraction & Production DB Import (`backend/app/services/geospatial/osm_extract.py`, `layers.py`, `routes/layers.py`, `scripts/fetch_osm.py`):**
    - Implemented Overpass API extractor with identifying `User-Agent`, mirror fallback (`overpass-api.de`, `overpass.kumi.systems`, `maps.mail.ru`), `osm3s.timestamp_osm_base` parsing into `extract_date`, `shapely.ops.linemerge`+`polygonize` assembly for administrative relations, and facility tagging (`hospital`, `school`, `emergency`, `bridge`, `power`).
    - Batched PostGIS upserts (`batch_size=1000`) to handle large real OSM extracts cleanly.
    - Protected `POST /api/layers` and added `POST /api/layers/sync-osm` behind `verify_team_member` (`X-Team-Key`).
    - Purged the `11` legacy synthetic/smoke rows from `disaster_db.geo_features` and deleted the 5 synthetic GeoJSON files from `data/raw/osm/`.
    - Downloaded and imported real OpenStreetMap extracts via Overpass API for both **Bhopal** (`data/raw/osm/bhopal/`: `224,257` features) and **Narmadapuram** (`data/raw/osm/narmadapuram/`: `5,086` features), resulting in **229,342** deduplicated real OSM features in `disaster_db` (`buildings`: 178,471; `roads`: 49,263; `infrastructure`: 1,389; `settlements`: 206; `admin_boundaries`: 13).
  - **Non-Permanent Water Potential Exposure (`backend/app/services/geospatial/exposure.py`, `schemas/exposure.py`, `schemas/layer.py`):**
    - Updated `exposure.py` to filter flood `mask.geojson` strictly to `water_class == "inundated_water"` (water outside usual water bodies), excluding `water_class == "permanent_water"` features.
    - Added `OSM_ODBL_ATTRIBUTION`, `OSM_COMPLETENESS_NOTE`, `hazard_scope`, per-layer `extract_date` / `extract_provider`, and `facility_counts` to `ExposureReport` and `ExposureLayerSummary`.
  - **Frontend & Tile Policy Compliance (`frontend/index.html`, `MapPage.tsx`, `ExposurePage.tsx`, `SystemInfoPage.tsx`, `lib/api.ts`, `types/api.ts`):**
    - Added `<meta name="referrer" content="strict-origin-when-cross-origin" />` to satisfy OSM tile server `Referer` policy and updated `BASE_TILE_URL` to `https://tile.openstreetmap.org/{z}/{x}/{y}.png` with explicit ODbL 1.0 attribution links.
    - Updated `ExposurePage.tsx` to label all metrics **"Potential exposure"**, display **"No data"** (never `0`) on empty/missing layers, show extract dates, ODbL 1.0 attribution, `"OpenStreetMap may be incomplete"`, facility breakdown badges, and a team-only OSM extract sync trigger.
- **Checks run:**
  - `REQUIRE_DB=1 venv/bin/pytest`: Passed (`103` of `103` tests green, including 3 new Phase 5 tests in `tests/backend/test_phase5_osm_exposure.py`).
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (`24` of `24` Vitest tests green, clean Vite build).
  - `venv/bin/ruff check .` & `venv/bin/ruff format --check .`: Passed (`0` errors across 86 files).
  - Real Overpass download & import (`Bhopal` + `Narmadapuram`): Verified `229,342` live features in `disaster_db.geo_features` with extract timestamps `2026-12-02T04:24:18Z`–`06:32:50Z`.

---

## Phase 4 Details (Real Satellite Data Ingestion & Review Workflow)

- **Date:** 2026-12-02
- **Status:** `partial` (Code, migration, security, and offline test suite complete; live Copernicus Data Space download and same-scene GEE S1_GRD parity comparison pending `COPERNICUS_CLIENT_ID` / `COPERNICUS_CLIENT_SECRET` credentials)
- **What changed:**
  - **Configurable Monitoring Areas (`backend/app/core/areas.py`):**
    - Configured monitoring areas starting with Bhopal, Madhya Pradesh (`bbox=(77.20, 23.10, 77.55, 23.35)`) and Narmadapuram, overridable via `MONITORED_AREAS_JSON`.
  - **Team Authentication & Access Control (`backend/app/core/auth.py`, `backend/app/routes/assessments.py`, `backend/app/routes/predict.py`):**
    - Added `TEAM_API_KEY` authentication (`X-Team-Key` header / Bearer token) and `UnauthorizedError` (HTTP 401).
    - Locked down manual upload (`/api/flood/predict`) as a team-only tool requiring mandatory `acquisition_time`.
    - Enforced publication isolation across `/api/assessments`, `/api/assessments/{id}`, `/overlay.png`, `/mask.geojson`, `/files/{kind}`, `/exposure`, and `/exposure.geojson` (unpublished `pending_review`/`withdrawn` items return 404 to unauthenticated public callers).
  - **Copernicus Data Space Sentinel Hub Integration (`backend/app/services/satellite/copernicus.py`, `backend/app/routes/satellite.py`):**
    - Implemented OAuth2 client credentials authentication via `COPERNICUS_CLIENT_ID` and `COPERNICUS_CLIENT_SECRET`.
    - Catalog API search for Sentinel-1 IW GRD dual-polarisation (`VV+VH`) scenes.
    - Process API download requesting mandatory orthorectification (`orthorectify: True`, `demInstance: "COPERNICUS_30"`), `backCoeff: "SIGMA0_ELLIPSOID"`, `resolution: "HIGH"`, and 10m ground resolution (`resx: 10, resy: 10`) in dynamically estimated UTM coordinates with automatic sub-tiling under Sentinel Hub's 2500px limit.
    - Converts linear backscatter power to decibels via $10\cdot\log_{10}(\text{power})$, masking non-positive/non-finite nodata to `NaN`.
    - Deduplicates scenes by checking existing `product_id` records, halts cleanly on HTTP 429 quota limits, and logs failures without reusing stale results.
    - Automatically injects Copernicus attribution: *"Contains modified Copernicus Sentinel data [2026] processed by NIRVYX"*.
    - Added server-side multi-area job `run_satellite_fetch_job` and CLI script `scripts/fetch_satellite_job.py`, gated behind `COPERNICUS_BACKSCATTER_VERIFIED=True` and `SATELLITE_AUTOMATION_ENABLED=True` (both default `False`).
    - Added `scripts/verify_sentinel1_match.py` to compare Sentinel Hub output against a reference GEE S1_GRD GeoTIFF before enabling automation.
  - **Database Migration & Publication Review Workflow:**
    - Autogenerated & applied Alembic migration `794b3a442ab3_add_satellite_metadata_and_publication_.py` adding `publication_status`, `product_id`, `orbit_direction`, `processing_settings`, `area_id`, `published_at`, `published_by`, `withdrawn_at`, `withdrawn_by`, `withdrawal_reason`, and `copernicus_credit` to `assessments`.
    - Applied migration to both `disaster_db` and `disaster_test_db`, and regenerated `database/schema/schema.sql`.
    - Added `POST /api/assessments/{id}/publish` and `POST /api/assessments/{id}/withdraw` team-only endpoints.
    - Added `GET /api/satellite/areas` and `POST /api/satellite/fetch` endpoints in `backend/app/routes/satellite.py` and regenerated `docs/openapi.json`.
  - **Frontend Updates (`frontend/src/`):**
    - Updated `types/api.ts` and `lib/api.ts` with satellite metadata, user-supplied `X-Team-Key` interceptor (no hardcoded secret fallback in frontend bundle), review actions, and satellite fetch endpoints.
    - Updated `AssessmentResultView.tsx` with publication status badge, Publish/Withdraw review actions, Sentinel-1 product/orbit metadata, and Copernicus attribution notice.
    - Updated `FloodPage.tsx` with Team Access key input, Automated Copernicus Sentinel-1 Fetch panel, and required `acquisition_time` on manual upload.
    - Updated `Dashboard.tsx` and `MapPage.tsx` with area filter and the notice: *"No recent observation for this area. This does not mean the area is safe."* when no published observations exist.
- **Checks run:**
  - `REQUIRE_DB=1 venv/bin/pytest`: Passed (100 of 100 tests green, including 10 new tests in `tests/backend/test_phase4_satellite_and_auth.py`).
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (24 of 24 Vitest tests green, clean Vite build).
  - `venv/bin/ruff check .` & `venv/bin/ruff format --check .`: Passed (0 errors across 83 files).
- **Open items:**
  - Set `COPERNICUS_CLIENT_ID` and `COPERNICUS_CLIENT_SECRET` in `.env`, run `scripts/verify_sentinel1_match.py` on a real Sentinel-1 scene over Bhopal vs GEE `COPERNICUS/S1_GRD`, and enable `COPERNICUS_BACKSCATTER_VERIFIED=True` / `SATELLITE_AUTOMATION_ENABLED=True` only once parity is confirmed.

---

## Phase 3 Details (Flood Model Correctness & Real Geospatial Baselines)

- **Date:** 2026-12-01
- **Status:** `done`
- **What changed:**
  - **Input Validation Hardening (`backend/app/services/input_validation.py`):**
    - Linear backscatter rejection: Verifies Sentinel-1 backscatter is logarithmic (dB, typically -35 to 0 dB). Inputs with positive minima or medians (linear power) are rejected with HTTP 422 `INVALID_INPUT`.
    - Mostly-invalid scene rejection: Enforces a minimum 10% valid pixel threshold. Rasters with < 10% valid pixels are rejected with HTTP 422 `INVALID_INPUT`.
    - Enforced file size checks against `MAX_UPLOAD_MB` (200 MB) with HTTP 413 `FILE_TOO_LARGE`.
    - Enforced affine transform singularity check (rejecting singular/degenerate transforms).
  - **Permanent Water Masking (JRC Global Surface Water):**
    - Configured `PERMANENT_WATER_OCCURRENCE_THRESHOLD = 80` (values 0–100%, Pekel et al. 2016) in `backend/app/core/config.py` and `.env.example`.
    - Created `backend/app/services/geospatial/permanent_water.py`: Warps/samples JRC GSW occurrence data (30m) to the target scene grid.
    - Integrated baseline occurrence GeoTIFF `data/permanent_water/jrc_gsw_occurrence_bhopal.tif` for the Bhopal region.
    - In `backend/app/services/geospatial/outputs.py`, separated detected water into:
      - Permanent water (`perm_water_mask`) with attribution *"Source: EC JRC/Google (Pekel et al. 2016)"*.
      - Water outside usual water bodies (`inundated_water_mask`) representing potential inundation.
      - Total detected surface water (`all_water_area_m2`).
    - Multi-class RGBA `overlay.png`: Renders permanent water in deep cyan/teal `(0, 168, 204, 180)` and inundated water in vivid alert blue `(30, 144, 255, 230)`.
  - **Dynamic Per-Scene UTM Projection:**
    - Updated `outputs.py` to derive the accurate UTM projection per scene using `gdf_4326.estimate_utm_crs()`, rather than assuming fixed EPSG:32643.
    - Added unit tests in `tests/backend/test_phase3_flood_model.py` verifying scenes in UTM zones 42, 43, 44, and 45.
  - **Usable Data Coverage:**
    - Added `usable_data_percent = round((valid_pixels / total_pixels) * 100, 2)` to assessment summaries and metadata.
    - Ensured no-data (255) pixels are strictly never counted as dry land.
  - **Sen1Floods11 Held-out Test Evaluation:**
    - Created `scripts/evaluate_flood_model.py` to evaluate Sen1Floods11 chips ignoring label -1, calculating IoU, Precision, Recall, FP, FN, TP, TN.
    - Generated `docs/flood_model_evaluation.json`: Per NIRVYX honesty guidelines, recorded `"accuracy_figure_published": false` because the exact training split used by model author (Ayush Gupta) is unrecorded and chips are not committed.
  - **Frontend Enhancements:**
    - Updated `AssessmentResultView.tsx`: Displays usable data percentage, separate cards for inundated water, permanent water, and total water, and JRC GSW attribution banner.
    - Updated `FloodPage.tsx`: Input requirements updated with linear power rejection, 10% valid data minimum, and JRC baseline separation notes.
    - Updated `MapPage.tsx`: Updated legend to show "Water outside usual water bodies" and "Permanent water (JRC GSW)".
    - Updated `SystemInfoPage.tsx`: Added JRC Global Surface Water to data sources and model verification notes.
- **Checks run:**
  - `REQUIRE_DB=1 pytest`: Passed (90 of 90 tests green, including 5 new Phase 3 tests).
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (all 24 Vitest tests green, build succeeded).
  - `ruff check .` & `ruff format --check .`: Passed (0 errors, 75 files formatted).
  - `python scripts/evaluate_flood_model.py`: Executed cleanly, output saved to `docs/flood_model_evaluation.json`.

---

## Phase 2 Details (Complete Mock Removal & Production Database Purge)

- **Date:** 2026-12-01
- **Status:** `done`
- **What changed:**
  - **Database Backup & Purge:**
    - Performed complete custom-format backup of `disaster_db` to `/tmp/nirvyx_backup_phase2.dump`.
    - Purged all 11 mock and smoke-test assessment records (`edf591d7...`, `4f86e367...`, `bccfcdd9...`, `7ebe12a5...`, `b72d12bd...`, `1e72db84...`, `e72df4a3...`, `add13a0b...`, `da3472bf...`, `bbb2dab2...`, `07f4f045...`) and 11 corresponding dataset records.
    - Cleared all leftover result folders and files in `results/flood/`, `results/landslide/`, and `results/uploads/` (preserving `README.md` files).
  - **Schema & Migration:**
    - Autogenerated and executed Alembic migration `fa27fbcc1e04_remove_is_mock_columns.py` dropping `is_mock` from `assessments` and `models` tables, and updating model uniqueness to `(hazard_type, version)`.
    - Regenerated `database/schema/schema.sql` and applied migration to `disaster_test_db`.
  - **Backend Mock Infrastructure Removal:**
    - Deleted `backend/app/services/mock_predictors.py`.
    - Removed `MODEL_MODE` configuration setting from `backend/app/core/config.py`.
    - Removed mock predictors and mock branching logic from `backend/app/services/flood_service.py` and `landslide_service.py`.
    - Removed `is_mock` from `AssessmentModel`, `MLModel`, `repository.py`, and `schemas/assessment.py`.
    - Predictions now route exclusively to certified real model pipelines; missing checkpoints return clean HTTP 503 `MODEL_UNAVAILABLE` errors without creating database rows.
  - **Frontend Mock UI Cleanup:**
    - Deleted `frontend/src/components/MockBadge.tsx`.
    - Removed `MockBadge` imports and renders across `AssessmentResultView.tsx`, `Dashboard.tsx`, `HistoryPage.tsx`, and `MapPage.tsx`.
    - Removed "Mode" column from Dashboard and History tables.
    - Removed `.mock-badge` and `.status-badge.mock` styles from `frontend/src/styles/theme.css`.
    - Removed `'mock'` from model statuses in `frontend/src/types/api.ts`.
  - **Landslide Availability & Guidance:**
    - Updated `frontend/src/pages/LandslidePage.tsx` to prominently show: *"Satellite landslide assessment is not yet available"* without publishing uncertified results or presenting an active upload form.
    - Added link to official Geological Survey of India (GSI) Bhusanket portal.
    - Added comprehensive landslide safety guidance summarized from official NDMA Do's and Don'ts (Prepare, Warning signs, During, After).
  - **Automated Guard & CI Check:**
    - Added CI check in `.github/workflows/ci.yml` verifying zero mock or demo patterns appear in production code outside test folders.
- **Checks run:**
    - `REQUIRE_DB=1 pytest`: Passed (85 of 85 tests green).
    - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (all 24 Vitest tests green, build succeeded in 155ms).
    - `ruff check .` & `ruff format --check .`: Passed (0 errors, 72 files formatted).
    - CI Mock Guard Check: Passed (0 mock references found in production modules).

---

## Step 13 Details (System Integration & Hardcoded Data Removal)

- **Date:** 2026-11-30
- **Status:** `done`
- **What changed:**
  - **Part A (Stack Startup & Verification):**
    - Verified runtime dependencies: Python 3.12.16, Node v24.22.3, Docker 29.9.3. Installed `scikit-learn>=1.4.0` in `venv` from `requirements-ml.txt`, executed `npm ci` in `frontend/`.
    - Generated `frontend/.env` with `VITE_API_BASE_URL`.
    - Started Docker Compose PostGIS 3.4 database service (`nirvyx-postgis`). Verified schema with `alembic upgrade head` and `alembic check` ("No new upgrade operations detected"). Verified all 7 application tables in PostGIS.
    - Verified backend API `/api/health` and `/api/system/info`.
  - **Part B (Flood Model Integration & Bug Fixes):**
    - Fixed padding bug in `backend/app/services/flood_service.py`: changed small raster padding from `-25.0` to `np.nan` so padded border pixels are properly treated as nodata by Sentinel-1 preprocessing, avoiding edge probability distortion.
    - Implemented tiled inference in `flood_service.py` for rasters $>512\times 512$: $512\times 512$ sliding window tiles with 64-pixel overlap and tapered linear blending weight, merging probabilities before thresholding with 100% nodata preservation.
    - Added `FLOOD_MODEL_VERSION` setting (default `v2`) to `backend/app/core/config.py` and passed to `create_predictor()`.
    - Synchronized applied and stored thresholds: dynamically retrieved from model config (`0.35` for v2, `0.45` for v1) and persisted in assessment summaries and metadata.
    - Added Sentinel-1 band order check in `backend/app/services/input_validation.py`: files explicitly labeled with non-(VV, VH) descriptions are rejected with HTTP 422 `INVALID_INPUT`; files without descriptions default to the contract.
    - Added relative checkpoint path resolution against `REPO_ROOT` and verified `ready` status actually loads model weights into memory.
    - Sanitized checkpoint paths in metadata to be relative to `REPO_ROOT` or filename.
    - Contract checker `scripts/check_predictor.py` passed 100% for `models/best_unet_v2.pth`.
  - **Part C (Landslide Model State):**
    - Confirmed `landslide/predict.py` and weights are pending delivery from Akshay Ujjwal.
    - Ensured backend cleanly returns HTTP 503 `MODEL_UNAVAILABLE` without creating database records or leaking temporary files.
    - Frontend reflects landslide model as "not connected" and disables form submission.
  - **Part D (Hard-Coded Data Removal):**
    - Removed hardcoded database password from `alembic.ini`; updated `database/migrations/env.py` to validate `DATABASE_URL` from environment or `.env` and fail with explicit `RuntimeError` if unset.
    - Converted hardcoded map center (`[23.2599, 77.4126]`) and zoom (`12`) in `frontend/src/pages/MapPage.tsx` to configurable environment variables (`VITE_MAP_DEFAULT_LAT`, `VITE_MAP_DEFAULT_LNG`, `VITE_MAP_DEFAULT_ZOOM`) with documented defaults in `frontend/.env.example`.
    - Cleared default data source text `'OpenStreetMap contributors'` in `frontend/src/pages/ExposurePage.tsx` to empty string `''`, requiring explicit user input.
    - Removed leftover emoji prefix in `MapPage.tsx` (`Mock prediction`).
  - **Part E (Connection Verification & Automated Testing):**
    - Executed `scripts/smoke_test.py`: 28/28 checks passed against live server and PostGIS database.
    - Added unit and regression tests in `tests/backend/test_pipelines.py` covering band order rejection, band order acceptance, NaN padding, and tiled inference.
- **Checks run:**
  - `REQUIRE_DB=1 pytest`: Passed (86 of 86 tests passed in 13.55s, including real_model tests).
  - `python scripts/smoke_test.py`: Passed (28 of 28 checks passed).
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (24/24 Vitest tests passed, production bundle built in 283ms).
  - `ruff check .` & `ruff format --check .`: Passed (0 errors, 72 files formatted).
- **Open items / Hand-off:**
  - Akshay Ujjwal must deliver the landslide model weights and `landslide/predict.py`.

---

## Step 11 Details (Flood Model Integration)

- **Date:** 2026-11-30
- **Status:** `done`
- **What changed:**
  - Integrated teammate Ayush Gupta's flood segmentation model pipeline from PR #12:
    - `flood/models/unet.py`: 4-level U-Net architecture for Sentinel-1 dual-polarization water segmentation.
    - `flood/models/loader.py`: Safe PyTorch checkpoint loader using `weights_only=True`.
    - `flood/preprocessing/sentinel1.py`: Band normalization (VV/VH clipping and z-score standardisation) generating 3-channel model input with pixel validity channel.
    - `flood/inference/predictor.py`: `FloodPredictor` engine producing water probability maps, thresholded masks, and metadata.
    - `flood/predict.py`: Public prediction interfaces `create_predictor` and `predict`.
    - `tests/flood/`: Comprehensive unit test suite covering configuration, checkpoint loading, output writing, prediction shapes/ranges, and preprocessing (33 passing unit tests).
  - Backend Service Adapter (`backend/app/services/flood_service.py`):
    - Adapted `load_flood_model()` to lazily initialize Ayush's `FloodPredictor` via `create_predictor()` while preserving compatibility with `CONTRACTS.md` Section 5.
    - Adapted `run_flood_prediction()` to route array inference through `model.predict_array()` when `MODEL_MODE=real`, mapping model metadata to standard contract envelopes.
    - Preserved mock prediction mode (`MODEL_MODE=mock`) for offline testing.
    - Preserved PostGIS database storage, GeoJSON polygon vectorization, PNG overlays, and exposure analysis pipeline.
  - Predictor Contract Validation (`scripts/check_predictor.py`):
    - Updated contract checker to support `create_predictor()` and `predict_array()`.
- **Checks run:**
  - `pytest tests/flood/`: Passed (33 of 33 tests passed).
  - `MODEL_MODE=real pytest tests/backend/test_api.py`: Passed (10 of 10 tests passed).
  - `pytest tests/test_health.py tests/test_api_docs.py`: Passed (3 of 3 tests passed).
  - `ruff check .` & `ruff format --check .`: Passed (0 lint errors, 72 files formatted).
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (all 24 frontend tests passed, bundle built in 126ms).
- **Open items / Hand-off:**
  - Awaiting Akshay's landslide model checkpoint delivery.

---

## Step 12 Details

- **Date:** 2026-11-30
- **Status:** `done`
- **What changed:**
  - Interface Visual Restraint & Typography:
    - Replaced marketing theme, gradients, glassmorphism, orbit SVGs, decorative halos, and hover lifts with a restrained engineering interface.
    - Flat background (`#f8fafc`), maximum border radius 4px, thin solid borders (`#e2e8f0`), single subtle shadow.
    - System font stack; removed external Google Fonts links in `index.html` and `theme.css`.
    - Removed all emoji and symbol prefixes (🛰️, 🌊, ⛰️, 📋, ⚙️, 🗺️, 📊, 🎯, ⚠️, ℹ️, ▶, ⬇, ↻, 🔄, ●, ◎, →, ←, ✓) across all pages and buttons.
    - Sentence case applied across headings and buttons.
  - False or Hardcoded Information Fixed:
    - Navbar connection status: Replaced hardcoded "Backend connected" and pulsing dot with dynamic indicator driven by `/api/health` via shared `SystemStatusProvider` (`checking`, `connected`, `unreachable`).
    - Navbar: Removed non-functional user profile button and redundant "EPICS Phase I, VIT Bhopal" badge.
    - Dashboard: Eliminated hardcoded "TLS 1.3", latency values, "PostGIS Spatial Engine active", "Across 6 disaster monitoring sectors", "India disaster monitoring sectors", "India AOIs", "verified hazard footprints/boundaries", "orbital", and "Step 11 Pending".
    - Dashboard: Replaced hardcoded "● Operational" and "PRODUCTION NEURAL PIPELINE ACTIVE" with actual model status (**Ready**, **Mock**, **Not connected**).
    - Failure state handling: Failed count or list requests show "Unavailable" instead of `0` or "No assessments yet".
    - Model availability handling: When a model status is `unavailable`, form displays "The flood model is not connected yet." (or landslide) and disables the submit button. Form enables automatically when status is `ready` or `mock`.
    - Dynamic limits: `FloodPage` and `LandslidePage` read upload size and pixel limits dynamically from `/api/system/info`, falling back to server validation if unavailable.
    - Accessible file inputs: Replaced non-interactive fake dropzones with standard, accessible, keyboard-focusable file inputs.
    - Exposure downloads: Replaced hardcoded `http://127.0.0.1:8000` with configured `API_BASE_URL` from `lib/api.ts`.
  - Component Cleanup:
    - Dashboard reduced to exactly 3 blocks: (1) Assessment counts, (2) System status, (3) Recent assessments table with link to History.
    - Removed duplicate disclaimers; kept exact required two-sentence disclaimer in `Footer.tsx` and server disclaimer next to exposure results.
    - `ErrorAlert`: Cleaned up to show error message only, removing `[CODE]` prefixes and raw JSON while preserving invalid feature lists and `×` dismiss button.
    - Cleaned up `AssessmentResultView` and `AssessmentDetailPage` by removing leftover dark theme background colors (`rgba(15, 23, 42, 0.4)`), renaming "Hazard Fraction" to "Area detected (% of valid pixels)", and removing UTM metric projected area hint.
    - Deleted unused files `frontend/src/pages/PlaceholderPage.tsx` and `frontend/public/icons.svg`.
  - Automated Tests:
    - Updated assertions across `App.test.tsx`, `DashboardPages.test.tsx`, and `MapPage.test.tsx` for new plain text and structure.
    - Added comprehensive test suite `frontend/src/test/Step12Cleanup.test.tsx` verifying:
      1. Navbar shows unreachable when health endpoint fails.
      2. Unavailable model shows "not connected" and disables submit.
      3. `ready` status enables submit.
      4. Failed count request displays "Unavailable", not `0`.
      5. Exposure download URL uses the configured API base URL.
- **Checks run:**
  - `cd frontend && npm run lint`: Passed (0 errors, 0 warnings).
  - `cd frontend && npm run typecheck`: Passed (tsc cleanly exited 0).
  - `cd frontend && npm test -- --run`: Passed (24 of 24 tests passed across 4 test suites).
  - `cd frontend && npm run build`: Passed (production client bundle generated in 126ms).
  - Forbidden strings audit in `frontend/src`: Zero occurrences of `TLS`, `orbital`, `Step 11`, `susceptibility` (outside explicit CONTRACTS comment in `types/api.ts`), and `127.0.0.1` appears strictly in `lib/api.ts`.
  - Backend checks: `./venv/bin/ruff check .` & `./venv/bin/ruff format --check .` (0 errors, 55 files formatted).
  - Backend tests: `pytest` passed (13 of 13 tests passed in 1.73s).
- **Open items / Hand-off:**
  - Step 11 (`model/step-11-real-models`) remains pending for real model checkpoints.

---

## Step 10 Details

- **Date:** 2026-11-29
- **Status:** `done`
- **What changed:**
  - Root Documentation (`README.md`):
    - Updated project status to reflect full functional platform with mock model pipelines.
    - Added high-level system architecture flowchart and component breakdown.
    - Added quick start guide with links to comprehensive setup docs.
    - Added complete documentation index linking all system guides.
    - Retained title, university details, limitations, and team ownership table; saved without BOM.
  - Setup & Troubleshooting Guide (`docs/SETUP.md`):
    - Authored comprehensive guide for macOS and Windows PowerShell (marked untested).
    - Detailed steps for Python venv, dependencies, `.env` configuration, Docker Compose PostGIS setup, Alembic migrations, frontend setup, sample data generation, and troubleshooting.
  - API Reference & OpenAPI Export:
    - Exported machine-readable OpenAPI 3.1 specification to `docs/openapi.json`.
    - Added regression test `tests/test_api_docs.py` to prevent schema drift.
    - Authored `docs/API.md` with complete request and response examples for all 17 REST endpoints, standard error envelopes, and HTTP status codes.
  - Database Architecture Guide (`docs/DATABASE.md`):
    - Documented PostgreSQL 16 + PostGIS 3.4 schema, Mermaid entity-relationship diagram, table definitions, spatial indexes (`GiST`), PostGIS queries, and Alembic migrations.
  - System Architecture Guide (`docs/ARCHITECTURE.md`):
    - Documented multi-tier full-stack architecture with component responsibilities, Mermaid architecture diagrams, and end-to-end data flow sequence diagram.
  - Geospatial & Exposure Methodology (`docs/GEOSPATIAL.md`):
    - Detailed coordinate reference systems (CRS), raster reprojection to Web Mercator (EPSG:3857), transparent `overlay.png` rendering, vector polygonization, local UTM metric exposure calculations, and OpenStreetMap attribution.
  - Deliverables Matrix (`docs/DELIVERABLES.md`):
    - Compiled status, implementation evidence, file locations, and verification checks for all 13 core deliverables.
    - Confirmed model integration status as "pipeline ready, awaiting model checkpoint" pending Step 11.
  - Module Documentation:
    - Updated `backend/README.md`, `frontend/README.md`, `database/README.md`, `docs/README.md`, and `CONTRIBUTING.md`.
    - Refactored `tests/backend/test_api.py` to use an isolated test app instance to avoid test router pollution.
- **Checks run:**
  - Automated Markdown Link Resolver: Verified all local links across 43 markdown files resolved successfully.
  - `REQUIRE_DB=1 pytest --cov=backend`: Passed (50 of 50 tests passed in 4.56s, 83% statement coverage across `backend/`).
  - `python scripts/smoke_test.py`: Passed (all 15 live checks passed against running backend).
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (19/19 Vitest tests passed, 0 lint/type errors, production bundle built cleanly).
  - `ruff check .` & `ruff format --check .`: Passed (0 errors, 55 files formatted).
  - `pre-commit run --all-files`: Passed (all 10 hooks green).
- **Open items / Hand-off:**
  - Next step: Step 11 (`model/step-11-real-models`).

---

## Step 9 Details

- **Date:** 2026-11-29
- **Status:** `done`
- **What changed:**
  - Comprehensive Traceability Matrix (`docs/TESTING_REPORT.md`):
    - Mapped all functional areas (Backend, Database, Frontend, Integration) and mandatory test cases (valid inputs, unsupported formats, wrong channel counts, missing checkpoints, DB unavailability, invalid geometry, persistence) to automated tests.
    - Real-model items honestly marked "Not run — model not delivered" pending Step 11.
  - End-to-End System Smoke Test (`scripts/smoke_test.py`):
    - Automated 6-phase test suite covering backend health, diagnostic info, 8 negative error envelopes (415, 422, 409, 404), 3 hazard prediction pipelines (flood GeoTIFF, landslide GeoTIFF, landslide HDF5), database history persistence and filtering, reference layer import and spatial bounding box queries, and hazard exposure analysis with GIS asset downloads.
    - Added strict real-model distinction: verifies `is_mock` flag and refuses to treat mock results as real-model validation (fails if `--require-real-model` is specified in mock mode).
  - Security & Code Quality Auditing:
    - Fixed memory exhaustion vulnerability on oversized GeoJSON uploads in `backend/app/routes/layers.py` by replacing unbounded `await file.read()` with chunked streaming read (64KB chunks) with running byte count.
    - Audited path traversal (UUID parsing, whitelisted file kinds, isolated safe filenames).
    - Audited git history and confirmed zero secrets or credentials committed.
    - Verified strict CORS configuration in settings and tests.
    - Verified exception handling envelopes with zero stack traces leaked to clients.
    - Verified all file handles use Python `with` context managers.
    - Executed `pip-audit` (0 known vulnerabilities found) and `npm audit` (0 vulnerabilities found).
  - System Regression Tests (`tests/backend/test_system_cases.py`):
    - Added 9 regression tests covering oversized uploads (413), unreferenced raster protection (409), incomplete assessment protection (409), invalid file kind (404), missing artifacts (404), bounding box validation edge cases, and GeoJSON layer import validation.
  - Getting Started Verification (`README.md`):
    - Updated documentation with complete prerequisites, Python venv, `requirements-dev.txt`, Docker Compose PostGIS commands, Alembic migrations, frontend configuration, and test execution commands.
    - Verified clean setup via automated fresh clone in `/tmp/nirvyx-test-clone`.
- **Checks run:**
  - `REQUIRE_DB=1 pytest --cov=backend`: Passed (49 of 49 tests passed in 4.40s, 83% statement coverage across `backend/`).
  - `python scripts/smoke_test.py`: Passed (15/15 checks against real mode backend; 30/30 checks against mock mode backend; refusal to accept mock as real verified).
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (19/19 Vitest tests passed, 0 lint/type errors, production bundle built cleanly).
  - `ruff check .` & `ruff format --check .`: Passed (0 errors, 54 files formatted).
  - `pre-commit run --all-files`: Passed (all 10 hooks green).
  - `pip-audit`: Passed (0 vulnerabilities).
  - `npm audit`: Passed (0 vulnerabilities).
- **Open items / Hand-off:**
  - Next step: Step 10 (`docs/step-10-documentation`).

---

## Step 8 Details

- **Date:** 2026-11-29
- **Status:** `done`
- **What changed:**
  - Backend alignment (`backend/app/database/repository.py`):
    - Refined `model_to_response` to prioritize the exact reprojected grid `overlay_bounds` from `metadata.json` when available, ensuring pixel-perfect spatial alignment between the transparent raster overlay (`overlay.png`), vector mask polygons (`mask.geojson`), and sensor footprint boundary.
  - Frontend API Client (`frontend/src/lib/api.ts`):
    - Added `fetchLayerFeatures(layerType, bbox, limit)` with bounding box query support in EPSG:4326.
    - Added `fetchAssessmentMaskGeoJson(assessmentId)` and `fetchAssessmentExposureGeoJson(assessmentId)`.
    - Added `getExposureGeoJsonUrl(assessmentId)`.
  - Navigation & Deep Linking:
    - Updated `AssessmentResultView` (`frontend/src/components/AssessmentResultView.tsx`) with a dedicated "🗺️ View on Map" link for completed georeferenced assessments.
    - Updated `HistoryPage` (`frontend/src/pages/HistoryPage.tsx`) with a "Map" quick-action link for georeferenced entries.
    - Mounted `/map` route in `frontend/src/App.tsx` replacing the placeholder.
  - Interactive GIS Map Page (`frontend/src/pages/MapPage.tsx`):
    - Responsive Leaflet container with explicit viewport height (`calc(100vh - 170px)`, min 600px), centered near Bhopal (`[23.2599, 77.4126]`, zoom 12) with metric scale control.
    - Base TileLayer utilizing `VITE_MAP_TILE_URL` or default OpenStreetMap with visible attribution respecting tile usage policy.
    - Dynamic Assessment selector supporting both Flood and Landslide assessments, auto-selecting assessment from URL search query parameter (`?assessment=<id>`).
    - Exact `ImageOverlay` rendering passing `assessment.overlay_bounds` (`[[south, west], [north, east]]`) without manipulation.
    - Dynamic layer toggles: Raster Overlay with interactive opacity slider (10% to 100%), Vector Hazard Mask polygons (`mask.geojson`), and Footprint boundary.
    - Highlighted Exposed Features layer rendering overlap zones with popups safely stating potential exposure.
    - Coordinate Inspector: interactive map click listener placing circle markers and updating coordinate displays, with manual lat/lng coordinate inputs and "Go to Coordinates" camera panning.
    - OpenStreetMap Reference Layers (`roads`, `buildings`, `settlements`, `admin_boundaries`, `infrastructure`): debounced viewport querying (zoom level >= 13), with zoom advisory notice and viewport feature truncation warnings.
    - Non-georeferenced assessments handling: prominently identified in dropdown, disabled from map drawing, displaying an explanatory callout that spatial coordinates are absent.
    - Complete visual Map Legend and mandatory potential exposure disclaimer.
  - Unit and Integration Tests (`frontend/src/test/`):
    - Added `frontend/src/test/MapPage.test.tsx` (6 tests) verifying base OSM tile rendering, exact unchanged overlay bounds passing, refusal to draw non-georeferenced items, layer toggles and opacity slider, feature truncation warnings, and manual coordinate inspector.
    - Added map route test in `frontend/src/test/App.test.tsx`.
- **Checks run:**
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (19 of 19 tests passed, zero lint/type errors, production bundle built cleanly).
  - `./venv/bin/ruff check .`: Passed (0 errors).
  - `./venv/bin/ruff format --check .`: Passed (52 files formatted).
  - `./venv/bin/pytest -q`: Passed (16 passed, 24 DB-dependent tests skipped without Docker).
  - `./venv/bin/pre-commit run --all-files`: Passed (all hooks green).
- **Open items / Hand-off:**
  - Push `feat/step-8-map` and open PR to merge into `main`.
  - Next step: Step 9 (`test/step-9-system-testing`).

---

## Step 7 Details

- **Date:** 2026-11-29
- **Status:** `done`
- **What changed:**
  - TypeScript types synchronized with OpenAPI schema in `frontend/src/types/api.ts` (`Assessment`, `AssessmentsListResponse`, `ExposureReport`, `ExposureLayerSummary`, `ExposureFeature`, `SystemInfoResponse`, `LayerImportResponse`).
  - API Client (`frontend/src/lib/api.ts`):
    - Added `predictFlood` and `predictLandslide` with 120-second timeout, `onUploadProgress` callbacks, and unconstrained Content-Type allowing the browser to set multipart boundaries.
    - Added `fetchAssessments` with hazard and status filtering, `fetchAssessment` detail, `fetchAssessmentExposure`, `computeAssessmentExposure`, `fetchLayers`, and `uploadLayer`.
    - Added direct asset URL builders for `overlay.png`, `mask.geojson`, `files/mask`, and `files/probability`.
    - Robust `parseApiError` handling Axios errors, timeouts, and network connection dropouts into `{ code, message, details }`.
  - Reusable UI Components:
    - `MockBadge` (`frontend/src/components/MockBadge.tsx`): Prominent amber badge rendered whenever `is_mock=true` with descriptive tooltip.
    - `ErrorAlert` (`frontend/src/components/ErrorAlert.tsx`): Standardized error display showing error code, message, dismiss button, and validation details table.
    - `AssessmentResultView` (`frontend/src/components/AssessmentResultView.tsx`): Comprehensive result display including assessment ID, hazard badge, status indicator, source name, model version, acquisition and processing timestamps, detection metrics (hazard fraction, metric area in km², pixel counts, threshold), visual overlay preview image, non-georeferenced warning notice, direct asset download links, and deep-link to Exposure analysis.
  - Core Dashboard Pages:
    - `FloodPage` (`frontend/src/pages/FloodPage.tsx`): Sentinel-1 SAR form with CONTRACTS.md Section 6 input specs, client-side format (`.tif`, `.tiff`) and size (200MB) checks, source name, ISO acquisition timestamp with timezone offset, upload progress bar, processing indicator, and integrated result view.
    - `LandslidePage` (`frontend/src/pages/LandslidePage.tsx`): 14-band GeoTIFF / HDF5 form with input specs, client format checks (`.tif`, `.tiff`, `.h5`, `.hdf5`), source name, processing state, and non-georeferenced warning banner for unreferenced patches.
    - `Dashboard` (`frontend/src/pages/Dashboard.tsx`): Operational overview with live health cards (API health, PostGIS database status, inference mode), assessment counts (total, flood inundation, landslide susceptibility), quick action buttons, and recent assessments table.
    - `HistoryPage` (`frontend/src/pages/HistoryPage.tsx`): Historical assessments table with hazard and status dropdown filters, pagination controls, formatted timestamps, mock badges, georeferencing status, and direct detail view links.
    - `AssessmentDetailPage` (`frontend/src/pages/AssessmentDetailPage.tsx`): Dedicated assessment detail view at `/history/:id` supporting page reloads, displaying full metadata, overlay preview, file downloads, and embedded exposure report.
    - `ExposurePage` (`frontend/src/pages/ExposurePage.tsx`): Georeferenced assessment selector, layer checkboxes, exposure calculation button, layer summary cards with distinct `NO DATA` badges and border styling, exposed features table with metric overlap and coverage percentages, GeoJSON layer upload form, and mandatory disclaimer banner (*"Geographical overlap indicates potential exposure. It does not prove damage or inaccessibility."*).
    - `SystemInfoPage` (`frontend/src/pages/SystemInfoPage.tsx`): Diagnostic page displaying runtime limits, database health, inference engines, sensor input channels, data provenance, team ownership attribution, and official disclaimer.
  - Routing & Navigation (`frontend/src/App.tsx`):
    - Configured client-side routing for `/`, `/flood`, `/landslide`, `/history`, `/history/:id`, `/exposure`, `/system`, `/map` placeholder, and `*` not found page.
    - Updated navigation bar and responsive styling in `frontend/src/styles/theme.css`.
  - Testing (`frontend/src/test/`):
    - `App.test.tsx`: 5 tests covering navigation links, 404 handling, and live dashboard health connection/retry states.
    - `DashboardPages.test.tsx`: 7 tests covering Flood form validation and submission, Landslide non-georeferenced handling, History page filtering, Detail page view with exposure, Exposure page calculation and `NO DATA` rendering, and System Info page diagnostic rendering.
- **Checks run:**
  - `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`: Passed (12 of 12 tests passed, zero lint/type errors, production bundle built cleanly).
  - `./venv/bin/ruff check .`: Passed (0 errors).
  - `./venv/bin/ruff format --check .`: Passed (52 files formatted).
  - `./venv/bin/pytest -v`: Passed (16 passed, 24 DB-dependent tests skipped without Docker).
  - `./venv/bin/pre-commit run --all-files`: Passed (all hooks green).
- **Open items / Hand-off:**
  - Push `feat/step-7-dashboard` and open PR to merge into `main`.
  - Next step: Step 8 (`feat/step-8-interactive-map`).

---

## Step 6 Details

- **Date:** 2026-11-29
- **Status:** `done`
- **What changed:**
  - Implemented Layer Pydantic schemas in `backend/app/schemas/layer.py` (`LayerSummaryResponse`, `LayerImportResponse`, `GeoJSONFeature`, `LayerFeatureCollection`) and Exposure schemas in `backend/app/schemas/exposure.py` (`ExposureComputeRequest`, `ExposureLayerSummary`, `ExposureFeatureResult`, `ExposureReport`).
  - Implemented reference layer service in `backend/app/services/geospatial/layers.py`:
    - Strict validation of GeoJSON structure, coordinates within EPSG:4326 range, geometry type permissions per layer, and topological validity (`shapely.is_valid`).
    - Clean error handling with `INVALID_GEOMETRY` (422) returning feature indexes and failure reasons without silent repair.
    - PostgreSQL batch upsert via `ON CONFLICT (layer_type, source, source_feature_id) DO UPDATE` to update existing records instead of duplicating.
    - Layer summary listing and bounding box query with truncation detection.
  - Implemented Layer API endpoints in `backend/app/routes/layers.py`:
    - `GET /api/layers`: Reports all 5 standard layers (`roads`, `buildings`, `settlements`, `admin_boundaries`, `infrastructure`), feature counts, and provenance sources.
    - `GET /api/layers/{layer_type}/features`: Spatial query supporting `bbox` (west,south,east,north) with coordinate validation and `limit` (max 5000).
    - `POST /api/layers`: Multipart file upload with size validation, attribution tracking, and transactional import. Mounted router in `backend/app/main.py`.
  - Implemented exposure calculation engine in `backend/app/services/geospatial/exposure.py`:
    - Validates assessment status is `completed` and georeferenced (`NOT_GEOREFERENCED` / `ASSESSMENT_NOT_COMPLETED` 409 handling).
    - Uses local projected UTM CRS (`estimate_utm_crs()`) for all metric area and length calculations.
    - Indexed spatial candidate selection via PostGIS `ST_Intersects`.
    - Handles polygon, line, and point geometries; computes `total_value`, `exposed_value`, `exposure_percent`, and `coverage_percent`.
    - Touching-only contact (zero overlap area/length) is properly excluded from exposure.
    - Empty hazard masks handled cleanly; layers with zero candidate features inside the footprint record `no_data` status.
    - Full transaction persistence: replaces prior results and summaries on recomputation without duplicates.
    - Standardized disclaimer: *"Geographical overlap indicates potential exposure. It does not prove damage or inaccessibility."*
  - Added assessment exposure endpoints in `backend/app/routes/assessments.py`:
    - `POST /api/assessments/{id}/exposure`
    - `GET /api/assessments/{id}/exposure`
    - `GET /api/assessments/{id}/exposure.geojson`
  - Created developer and automation scripts:
    - `scripts/fetch_osm.py`: Overpass API client with bounding-box limit, polite retries, descriptive User-Agent, and ODbL attribution.
    - `scripts/import_layers.py`: CLI layer importer for single files or directories.
    - `scripts/make_sample_osm.py`: Generates deterministic synthetic reference layers for offline development and testing.
  - Comprehensive unit and integration test suite in `tests/backend/test_exposure.py`:
    - Known geometry calculations (building half covered = 50%, road half covered = 50%, point inside/outside, touching edge, no overlap, `no_data`, UTM metric calculations, idempotency).
    - Invalid geometry rejections (self-intersecting figure-8 polygon, out-of-bounds coordinates, disallowed geometry types).
    - Exposure and Layer API endpoint integration, error envelopes, and GeoJSON export.
- **Checks run:**
  - `REQUIRE_DB=1 ./venv/bin/pytest -v`: Passed (40 passed in 2.67s).
  - `ruff check .`: Passed (0 errors).
  - `ruff format --check .`: Passed (51 files already formatted).
  - `pre-commit run --all-files`: Passed (all hooks green).
  - Frontend checks (`cd frontend && npm run lint && npm run typecheck && npm test && npm run build`): Passed (5 tests passed, build successful).
  - Executed mock flood assessment on Bhopal sample raster, imported synthetic layers, and computed exposure report via FastAPI endpoints: all 5 layers tested and exposed metrics generated.
- **Open items / Hand-off:**
  - Arsh to push `feat/step-6-exposure` and open PR to merge into `main`.
  - Next step: Step 7 (`feat/step-7-dashboard-pages`).

---

## Step 5 Details

- **Date:** 2026-11-29
- **Status:** `done`
- **What changed:**
  - Added geospatial dependencies to `requirements.txt`: `numpy>=1.24.0`, `rasterio>=1.3.9`, `geopandas>=0.14.3`, `shapely>=2.0.3`, `pyproj>=3.6.0`, `pillow>=10.2.0`, `h5py>=3.10.0`, `python-multipart>=0.0.9`.
  - Created `requirements-ml.txt` holding machine learning libraries (`torch`, `torchvision`, `scikit-learn`) separated from CI dependencies.
  - Implemented `backend/app/services/contracts.py`: defined `PredictionResult` and strict `validate_predictor_output()` validating return dictionary, shapes, dtypes, probability bounds [0, 1], binary masks (0, 1), and metadata.
  - Implemented `backend/app/services/storage.py`: safe file naming, streaming uploads enforcing `MAX_UPLOAD_BYTES`, SHA-256 calculation on the fly, and structured result directories.
  - Implemented `backend/app/services/input_validation.py`: separate flood and landslide input validators per CONTRACTS.md Section 6. Validates raster dimensions against `MAX_PIXELS` before reading pixel arrays, converts nodata to NaN, requires CRS for flood GeoTIFFs, and supports 14-band GeoTIFF and 14-channel HDF5 for landslide.
  - Implemented `backend/app/services/mock_predictors.py`: deterministic, reproducible mock predictors for flood and landslide when `MODEL_MODE=mock`, reporting `is_mock=True` and `model_version="mock-0"` without silent fallbacks.
  - Implemented `backend/app/services/flood_service.py` and `backend/app/services/landslide_service.py`: thread-safe lazy loaders, model status checks, inference execution, database event logging, and proper error mappings (`MODEL_UNAVAILABLE`, `INFERENCE_FAILED`).
  - Implemented `backend/app/services/geospatial/outputs.py`: writes outputs per CONTRACTS.md Section 8 (`mask.tif`, `probability.tif`, `overlay.png` transparent RGBA in EPSG:3857, `mask.geojson` in EPSG:4326, `metadata.json`), calculates hazard area in projected UTM CRS.
  - Implemented prediction endpoints in `backend/app/routes/predict.py` (`POST /api/flood/predict`, `POST /api/landslide/predict`) and asset endpoints in `backend/app/routes/assessments.py` (`/api/assessments/{id}/overlay.png`, `/mask.geojson`, `/files/{kind}`).
  - Updated `backend/app/routes/system.py` to dynamically report real model status (`ready`, `mock`, or `unavailable`).
  - Added synthetic test sample generator `scripts/make_sample_inputs.py` writing to `data/raw/samples/`.
  - Created CLI model verification tool `scripts/check_predictor.py` for teammates to test their models against the interface.
  - Wrote handover and contract documentation in `docs/MODEL_INTEGRATION.md` for teammates Ayush and Akshay.
  - Added comprehensive pipeline tests in `tests/backend/test_pipelines.py` covering format validation, missing CRS, cross-endpoint rejection, mock execution, failed rows, nan handling, overlay bounds, and system info status.
- **Checks run:**
  - `REQUIRE_DB=1 ./venv/bin/pytest -v`: Passed (34 passed in 2.45s).
  - `ruff check .`: Passed (All checks passed).
  - `ruff format --check .`: Passed (43 files already formatted).
  - `pre-commit run --all-files`: Passed (all hooks green).
  - Frontend checks (`cd frontend && npm run lint && npm run typecheck && npm test && npm run build`): Passed (5 tests passed, build successful).
  - Generated sample inputs via `scripts/make_sample_inputs.py`: Successfully generated flood GeoTIFF, landslide GeoTIFF, and landslide HDF5.
  - Verified real mode without checkpoints returns `MODEL_UNAVAILABLE` and mock mode returns 201 Created with persisted outputs.
- **Open items / Hand-off:**
  - Arsh to push `feat/step-5-model-integration` and open PR to merge into `main`.
  - Next step: Step 6 (`feat/step-6-geospatial-exposure`).

---

## Step 4 Details

- **Date:** 2026-11-29
- **Status:** `done`
- **What changed:**
  - Added `docker-compose.yml` for service `db` using `postgis/postgis:16-3.4` (`platform: linux/amd64`), healthcheck, port binding to `127.0.0.1:5432`, and container init mount.
  - Added `database/init/01-create-test-db.sh` to initialize `disaster_test_db` with PostGIS extension.
  - Enabled database dependencies in `requirements.txt`: `SQLAlchemy>=2.0.28`, `geoalchemy2>=0.14.0`, `psycopg2-binary>=2.9.9`, and added `alembic>=1.13.0`.
  - Implemented `backend/app/database/models.py` with SQLAlchemy ORM models matching all CONTRACTS.md Section 4 tables: `AssessmentModel`, `DatasetModel`, `MLModel`, `AssessmentEventModel`, `GeoFeatureModel`, `ExposureResultModel`, and `ExposureLayerSummaryModel`.
  - Implemented `backend/app/database/session.py` with lazy engine instantiation (starts cleanly without database), short connection timeout (3s), session generator `get_db()`, `check_db_connectivity()`, and `get_db_status()`.
  - Implemented `backend/app/database/repository.py` with CRUD queries, pagination, filtering, and PostGIS `ST_AsGeoJSON` / `ST_Envelope` conversion.
  - Configured `alembic.ini` and `database/migrations/env.py` with GeoAlchemy2 Alembic helpers, autogenerated migration `001_initial_schema.py` enabling PostGIS extension and creating tables, indexes, and constraints.
  - Generated static schema DDL in `database/schema/schema.sql` via `alembic upgrade head --sql` and updated `database/README.md`.
  - Implemented Assessment Pydantic schemas in `backend/app/schemas/assessment.py` and routes in `backend/app/routes/assessments.py` (`GET /api/assessments` and `GET /api/assessments/{id}`).
  - Updated `backend/app/routes/system.py` to dynamically report real database status (`ready`, `not_configured`, or `unavailable`).
  - Added unit and integration tests in `tests/backend/test_database.py` (marked `@pytest.mark.db`) running against isolated `TEST_DATABASE_URL` with skip/require logic, geometry round trip in SRID 4326, filter/pagination, 404, and constraint checks.
  - Added non-DB test in `tests/backend/test_api.py` verifying unreachable database returns 503 `DATABASE_UNAVAILABLE` on DB routes while `/api/health` continues to operate.
  - Updated CI in `.github/workflows/ci.yml` with PostGIS 16-3.4 service container, test database initialization, Alembic migration step, and `REQUIRE_DB=1 pytest`.
- **Checks run:**
  - `docker compose up -d db`: Healthy container `nirvyx-postgis`.
  - `alembic upgrade head`, `alembic downgrade base`, `alembic upgrade head`: Passed on test database.
  - `alembic check`: Passed (0 drift detected on both databases).
  - `alembic upgrade head --sql > database/schema/schema.sql`: Generated cleanly.
  - `REQUIRE_DB=1 ./venv/bin/pytest -v`: Passed (20 passed in 1.17s).
  - Unreachable test DB without `REQUIRE_DB=1`: 7 tests skipped with reason.
  - Unreachable test DB with `REQUIRE_DB=1`: Fails with clear message as specified.
  - Stopped database verification: `/api/health` returned 200, `/api/assessments` returned 503 `DATABASE_UNAVAILABLE`.
  - `actionlint`: Clean (0 errors via `rhysd/actionlint`).
  - `ruff check .`: Passed (All checks passed).
  - `ruff format --check .`: Passed (32 files already formatted).
  - `pre-commit run --all-files`: Passed (all hooks green).
  - Frontend checks (`cd frontend && npm run lint && npm run typecheck && npm test && npm run build`): Passed (5 tests passed, build successful).
- **Open items / Hand-off:**
  - Arsh to push `feat/step-4-database` and open PR to merge into `main`.

---

## Step 3 Details

- **Date:** 2026-11-29
- **Status:** `done`
- **What changed:**
  - Initialized Vite React-TS in `frontend/` with package name `nirvyx-frontend` and Node engine `>=24.15.0`.
  - Installed runtime dependencies (`axios`, `leaflet`, `react-leaflet`, `react-router`) and test dependencies (`vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@types/leaflet`).
  - Configured `vite.config.ts` on port 5173 (`strictPort: true`) and Vitest with jsdom environment.
  - Implemented `src/lib/api.ts` with Axios instance, contract default URL (`http://127.0.0.1:8000`), and standardized `parseApiError`.
  - Implemented `src/types/api.ts` with TypeScript interfaces for all CONTRACTS.md schemas (Health, SystemInfo, Assessment, Exposure, Errors).
  - Added `frontend/.env.example`.
  - Built responsive, accessible UI shell (`src/styles/theme.css`, `Navbar.tsx`, `Footer.tsx`, `Layout.tsx`).
  - Implemented full navigation routes: `/`, `/flood`, `/landslide`, `/map`, `/exposure`, `/history`, `/system`, and 404 page.
  - Implemented `Dashboard.tsx` with live `/api/health` connectivity (loading, connected, unreachable with retry) and disclaimer in footer.
  - Implemented `SystemInfoPage.tsx` fetching `/api/system/info`.
  - Implemented `PlaceholderPage.tsx` for scheduled modules without fake data.
  - Updated `frontend/README.md` with `npm run dev`.
  - Added unit test suite in `src/test/App.test.tsx` (5 tests covering navigation, connected state, unreachable state, retry, and 404).
- **Checks run:**
  - `npm run lint`: Passed (0 errors)
  - `npm run typecheck`: Passed (0 errors)
  - `npm test`: Passed (5 passed)
  - `npm run build`: Passed (production build verified)
  - `./venv/bin/pytest`: Passed (11 passed)
  - `./venv/bin/ruff check .`: Passed (0 errors)
  - `pre-commit run --all-files`: Passed (all hooks green)
  - Verified no source files in `frontend/src` are ignored by git.
- **Open items / Hand-off:**
  - Arsh to test opening `http://localhost:5173` in their browser with the backend running.
  - Arsh to push `feat/step-3-frontend` and open PR to merge into `main`.

---

## Step 2 Details

- **Date:** 2026-11-28
- **Status:** `done`
- **What changed:**
  - Created `backend/app/` package structure with `core/`, `routes/`, `schemas/`, `services/`, and `database/`.
  - Implemented `core/config.py` using `pydantic-settings`, cached singleton `get_settings()`, resolving relative paths from repo root, and loading root `.env`.
  - Implemented `core/logging.py` for structured application logging.
  - Implemented `core/errors.py` with `AppError` base class, domain error subclasses, and exception handlers returning standard error envelopes (`{"error": {"code": ..., "message": ..., "details": ...}}`). Tracebacks logged server-side only.
  - Implemented Pydantic models in `schemas/` (`health.py`, `system.py`, `error.py`).
  - Implemented API routes in `routes/` (`health.py`, `system.py`):
    - `GET /` and `GET /health` legacy compatibility endpoints.
    - `GET /api/health` returning `{"status": "running", "application": "NIRVYX", ...}`.
    - `GET /api/system/info` returning diagnostic info, database status (`not_configured`), models status (`unavailable`), limits, input specs, and official disclaimer.
  - Built `app/main.py` with title `NIRVYX API`, description, version `1.0.0`, strict CORS middleware from settings (`allow_credentials=False`), and error handlers.
  - Converted `backend/main.py` to a compatibility shim.
  - Added `backend/requirements.txt` pointing to `-r ../requirements.txt`.
  - Updated `backend/README.md` with instructions to run from repo root.
  - Created `tests/backend/test_api.py` covering all endpoints, 404, 422, CORS, and fresh startup; updated `tests/test_health.py` with new API title assertion.
- **Checks run:**
  - `ruff check .`: Passed (0 errors)
  - `ruff format --check .`: Passed (24 files formatted)
  - `pytest`: Passed (11 passed in 0.24s)
  - Live server verification:
    - `curl http://127.0.0.1:8000/api/health` -> HTTP 200 `{"status":"running","application":"NIRVYX",...}`
    - `curl http://127.0.0.1:8000/docs` -> HTTP 200
  - `pre-commit run --all-files`: Passed (all hooks green)
- **Open items / Hand-off:**
  - Arsh to push `feat/step-2-backend` and open PR to merge into `main`.

---

## Step 1 Details

- **Date:** 2026-11-28
- **Status:** `done`
- **What changed:**
  - Fixed `.github/workflows/ci.yml`: expression syntax, Node 24, Python 3.11/3.12 matrix, Vitest flags, Ruff strict checks, non-blocking docs lint.
  - Added `ruff.toml` with E, F, I, B rules and FastAPI immutable calls allowed under B008.
  - Pinned `ruff==0.4.10` in `requirements-dev.txt` matching `.pre-commit-config.yaml`.
  - Added `pytest.ini` with `db` and `real_model` test markers.
  - Updated `.pre-commit-config.yaml` to exclude Vite tsconfig comments in `check-json`.
  - Updated `.gitignore` for `/lib/`, recursive `/data/**` DVC rules, and `/results/**`.
  - Aligned `.env.example` with `CONTRACTS.md` Section 2 (PostGIS psycopg2 driver, limits, predictor paths).
  - Added `models/README.md`, `results/README.md`, `results/flood/README.md`, `results/landslide/README.md`, and `docs/STRUCTURE.md`.
  - Updated `README.md`, `.github/labeler.yml`, `.github/CODEOWNERS`, and `CONTRIBUTING.md`.
  - Fixed `backend/main.py` import ordering and line length; formatted `tests/test_health.py`.
- **Checks run:**
  - `ruff check .`: Passed (0 errors)
  - `ruff format --check .`: Passed (6 files formatted)
  - `pytest`: Passed (2 tests passed)
  - `actionlint .github/workflows/*.yml`: Passed (0 errors)
  - `git check-ignore` checks: `frontend/src/lib/api.ts` (1, not ignored), `results/flood/x/mask.tif` (0, ignored) — Passed
  - `pre-commit run --all-files`: Passed (all hooks green)
- **Open items / Hand-off:**
  - Arsh to install Python 3.12 and Node 24 on macOS via Homebrew (`brew install python@3.12 node@24`).
  - Arsh to push `chore/step-1-foundation` and verify GitHub Actions CI run is green.
