"""Generate clearly synthetic sample inputs for testing NIRVYX hazard pipelines.

Outputs are written to data/raw/samples/:
  1. sample_flood_bhopal_utm.tif: 2-band GeoTIFF (VV, VH) in UTM Zone 43N (EPSG:32643) near Bhopal.
  2. sample_landslide_14band.tif: 14-band GeoTIFF (Sentinel-2, slope, DEM) in EPSG:32643.
  3. sample_landslide4sense_patch.h5: 14-channel (128, 128, 14) HDF5 patch per Landslide4Sense spec.

NOTE: All generated rasters and patches are strictly SYNTHETIC for integration and pipeline
testing. They contain NO real satellite measurements or verified disaster footprints.
"""

import sys
from pathlib import Path

import h5py
import numpy as np
import rasterio
from rasterio.transform import from_origin

# Ensure repository root is on sys.path
REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))


def create_sample_flood_geotiff(output_path: Path) -> Path:
    """Create a 2-band synthetic Sentinel-1 SAR GeoTIFF near Bhopal in UTM 43N."""
    # Bhopal approx UTM Zone 43N coordinates: Easting ~748000, Northing ~2573000
    width = 128
    height = 128
    pixel_size = 20.0  # 20 meters per pixel

    transform = from_origin(748000.0, 2573000.0, pixel_size, pixel_size)
    crs = "EPSG:32643"

    # Synthetic SAR backscatter (dB): Water is dark (-25 to -18 dB), Land is brighter (-15 to -8 dB)
    np.random.seed(42)
    vv = np.random.normal(loc=-13.0, scale=3.0, size=(height, width)).astype(np.float32)
    vh = np.random.normal(loc=-19.0, scale=3.0, size=(height, width)).astype(np.float32)

    # Add a synthetic water body in the center
    y_idx, x_idx = np.ogrid[:height, :width]
    water_mask = ((x_idx - 64) ** 2 + (y_idx - 64) ** 2) < 25**2
    vv[water_mask] = np.random.normal(loc=-22.0, scale=1.5, size=np.sum(water_mask)).astype(
        np.float32
    )
    vh[water_mask] = np.random.normal(loc=-28.0, scale=1.5, size=np.sum(water_mask)).astype(
        np.float32
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(
        output_path,
        "w",
        driver="GTiff",
        height=height,
        width=width,
        count=2,
        dtype=rasterio.float32,
        crs=crs,
        transform=transform,
        nodata=-9999.0,
    ) as dst:
        dst.write(vv, 1)
        dst.write(vh, 2)
        dst.set_band_description(1, "VV (dB)")
        dst.set_band_description(2, "VH (dB)")

    return output_path


def create_sample_landslide_geotiff(output_path: Path) -> Path:
    """Create a 14-band synthetic optical + terrain GeoTIFF in UTM 43N."""
    width = 128
    height = 128
    pixel_size = 10.0

    transform = from_origin(748000.0, 2573000.0, pixel_size, pixel_size)
    crs = "EPSG:32643"

    np.random.seed(101)
    bands = []

    # Bands 1-12: Sentinel-2 optical surface reflectance (0.0 to 1.0)
    for _ in range(12):
        band = np.random.uniform(0.05, 0.45, size=(height, width)).astype(np.float32)
        bands.append(band)

    # Band 13: Slope (degrees, 0 to 60)
    slope = np.random.uniform(5.0, 45.0, size=(height, width)).astype(np.float32)
    bands.append(slope)

    # Band 14: Digital Elevation Model (meters, 300 to 700)
    dem = np.linspace(350.0, 650.0, width, dtype=np.float32)
    dem_2d = np.tile(dem, (height, 1))
    bands.append(dem_2d)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(
        output_path,
        "w",
        driver="GTiff",
        height=height,
        width=width,
        count=14,
        dtype=rasterio.float32,
        crs=crs,
        transform=transform,
        nodata=-9999.0,
    ) as dst:
        for idx, band in enumerate(bands, start=1):
            dst.write(band, idx)

    return output_path


def create_sample_landslide_hdf5(output_path: Path) -> Path:
    """Create a 14-channel (128, 128, 14) synthetic Landslide4Sense HDF5 patch."""
    np.random.seed(202)
    # Shape: (height=128, width=128, channels=14)
    patch = np.random.uniform(0.0, 1.0, size=(128, 128, 14)).astype(np.float32)

    # Set realistic ranges for slope and DEM
    patch[:, :, 12] = patch[:, :, 12] * 50.0  # Slope
    patch[:, :, 13] = 300.0 + patch[:, :, 13] * 400.0  # DEM

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with h5py.File(output_path, "w") as h5f:
        h5f.create_dataset("img", data=patch, compression="gzip")

    return output_path


def main() -> None:
    repo_root = Path(__file__).resolve().parents[1]
    samples_dir = repo_root / "data" / "raw" / "samples"
    samples_dir.mkdir(parents=True, exist_ok=True)

    flood_path = samples_dir / "sample_flood_bhopal_utm.tif"
    landslide_tif = samples_dir / "sample_landslide_14band.tif"
    landslide_h5 = samples_dir / "sample_landslide4sense_patch.h5"

    print("Generating synthetic test samples...")
    create_sample_flood_geotiff(flood_path)
    print(f"  [+] Created Flood GeoTIFF: {flood_path}")

    create_sample_landslide_geotiff(landslide_tif)
    print(f"  [+] Created Landslide GeoTIFF: {landslide_tif}")

    create_sample_landslide_hdf5(landslide_h5)
    print(f"  [+] Created Landslide HDF5: {landslide_h5}")

    print("\nAll synthetic sample inputs generated successfully!")


if __name__ == "__main__":
    main()
