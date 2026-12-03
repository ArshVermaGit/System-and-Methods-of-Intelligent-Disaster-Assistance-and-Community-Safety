import React, { useEffect, useState } from 'react';
import { ColourBlocks } from '../components/ColourBlocks';
import { DoubleRule } from '../components/DoubleRule';
import { ImageTextRow } from '../components/ImageTextRow';
import { PhotoPair } from '../components/PhotoPair';
import { Placeholder, type PlaceholderStatus } from '../components/Placeholder';
import officialData from '../data/officialInfo.json';
import { fetchOfficialAlerts } from '../lib/api';
import { formatIST } from '../lib/formatDate';
import type { HelplineEntry, OfficialAlertsResponse, SafetySection } from '../types/api';

const helplines = officialData.helplines as HelplineEntry[];
const safetySections = officialData.safety_sections as SafetySection[];

export const HomePage: React.FC = () => {
  const [alertsResp, setAlertsResp] = useState<OfficialAlertsResponse | null>(null);
  const [alertsStatus, setAlertsStatus] = useState<PlaceholderStatus>('loading');

  useEffect(() => {
    let ignore = false;
    async function loadAlerts() {
      try {
        const res = await fetchOfficialAlerts('bhopal', 'area');
        if (ignore) return;
        setAlertsResp(res);
        setAlertsStatus(res.available ? 'ready' : 'unavailable');
      } catch {
        if (ignore) return;
        setAlertsResp(null);
        setAlertsStatus('unavailable');
      }
    }
    loadAlerts();
    return () => {
      ignore = true;
    };
  }, []);

  const homeSafety = safetySections[0];

  return (
    <div>
      <section className="section-block" aria-label="Official alerts">
        <h1 className="section-heading">Official alerts (NDMA SACHET)</h1>
        <Placeholder
          status={alertsStatus}
          variant="section"
          unavailableText="Official alerts are not available."
          safetyNote="This does not mean the area is safe."
          officialSource={{
            label: 'NDMA SACHET Official Website',
            url: 'https://sachet.ndma.gov.in/About',
          }}
          timeoutMs={10000}
        >
          {alertsResp && alertsResp.data.alerts.length === 0 ? (
            <div className="prose">
              <p>
                No alerts were returned by the feed
                {alertsResp.updatedAt ? ` at ${formatIST(alertsResp.updatedAt)}` : ''}. This does
                not mean the area is safe.
              </p>
              <p>
                <a
                  href={alertsResp.data.portal_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  NDMA SACHET Official Website
                </a>
              </p>
            </div>
          ) : (
            <div className="long-list-container">
              <ul>
                {(alertsResp?.data.alerts || []).slice(0, 5).map((alert) => (
                  <li key={alert.identifier}>
                    <strong>{alert.headline}</strong>
                    <br />
                    Area: {alert.area_desc.join(', ') || 'See official alert'} · Issued:{' '}
                    {formatIST(alert.effective || alert.sent)} · Expires:{' '}
                    {formatIST(alert.expires)} ·{' '}
                    <a href={alert.source_url} target="_blank" rel="noopener noreferrer">
                      Official CAP notice
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Placeholder>
      </section>

      <DoubleRule />

      <section className="section-block" aria-label="Hazards">
        <h2 className="section-heading">Hazards</h2>
        <PhotoPair
          items={[
            {
              id: 'flood',
              to: '/flood',
              caption: 'Flood',
              placeholderText: 'Photo is not available.',
            },
            {
              id: 'landslide',
              to: '/landslide',
              caption: 'Landslide',
              placeholderText: 'Photo is not available.',
            },
          ]}
        />
      </section>

      <DoubleRule />

      <section className="section-block" aria-label="Quick sections">
        <ColourBlocks
          blocks={[
            {
              id: 'flood-block',
              caption: 'Flood observations',
              body: 'Reviewed Sentinel-1 surface water maps and flood safety guidance.',
              to: '/flood',
              linkLabel: 'Open Flood',
            },
            {
              id: 'landslide-block',
              caption: 'Landslide status',
              body: 'Official GSI Bhusanket links and landslide safety guidance.',
              to: '/landslide',
              linkLabel: 'Open Landslide',
            },
            {
              id: 'helplines-block',
              caption: 'Emergency: 112',
              body: 'Verified national and state emergency helpline numbers.',
              href: '#helplines',
              linkLabel: 'View Helplines',
            },
          ]}
        />
      </section>

      <DoubleRule />

      <section className="section-block" aria-label="About NIRVYX">
        <ImageTextRow placeholderText="Photo is not available.">
          <h2 className="sub-heading">About NIRVYX</h2>
          <p className="prose">
            NIRVYX displays reviewed Sentinel-1 satellite observations of surface water alongside
            official NDMA SACHET alerts and verified emergency helplines. It does not forecast
            events and does not replace official warning authorities.
          </p>
        </ImageTextRow>
      </section>

      {homeSafety && (
        <>
          <DoubleRule />
          <section className="section-block" aria-label="Safety guidance">
            <h2 className="section-heading">Safety guidance</h2>
            <p className="prose">
              <strong>{homeSafety.summary_label}</strong>{' '}
              {homeSafety.sources.map((src, idx) => (
                <React.Fragment key={src.url}>
                  {idx > 0 && ' · '}
                  <a href={src.url} target="_blank" rel="noopener noreferrer">
                    {src.name}
                  </a>
                </React.Fragment>
              ))}{' '}
              (last checked {homeSafety.last_checked})
            </p>
            <div className="long-list-container">
              {homeSafety.groups.slice(0, 3).map((grp) => (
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

      <DoubleRule />

      <section id="helplines" className="section-block" aria-label="Helplines">
        <h2 className="section-heading">Helplines</h2>
        <div className="long-list-container">
          <ul>
            {helplines.map((item) => (
              <li key={item.number}>
                <a href={item.tel_href}>
                  <strong>{item.number}</strong>
                </a>{' '}
                — {item.service} ({item.region}). Source:{' '}
                <a href={item.source_url} target="_blank" rel="noopener noreferrer">
                  {item.source_name}
                </a>{' '}
                · Last checked {item.last_checked}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
};
