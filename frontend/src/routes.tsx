import { lazy } from 'react';
import type { RouteObject } from 'react-router';
import { Layout } from './components/Layout';
import OverviewPage from './pages/OverviewPage';

// The overview loads with the app; other pages (and their chart and map code) load on first visit.
const PortPage = lazy(() => import('./pages/PortPage'));
const ComparePage = lazy(() => import('./pages/ComparePage'));
const AlertsPage = lazy(() => import('./pages/AlertsPage'));
const AdvisorPage = lazy(() => import('./pages/AdvisorPage'));
const MethodsPage = lazy(() => import('./pages/MethodsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'ports/:slug', element: <PortPage /> },
      { path: 'compare', element: <ComparePage /> },
      { path: 'alerts', element: <AlertsPage /> },
      { path: 'advisor', element: <AdvisorPage /> },
      { path: 'methods', element: <MethodsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
