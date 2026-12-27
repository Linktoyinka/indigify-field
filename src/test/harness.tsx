import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { vi } from 'vitest';
import { Ctx, type AppState } from '../context';

export function fakeApp(over: Partial<AppState> = {}): AppState {
  return {
    session: { user: { id: 'u-dana', name: 'Dana R.', title: 'Prevention worker', roleIds: [] }, permissions: [], users: [] },
    sessionError: null,
    switchUser: vi.fn(),
    resetDemo: vi.fn(),
    version: 0,
    refresh: vi.fn(),
    locked: false,
    hasPin: true,
    unlock: vi.fn(),
    lock: vi.fn(),
    online: true,
    noSignal: false,
    setNoSignal: vi.fn(),
    outbox: [],
    saveVisit: vi.fn(),
    syncNow: vi.fn(),
    discard: vi.fn(),
    toast: null,
    say: vi.fn(),
    ...over,
  };
}

export function renderAt(path: string, pattern: string, element: ReactElement, app = fakeApp()) {
  return {
    app,
    ...render(
      <Ctx.Provider value={app}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={pattern} element={element} />
            <Route path="*" element={<p>elsewhere</p>} />
          </Routes>
        </MemoryRouter>
      </Ctx.Provider>,
    ),
  };
}
