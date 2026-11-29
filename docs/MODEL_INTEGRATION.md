# NIRVYX Model Integration Guide & Handover Contract

**Target Audience:** Ayush Gupta (Flood Model Owner) & Akshay Ujjwal (Landslide Model Owner)  
**Author:** Arsh Verma (Backend, Geospatial, & System Integration)  
**Status:** Active Interface Specification (EPICS Phase I)

---

## 1. Overview

NIRVYX integrates deep learning models for post-disaster flood inundation and landslide hazard assessment into an automated, georeferenced web pipeline.

To keep the pipeline modular, reproducible, and decoupled:
- The ML modules live in `flood/` and `landslide/`.
- The backend interacts with the models exclusively through the standard interface described below.
- Model code must be completely self-contained and **must never import from `backend/`**.

---

## 2. Standard Prediction Interface

Each model owner must provide an entrypoint module (default `flood/predict.py` and `landslide/predict.py`) exposing two primary functions:

```python
def load_model(checkpoint_path: str, device: str = "cpu") -> object:
    """Load model architecture and weights from disk onto target device.

    Args:
        checkpoint_path: Absolute or relative path to model weights (.pt, .pth, etc.).
        device: 'cpu' or 'cuda'.

    Returns:
        Loaded model object.
    """
    ...


def predict(model: object, image: "np.ndarray", threshold: float | None = 0.5) -> dict:
    """Execute hazard inference against input raster array.

    Args:
        model: Model object returned by load_model().
        image: float32 numpy array with shape (channels, height, width).
               Contains raw values; NaN represents no-data.
        threshold: Decision threshold for binary segmentation (default: 0.5).

    Returns:
        Dictionary containing:
            - 'probability': float32 numpy array (height, width), values in [0.0, 1.0], NaN = no-data.
            - 'mask': uint8 numpy array (height, width), values:
                      0   = background / safe
                      1   = hazard detected
                      255 = no-data / masked
            - 'metadata': dict with 'model_version', 'architecture', 'threshold', etc.
    """
    ...
```

### Key Requirements
1. **Dimension Matching:** The output `probability` and `mask` arrays must match the input `(height, width)` exactly.
2. **Preprocessing & Tiling:** If your neural network requires fixed input dimensions (e.g. $128 \times 128$ or $512 \times 512$), your `predict()` function is responsible for tiling, padding, predicting, and stitching the output array back to the original input resolution.
3. **No-Data Preservation:** Pixels with `NaN` in the input must remain `NaN` in `probability` and `255` in `mask`.

---

## 3. Input Data Specifications

### Flood Hazard Input
- **Format:** GeoTIFF (`.tif` / `.tiff`).
- **Channels:** 2 bands:
  - Band 1: `VV` polarization backscatter in decibels (dB).
  - Band 2: `VH` polarization backscatter in decibels (dB).
- **Georeferencing:** Coordinate Reference System (CRS) and affine transform are **required**.
- **Reference Dataset:** Sen1Floods11 benchmark format.

### Landslide Hazard Input
- **Format:** GeoTIFF (`.tif` / `.tiff`) or Landslide4Sense HDF5 (`.h5` / `.hdf5`).
- **Channels:** 14 bands in exact order:
  - **B1 – B12:** Sentinel-2 optical bands (Aerosols, Blue, Green, Red, Red Edge 1–3, NIR, Red Edge 4, SWIR 1–2).
  - **B13:** Slope angle.
  - **B14:** Digital Elevation Model (DEM elevation in meters).
- **Georeferencing:** Optional for GeoTIFF; HDF5 patches are processed as non-georeferenced images.
- **Reference Dataset:** Landslide4Sense benchmark format.

---

## 4. How to Test Your Module

We provide a built-in CLI verification script so you can test your implementation before hand-off:

```bash
# 1. Generate synthetic test inputs (if you don't have sample rasters ready)
python scripts/make_sample_inputs.py

# 2. Test Flood Predictor
python scripts/check_predictor.py \
    --hazard flood \
    --checkpoint models/flood.pt \
    --input data/raw/samples/sample_flood_bhopal_utm.tif

# 3. Test Landslide Predictor
python scripts/check_predictor.py \
    --hazard landslide \
    --checkpoint models/landslide.pt \
    --input data/raw/samples/sample_landslide_14band.tif
```

The tool validates input loading, module import, model instantiation, output shape, data types, value ranges, and mask labels.

---

## 5. Handover Deliverables Checklist

When handing over your model for integration, please provide:
- [ ] Trained model checkpoint file placed in `models/` (tracked via DVC, never committed to git).
- [ ] Working `predict.py` in your hazard directory (`flood/` or `landslide/`).
- [ ] Documented architecture name (e.g., U-Net with ResNet-34 backbone).
- [ ] Explicit channel normalization parameters (e.g., mean and standard deviation per band).
- [ ] Validation metrics achieved on the test benchmark (IoU, Dice / F1 score, Precision, Recall).
- [ ] Any extra ML dependencies added to `requirements-ml.txt`.

---

## 6. Open Alignment Questions for Teammates

### For Ayush (Flood Module)
1. **SAR dB Scaling:** What is the expected range of backscatter values for your model? Does your preprocessing clip at specific dB floors/ceilings (e.g. $[-35, 0]$ dB)?
2. **Optimal Decision Threshold:** Is $0.5$ the recommended operating threshold, or did ROC/PR curve analysis suggest an alternate threshold (e.g. $0.4$)?

### For Akshay (Landslide Module)
1. **HDF5 Layout:** We expect the Landslide4Sense patch dataset key to be `'img'` with shape $(128, 128, 14)$. Please confirm if your trained checkpoint expects $(128, 128, 14)$ or $(14, 128, 128)$.
2. **DEM & Slope Source:** Landslide4Sense benchmark uses ALOS PALSAR for terrain bands B13 and B14. The repository README also references SRTM DEM. Which one does your trained model expect?
3. **Slope Units:** Is Band 13 slope measured in degrees ($0^\circ - 90^\circ$) or percentage?
