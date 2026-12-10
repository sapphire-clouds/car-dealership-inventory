import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AsyncState from '../components/AsyncState.jsx';
import { Button } from '../components/Button.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Pagination from '../components/Pagination.jsx';
import PurchaseDialog from '../components/PurchaseDialog.jsx';
import RestockDialog from '../components/RestockDialog.jsx';
import StockBadge from '../components/StockBadge.jsx';
import VehicleFormDialog from '../components/VehicleFormDialog.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  cellClass,
  rowClass,
  tableClass,
  tbodyClass,
  thClass,
  theadClass,
} from '../components/table.js';
import { useDebouncedValue } from '../hooks/useDebouncedValue.js';
import { useDiscontinueVehicle } from '../hooks/useInventoryMutations.js';
import { parsePage } from '../hooks/usePageParam.js';
import { useVehicles } from '../hooks/useVehicles.js';
import { formatCents } from '../utils/money.js';
import { vehicleLabel } from '../utils/vehicle.js';

const PAGE_SIZE = 20;
const SORTS = [
  ['created_at:desc', 'Newest first'],
  ['created_at:asc', 'Oldest first'],
  ['price:asc', 'Price: low to high'],
  ['price:desc', 'Price: high to low'],
  ['year:desc', 'Year: newest'],
  ['year:asc', 'Year: oldest'],
];
const DEFAULT_SORT = SORTS[0][0];
const STATUSES = ['active', 'discontinued'];

/** Filters live in the URL so a filtered, paged view is a shareable link (FE-13). */
function readFilters(params) {
  const sort = params.get('sort');
  const status = params.get('status');
  return {
    q: params.get('q') ?? '',
    status: STATUSES.includes(status) ? status : '',
    inStock: params.get('in_stock') === 'true',
    sort: SORTS.some(([value]) => value === sort) ? sort : DEFAULT_SORT,
    page: parsePage(params.get('page')),
  };
}

function writeFilters(filters) {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.status) params.set('status', filters.status);
  if (filters.inStock) params.set('in_stock', 'true');
  if (filters.sort !== DEFAULT_SORT) params.set('sort', filters.sort);
  if (filters.page > 1) params.set('page', String(filters.page));
  return params;
}

function toQuery(filters) {
  const [sort_by, order] = filters.sort.split(':');
  return {
    q: filters.q.trim() || undefined,
    status: filters.status || undefined,
    in_stock: filters.inStock ? true : undefined,
    sort_by,
    order,
    page: filters.page,
    page_size: PAGE_SIZE,
  };
}

const selectClass =
  'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-indigo-600';

