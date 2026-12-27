import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useApp } from '../context';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2);

/** Demo only: lets a visitor try the app as each role. A real build signs in with Microsoft 365. */
export function UserMenu() {
  const { session, switchUser, resetDemo, say } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  if (!session) return null;
  const me = session.user;

  return (
    <div className="user-menu" ref={ref}>
      <button type="button" className="avatar" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)} aria-label={`Signed in as ${me.name}. Switch role`}>
        {initials(me.name)}
      </button>
      {open && (
        <div className="menu" role="group" aria-label="Try the demo as">
          <p className="menu-title">Try the demo as</p>
          {session.users.map((u) => (
            <button
              key={u.id}
              type="button"
              className={u.id === me.id ? 'current' : ''}
              aria-current={u.id === me.id}
              onClick={async () => {
                setOpen(false);
                await switchUser(u.id);
                navigate('/');
                say(`You are now ${u.name}, ${u.title}.`);
              }}
            >
              <span className="avatar small" aria-hidden="true">
                {initials(u.name)}
              </span>
              <span>
                {u.name}
                <small>{u.title}</small>
              </span>
            </button>
          ))}
          <button
            type="button"
            className="reset"
            onClick={async () => {
              setOpen(false);
              await resetDemo();
              navigate('/');
              say('Demo data reset.');
            }}
          >
            Reset demo data
          </button>
        </div>
      )}
    </div>
  );
}
