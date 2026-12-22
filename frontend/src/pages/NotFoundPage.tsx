import { Link, useLocation } from 'react-router';
import { Band } from '../components/Band';
import { PageHead } from '../components/Headings';
import { usePageTitle } from '../lib/misc';

export default function NotFoundPage() {
  usePageTitle('Page not found');
  const { pathname } = useLocation();
  return (
    <>
      <PageHead
        title="Page not found"
        lede={
          <>
            There is no page at <code>{pathname}</code>.
          </>
        }
      />
      <Band>
        <div className="inset">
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
        </div>
      </Band>
    </>
  );
}
