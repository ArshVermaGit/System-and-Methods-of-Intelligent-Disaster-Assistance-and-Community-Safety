import React from 'react';
import { Link } from 'react-router';

export interface ColourBlockItem {
  id: string;
  caption: string;
  body?: string;
  items?: string[];
  to?: string;
  href?: string;
  linkLabel?: string;
}

export interface ColourBlocksProps {
  blocks: ColourBlockItem[];
}

export const ColourBlocks: React.FC<ColourBlocksProps> = ({ blocks }) => {
  return (
    <div className="colour-blocks">
      {blocks.map((block, index) => {
        const toneClass = index % 2 === 0 ? 'colour-block-grey' : 'colour-block-cream';
        return (
          <div key={block.id} className={`colour-block ${toneClass}`}>
            <p className="block-caption">{block.caption}</p>
            {block.body && <p className="colour-block-body">{block.body}</p>}
            {block.items && block.items.length > 0 && (
              <ul className="colour-block-list">
                {block.items.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            )}
            {block.to && (
              <Link to={block.to} className="colour-block-link">
                {block.linkLabel || block.caption}
              </Link>
            )}
            {block.href && (
              <a href={block.href} className="colour-block-link">
                {block.linkLabel || block.caption}
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
};
