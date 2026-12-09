import { NavLink, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './components/Toast.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import InventoryPage from './pages/InventoryPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import PurchasesPage from './pages/PurchasesPage.jsx';
import RestocksPage from './pages/RestocksPage.jsx';
import VehicleDetailPage from './pages/VehicleDetailPage.jsx';

const LINKS = [
  ['/', 'Dashboard'],
  ['/vehicles', 'Inventory'],
  ['/purchases', 'Purchases'],
  ['/restocks', 'Restocks'],
];

function linkClass({ isActive }) {
  return `rounded-md px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-white ${
    isActive ? 'bg-indigo-900 text-white' : 'text-indigo-50 hover:bg-indigo-800'
  }`;
}

export default function App() {
  return (
    <ToastProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="bg-indigo-700 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <span className="text-lg font-semibold">CDIS</span>
          <nav aria-label="Main">
            <ul className="flex flex-wrap gap-1">
              {LINKS.map(([to, label]) => (
                <li key={to}>
                  <NavLink to={to} end={to === '/'} className={linkClass}>
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 focus:outline-none">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/vehicles" element={<InventoryPage />} />
          <Route path="/vehicles/:id" element={<VehicleDetailPage />} />
          <Route path="/purchases" element={<PurchasesPage />} />
          <Route path="/restocks" element={<RestocksPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </ToastProvider>
  );
}
