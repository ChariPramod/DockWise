import { Link, useLocation } from 'react-router';
import { usePageTitle } from '../lib/misc';

export default function NotFoundPage() {
  usePageTitle('Page not found');
  const { pathname } = useLocation();
  return (
    <>
      <header className="page-head">
        <h1>Page not found</h1>
        <p className="lede">
          There is no page at <code>{pathname}</code>.
        </p>
      </header>
      <ul className="link-list">
        <li>
          <Link to="/">Overview of all monitored ports</Link>
        </li>
        <li>
          <Link to="/compare">Compare ports</Link>
        </li>
        <li>
          <Link to="/methods">How the figures are made</Link>
        </li>
      </ul>
    </>
  );
}
