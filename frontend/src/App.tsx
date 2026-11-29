import React from 'react';
import { Routes, Route } from 'react-router';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { SystemInfoPage } from './pages/SystemInfoPage';
import { NotFoundPage } from './pages/NotFoundPage';

export const App: React.FC = () => {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route
          path="/flood"
          element={
            <PlaceholderPage
              title="Flood Assessment"
              description="Surface water segmentation using Sentinel-1 SAR imagery (Sen1Floods11 benchmark) to assess inundation extent."
              scheduledStep="Step 5 (Hazard Pipelines)"
              hazardDomain="Flood Hazard (Sen1Floods11, Sentinel-1, GloFAS)"
            />
          }
        />
        <Route
          path="/landslide"
          element={
            <PlaceholderPage
              title="Landslide Assessment"
              description="Detection and segmentation of landslide hazard zones using Sentinel-2 MSI and SRTM elevation products."
              scheduledStep="Step 5 (Hazard Pipelines)"
              hazardDomain="Landslide Hazard (Landslide4Sense, Sentinel-2, SRTM)"
            />
          }
        />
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
        <Route
          path="/exposure"
          element={
            <PlaceholderPage
              title="Exposure & Impact Analysis"
              description="Calculates geographical intersection with OpenStreetMap buildings, road networks, and populated settlements."
              scheduledStep="Step 6 (Geospatial & Exposure Analysis)"
            />
          }
        />
        <Route
          path="/history"
          element={
            <PlaceholderPage
              title="Assessment History"
              description="Historical record of processed assessments, metrics, and spatial query outputs stored in PostGIS."
              scheduledStep="Step 4 (PostGIS Database & History API)"
            />
          }
        />
        <Route path="/system" element={<SystemInfoPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
};
