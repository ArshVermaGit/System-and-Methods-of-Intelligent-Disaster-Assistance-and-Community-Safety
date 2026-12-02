/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { fetchApiHealth, fetchPublicConfig, fetchSystemInfo, getTeamKey, parseApiError } from './api';
import type {
  ApiError,
  ApiHealthResponse,
  PublicConfigResponse,
  SystemInfoResponse,
} from '../types/api';

export type ConnectionState = 'checking' | 'connected' | 'unreachable';

export interface SystemStatusContextValue {
  connectionState: ConnectionState;
  healthData: ApiHealthResponse | null;
  publicConfig: PublicConfigResponse | null;
  systemInfo: SystemInfoResponse | null;
  error: ApiError | null;
  refresh: () => Promise<void>;
}

const SystemStatusContext = createContext<SystemStatusContextValue | undefined>(undefined);

export const SystemStatusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [connectionState, setConnectionState] = useState<ConnectionState>('checking');
  const [healthData, setHealthData] = useState<ApiHealthResponse | null>(null);
  const [publicConfig, setPublicConfig] = useState<PublicConfigResponse | null>(null);
  const [systemInfo, setSystemInfo] = useState<SystemInfoResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const checkStatus = useCallback(async () => {
    setConnectionState('checking');
    setError(null);
    try {
      const health = await fetchApiHealth();
      setHealthData(health);
      setConnectionState('connected');

      try {
        const pub = await fetchPublicConfig();
        setPublicConfig(pub);
      } catch {
        // secondary public metadata
      }

      if (getTeamKey()) {
        try {
          const sys = await fetchSystemInfo();
          setSystemInfo(sys);
        } catch {
          setSystemInfo(null);
        }
      }
    } catch (err) {
      setHealthData(null);
      setPublicConfig(null);
      setSystemInfo(null);
      setError(parseApiError(err));
      setConnectionState('unreachable');
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const health = await fetchApiHealth();
        if (ignore) return;
        setHealthData(health);
        setConnectionState('connected');

        try {
          const pub = await fetchPublicConfig();
          if (!ignore) setPublicConfig(pub);
        } catch {
          // secondary
        }

        if (getTeamKey()) {
          try {
            const sys = await fetchSystemInfo();
            if (!ignore) setSystemInfo(sys);
          } catch {
            if (!ignore) setSystemInfo(null);
          }
        }
      } catch (err) {
        if (ignore) return;
        setHealthData(null);
        setPublicConfig(null);
        setSystemInfo(null);
        setError(parseApiError(err));
        setConnectionState('unreachable');
      }
    }
    init();
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <SystemStatusContext.Provider
      value={{
        connectionState,
        healthData,
        publicConfig,
        systemInfo,
        error,
        refresh: checkStatus,
      }}
    >
      {children}
    </SystemStatusContext.Provider>
  );
};

export function useSystemStatus(): SystemStatusContextValue {
  const ctx = useContext(SystemStatusContext);
  if (!ctx) {
    return {
      connectionState: 'connected',
      healthData: null,
      publicConfig: null,
      systemInfo: null,
      error: null,
      refresh: async () => {},
    };
  }
  return ctx;
}
