#!/usr/bin/env python3
"""Sen1Floods11 held-out test split evaluation for NIRVYX flood segmentation.

This script evaluates the flood U-Net model against ground truth chips from the
Sen1Floods11 benchmark dataset (Bonafilia et al. 2020 / Cloud to Street).

Evaluation Contract:
- Input chips: 2-band Sentinel-1 SAR (Band 1: VV, Band 2: VH backscatter in dB).
- Ground truth labels:
    -1 = no-data / invalid (must be ignored)
     0 = not water
     1 = water
- Metrics reported:
    - Intersection over Union (IoU / Jaccard Index)
    - Precision
    - Recall
    - False Positives (FP)
    - False Negatives (FN)
    - True Positives (TP)
    - True Negatives (TN)

Per NIRVYX honesty guidelines:
If the training split used to train the checkpoint is unknown or test chips
are unavailable, no accuracy figures are published.
"""

import argparse
import json
import logging
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import rasterio

# Ensure repo root is on sys.path
REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from flood.config import FloodConfig  # noqa: E402
from flood.inference.predictor import FloodPredictor  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("evaluate_flood_model")


def compute_binary_metrics(
    y_pred: np.ndarray,
    y_true: np.ndarray,
) -> Dict[str, Any]:
    """Calculate IoU, Precision, Recall, FP, FN, TP, TN ignoring -1 nodata."""
    valid_mask = (y_true >= 0) & (y_pred != 255)
    pred_v = y_pred[valid_mask]
    true_v = y_true[valid_mask]

    tp = int(np.sum((pred_v == 1) & (true_v == 1)))
    fp = int(np.sum((pred_v == 1) & (true_v == 0)))
    fn = int(np.sum((pred_v == 0) & (true_v == 1)))
    tn = int(np.sum((pred_v == 0) & (true_v == 0)))

    precision = float(tp / (tp + fp)) if (tp + fp) > 0 else 0.0
    recall = float(tp / (tp + fn)) if (tp + fn) > 0 else 0.0
    iou = float(tp / (tp + fp + fn)) if (tp + fp + fn) > 0 else 0.0
    dice = float(2 * tp / (2 * tp + fp + fn)) if (2 * tp + fp + fn) > 0 else 0.0

    return {
        "true_positives": tp,
        "false_positives": fp,
        "false_negatives": fn,
        "true_negatives": tn,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "iou": round(iou, 4),
        "dice": round(dice, 4),
        "evaluated_pixels": int(np.sum(valid_mask)),
    }