function Filters({ filters, search, onSearch, onChange, onClear }) {
  const set = (patch) => onChange({ ...patch, page: 1 });
  return (
    <form
      role="search"
      onSubmit={(e) => e.preventDefault()}
      className="mb-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <label className="text-sm font-medium text-slate-800">
        Search
        <input
          type="search"
          aria-label="Search vehicles"
          placeholder="Make, model, trim or color"
          value={search}
          maxLength={100}
          onChange={(e) => onSearch(e.target.value)}
          className={selectClass}
        />
      </label>
      <label className="text-sm font-medium text-slate-800">
        Status
        <select
          value={filters.status}
          onChange={(e) => set({ status: e.target.value })}
          className={selectClass}
        >
          <option value="">All</option>
          <option value="active">Active</option>
          <option value="discontinued">Discontinued</option>
        </select>
      </label>
      <label className="text-sm font-medium text-slate-800">
        Sort by
        <select
          value={filters.sort}
          onChange={(e) => set({ sort: e.target.value })}
          className={selectClass}
        >
          {SORTS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium text-slate-800">
        <input
          type="checkbox"
          checked={filters.inStock}
          onChange={(e) => set({ inStock: e.target.checked })}
          className="h-4 w-4 rounded border-slate-400 accent-indigo-700"
        />
        In stock only
      </label>
      <div className="sm:col-span-2 lg:col-span-4">
        <Button variant="ghost" onClick={onClear}>
          Clear filters
        </Button>
      </div>
    </form>
  );
}

function VehicleTable({ vehicles, onAction }) {
  return (
    <table aria-label="Vehicles" className={tableClass}>
      <thead className={theadClass}>
        <tr>
          <th scope="col" className={thClass}>
            Vehicle
          </th>
          <th scope="col" className={thClass}>
            Color
          </th>
          <th scope="col" className={`${thClass} text-right`}>
            Price
          </th>
          <th scope="col" className={thClass}>
            Stock
          </th>
          <th scope="col" className={`${thClass} text-right`}>
            Actions
          </th>
        </tr>
      </thead>
      <tbody className={tbodyClass}>
        {vehicles.map((v) => {
          const label = vehicleLabel(v);
          const active = v.status === 'active';
          return (
            <tr key={v.id} className={rowClass}>
              <td data-label="Vehicle" className={`${cellClass} font-medium`}>
                <Link to={`/vehicles/${v.id}`} className="text-indigo-700 hover:underline">
                  {label}
                </Link>
              </td>
              <td data-label="Color" className={cellClass}>
                {v.color || '—'}
              </td>
              <td data-label="Price" className={`${cellClass} md:text-right tabular-nums`}>
                {formatCents(v.price_cents)}
              </td>
              <td data-label="Stock" className={cellClass}>
                <StockBadge quantity={v.quantity} status={v.status} />
              </td>
              <td className="flex flex-wrap justify-end gap-1 pt-2 md:table-cell md:px-3 md:py-2 md:text-right">
                <Button
                  aria-label={`Purchase ${label}`}
                  disabled={!active || v.quantity <= 0}
                  onClick={() => onAction('purchase', v)}
                >
                  Purchase
                </Button>{' '}
                <Button
                  variant="secondary"
                  aria-label={`Restock ${label}`}
                  onClick={() => onAction('restock', v)}
                >
                  Restock
                </Button>{' '}
                <Button
                  variant="ghost"
                  aria-label={`Edit ${label}`}
                  onClick={() => onAction('edit', v)}
                >
                  Edit
                </Button>
                {active && (
                  <>
                    {' '}
                    <Button
                      variant="ghost"
                      aria-label={`Discontinue ${label}`}
                      className="text-red-700"
                      onClick={() => onAction('discontinue', v)}
                    >
                      Discontinue
                    </Button>
                  </>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function InventoryPage() {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const [search, setSearch] = useState(filters.q);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [urlQ, setUrlQ] = useState(filters.q);
  if (urlQ !== filters.q) {
    // The URL changed (back/forward, a link): show its search unless it came from typing.
    setUrlQ(filters.q);
    if (filters.q !== search.trim()) setSearch(filters.q);
  }
  // Several writes can happen before the next render (queued input, the debounced
  // search firing next to a click). Each one builds on the previous write, not on
  // the URL this render saw, so none of them is lost.
  const pendingParams = useRef(null);
  useLayoutEffect(() => {
    pendingParams.current = null;
  }, [params]);
  const setFilters = (patch, options) => {
    const next = writeFilters({ ...readFilters(pendingParams.current ?? params), ...patch });
    pendingParams.current = next;
    setParams(next, options);
  };

  useEffect(() => {
    if (debouncedSearch.trim() === filters.q) return;
    setFilters({ q: debouncedSearch, page: 1 }, { replace: true });
    // Only a settled search should write the URL; the other filters come from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  function clearFilters() {
    setSearch('');
    setParams({});
  }
  const [dialog, setDialog] = useState({ kind: null, vehicle: null });
  const { data, loading, error, refetch } = useVehicles(toQuery(filters));
  const discontinue = useDiscontinueVehicle();
  const toast = useToast();
  const close = () => setDialog({ kind: null, vehicle: null });

  async function confirmDiscontinue() {
    const { vehicle } = dialog;
    try {
      await discontinue.mutate(vehicle.id);
      toast.success(`Discontinued ${vehicleLabel(vehicle)}`);
    } catch (err) {
      toast.error(err.message);
    }
    close();
  }

  return (
    <>
      <PageHeader title="Inventory" description="Every vehicle model the dealership stocks.">
        <Button onClick={() => setDialog({ kind: 'create', vehicle: null })}>Add vehicle</Button>
      </PageHeader>
      <Filters
        filters={filters}
        search={search}
        onSearch={setSearch}
        onChange={setFilters}
        onClear={clearFilters}
      />
      <AsyncState
        loading={loading && !data}
        error={error}
        onRetry={refetch}
        empty={data?.items.length === 0}
        emptyMessage="No vehicles match these filters."
      >
        {data && (
          <div aria-busy={loading}>
            <VehicleTable
              vehicles={data.items}
              onAction={(kind, vehicle) => setDialog({ kind, vehicle })}
            />
            <Pagination
              page={data.page}
              pageSize={data.page_size}
              total={data.total}
              onPageChange={(page) => setFilters({ page })}
            />
          </div>
        )}
      </AsyncState>

      <VehicleFormDialog open={dialog.kind === 'create'} onClose={close} />
      <VehicleFormDialog open={dialog.kind === 'edit'} vehicle={dialog.vehicle} onClose={close} />
      <PurchaseDialog open={dialog.kind === 'purchase'} vehicle={dialog.vehicle} onClose={close} />
      <RestockDialog open={dialog.kind === 'restock'} vehicle={dialog.vehicle} onClose={close} />
      <ConfirmDialog
        open={dialog.kind === 'discontinue'}
        title="Discontinue vehicle"
        confirmLabel="Discontinue"
        loading={discontinue.loading}
        onConfirm={confirmDiscontinue}
        onClose={close}
      >
        {dialog.vehicle && (
          <p>
            <strong>{vehicleLabel(dialog.vehicle)}</strong> will no longer be sold. Its history is
            kept, and a restock reactivates it.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
