import React from 'react';
import { ContactFooter } from './ContactFooter';
import { Header } from './Header';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  return (
    <div className="page-column">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Header />
      <main className="main-content" id="main-content" tabIndex={-1}>
        {children}
      </main>
      <ContactFooter />
    </div>
  );
};