def evaluate_dataset(
    predictor: FloodPredictor,
    chips_dir: Path,
    labels_dir: Path,
    chip_names: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Run evaluation across all matched chips."""
    total_tp = 0
    total_fp = 0
    total_fn = 0
    total_tn = 0
    total_pixels = 0
    evaluated_chips = 0

    if chip_names is None:
        chip_files = sorted(chips_dir.glob("*.tif"))
    else:
        chip_files = [chips_dir / name for name in chip_names]

    logger.info("Found %d candidate chips for evaluation.", len(chip_files))

    for chip_path in chip_files:
        if not chip_path.is_file():
            continue

        label_path = labels_dir / chip_path.name
        if not label_path.is_file():
            logger.warning("Missing label for chip: %s", chip_path.name)
            continue

        with rasterio.open(chip_path) as src_chip:
            img = src_chip.read().astype(np.float32)

        with rasterio.open(label_path) as src_label:
            gt = src_label.read(1).astype(np.int16)

        pred_result = predictor.predict_array(img)
        pred_mask = pred_result["mask"]

        m = compute_binary_metrics(pred_mask, gt)
        total_tp += m["true_positives"]
        total_fp += m["false_positives"]
        total_fn += m["false_negatives"]
        total_tn += m["true_negatives"]
        total_pixels += m["evaluated_pixels"]
        evaluated_chips += 1

    overall_precision = (
        float(total_tp / (total_tp + total_fp)) if (total_tp + total_fp) > 0 else 0.0
    )
    overall_recall = float(total_tp / (total_tp + total_fn)) if (total_tp + total_fn) > 0 else 0.0
    overall_iou = (
        float(total_tp / (total_tp + total_fp + total_fn))
        if (total_tp + total_fp + total_fn) > 0
        else 0.0
    )
    overall_dice = (
        float(2 * total_tp / (2 * total_tp + total_fp + total_fn))
        if (2 * total_tp + total_fp + total_fn) > 0
        else 0.0
    )

    return {
        "status": "evaluated",
        "accuracy_figure_published": True,
        "evaluated_chips_count": evaluated_chips,
        "evaluated_pixels_count": total_pixels,
        "metrics": {
            "iou": round(overall_iou, 4),
            "dice": round(overall_dice, 4),
            "precision": round(overall_precision, 4),
            "recall": round(overall_recall, 4),
            "true_positives": total_tp,
            "false_positives": total_fp,
            "false_negatives": total_fn,
            "true_negatives": total_tn,
        },
    }


def main():
    parser = argparse.ArgumentParser(
        description="Evaluate NIRVYX flood segmentation on Sen1Floods11."
    )
    parser.add_argument(
        "--checkpoint",
        type=Path,
        default=REPO_ROOT / "models" / "best_unet_v2.pth",
        help="Path to trained model checkpoint.",
    )
    parser.add_argument(
        "--chips-dir",
        type=Path,
        default=(
            REPO_ROOT
            / "data"
            / "sen1floods11"
            / "v1.1"
            / "data"
            / "flood_events"
            / "HandLabeled"
            / "S1Hand"
        ),
        help="Directory with Sen1Floods11 S1 GeoTIFF chips.",
    )
    parser.add_argument(
        "--labels-dir",
        type=Path,
        default=(
            REPO_ROOT
            / "data"
            / "sen1floods11"
            / "v1.1"
            / "data"
            / "flood_events"
            / "HandLabeled"
            / "LabelHand"
        ),
        help="Directory with ground truth label chips.",
    )
    parser.add_argument(
        "--split-file",
        type=Path,
        default=None,
        help="Optional text/csv file listing chip filenames for the held-out test split.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=REPO_ROOT / "docs" / "flood_model_evaluation.json",
        help="Destination JSON report path.",
    )
    args = parser.parse_args()

    checkpoint_exists = args.checkpoint.is_file()
    chips_exist = args.chips_dir.is_dir()
    labels_exist = args.labels_dir.is_dir()

    report: Dict[str, Any] = {
        "dataset": "Sen1Floods11 (Cloud to Street / Bonafilia et al. 2020)",
        "model_architecture": "NIRVYX-U-Net-V2",
        "model_version": "v2",
        "checkpoint": str(args.checkpoint.name) if checkpoint_exists else None,
        "applied_threshold": 0.35,
        "evaluation_contract": {
            "bands": "2 bands (VV, VH in dB)",
            "label_encoding": {
                "-1": "no-data (ignored)",
                "0": "non-water",
                "1": "water",
            },
        },
    }

    if not checkpoint_exists:
        report.update(
            {
                "status": "unverified",
                "accuracy_figure_published": False,
                "reason": f"Model checkpoint not found at {args.checkpoint}.",
            }
        )
    elif not chips_exist or not labels_exist:
        logger.warning(
            "Sen1Floods11 test chips directory not found at '%s'. Publishing no accuracy figure.",
            args.chips_dir,
        )
        report.update(
            {
                "status": "unverified",
                "accuracy_figure_published": False,
                "reason": (
                    "Sen1Floods11 held-out test split data is not stored locally in this "
                    "repository, and the exact training split used by model author (Ayush Gupta) "
                    "is unrecorded. Per NIRVYX honesty guidelines, no accuracy figures are "
                    "published until the held-out test split is verified and evaluated."
                ),
            }
        )
    else:
        config = FloodConfig(
            model_version="v2",
            checkpoint_path=args.checkpoint,
            device="cpu",
            threshold=0.35,
        )
        predictor = FloodPredictor(config)

        chip_names = None
        if args.split_file and args.split_file.is_file():
            chip_names = [
                line.strip() for line in args.split_file.read_text().splitlines() if line.strip()
            ]

        result = evaluate_dataset(predictor, args.chips_dir, args.labels_dir, chip_names)
        report.update(result)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    logger.info("Saved evaluation report to %s", args.output)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
