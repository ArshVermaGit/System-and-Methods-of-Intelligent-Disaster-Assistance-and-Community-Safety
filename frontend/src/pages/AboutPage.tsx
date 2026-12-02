import React, { useEffect, useState } from 'react';
import { fetchOfficialInfo } from '../lib/api';

interface FloodEvalSummary {
  dataset?: string;
  model_architecture?: string;
  model_version?: string;
  applied_threshold?: number;
  status?: string;
  accuracy_figure_published?: boolean;
  reason?: string;
}

export const AboutPage: React.FC = () => {
  const [floodEval, setFloodEval] = useState<FloodEvalSummary | null>(null);

  useEffect(() => {
    fetchOfficialInfo()
      .then((res) => {
        if (res.flood_evaluation) {
          setFloodEval(res.flood_evaluation as FloodEvalSummary);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>How NIRVYX works</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          Plain-language overview of satellite surface-water detection, measured evaluation status, limitations, and data credits.
        </p>
      </div>

      {/* Method */}
      <section className="card">
        <h2 className="card-title">Method</h2>
        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
          NIRVYX downloads Sentinel-1 C-band Synthetic Aperture Radar (SAR) dual-polarisation imagery (VV + VH, orthorectified Sigma0 Ellipsoid converted to decibels at 10 m ground spacing) and runs a semantic segmentation model (<strong>{floodEval?.model_architecture || 'NIRVYX-U-Net-V2'}</strong>, version <code>{floodEval?.model_version || 'v2'}</code>, probability threshold <code>{floodEval?.applied_threshold ?? 0.35}</code>) to detect surface water pixels.
        </p>
        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.65, marginTop: '0.65rem' }}>
          Because radar detects all open water including normal rivers and lakes, NIRVYX compares detected water against the 30 m JRC Global Surface Water occurrence baseline (1984–2021) to separate <strong>permanent water</strong> from <strong>water outside usual water bodies</strong>. Overlapping OpenStreetMap buildings, roads, settlements, hospitals, schools, and emergency facilities with water outside permanent water gives an estimate of <strong>potential exposure</strong>.
        </p>
      </section>

      {/* Evaluation & Accuracy */}
      <section className="card">
        <h2 className="card-title">Measured accuracy</h2>
        {floodEval && floodEval.accuracy_figure_published ? (
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            Evaluated on held-out {floodEval.dataset} chips.
          </p>
        ) : (
          <div className="alert alert-warning" style={{ fontSize: '0.88rem' }}>
            <strong>Accuracy status: Unverified on held-out benchmark split.</strong>
            <p style={{ marginTop: '0.35rem' }}>
              {floodEval?.reason ||
                'Sen1Floods11 held-out test split accuracy figures are not published yet because the exact training split used for the checkpoint is unrecorded and held-out chips are not stored locally.'}
            </p>
          </div>
        )}
      </section>

      {/* Limitations */}
      <section className="card">
        <h2 className="card-title">Important limitations</h2>
        <ul style={{ paddingLeft: '1.25rem', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
          <li>
            <strong>Not live and not a forecast:</strong> Sentinel-1 satellite passes are days apart. Missing or old observations never mean an area is safe.
          </li>
          <li>
            <strong>Radar limits in towns and vegetation:</strong> C-band radar can miss flooded streets between dense buildings (double-bounce reflections) or under dense tree canopy/vegetation.
          </li>
          <li>
            <strong>False water detections:</strong> Radar shadow behind steep terrain, wind-roughened lakes, and very smooth flat dry surfaces (runways, large roofs, highways) can mimic open water or confuse classification.
          </li>
          <li>
            <strong>Newer reservoirs & incomplete map data:</strong> JRC Global Surface Water ends in 2021 so newer reservoirs may appear as water outside permanent water, and OpenStreetMap is crowd-sourced and may be incomplete.
          </li>
          <li>
            <strong>Landslide model unavailable:</strong> Satellite landslide detection is currently disconnected and publishes no predictions.
          </li>
        </ul>
      </section>

      {/* Credits & Student Disclaimer */}
      <section className="card">
        <h2 className="card-title">Data credits & project status</h2>
        <ul style={{ paddingLeft: '1.25rem', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
          <li>
            <strong>Satellite imagery:</strong> Contains modified Copernicus Sentinel data [2026] processed by NIRVYX (Sentinel-1 GRD via Copernicus Data Space Ecosystem).
          </li>
          <li>
            <strong>Permanent water baseline:</strong> EC JRC/Google Global Surface Water (1984–2021), Pekel et al. 2016.
          </li>
          <li>
            <strong>Reference maps & tiles:</strong> © OpenStreetMap contributors, licensed under{' '}
            <a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noopener noreferrer">
              ODbL 1.0
            </a>
            .
          </li>
          <li>
            <strong>Official alerts:</strong> NDMA SACHET CAP Feed (India).
          </li>
        </ul>

        <div className="alert alert-info" style={{ marginTop: '1rem', fontSize: '0.88rem' }}>
          <strong>Project notice:</strong> NIRVYX is a student project at VIT Bhopal University and is not affiliated with or endorsed by any government agency. It does not replace official warning authorities (NDMA, IMD, CWC, GSI, or Madhya Pradesh SDMA).
        </div>
      </section>
    </div>
  );
};
