import React, { useState } from 'react';
import { CitySearch } from '../components/CitySearch';
import { DoubleRule } from '../components/DoubleRule';
import { HelplineLookupSection } from '../components/HelplineLookupSection';
import { ImageTextRow } from '../components/ImageTextRow';
import { Placeholder } from '../components/Placeholder';
import { SingleRule } from '../components/SingleRule';
import officialData from '../data/officialInfo.json';
import type { IndiaLocation, SafetySection } from '../types/api';

const landslideSafety = (officialData.safety_sections as SafetySection[]).find(
  (s) => s.id === 'landslides'
);

export const LandslidePage: React.FC = () => {
  const [selectedLocation, setSelectedLocation] = useState<IndiaLocation | null>(null);

  return (
    <div>
      <section className="section-block" aria-label="Landslide status">
        <h1 className="section-heading">Landslide</h1>
        <p className="prose">Landslide monitoring status and official safety guidance.</p>
      </section>

      <SingleRule />

      <CitySearch
        selectedLocation={selectedLocation}
        onSelectLocation={setSelectedLocation}
        label="Search city in India"
      />

      <SingleRule />

      <section className="section-block" aria-label="Landslide assessment">
        <Placeholder
          status="unavailable"
          variant="section"
          unavailableText="Landslide data is not available."
          safetyNote="Satellite landslide assessment is not yet available. This does not mean the area is safe."
          officialSource={{
            label: 'GSI Bhusanket Portal (Geological Survey of India)',
            url: 'https://bhusanket.gsi.gov.in/',
          }}
        />
      </section>

      <DoubleRule />

      <section className="section-block" aria-label="Official landslide portal">
        <ImageTextRow placeholderText="Photo is not available.">
          <h2 className="sub-heading">Official information &amp; forecasts</h2>
          <p className="prose">
            For official landslide bulletins and national susceptibility maps across India:
          </p>
          <p className="prose">
            <a
              href="https://bhusanket.gsi.gov.in/"
              target="_blank"
              rel="noopener noreferrer"
            >
              GSI Bhusanket Portal (Geological Survey of India)
            </a>
          </p>
        </ImageTextRow>
      </section>

      <DoubleRule />

      <HelplineLookupSection
        selectedLocation={selectedLocation}
        onSelectLocation={setSelectedLocation}
        showSearch={false}
        title="Landslide & emergency helplines"
      />

      {landslideSafety && (
        <>
          <DoubleRule />
          <section className="section-block" aria-label="Landslide safety guidance">
            <h2 className="section-heading">Landslide safety guidance</h2>
            <p className="prose">
              <strong>{landslideSafety.summary_label}</strong>{' '}
              {landslideSafety.sources.map((src, idx) => (
                <React.Fragment key={src.url}>
                  {idx > 0 && ' · '}
                  <a href={src.url} target="_blank" rel="noopener noreferrer">
                    {src.name}
                  </a>
                </React.Fragment>
              ))}{' '}
              (last checked {landslideSafety.last_checked})
            </p>

            <div className="long-list-container">
              {landslideSafety.groups.map((grp) => (
                <div key={grp.heading}>
                  <h3 className="long-list-subhead">{grp.heading}</h3>
                  <ul>
                    {grp.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
