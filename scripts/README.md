# Scripts & Operational Utilities

Contains helper scripts for local observation ingestion/publishing, model verification, and environment validation:

- `publish_observation.py`: Local CLI to import, run flood segmentation on, inspect, publish, and withdraw Sentinel-1 flood scenes (no HTTP mutation endpoints).
- `fetch_satellite_job.py`: Local CLI job for Copernicus Sentinel-1 catalog search & scene ingestion (`pending_review`).
- `verify_sentinel1_match.py`: Compares Copernicus Sentinel Hub backscatter against a reference GEE S1_GRD GeoTIFF.
- `check_predictor.py`: Validates flood/landslide predictors against `CONTRACTS.md`.
- `evaluate_flood_model.py`: Sen1Floods11 held-out evaluation runner.
- `make_sample_inputs.py`: Generates synthetic GeoTIFF/HDF5 fixtures for automated tests.
- `smoke_test.py`: End-to-end read-only API smoke verification against a live backend server.
