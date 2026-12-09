import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AdjustStockDialog from '../components/AdjustStockDialog.jsx';
import AsyncState from '../components/AsyncState.jsx';
import { Button } from '../components/Button.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Pagination from '../components/Pagination.jsx';
import PurchaseDialog from '../components/PurchaseDialog.jsx';
import RestockDialog from '../components/RestockDialog.jsx';
import StockBadge from '../components/StockBadge.jsx';
import VehicleFormDialog from '../components/VehicleFormDialog.jsx';
import { useMovements, useVehicle } from '../hooks/useVehicle.js';
import { formatDateTime } from '../utils/dates.js';
import { signed } from '../utils/format.js';
import { formatCents } from '../utils/money.js';
import { vehicleLabel } from '../utils/vehicle.js';

const REASONS = {
  initial: () => 'Initial stock',
  purchase: (m) => `Purchase #${m.reference_id}`,
  restock: (m) => `Restock #${m.reference_id}`,
  adjustment: () => 'Manual adjustment',
};

function Facts({ vehicle }) {
  const facts = [
    ['Price', formatCents(vehicle.price_cents)],
    ['Make', vehicle.make],
    ['Model', vehicle.model],
    ['Year', vehicle.year],
    ['Trim', vehicle.trim || '—'],
    ['Color', vehicle.color || '—'],
    ['Units in stock', vehicle.quantity],
    ['Added', formatDateTime(vehicle.created_at)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-4">
      {facts.map(([term, detail]) => (
        <div key={term}>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-600">{term}</dt>
          <dd className="mt-0.5 font-medium tabular-nums">{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

function Timeline({ vehicleId }) {
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useMovements(vehicleId, { page, page_size: 20 });
  return (
    <section aria-labelledby="timeline-heading" className="mt-8">
      <h2 id="timeline-heading" className="mb-3 text-lg font-semibold">
        Stock movements
      </h2>
      <AsyncState
        loading={loading && !data}
        error={error}
        onRetry={refetch}
        empty={data?.items.length === 0}
        emptyMessage="No stock movements yet."
      >
        {data && (
          <>
            <ol aria-label="Stock movements" className="relative ml-3 border-l-2 border-slate-200">
              {data.items.map((m) => (
                <li key={m.id} className="mb-4 ml-5">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full ring-2 ring-white ${
                      m.delta > 0 ? 'bg-green-700' : 'bg-red-700'
                    }`}
                  />
                  <p className="flex flex-wrap items-baseline gap-x-3">
                    <span
                      className={`font-semibold tabular-nums ${
                        m.delta > 0 ? 'text-green-800' : 'text-red-800'
                      }`}
                    >
                      {signed(m.delta)}
                    </span>
                    <span className="font-medium">{REASONS[m.reason]?.(m) ?? m.reason}</span>
                    <time dateTime={m.created_at} className="text-sm text-slate-600">
                      {formatDateTime(m.created_at)}
                    </time>
                  </p>
                  {m.note && <p className="text-sm text-slate-700">{m.note}</p>}
                </li>
              ))}
            </ol>
            <Pagination
              page={data.page}
              pageSize={data.page_size}
              total={data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </AsyncState>
    </section>
  );
}

export default function VehicleDetailPage() {
  const { id } = useParams();
  const { data: vehicle, loading, error, refetch } = useVehicle(id);
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);

  if (error?.status === 404) {
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl font-semibold">Vehicle not found</h1>
        <p className="mt-2 text-slate-600">
          <Link to="/vehicles" className="text-indigo-700 underline">
            Back to inventory
          </Link>
        </p>
      </div>
    );
  }

  return (
    <AsyncState loading={loading && !vehicle} error={error} onRetry={refetch}>
      {vehicle && (
        <>
          <p className="mb-2 text-sm">
            <Link to="/vehicles" className="text-indigo-700 underline">
              ← Inventory
            </Link>
          </p>
          <PageHeader title={vehicleLabel(vehicle)}>
            <StockBadge quantity={vehicle.quantity} status={vehicle.status} />
          </PageHeader>
          <div className="mb-4 flex flex-wrap gap-2">
            <Button
              disabled={vehicle.status !== 'active' || vehicle.quantity <= 0}
              onClick={() => setDialog('purchase')}
            >
              Purchase
            </Button>
            <Button variant="secondary" onClick={() => setDialog('restock')}>
              Restock
            </Button>
            <Button variant="secondary" onClick={() => setDialog('adjust')}>
              Adjust stock
            </Button>
            <Button variant="ghost" onClick={() => setDialog('edit')}>
              Edit
            </Button>
          </div>
          <Facts vehicle={vehicle} />
          <Timeline vehicleId={vehicle.id} />

          <PurchaseDialog open={dialog === 'purchase'} vehicle={vehicle} onClose={close} />
          <RestockDialog open={dialog === 'restock'} vehicle={vehicle} onClose={close} />
          <AdjustStockDialog open={dialog === 'adjust'} vehicle={vehicle} onClose={close} />
          <VehicleFormDialog open={dialog === 'edit'} vehicle={vehicle} onClose={close} />
        </>
      )}
    </AsyncState>
  );
}
