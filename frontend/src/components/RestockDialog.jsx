import { useState } from 'react';
import Modal from './Modal.jsx';
import Field from './Field.jsx';
import FormAlert from './FormAlert.jsx';
import DialogActions from './DialogActions.jsx';
import { useToast } from './Toast.jsx';
import { useCreateRestock } from '../hooks/useInventoryMutations.js';
import { validateRestock } from '../utils/validation.js';
import { newIdempotencyKey, vehicleLabel } from '../utils/vehicle.js';

function RestockForm({ vehicle, onClose }) {
  const [form, setForm] = useState({ quantity: '', unit_cost: '', supplier: '' });
  const [errors, setErrors] = useState({});
  const [idempotencyKey] = useState(newIdempotencyKey);
  const restock = useCreateRestock();
  const toast = useToast();

  const bind = (name) => ({
    name,
    value: form[name],
    onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  async function onSubmit(event) {
    event.preventDefault();
    const { errors: clientErrors, value } = validateRestock(form);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;
    try {
      const saved = await restock.mutate({ vehicle_id: vehicle.id, ...value }, idempotencyKey);
      toast.success(`Restock recorded: +${value.quantity} ${vehicleLabel(vehicle)}`);
      onClose(saved);
    } catch (error) {
      setErrors(error.fieldErrors ?? {});
      toast.error(error.message);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-4">
      <p className="rounded-md bg-slate-100 p-3 font-medium">
        {vehicleLabel(vehicle)}
        <span className="block text-sm font-normal text-slate-600">
          {vehicle.quantity} in stock
          {vehicle.status === 'discontinued' && ' · restocking reactivates this vehicle'}
        </span>
      </p>
      <Field
        label="Quantity"
        inputMode="numeric"
        required
        error={errors.quantity}
        {...bind('quantity')}
      />
      <Field
        label="Unit cost ($)"
        inputMode="decimal"
        required
        placeholder="24500.00"
        error={errors.unit_cost_cents}
        {...bind('unit_cost')}
      />
      <Field
        label="Supplier"
        required
        maxLength={100}
        error={errors.supplier}
        {...bind('supplier')}
      />
      <FormAlert error={restock.error} />
      <DialogActions
        onCancel={() => onClose()}
        submitLabel="Confirm restock"
        loading={restock.loading}
      />
    </form>
  );
}

export default function RestockDialog({ open, vehicle, onClose }) {
  return (
    <Modal open={open && Boolean(vehicle)} title="Restock vehicle" onClose={() => onClose()}>
      {vehicle && <RestockForm vehicle={vehicle} onClose={onClose} />}
    </Modal>
  );
}
