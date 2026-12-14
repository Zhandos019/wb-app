"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type LoadingContextType = {
  showLoading: (message?: string) => void;
  hideLoading: () => void;
};

const LoadingContext = createContext<LoadingContextType | null>(null);

export function LoadingProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("Загрузка...");

  const showLoading = useCallback((text = "Загрузка...") => {
    setMessage(text);
    setLoading(true);
  }, []);

  const hideLoading = useCallback(() => {
    setLoading(false);
  }, []);

  const value = useMemo(
    () => ({ showLoading, hideLoading }),
    [showLoading, hideLoading]
  );

  return (
    <LoadingContext.Provider value={value}>
      {children}

      {loading && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          role="status"
          aria-live="polite"
          aria-label={message}
        >
          <div className="flex min-w-[220px] flex-col items-center rounded-2xl bg-white px-8 py-7 shadow-2xl">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-violet-100 border-t-violet-600" />
            <p className="mt-5 text-sm font-semibold text-slate-800">
              {message}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Пожалуйста, подождите
            </p>
          </div>
        </div>
      )}
    </LoadingContext.Provider>
  );
}

export function useGlobalLoading() {
  const context = useContext(LoadingContext);

  if (!context) {
    throw new Error("useGlobalLoading must be used within LoadingProvider");
  }

  return context;
}
