import { Link } from 'react-router';

export function NotFound({ what = 'page' }: { what?: string }) {
  return (
    <>
      <h1 tabIndex={-1}>Not available</h1>
      <p className="empty">
        This {what} doesn’t exist, or your role doesn’t include it. <Link to="/">Back to the start</Link>
      </p>
    </>
  );
}
