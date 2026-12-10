import { useId, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import AsyncState from './AsyncState.jsx';
import { Button } from './Button.jsx';
import { CHART } from './chartTheme.js';
import { useInventoryByMake, useSalesByDay } from '../hooks/useReports.js';
import { compactCents, fillDays, foldOther, formatDay, lastDays } from '../utils/charts.js';
import { formatCents } from '../utils/money.js';

const DAYS = 30;
const MAX_MAKES = 8;
const number = new Intl.NumberFormat('en-US');
const axisTick = { fill: CHART.axisText, fontSize: 12 };
const INITIAL_SIZE = { width: 600, height: 240 };

/** A chart with a title, a one-line headline and a table view of the same data (FE-10). */
function ChartCard({ title, headline, state, emptyMessage, isEmpty, chart, table }) {
  const titleId = useId();
  const [showTable, setShowTable] = useState(false);
  const { data, loading, error, refetch } = state;
  return (
    <figure
      aria-labelledby={titleId}
      className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <figcaption id={titleId} className="font-semibold">
            {title}
          </figcaption>
          {data && !isEmpty && <p className="text-sm text-slate-600">{headline}</p>}
        </div>
        {data && !isEmpty && (
          <Button
            variant="secondary"
            aria-pressed={showTable}
            onClick={() => setShowTable((v) => !v)}
          >
            {showTable ? 'Show chart' : 'Show table'}
          </Button>
        )}
      </div>
      <AsyncState
        loading={loading && !data}
        error={error}
        onRetry={refetch}
        empty={Boolean(data) && isEmpty}
        emptyMessage={emptyMessage}
      >
        {data && (showTable ? table : chart)}
      </AsyncState>
    </figure>
  );
}

function TooltipBox({ title, lines }) {
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm shadow-md">
      <p className="font-medium text-slate-900">{title}</p>
      {lines.map((line) => (
        <p key={line} className="text-slate-700 tabular-nums">
          {line}
        </p>
      ))}
    </div>
  );
}

function SalesTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <TooltipBox
      title={formatDay(point.day)}
      lines={[`${number.format(point.units)} units`, formatCents(point.revenue_cents)]}
    />
  );
}

function MakeTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const bucket = payload[0].payload;
  return (
    <TooltipBox
      title={bucket.make}
      lines={[formatCents(bucket.value_cents), `${number.format(bucket.units)} units`]}
    />
  );
}

const tableClass = 'w-full text-sm';
const thClass = 'border-b border-slate-200 px-2 py-1 text-left font-semibold text-slate-700';
const tdClass = 'border-b border-slate-100 px-2 py-1 tabular-nums';

export function UnitsSoldChart() {
  const [range] = useState(() => lastDays(DAYS));
  const state = useSalesByDay(range);
  const points = useMemo(
    () => (state.data ? fillDays(state.data.buckets, range) : []),
    [state.data, range],
  );
  const units = points.reduce((sum, p) => sum + p.units, 0);
  const revenue = points.reduce((sum, p) => sum + p.revenue_cents, 0);

  return (
    <ChartCard
      title={`Units sold, last ${DAYS} days`}
      headline={`${number.format(units)} units · ${formatCents(revenue)} revenue`}
      state={state}
      isEmpty={units === 0}
      emptyMessage={`No sales in the last ${DAYS} days.`}
      chart={
        <ResponsiveContainer width="100%" height={240} initialDimension={INITIAL_SIZE}>
          <AreaChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeWidth={1} />
            <XAxis
              dataKey="day"
              tickFormatter={formatDay}
              tick={axisTick}
              tickLine={false}
              axisLine={{ stroke: CHART.grid }}
              minTickGap={32}
            />
            <YAxis
              allowDecimals={false}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={36}
            />
            <Tooltip content={<SalesTooltip />} cursor={{ stroke: CHART.cursor, strokeWidth: 1 }} />
            <Area
              type="linear"
              dataKey="units"
              name="Units sold"
              stroke={CHART.series}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              fill={CHART.series}
              fillOpacity={0.1}
              dot={false}
              activeDot={{ r: 5, fill: CHART.series, stroke: CHART.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      }
      table={
        <div className="max-h-60 overflow-y-auto">
          <table aria-label="Units sold per day" className={tableClass}>
            <thead>
              <tr>
                <th scope="col" className={thClass}>
                  Day (UTC)
                </th>
                <th scope="col" className={`${thClass} text-right`}>
                  Units
                </th>
                <th scope="col" className={`${thClass} text-right`}>
                  Revenue
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.day}>
                  <td className={tdClass}>{p.day}</td>
                  <td className={`${tdClass} text-right`}>{p.units}</td>
                  <td className={`${tdClass} text-right`}>{formatCents(p.revenue_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      }
    />
  );
}

export function InventoryByMakeChart() {
  const state = useInventoryByMake();
  const buckets = useMemo(
    () => (state.data ? foldOther(state.data.buckets, MAX_MAKES) : []),
    [state.data],
  );
  const total = buckets.reduce((sum, b) => sum + b.value_cents, 0);
  const height = Math.max(120, buckets.length * 36 + 24);

  return (
    <ChartCard
      title="Inventory value by make"
      headline={`${formatCents(total)} across ${state.data?.buckets.length ?? 0} makes`}
      state={state}
      isEmpty={total === 0}
      emptyMessage="No stock to value yet."
      chart={
        <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 600, height }}>
          <BarChart
            data={buckets}
            layout="vertical"
            margin={{ top: 0, right: 56, bottom: 0, left: 0 }}
            barCategoryGap={8}
          >
            <CartesianGrid horizontal={false} stroke={CHART.grid} strokeWidth={1} />
            <XAxis
              type="number"
              tickFormatter={compactCents}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              type="category"
              dataKey="make"
              tick={axisTick}
              tickLine={false}
              axisLine={{ stroke: CHART.grid }}
              width={112}
            />
            <Tooltip content={<MakeTooltip />} cursor={{ fill: '#f1f5f9' }} />
            <Bar
              dataKey="value_cents"
              name="Inventory value"
              fill={CHART.series}
              barSize={20}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="value_cents"
                position="right"
                formatter={compactCents}
                fill={CHART.axisText}
                fontSize={12}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      }
      table={
        <table aria-label="Inventory value by make" className={tableClass}>
          <thead>
            <tr>
              <th scope="col" className={thClass}>
                Make
              </th>
              <th scope="col" className={`${thClass} text-right`}>
                Units
              </th>
              <th scope="col" className={`${thClass} text-right`}>
                Value
              </th>
            </tr>
          </thead>
          <tbody>
            {state.data?.buckets.map((b) => (
              <tr key={b.make}>
                <td className={tdClass}>{b.make}</td>
                <td className={`${tdClass} text-right`}>{number.format(b.units)}</td>
                <td className={`${tdClass} text-right`}>{formatCents(b.value_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    />
  );
}

export default function DashboardCharts() {
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <UnitsSoldChart />
      <InventoryByMakeChart />
    </div>
  );
}
