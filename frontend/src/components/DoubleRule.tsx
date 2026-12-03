import React from 'react';
import { SingleRule } from './SingleRule';

export const DoubleRule: React.FC = () => {
  return (
    <div className="double-rule" aria-hidden="true">
      <SingleRule />
      <SingleRule />
    </div>
  );
};
