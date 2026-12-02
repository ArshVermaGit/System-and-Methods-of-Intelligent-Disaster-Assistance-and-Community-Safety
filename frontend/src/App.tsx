import React from 'react';
import { Routes, Route } from 'react-router';
import { SystemStatusProvider } from './lib/SystemStatusContext';
import { LanguageProvider } from './lib/i18n';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { FloodPage } from './pages/FloodPage';
import { LandslidePage } from './pages/LandslidePage';
import { HistoryPage } from './pages/HistoryPage';
import { AssessmentDetailPage } from './pages/AssessmentDetailPage';
import { ExposurePage } from './pages/ExposurePage';
import { MapPage } from './pages/MapPage';
import { SystemInfoPage } from './pages/SystemInfoPage';
import { AlertsPage } from './pages/AlertsPage';
import { SafetyPage } from './pages/SafetyPage';
import { HelplinesPage } from './pages/HelplinesPage';
import { AboutPage } from './pages/AboutPage';
import { AdminPage } from './pages/AdminPage';
import { NotFoundPage } from './pages/NotFoundPage';

export const App: React.FC = () => {
  return (
    <SystemStatusProvider>
      <LanguageProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/alerts" element={<AlertsPage />} />
            <Route path="/safety" element={<SafetyPage />} />
            <Route path="/helplines" element={<HelplinesPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/flood" element={<FloodPage />} />
            <Route path="/landslide" element={<LandslidePage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/history/:id" element={<AssessmentDetailPage />} />
            <Route path="/exposure" element={<ExposurePage />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/system" element={<SystemInfoPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Layout>
      </LanguageProvider>
    </SystemStatusProvider>
  );
};
