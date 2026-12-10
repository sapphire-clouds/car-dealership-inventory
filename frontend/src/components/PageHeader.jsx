import { useDocumentTitle } from '../hooks/useDocumentTitle.js';

export default function PageHeader({ title, description, children }) {
  useDocumentTitle(title);
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-sm text-slate-600">{description}</p>}
      </div>
      {children && <div className="flex gap-2">{children}</div>}
    </div>
  );
}
