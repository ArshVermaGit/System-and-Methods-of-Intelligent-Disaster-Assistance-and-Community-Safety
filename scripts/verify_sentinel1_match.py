"""Verify backscatter parity between Copernicus Sentinel Hub S1GRD and GEE S1_GRD.

Per Phase 4 specifications:
"Request orthorectified data, choose the backscatter coefficient that matches
training (SIGMA0_ELLIPSOID), and convert with 10*log10. Confirm the match by
comparing the same scene from both sources before enabling automation."

Usage:
    python scripts/verify_sentinel1_match.py \
        --gee-tif path/to/gee_s1_grd_scene.tif \
        --date 2026-07-15T00:45:00Z
"""

import argparse
import json
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import rasterio
from rasterio.warp import Resampling, reproject

from backend.app.core.areas import MonitoredArea
from backend.app.services.satellite.copernicus import (
    Sentinel1SceneInfo,
    _download_calibrated_geotiff,
)


def compare_rasters(gee_path: Path, sh_path: Path) -> dict:
    """Reproject Sentinel Hub GeoTIFF onto GEE grid and compare VV/VH dB values."""
    with rasterio.open(gee_path) as gee_src, rasterio.open(sh_path) as sh_src:
        if gee_src.count < 2 or sh_src.count < 2:
            raise ValueError("Both GeoTIFFs must have at least 2 bands (VV, VH).")

        gee_vv = gee_src.read(1).astype(np.float32)
        gee_vh = gee_src.read(2).astype(np.float32)

        sh_vv_aligned = np.full_like(gee_vv, np.nan, dtype=np.float32)
        sh_vh_aligned = np.full_like(gee_vh, np.nan, dtype=np.float32)

        for idx, dst_arr in [(1, sh_vv_aligned), (2, sh_vh_aligned)]:
            reproject(
                source=rasterio.band(sh_src, idx),
                destination=dst_arr,
                src_transform=sh_src.transform,
                src_crs=sh_src.crs,
                dst_transform=gee_src.transform,
                dst_crs=gee_src.crs,
                dst_nodata=np.nan,
                resampling=Resampling.bilinear,
            )

    metrics = {}
    for name, g_arr, s_arr in [("VV", gee_vv, sh_vv_aligned), ("VH", gee_vh, sh_vh_aligned)]:
        valid = np.isfinite(g_arr) & np.isfinite(s_arr)
        count = int(np.sum(valid))
        if count < 10:
            metrics[name] = {"valid_overlap_pixels": count, "match_ok": False}
            continue
        diff = s_arr[valid] - g_arr[valid]
        mae = float(np.mean(np.abs(diff)))
        rmse = float(np.sqrt(np.mean(diff**2)))
        corr = float(np.corrcoef(g_arr[valid], s_arr[valid])[0, 1])
        metrics[name] = {
            "valid_overlap_pixels": count,
            "gee_mean_db": round(float(np.mean(g_arr[valid])), 4),
            "sentinelhub_mean_db": round(float(np.mean(s_arr[valid])), 4),
            "mae_db": round(mae, 4),
            "rmse_db": round(rmse, 4),
            "pearson_r": round(corr, 4),
            "match_ok": bool(mae <= 1.5 and corr >= 0.85),
        }

    overall_ok = all(m.get("match_ok", False) for m in metrics.values())
    return {"bands": metrics, "parity_confirmed": overall_ok}


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Compare Sentinel Hub orthorectified 10*log10(SIGMA0_ELLIPSOID) vs GEE S1_GRD."
    )
    parser.add_argument("--gee-tif", required=True, help="Path to reference GEE S1_GRD GeoTIFF.")
    parser.add_argument(
        "--date",
        required=True,
        help="ISO-8601 acquisition timestamp of the scene (e.g. 2026-07-15T00:45:00Z).",
    )
    args = parser.parse_args()

    gee_path = Path(args.gee_tif)
    if not gee_path.exists():
        print(f"GEE reference GeoTIFF not found: {gee_path}", file=sys.stderr)
        return 1

    acq_dt = datetime.fromisoformat(args.date.replace("Z", "+00:00")).astimezone(timezone.utc)

    with rasterio.open(gee_path) as src:
        from rasterio.warp import transform_bounds

        bbox_wgs84 = transform_bounds(src.crs, "EPSG:4326", *src.bounds)

    area = MonitoredArea(
        area_id="verify",
        name="Verification ROI",
        state="",
        country="",
        bbox=bbox_wgs84,  # type: ignore
        center=((bbox_wgs84[1] + bbox_wgs84[3]) / 2.0, (bbox_wgs84[0] + bbox_wgs84[2]) / 2.0),
        description="Backscatter parity verification area",
    )
    scene = Sentinel1SceneInfo(
        product_id=f"verify_{acq_dt.strftime('%Y%m%dT%H%M%S')}",
        acquisition_time=acq_dt,
        orbit_direction="UNKNOWN",
        bbox=bbox_wgs84,  # type: ignore
    )

    with tempfile.TemporaryDirectory() as tmp_dir:
        sh_path = Path(tmp_dir) / "sentinelhub_calibrated.tif"
        _download_calibrated_geotiff(scene=scene, area=area, dest_path=sh_path)
        report = compare_rasters(gee_path, sh_path)

    print(json.dumps(report, indent=2))
    return 0 if report["parity_confirmed"] else 1


if __name__ == "__main__":
    sys.exit(main())
