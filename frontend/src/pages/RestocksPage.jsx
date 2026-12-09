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
import { useRestocks } from '../hooks/useRestocks.js';
import { formatDateTime } from '../utils/dates.js';
import { formatCents } from '../utils/money.js';

const COLUMNS = ['Date', 'Vehicle', 'Supplier', 'Qty', 'Unit cost', 'Total cost'];

export default function RestocksPage() {
  const [page, setPage] = usePageParam();
  const { data, loading, error, refetch } = useRestocks({ page, page_size: 20 });
  return (
    <>
      <PageHeader title="Restocks" description="Every delivery, newest first." />
      <AsyncState
        loading={loading && !data}
        error={error}
        onRetry={refetch}
        empty={data?.items.length === 0}
        emptyMessage="No restocks yet."
      >
        {data && (
          <>
            <table aria-label="Restocks" className={tableClass}>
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
                {data.items.map((r) => (
                  <tr key={r.id} className={rowClass}>
                    <td data-label="Date" className={cellClass}>
                      {formatDateTime(r.created_at)}
                    </td>
                    <td data-label="Vehicle" className={cellClass}>
                      <Link to={`/vehicles/${r.vehicle_id}`} className="text-indigo-700 underline">
                        #{r.vehicle_id}
                      </Link>
                    </td>
                    <td data-label="Supplier" className={cellClass}>
                      {r.supplier}
                    </td>
                    <td data-label="Qty" className={`${cellClass} tabular-nums`}>
                      {r.quantity}
                    </td>
                    <td data-label="Unit cost" className={`${cellClass} tabular-nums`}>
                      {formatCents(r.unit_cost_cents)}
                    </td>
                    <td data-label="Total cost" className={`${cellClass} tabular-nums`}>
                      {formatCents(r.unit_cost_cents * r.quantity)}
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
