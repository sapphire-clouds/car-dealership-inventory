// One <table> for every width: below md each row becomes a card and each cell shows its
// column name from data-label, so there is no duplicated markup for mobile (NFR-9).
export const tableClass = 'w-full text-sm md:table block';
export const theadClass =
  'hidden md:table-header-group bg-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-700';
export const tbodyClass = 'block md:table-row-group';
export const rowClass =
  'mb-3 block rounded-lg border border-slate-200 bg-white p-3 md:mb-0 md:table-row md:rounded-none md:border-0 md:border-t md:p-0';
export const thClass = 'px-3 py-2';
export const cellClass =
  'flex items-center justify-between gap-4 py-1 md:table-cell md:px-3 md:py-2 before:font-medium before:text-slate-600 before:content-[attr(data-label)] md:before:content-none';
