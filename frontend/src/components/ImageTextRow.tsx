import React, { useState } from 'react';
import { Placeholder } from './Placeholder';

export interface ImageTextRowProps {
  imageSrc?: string | null;
  imageAlt?: string;
  credit?: string;
  placeholderText?: string;
  children: React.ReactNode;
}

export const ImageTextRow: React.FC<ImageTextRowProps> = ({
  imageSrc = null,
  imageAlt = '',
  credit,
  placeholderText = 'Photo is not available.',
  children,
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const canShowImage = Boolean(imageSrc) && failedSrc !== imageSrc;

  return (
    <div className="image-text-row">
      <div className="image-text-media">
        {canShowImage && imageSrc ? (
          <>
            <img
              src={imageSrc}
              alt={imageAlt}
              className="image-text-img"
              onError={() => setFailedSrc(imageSrc)}
            />
            {credit && <p className="source-credit">{credit}</p>}
          </>
        ) : (
          <Placeholder
            status="unavailable"
            variant="row"
            unavailableText={placeholderText}
          />
        )}
      </div>
      <div className="image-text-content">{children}</div>
    </div>
  );
};
