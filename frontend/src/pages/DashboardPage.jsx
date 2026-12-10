import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import AsyncState from '../components/AsyncState.jsx';
import PageHeader from '../components/PageHeader.jsx';
import StockBadge from '../components/StockBadge.jsx';
import { useInView } from '../hooks/useInView.js';
import { useLowStock } from '../hooks/useLowStock.js';
import { useSummary } from '../hooks/useSummary.js';
import { formatCents } from '../utils/money.js';
import { vehicleLabel } from '../utils/vehicle.js';

// Recharts is only needed here; load it after the summary so first paint stays light.
const DashboardCharts = lazy(() => import('../components/DashboardCharts.jsx'));

const number = new Intl.NumberFormat('en-US');

function SummaryCards({ summary }) {
  const cards = [
    ['Inventory value', formatCents(summary.inventory_value_cents)],
    ['Units in stock', number.format(summary.total_units)],
    ['Revenue', formatCents(summary.revenue_cents)],
    ['Units sold', number.format(summary.units_sold)],
    [
      'Active vehicles',
      `${number.format(summary.active_vehicles)} of ${number.format(summary.total_vehicles)}`,
    ],
    ['Low-stock vehicles', number.format(summary.low_stock_count)],
  ];
  return (
    <ul aria-label="Summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map(([label, value]) => (
        <li key={label} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-600">{label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
        </li>
      ))}
    </ul>
  );
}

function LowStock() {
  const { data, loading, error, refetch } = useLowStock();
  return (
    <section aria-labelledby="low-stock-heading" className="mt-8">
      <h2 id="low-stock-heading" className="mb-3 text-lg font-semibold">
        Low stock
      </h2>
      <AsyncState
        loading={loading && !data}
        error={error}
        onRetry={refetch}
        empty={data?.items.length === 0}
        emptyMessage="Every active vehicle is well stocked."
      >
        {data && (
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {data.items.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 p-3">
                <Link
                  to={`/vehicles/${v.id}`}
                  className="font-medium text-indigo-700 hover:underline"
                >
                  {vehicleLabel(v)}
                </Link>
                <StockBadge quantity={v.quantity} status={v.status} lowThreshold={data.threshold} />
              </li>
            ))}
          </ul>
        )}
      </AsyncState>
    </section>
  );
}

/** Recharts is the largest chunk: fetch it only when the charts are about to be seen. */
function Charts() {
  const [ref, inView] = useInView();
  return (
    <div ref={ref} className="min-h-80">
      {inView ? (
        <Suspense fallback={<AsyncState loading />}>
          <DashboardCharts />
        </Suspense>
      ) : (
        <AsyncState loading />
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { data, loading, error, refetch } = useSummary();
  return (
    <>
      <PageHeader title="Dashboard" description="Stock and sales at a glance." />
      <AsyncState loading={loading && !data} error={error} onRetry={refetch}>
        {data && <SummaryCards summary={data} />}
      </AsyncState>
      <Charts />
      <LowStock />
    </>
  );
}
