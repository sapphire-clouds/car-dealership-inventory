// FE-2: green in stock, amber low stock, red out of stock, grey discontinued.
// Colour pairs are Tailwind 100/800 shades, which meet WCAG AA contrast (FE-10).
const TONES = {
  green: 'bg-green-100 text-green-800 ring-green-600/20',
  amber: 'bg-amber-100 text-amber-900 ring-amber-600/30',
  red: 'bg-red-100 text-red-800 ring-red-600/20',
  grey: 'bg-slate-200 text-slate-700 ring-slate-500/20',
};

function stockState({ quantity, status, lowThreshold = 2 }) {
  if (status === 'discontinued') return { tone: 'grey', label: 'Discontinued' };
  if (quantity <= 0) return { tone: 'red', label: 'Out of stock' };
  if (quantity <= lowThreshold) return { tone: 'amber', label: `Low stock (${quantity})` };
  return { tone: 'green', label: `In stock (${quantity})` };
}

export default function StockBadge(props) {
  const { tone, label } = stockState(props);
  return (
    <span
      data-tone={tone}
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${TONES[tone]}`}
    >
      {label}
    </span>
  );
}
