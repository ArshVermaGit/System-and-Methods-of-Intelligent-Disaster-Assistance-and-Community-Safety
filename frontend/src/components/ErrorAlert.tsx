import React from 'react';
import type { ApiError } from '../types/api';

interface ErrorAlertProps {
  error: ApiError | null;
  onDismiss?: () => void;
}

export const ErrorAlert: React.FC<ErrorAlertProps> = ({ error, onDismiss }) => {
  if (!error) return null;

  const invalidFeatures = Array.isArray(error.details?.invalid_features)
    ? (error.details?.invalid_features as Array<{ index: number; reason: string }>)
    : null;

  return (
    <div className="alert alert-error" role="alert">
      <div style={{ flex: 1 }}>
        <div>{error.message}</div>

        {invalidFeatures && invalidFeatures.length > 0 && (
          <ul style={{ paddingLeft: '1.25rem', marginTop: '0.35rem', fontSize: '0.85rem' }}>
            {invalidFeatures.map((item, idx) => (
              <li key={idx}>
                Feature {item.index}: {item.reason}
              </li>
            ))}
          </ul>
        )}
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          style={{
            background: 'none',
            border: 'none',
            color: 'inherit',
            cursor: 'pointer',
            fontSize: '1.25rem',
            lineHeight: 1,
            padding: '0 0.25rem',
          }}
        >
          ×
        </button>
      )}
    </div>
  );
};
