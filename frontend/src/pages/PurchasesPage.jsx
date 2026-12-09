import { Link } from 'react-router-dom';
import AsyncState from '../components/AsyncState.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Pagination from '../components/Pagination.jsx';
import {
  cellClass,
  rowClass,
  tableClass,
  tbodyClass,
  thClass,
  theadClass,
} from '../components/table.js';
import { usePageParam } from '../hooks/usePageParam.js';
import { usePurchases } from '../hooks/usePurchases.js';
import { formatDateTime } from '../utils/dates.js';
import { formatCents } from '../utils/money.js';

const COLUMNS = ['Date', 'Vehicle', 'Customer', 'Qty', 'Unit price', 'Total'];

export default function PurchasesPage() {
  const [page, setPage] = usePageParam();
  const { data, loading, error, refetch } = usePurchases({ page, page_size: 20 });
  return (
    <>
      <PageHeader title="Purchases" description="Every sale, newest first." />
      <AsyncState
        loading={loading && !data}
        error={error}
        onRetry={refetch}
        empty={data?.items.length === 0}
        emptyMessage="No purchases yet."
      >
        {data && (
          <>
            <table aria-label="Purchases" className={tableClass}>
              <thead className={theadClass}>
                <tr>
                  {COLUMNS.map((c) => (
                    <th key={c} scope="col" className={thClass}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={tbodyClass}>
                {data.items.map((p) => (
                  <tr key={p.id} className={rowClass}>
                    <td data-label="Date" className={cellClass}>
                      {formatDateTime(p.created_at)}
                    </td>
                    <td data-label="Vehicle" className={cellClass}>
                      <Link to={`/vehicles/${p.vehicle_id}`} className="text-indigo-700 underline">
                        #{p.vehicle_id}
                      </Link>
                    </td>
                    <td data-label="Customer" className={cellClass}>
                      <span>
                        {p.customer_name}
                        <span className="block text-xs text-slate-600">{p.customer_email}</span>
                      </span>
                    </td>
                    <td data-label="Qty" className={`${cellClass} tabular-nums`}>
                      {p.quantity}
                    </td>
                    <td data-label="Unit price" className={`${cellClass} tabular-nums`}>
                      {formatCents(p.unit_price_cents)}
                    </td>
                    <td data-label="Total" className={`${cellClass} font-medium tabular-nums`}>
                      {formatCents(p.total_cents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination
              page={data.page}
              pageSize={data.page_size}
              total={data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </AsyncState>
    </>
  );
}
