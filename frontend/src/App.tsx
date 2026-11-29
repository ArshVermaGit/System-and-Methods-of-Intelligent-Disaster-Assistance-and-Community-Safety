import React from 'react';
import { Routes, Route } from 'react-router';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { FloodPage } from './pages/FloodPage';
import { LandslidePage } from './pages/LandslidePage';
import { HistoryPage } from './pages/HistoryPage';
import { AssessmentDetailPage } from './pages/AssessmentDetailPage';
import { ExposurePage } from './pages/ExposurePage';
import { SystemInfoPage } from './pages/SystemInfoPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { NotFoundPage } from './pages/NotFoundPage';

export const App: React.FC = () => {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/flood" element={<FloodPage />} />
        <Route path="/landslide" element={<LandslidePage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/history/:id" element={<AssessmentDetailPage />} />
        <Route path="/exposure" element={<ExposurePage />} />
        <Route
          path="/map"
          element={
            <PlaceholderPage
              title="Interactive Hazard Map"
              description="Interactive geospatial map visualization with dynamic transparent raster overlays and vector boundary layers."
              scheduledStep="Step 8 (Interactive Map)"
            />
          }
        />
        <Route path="/system" element={<SystemInfoPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
};
