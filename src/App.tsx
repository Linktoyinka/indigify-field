import { useEffect, useRef } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router';
import { can } from '../shared/permissions';
import { LockScreen } from './components/LockScreen';
import { UserMenu } from './components/UserMenu';
import { Admin } from './pages/Admin';
import { Families } from './pages/Families';
import { FamilyPage } from './pages/FamilyPage';
import { LogActivity } from './pages/LogActivity';
import { MyDay } from './pages/MyDay';
import { NotFound } from './pages/NotFound';
import { SupportDesk } from './pages/SupportDesk';
import { YoungAdultPage } from './pages/YoungAdultPage';
import { useApp } from './context';

export function App() {
  const { session, sessionError, locked, online, noSignal, setNoSignal, outbox, toast, lock } = useApp();
  const location = useLocation();
  const main = useRef<HTMLElement>(null);

  // Move focus to the new screen's heading, so screen readers announce the change.
  useEffect(() => {
    main.current?.querySelector<HTMLElement>('h1')?.focus();
  }, [location.pathname]);

  if (sessionError) return <p className="fatal">{sessionError}</p>;
  if (!session) return <p className="fatal" aria-busy="true">Loading…</p>;
  if (locked) return <LockScreen />;

  const perms = session.permissions;
  const isAdmin = can(perms, 'roles.manage') || can(perms, 'audit.view') || can(perms, 'access.approve');
  const vendor = !!session.user.vendorStaff;
  const waiting = outbox.length;

  return (
    <div className="shell">
      <header className="top">
        <div className="brand">
          <span className="logo" aria-hidden="true" />
          <span>
            Field Companion
            <small>a concept for Indigify</small>
          </span>
        </div>
        <div className="top-actions">
          <button
            type="button"
            className={`signal ${online ? 'on' : 'off'}`}
            aria-pressed={noSignal}
            onClick={() => setNoSignal(!noSignal)}
            title="Pretend you have no signal, like on a rural road"
          >
            <span className="dot" aria-hidden="true" />
            {online ? 'Signal' : 'No signal'}
          </button>
          <button type="button" className="icon-btn" onClick={lock} aria-label="Lock the app">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 10V7a5 5 0 0 1 10 0v3M6 10h12v10H6z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            </svg>
          </button>
          <UserMenu />
        </div>
      </header>

      {waiting > 0 && (
        <p className="outbox-bar" role="status">
          {waiting === 1 ? '1 visit is' : `${waiting} visits are`} saved on this phone, encrypted
          {online ? ', uploading…' : '. They upload when you have signal.'}
        </p>
      )}

      <main ref={main} className="content">
        <Routes>
          <Route path="/" element={vendor ? <SupportDesk /> : <MyDay />} />
          <Route path="/families" element={<Families />} />
          <Route path="/families/:id" element={<FamilyPage />} />
          <Route path="/families/:id/log" element={<LogActivity />} />
          <Route path="/young-adults/:id" element={<YoungAdultPage />} />
          <Route path="/admin" element={isAdmin ? <Admin /> : <NotFound />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <p className="disclaimer">
          Concept by Abdullahi Afolabi. Made-up families and numbers. Not affiliated with or endorsed by Indigify.
        </p>
      </main>

      <nav className="tabs" aria-label="Main">
        <NavLink to="/" end>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5h16v15H4zM4 9h16M8 3v4M16 3v4" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
          {vendor ? 'Support' : 'My Day'}
        </NavLink>
        <NavLink to="/families">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3.5 2.7-6 6-6s6 2.5 6 6M13 15c.9-.6 1.9-1 3-1 3.3 0 6 2.5 6 6" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
          Families
        </NavLink>
        {isAdmin && (
          <NavLink to="/admin">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            </svg>
            Access
          </NavLink>
        )}
      </nav>

      <div className="toast" role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  );
}
