'use client';

import * as React from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'resid-theme';

interface ThemeSnapshot {
  mode: ThemeMode;
  resolvedTheme: 'light' | 'dark';
}

let currentSnapshot: ThemeSnapshot = { mode: 'system', resolvedTheme: 'light' };
const listeners = new Set<() => void>();
let initialized = false;

function applyThemeClass(resolved: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', resolved === 'dark');
}

function computeResolved(mode: ThemeMode): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  if (mode === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return mode;
}

function emitChange() {
  for (const l of listeners) l();
}

function initThemeStore() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  const stored = window.localStorage.getItem(STORAGE_KEY) as ThemeMode | null;
  const mode: ThemeMode =
    stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system';
  const resolvedTheme = computeResolved(mode);
  currentSnapshot = { mode, resolvedTheme };
  applyThemeClass(resolvedTheme);

  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', () => {
    if (currentSnapshot.mode === 'system') {
      const nextResolved = computeResolved('system');
      currentSnapshot = { mode: 'system', resolvedTheme: nextResolved };
      applyThemeClass(nextResolved);
      emitChange();
    }
  });
}

function subscribe(listener: () => void) {
  initThemeStore();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ThemeSnapshot {
  return currentSnapshot;
}

const SERVER_SNAPSHOT: ThemeSnapshot = { mode: 'system', resolvedTheme: 'light' };
function getServerSnapshot(): ThemeSnapshot {
  return SERVER_SNAPSHOT;
}

export function setThemeMode(nextMode: ThemeMode) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, nextMode);
  const nextResolved = computeResolved(nextMode);
  currentSnapshot = { mode: nextMode, resolvedTheme: nextResolved };
  applyThemeClass(nextResolved);
  emitChange();
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    initThemeStore();
    emitChange();
  }, []);

  return <>{children}</>;
}

export function useTheme() {
  const snap = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const toggleTheme = React.useCallback(() => {
    setThemeMode(snap.resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [snap.resolvedTheme]);

  return {
    mode: snap.mode,
    resolvedTheme: snap.resolvedTheme,
    setMode: setThemeMode,
    toggleTheme,
  };
}
