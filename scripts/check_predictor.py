"""CLI validation tool for testing model predictors against the NIRVYX model contract.

Usage:
    python scripts/check_predictor.py --hazard flood --checkpoint models/flood.pt \
        --input data/raw/samples/sample_flood_bhopal_utm.tif
    python scripts/check_predictor.py --hazard landslide --checkpoint models/landslide.pt \
        --input data/raw/samples/sample_landslide_14band.tif
"""

import argparse
import importlib
import sys
from pathlib import Path

# Ensure repository root is on sys.path
REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.app.services.contracts import validate_predictor_output  # noqa: E402
from backend.app.services.input_validation import (  # noqa: E402
    validate_flood_input,
    validate_landslide_input,
)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Verify model predictor implementation against NIRVYX CONTRACTS.md Section 5."
    )
    parser.add_argument(
        "--hazard",
        required=True,
        choices=["flood", "landslide"],
        help="Hazard type to validate",
    )
    parser.add_argument(
        "--checkpoint",
        required=True,
        type=Path,
        help="Path to trained model weights / checkpoint",
    )
    parser.add_argument(
        "--input",
        required=True,
        type=Path,
        help="Path to sample input raster (GeoTIFF or HDF5)",
    )
    parser.add_argument(
        "--predictor",
        default=None,
        help="Python module path (default: flood.predict or landslide.predict)",
    )
    parser.add_argument(
        "--device",
        default="cpu",
        help="Computation device (cpu or cuda)",
    )
    parser.add_argument(
        "--threshold",
        type=float,
        default=0.5,
        help="Binary decision threshold (default: 0.5)",
    )

    args = parser.parse_args()

    predictor_module_name = args.predictor or (
        "flood.predict" if args.hazard == "flood" else "landslide.predict"
    )

    print("==================================================================")
    print("            NIRVYX Model Predictor Contract Checker              ")
    print("==================================================================")
    print(f"Hazard:       {args.hazard}")
    print(f"Checkpoint:   {args.checkpoint}")
    print(f"Input file:   {args.input}")
    print(f"Module:       {predictor_module_name}")
    print(f"Device:       {args.device}")
    print(f"Threshold:    {args.threshold}")
    print("------------------------------------------------------------------")

    # 1. Verify files exist
    if not args.checkpoint.exists():
        print(f"[FAIL] Checkpoint path does not exist: {args.checkpoint}")
        return 1

    if not args.input.exists():
        print(f"[FAIL] Input file path does not exist: {args.input}")
        return 1

    # 2. Validate input raster
    print("[1/5] Validating input raster...")
    try:
        if args.hazard == "flood":
            raster_input = validate_flood_input(args.input)
        else:
            raster_input = validate_landslide_input(args.input)
        print(
            f"  [+] Input valid: {raster_input.width}x{raster_input.height}, "
            f"{raster_input.channels} bands, CRS: {raster_input.crs or 'None (non-georeferenced)'}"
        )
    except Exception as exc:
        print(f"[FAIL] Input raster validation failed: {exc}")
        return 1

    # 3. Import predictor module
    print(f"[2/5] Importing predictor module '{predictor_module_name}'...")
    try:
        mod = importlib.import_module(predictor_module_name)
    except ModuleNotFoundError:
        print(
            f"[FAIL] Could not import '{predictor_module_name}'. "
            "Make sure PYTHONPATH includes the module root."
        )
        return 1
    except Exception as exc:
        print(f"[FAIL] Error importing '{predictor_module_name}': {exc}")
        return 1

    has_loader = hasattr(mod, "create_predictor") or hasattr(mod, "load_model")
    if not has_loader:
        print(
            f"[FAIL] Module '{predictor_module_name}' is missing required "
            "function 'create_predictor()' or 'load_model()'."
        )
        return 1
    print("  [+] Module and required functions found.")

    # 4. Load model
    print("[3/5] Calling model loader...")
    try:
        if hasattr(mod, "create_predictor"):
            model = mod.create_predictor(str(args.checkpoint), device=args.device)
        else:
            model = mod.load_model(str(args.checkpoint), device=args.device)
        print("  [+] Model loaded successfully.")
    except Exception as exc:
        print(f"[FAIL] loader raised an exception: {exc}")
        return 1

    # 5. Execute predict() and validate contract
    print("[4/5] Executing predict()...")
    try:
        if hasattr(model, "predict_array"):
            h, w = raster_input.height, raster_input.width
            if h <= 512 and w <= 512 and (h != 512 or w != 512):
                import numpy as np

                padded = np.full(
                    (raster_input.image.shape[0], 512, 512),
                    fill_value=np.nan,
                    dtype=np.float32,
                )
                padded[:, :h, :w] = raster_input.image
                full_out = model.predict_array(padded)
                raw_output = {
                    "probability": full_out["probability"][:h, :w],
                    "mask": full_out["mask"][:h, :w],
                    "valid_mask": full_out["valid_mask"][:h, :w],
                    "model": full_out.get("model", {}),
                    "width": w,
                    "height": h,
                }
            else:
                raw_output = model.predict_array(raster_input.image)
            if "metadata" not in raw_output and "model" in raw_output:
                raw_output["metadata"] = raw_output["model"]
        else:
            raw_output = mod.predict(model, raster_input.image, threshold=args.threshold)
    except Exception as exc:
        print(f"[FAIL] predict() raised an exception: {exc}")
        return 1

    print("[5/5] Validating output contract...")
    try:
        result = validate_predictor_output(
            raw_output,
            expected_shape=(raster_input.height, raster_input.width),
        )
        print("  [+] Output structure conforms to CONTRACTS.md Section 5:")
        print(
            f"      - Probability shape: {result.probability.shape}, "
            f"dtype: {result.probability.dtype}"
        )
        print(f"      - Mask shape:        {result.mask.shape}, dtype: {result.mask.dtype}")
        print(f"      - Metadata:          {result.metadata}")

        hazard_count = int((result.mask == 1).sum())
        valid_count = int((result.mask != 255).sum())
        fraction = hazard_count / valid_count if valid_count > 0 else 0.0
        print(f"  [+] Hazard pixels: {hazard_count}/{valid_count} ({fraction:.2%})")

    except Exception as exc:
        print(f"[FAIL] Predictor output contract validation failed: {exc}")
        return 1

    print("------------------------------------------------------------------")
    print("[SUCCESS] All predictor contract checks passed! Ready for NIRVYX.")
    print("==================================================================")
    return 0


if __name__ == "__main__":
    sys.exit(main())
