import React from 'react';
import type { ApiError } from '../types/api';

interface ErrorAlertProps {
  error: ApiError | null;
  onDismiss?: () => void;
}

export const ErrorAlert: React.FC<ErrorAlertProps> = ({ error, onDismiss }) => {
  if (!error) return null;

  return (
    <div className="alert alert-error" role="alert">
      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
          <span style={{ fontWeight: 700, fontSize: '0.85rem', textTransform: 'uppercase' }}>
            [{error.code}]
          </span>
          <span style={{ fontWeight: 600 }}>{error.message}</span>
        </div>

        {error.details && Object.keys(error.details).length > 0 && (
          <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', opacity: 0.9 }}>
            {Array.isArray(error.details.invalid_features) ? (
              <ul style={{ paddingLeft: '1.25rem', marginTop: '0.25rem' }}>
                {(error.details.invalid_features as Array<{ index: number; reason: string }>).map((item, idx) => (
                  <li key={idx}>
                    Feature #{item.index}: {item.reason}
                  </li>
                ))}
              </ul>
            ) : (
              <pre
                style={{
                  background: 'rgba(0,0,0,0.3)',
                  padding: '0.5rem',
                  borderRadius: '4px',
                  overflowX: 'auto',
                  marginTop: '0.25rem',
                }}
              >
                {JSON.stringify(error.details, null, 2)}
              </pre>
            )}
          </div>
        )}
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          style={{
            background: 'none',
            border: 'none',
            color: 'inherit',
            cursor: 'pointer',
            fontSize: '1.2rem',
            lineHeight: 1,
            opacity: 0.7,
          }}
          aria-label="Dismiss error"
        >
          ×
        </button>
      )}
    </div>
  );
};
