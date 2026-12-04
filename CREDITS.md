# Credits and Data Licences — NIRVYX

All geographic datasets, satellite layers, base maps, safety guidance, and official helpline records used in NIRVYX are sourced from open public datasets or official government websites. No mock, invented, or unattributed assets are included.

## Cities and Administrative Districts

- **India populated places dataset (`frontend/src/data/indiaLocations.json`):**
  - **Source:** [GeoNames](https://download.geonames.org/export/dump/) (`IN.zip`, `admin1CodesASCII.txt`, `admin2Codes.txt`), checked `2026-12-04`.
  - **Licence:** Creative Commons Attribution 4.0 International ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
  - **Administrative District Cross-Check:** Local Government Directory ([lgdirectory.gov.in](https://lgdirectory.gov.in/), cross-checked via open administrative district CSV `planemad/india-local-government-directory`, 763 LGD districts).
  - **Coverage:** Contains **4,990** Indian cities and towns (national/state capitals, district headquarters, populated places with population >= 10,000, and the primary mapped settlement for districts without one) across **36 states/UTs** and **761 GeoNames districts** (672 directly matched to LGD spellings). Smaller villages and unmapped towns are excluded; full India settlement coverage is not claimed.

## Official Alerts & Emergency Helplines

- **Official Alerts:** National Disaster Management Authority (NDMA) [SACHET CAP Feed](https://sachet.ndma.gov.in/About) (`https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml`).
- **Verified Helpline Numbers (`frontend/src/data/helplines.json` & [HELPLINE_COVERAGE.md](HELPLINE_COVERAGE.md)):**
  - **National:** Ministry of Home Affairs ERSS `112` ([mha.gov.in](https://www.mha.gov.in/en/divisionofmha/women-safety-division/erss), `112.gov.in/about`) and NDMA Control Room `+91-11-26701728` ([sachet.ndma.gov.in/About](https://sachet.ndma.gov.in/About)).
  - **State & District Helplines:** Sourced strictly from live `.gov.in`, `.nic.in`, and official State Disaster Management Authority portals (including GSDMA Gujarat `gsdma.org`, USDMA Uttarakhand `usdma.uk.gov.in`, SSDMA Sikkim `ssdma.nic.in`, OSDMA Odisha `osdma.org`, APSDMA Andhra Pradesh `apsdma.ap.gov.in`, KSDMA Karnataka `ksdma.karnataka.gov.in`, UP Relief Commissioner `rahat.up.nic.in`, Rajasthan DM `dmrelief.rajasthan.gov.in`, and S3WaaS district portals `*.nic.in`).

## Satellite, Water & Map Layers

- **Satellite Imagery:** Copernicus Sentinel-1 Synthetic Aperture Radar (SAR) data processed via Copernicus Data Space Ecosystem (European Union / ESA).
- **Permanent Surface Water Baseline:** EC JRC/Google Global Surface Water dataset (1984–2021), Jean-Francois Pekel, Andrew Cottam, Noel Gorelick, Alan S. Belward, *Nature* 540, 418–422 (2016).
- **Base Map Tiles:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, Open Database License ([ODbL 1.0](https://opendatacommons.org/licenses/odbl/)).

## Safety Guidance & Portal Links

- **Flood & Landslide Do's and Don'ts (`frontend/src/data/officialInfo.json`):** Summarised from [NDMA Floods](https://ndma.gov.in/Natural-Hazards/Floods/Do-Donts), [IMD Agrimet Flood Sheet](https://imdagrimet.gov.in/Files/Dos_Donts/Floods_Dos_and_Donts.pdf), [NDMA Urban Floods](https://ndma.gov.in/Natural-Hazards/Urban-Floods/Dos-Donts), and [NDMA Landslides](https://ndma.gov.in/Natural-Hazards/Landslide/Dos-Donts).
- **Official Landslide Portal:** Geological Survey of India (GSI) [Bhusanket Portal](https://bhusanket.gsi.gov.in/).

## Fonts & Software Libraries

- **Comic Neue (fallback display font):** `@fontsource/comic-neue` (Craig Rozynski, SIL Open Font License 1.1).
- **Mapping & UI:** React, React Router, Leaflet, React Leaflet, Axios.

## Photographs

- **Flood photograph (`frontend/public/images/flood.jpg`):**
  - **Description:** Monsoon floodwaters in the Vaigai River, Tamil Nadu, India.
  - **Author:** Sundaram Perumal
  - **Licence:** Creative Commons Attribution-ShareAlike 4.0 International ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/))
  - **Source:** [Wikimedia Commons — Monsoon season in Vaigai.jpg](https://commons.wikimedia.org/wiki/File:Monsoon_season_in_Vaigai.jpg)
- **Landslide photograph (`frontend/public/images/landslide.jpg`):**
  - **Description:** Slope landslide alongside mountain road construction in the Himalaya, India.
  - **Author:** A. J. T. Johnsingh, WWF-India and NCF
  - **Licence:** Creative Commons Attribution-ShareAlike 4.0 International ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/))
  - **Source:** [Wikimedia Commons — Road construction causing landslides in the Himalaya, AJTJ.jpg](https://commons.wikimedia.org/wiki/File:Road_construction_causing_landslides_in_the_Himalaya,_AJTJ.jpg)
