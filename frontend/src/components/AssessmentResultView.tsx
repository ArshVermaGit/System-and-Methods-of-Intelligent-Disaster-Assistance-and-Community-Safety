import React from 'react';
import {
  getFileDownloadUrl,
  getMaskGeoJsonUrl,
  getOverlayImageUrl,
} from '../lib/api';
import { formatIST } from '../lib/formatDate';
import type { Assessment } from '../types/api';
import { ColourBlocks } from './ColourBlocks';
import { SingleRule } from './SingleRule';

interface AssessmentResultViewProps {
  assessment: Assessment;
}

function formatArea(areaM2: number | null | undefined): string {
  if (areaM2 === null || areaM2 === undefined) return 'Not available';
  if (areaM2 > 1_000_000) return `${(areaM2 / 1_000_000).toFixed(2)} km²`;
  return `${Math.round(areaM2).toLocaleString()} m²`;
}

export const AssessmentResultView: React.FC<AssessmentResultViewProps> = ({ assessment }) => {
  const summary = assessment.summary;
  const isCompleted = assessment.status === 'completed';

  return (
    <section className="section-block" aria-label="Satellite observation details">
      <h2 className="sub-heading" style={{ textTransform: 'capitalize' }}>
        {assessment.hazard_type} satellite observation
      </h2>
      <p className="prose">Past satellite observation. Not a forecast or live warning.</p>

      <div className="long-list-container">
        <ul>
          <li>
            <strong>Source:</strong> {assessment.source_name}
          </li>
          <li>
            <strong>Captured (IST):</strong> {formatIST(assessment.acquisition_time)}
          </li>
          {assessment.model_version && (
            <li>
              <strong>Model:</strong> {assessment.model_version}
            </li>
          )}
          {assessment.orbit_direction && (
            <li>
              <strong>Orbit / Area:</strong> {assessment.orbit_direction}{' '}
              {assessment.area_id ? `(${assessment.area_id})` : ''}
            </li>
          )}
          {assessment.copernicus_credit && (
            <li>
              <strong>Data Attribution:</strong> {assessment.copernicus_credit}
            </li>
          )}
        </ul>
      </div>

      {isCompleted && summary && (
        <>
          <SingleRule />
          <p className="prose">
            <strong>Usable data:</strong>{' '}
            {summary.usable_data_percent !== undefined
              ? `${summary.usable_data_percent.toFixed(2)}%`
              : 'Not available'}{' '}
            · No-data pixels are never counted as dry land.
          </p>

          <ColourBlocks
            blocks={[
              {
                id: 'inundated',
                caption: formatArea(summary.inundated_water_area_m2 ?? summary.hazard_area_m2),
                body: 'Water outside usual water bodies',
              },
              {
                id: 'permanent',
                caption: formatArea(summary.permanent_water_area_m2),
                body: 'Permanent water bodies (JRC GSW)',
              },
              {
                id: 'total-water',
                caption: formatArea(summary.all_water_area_m2),
                body: 'Total detected water',
              },
            ]}
          />

          {summary.permanent_water_attribution && (
            <p className="source-credit">
              {summary.permanent_water_attribution}. {summary.permanent_water_note}
            </p>
          )}
        </>
      )}

      {isCompleted && (
        <div className="section-block" style={{ textAlign: 'center' }}>
          <h3 className="sub-heading">Downloads</h3>
          <p className="prose">
            <a
              href={getOverlayImageUrl(assessment.assessment_id)}
              download={`${assessment.hazard_type}_${assessment.assessment_id}_overlay.png`}
              target="_blank"
              rel="noreferrer"
            >
              Overlay PNG
            </a>
            {assessment.is_georeferenced && (
              <>
                {' | '}
                <a
                  href={getMaskGeoJsonUrl(assessment.assessment_id)}
                  download={`${assessment.hazard_type}_${assessment.assessment_id}_mask.geojson`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Mask GeoJSON
                </a>
              </>
            )}
          </p>
          <details className="prose">
            <summary style={{ cursor: 'pointer' }}>Advanced downloads (GeoTIFF rasters)</summary>
            <p className="prose">
              <a
                href={getFileDownloadUrl(assessment.assessment_id, 'mask')}
                download={`${assessment.hazard_type}_${assessment.assessment_id}_mask.tif`}
              >
                Mask GeoTIFF
              </a>
              {' | '}
              <a
                href={getFileDownloadUrl(assessment.assessment_id, 'probability')}
                download={`${assessment.hazard_type}_${assessment.assessment_id}_probability.tif`}
              >
                Probability GeoTIFF
              </a>
            </p>
          </details>
        </div>
      )}
    </section>
  );
};
