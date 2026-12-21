import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface CancelModalProps {
  title: string;
  documentNumber: string;
  description: string;
  confirmLabel: string;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export function CancelModal({
  title,
  documentNumber,
  description,
  confirmLabel,
  submitting,
  onClose,
  onConfirm,
}: CancelModalProps) {
  const [reason, setReason] = useState('');

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 id="cancel-modal-title" className="text-base font-bold text-slate-900">
                {title}
              </h2>
              <p className="text-xs font-mono text-slate-500">{documentNumber}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 mb-4 leading-relaxed">{description}</p>

        <div className="mb-5">
          <label
            htmlFor="cancel-reason-input"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Cancellation Reason (optional)
          </label>
          <input
            id="cancel-reason-input"
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Booking cancelled by customer"
            className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-red-500"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Keep Active
          </button>
          <button
            type="button"
            onClick={() => onConfirm(reason)}
            disabled={submitting}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Cancelling…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
