import { useState } from 'react';
import Modal from './Modal.jsx';
import Field from './Field.jsx';
import FormAlert from './FormAlert.jsx';
import DialogActions from './DialogActions.jsx';
import { useToast } from './Toast.jsx';
import { useCreateVehicle, useUpdateVehicle } from '../hooks/useInventoryMutations.js';
import { MIN_YEAR, validateVehicle } from '../utils/validation.js';
import { vehicleLabel } from '../utils/vehicle.js';

function initialForm(vehicle) {
  if (!vehicle) {
    return { make: '', model: '', year: '', trim: '', color: '', price: '', quantity: '' };
  }
  return {
    make: vehicle.make,
    model: vehicle.model,
    year: String(vehicle.year),
    trim: vehicle.trim,
    color: vehicle.color,
    price: (vehicle.price_cents / 100).toFixed(2),
  };
}

function VehicleForm({ vehicle, onClose }) {
  const isEdit = Boolean(vehicle);
  const [form, setForm] = useState(() => initialForm(vehicle));
  const [errors, setErrors] = useState({});
  const create = useCreateVehicle();
  const update = useUpdateVehicle();
  const mutation = isEdit ? update : create;
  const toast = useToast();

  const bind = (name) => ({
    name,
    value: form[name],
    onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  async function onSubmit(event) {
    event.preventDefault();
    const { errors: clientErrors, value } = validateVehicle(form, { withQuantity: !isEdit });
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;
    try {
      const saved = isEdit
        ? await update.mutate({ id: vehicle.id, version: vehicle.version, data: value })
        : await create.mutate(value);
      toast.success(
        isEdit ? `Saved ${vehicleLabel(saved)}` : `Vehicle added: ${vehicleLabel(saved)}`,
      );
      onClose(saved);
    } catch (error) {
      setErrors(error.fieldErrors ?? {});
      toast.error(error.message);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Make" required maxLength={50} error={errors.make} {...bind('make')} />
        <Field label="Model" required maxLength={50} error={errors.model} {...bind('model')} />
        <Field
          label="Year"
          required
          inputMode="numeric"
          placeholder={String(new Date().getFullYear())}
          hint={`${MIN_YEAR} to ${new Date().getFullYear() + 1}`}
          error={errors.year}
          {...bind('year')}
        />
        <Field
          label="Price ($)"
          required
          inputMode="decimal"
          placeholder="28999.00"
          error={errors.price_cents}
          {...bind('price')}
        />
        <Field label="Trim" maxLength={50} error={errors.trim} {...bind('trim')} />
        <Field label="Color" maxLength={50} error={errors.color} {...bind('color')} />
        {!isEdit && (
          <Field
            label="Initial quantity"
            inputMode="numeric"
            placeholder="0"
            error={errors.quantity}
            {...bind('quantity')}
          />
        )}
      </div>
      <FormAlert error={mutation.error} />
      <DialogActions onCancel={() => onClose()} submitLabel="Save" loading={mutation.loading} />
    </form>
  );
}

export default function VehicleFormDialog({ open, vehicle, onClose }) {
  return (
    <Modal open={open} title={vehicle ? 'Edit vehicle' : 'Add vehicle'} onClose={() => onClose()}>
      <VehicleForm vehicle={vehicle} onClose={onClose} />
    </Modal>
  );
}
