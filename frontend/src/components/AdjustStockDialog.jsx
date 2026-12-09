import { useState } from 'react';
import Modal from './Modal.jsx';
import Field from './Field.jsx';
import FormAlert from './FormAlert.jsx';
import DialogActions from './DialogActions.jsx';
import { useToast } from './Toast.jsx';
import { useAdjustStock } from '../hooks/useInventoryMutations.js';
import { signed } from '../utils/format.js';
import { validateAdjustment } from '../utils/validation.js';
import { vehicleLabel } from '../utils/vehicle.js';

function AdjustForm({ vehicle, onClose }) {
  const [form, setForm] = useState({ delta: '', reason: '' });
  const [errors, setErrors] = useState({});
  const adjust = useAdjustStock();
  const toast = useToast();

  const bind = (name) => ({
    name,
    value: form[name],
    onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  async function onSubmit(event) {
    event.preventDefault();
    const { errors: clientErrors, value } = validateAdjustment(form);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;
    try {
      await adjust.mutate({ id: vehicle.id, data: value });
      toast.success(`Stock adjusted by ${signed(value.delta)}`);
      onClose();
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
          {vehicle.quantity} in stock. Use for corrections such as damage or a recount.
        </span>
      </p>
      <Field
        label="Change in units"
        inputMode="numeric"
        placeholder="-1"
        hint="Negative removes stock, positive adds it."
        required
        error={errors.delta}
        {...bind('delta')}
      />
      <Field label="Reason" required maxLength={200} error={errors.reason} {...bind('reason')} />
      <FormAlert error={adjust.error} />
      <DialogActions
        onCancel={() => onClose()}
        submitLabel="Save adjustment"
        loading={adjust.loading}
      />
    </form>
  );
}

export default function AdjustStockDialog({ open, vehicle, onClose }) {
  return (
    <Modal open={open && Boolean(vehicle)} title="Adjust stock" onClose={() => onClose()}>
      {vehicle && <AdjustForm vehicle={vehicle} onClose={onClose} />}
    </Modal>
  );
}
