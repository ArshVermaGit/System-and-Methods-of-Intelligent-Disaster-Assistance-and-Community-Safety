import React, { useEffect, useState } from 'react';

export type PlaceholderStatus = 'loading' | 'unavailable' | 'timeout' | 'ready';

export interface OfficialSourceLink {
  label: string;
  url: string;
}

export interface PlaceholderProps {
  status: PlaceholderStatus;
  unavailableText: string;
  safetyNote?: string;
  officialSource?: OfficialSourceLink;
  variant?: 'section' | 'photo' | 'row' | 'map';
  timeoutMs?: number;
  timeoutKey?: string;
  className?: string;
  children?: React.ReactNode;
}

const VARIANT_CLASS: Record<NonNullable<PlaceholderProps['variant']>, string> = {
  section: 'placeholder-section',
  photo: 'placeholder-photo',
  row: 'placeholder-row',
  map: 'placeholder-map',
};

export const Placeholder: React.FC<PlaceholderProps> = ({
  status,
  unavailableText,
  safetyNote,
  officialSource,
  variant = 'section',
  timeoutMs = 10000,
  timeoutKey = 'default',
  className = '',
  children,
}) => {
  const [timedOutToken, setTimedOutToken] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'loading' || timeoutMs <= 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      setTimedOutToken(timeoutKey);
    }, timeoutMs);
    return () => window.clearTimeout(timer);
  }, [status, timeoutMs, timeoutKey]);

  const effectiveStatus: PlaceholderStatus =
    status === 'loading' && timedOutToken === timeoutKey ? 'timeout' : status;

  if (effectiveStatus === 'ready') {
    return <>{children}</>;
  }

  const classes = ['placeholder', VARIANT_CLASS[variant], className].filter(Boolean).join(' ');

  if (effectiveStatus === 'loading') {
    return (
      <div
        className={classes}
        role="status"
        aria-busy="true"
        aria-label="Loading"
        data-placeholder-state="loading"
      />
    );
  }

  return (
    <div
      className={classes}
      role="status"
      data-placeholder-state={effectiveStatus}
    >
      <p>
        <strong>{unavailableText}</strong>
      </p>
      {safetyNote && <p>{safetyNote}</p>}
      {officialSource && (
        <p>
          <a href={officialSource.url} target="_blank" rel="noopener noreferrer">
            {officialSource.label}
          </a>
        </p>
      )}
    </div>
  );
};
