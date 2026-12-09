import { useState } from 'react';
import Modal from './Modal.jsx';
import Field from './Field.jsx';
import FormAlert from './FormAlert.jsx';
import DialogActions from './DialogActions.jsx';
import StockBadge from './StockBadge.jsx';
import { useToast } from './Toast.jsx';
import { useCreatePurchase } from '../hooks/useInventoryMutations.js';
import { formatCents } from '../utils/money.js';
import { validatePurchase } from '../utils/validation.js';
import { newIdempotencyKey, vehicleLabel } from '../utils/vehicle.js';

function PurchaseForm({ vehicle, onClose }) {
  const [form, setForm] = useState({ customer_name: '', customer_email: '', quantity: '1' });
  const [errors, setErrors] = useState({});
  // One key per dialog: a retry after a timeout can never record the sale twice (FR-25).
  const [idempotencyKey] = useState(newIdempotencyKey);
  const purchase = useCreatePurchase();
  const toast = useToast();
  const sellable = vehicle.status === 'active' && vehicle.quantity > 0;

  const bind = (name) => ({
    name,
    value: form[name],
    onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  const quantity = /^\d+$/.test(form.quantity.trim()) ? Number(form.quantity) : 0;
  const total = quantity > 0 ? vehicle.price_cents * quantity : null;

  async function onSubmit(event) {
    event.preventDefault();
    const { errors: clientErrors, value } = validatePurchase(form, {
      available: vehicle.quantity,
    });
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;
    try {
      const saved = await purchase.mutate({ vehicle_id: vehicle.id, ...value }, idempotencyKey);
      toast.success(`Purchase recorded: ${formatCents(saved.total_cents)}`);
      onClose(saved);
    } catch (error) {
      setErrors(error.fieldErrors ?? {});
      toast.error(error.message);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-100 p-3">
        <div>
          <p className="font-medium">{vehicleLabel(vehicle)}</p>
          <p className="text-sm text-slate-600">
            {formatCents(vehicle.price_cents)} each · <span>{vehicle.quantity} in stock</span>
          </p>
        </div>
        <StockBadge quantity={vehicle.quantity} status={vehicle.status} />
      </div>
      <Field
        label="Customer name"
        required
        maxLength={100}
        autoComplete="name"
        error={errors.customer_name}
        {...bind('customer_name')}
      />
      <Field
        label="Customer email"
        type="email"
        required
        autoComplete="email"
        error={errors.customer_email}
        {...bind('customer_email')}
      />
      <Field
        label="Quantity"
        inputMode="numeric"
        required
        error={errors.quantity}
        {...bind('quantity')}
      />
      <p className="flex justify-between text-base">
        <span>Total</span>
        <span data-testid="purchase-total" className="font-semibold" aria-live="polite">
          {formatCents(total)}
        </span>
      </p>
      <FormAlert error={purchase.error} />
      <DialogActions
        onCancel={() => onClose()}
        submitLabel="Confirm purchase"
        loading={purchase.loading}
        disabled={!sellable}
      />
    </form>
  );
}

export default function PurchaseDialog({ open, vehicle, onClose }) {
  return (
    <Modal open={open && Boolean(vehicle)} title="Record purchase" onClose={() => onClose()}>
      {vehicle && <PurchaseForm vehicle={vehicle} onClose={onClose} />}
    </Modal>
  );
}
