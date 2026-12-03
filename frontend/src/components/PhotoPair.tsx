import React, { useState } from 'react';
import { Link } from 'react-router';
import { Placeholder } from './Placeholder';

export interface PhotoPairItem {
  id: string;
  to: string;
  caption: string;
  imageSrc?: string | null;
  imageAlt?: string;
  credit?: string;
  placeholderText?: string;
}

export interface PhotoPairProps {
  items: [PhotoPairItem, PhotoPairItem];
}

export const PhotoPair: React.FC<PhotoPairProps> = ({ items }) => {
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});

  return (
    <div className="photo-pair">
      {items.map((item) => {
        const src = item.imageSrc || null;
        const canShowImage = Boolean(src) && !failedSrcs[src || ''];

        return (
          <div key={item.id} className="photo-pair-item">
            <Link to={item.to} className="photo-pair-media-link">
              {canShowImage && src ? (
                <img
                  src={src}
                  alt={item.imageAlt || item.caption}
                  className="photo-pair-img"
                  onError={() =>
                    setFailedSrcs((prev) => ({
                      ...prev,
                      [src]: true,
                    }))
                  }
                />
              ) : (
                <Placeholder
                  status="unavailable"
                  variant="photo"
                  unavailableText={item.placeholderText || 'Photo is not available.'}
                />
              )}
              <span className="photo-pair-caption">{item.caption}</span>
            </Link>
            {canShowImage && item.credit && <p className="source-credit">{item.credit}</p>}
          </div>
        );
      })}
    </div>
  );
};
