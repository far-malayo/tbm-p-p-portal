import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import FullPageLoader from '../components/FullPageLoader';

interface LoadingContextValue {
  isLoading: boolean;
}

const LoadingContext = createContext<LoadingContextValue>({ isLoading: false });

interface LoadingProviderProps {
  children: ReactNode;
}

export function LoadingProvider({ children }: LoadingProviderProps) {
  const [activeRequests, setActiveRequests] = useState(0);

  useEffect(() => {
    const increase = () => setActiveRequests(prev => prev + 1);
    const decrease = () => setActiveRequests(prev => Math.max(0, prev - 1));

    const requestInterceptor = axios.interceptors.request.use((config: InternalAxiosRequestConfig) => {
      increase();
      return config;
    });

    const responseInterceptor = axios.interceptors.response.use(
      response => {
        decrease();
        return response;
      },
      (error: AxiosError) => {
        decrease();
        return Promise.reject(error);
      },
    );

    return () => {
      axios.interceptors.request.eject(requestInterceptor);
      axios.interceptors.response.eject(responseInterceptor);
    };
  }, []);

  const isLoading = activeRequests > 0;
  const contextValue = useMemo(() => ({ isLoading }), [isLoading]);

  return (
    <LoadingContext.Provider value={contextValue}>
      {children}
      {isLoading && <FullPageLoader />}
    </LoadingContext.Provider>
  );
}

export function useGlobalLoading() {
  return useContext(LoadingContext);
}
