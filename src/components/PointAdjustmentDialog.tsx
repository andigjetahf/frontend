'use client';

import React, { useEffect, useState } from 'react';
import { adjustUserTotalPoints } from '@/lib/backendApi';
import clsx from 'clsx';

interface PointAdjustmentDialogProps {
  isOpen: boolean;
  user: {
    id: string;
    username: string;
    displayName: string;
    totalPoints?: number;
    submissionPoints?: number;
    teamPoints?: number;
    convertedPoints?: number;
    adjustmentPoints?: number;
  } | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export default function PointAdjustmentDialog({
  isOpen,
  user,
  onClose,
  onSaved,
}: PointAdjustmentDialogProps) {
  const [mode, setMode] = useState<'DEDUCT' | 'ADD' | 'SET_TOTAL'>('DEDUCT');
  const [pointsInput, setPointsInput] = useState<number>(50);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && user) {
      setMode('DEDUCT');
      setPointsInput(50);
      setReason('');
      setError(null);
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const currentTotal = user.totalPoints ?? 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pointsInput < 0 || isNaN(pointsInput)) {
      setError('Vendosni një vlerë pikësh >= 0.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await adjustUserTotalPoints(user.id, {
        mode,
        points: pointsInput,
        reason: reason.trim() || undefined,
      });
      onSaved(res.message);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi përditësimi i pikëve totale.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              ⚖ Ndrysho Pikët Totale (Shkelje / Rregullim)
            </h3>
            <p className="text-slate-500 mt-0.5">
              Studenti: <strong>{user.displayName}</strong> (@{user.username})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 px-2 py-1 rounded-lg border border-slate-200"
          >
            ✕
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
          <div>
            <span className="block text-[10px] text-slate-500 uppercase font-semibold">
              {(user.teamPoints ?? 0) > 0 ? 'Sfidat + Ekipi' : 'Nga Sfidat'}
            </span>
            <span className="font-bold text-slate-800 text-sm">
              {(user.submissionPoints ?? currentTotal) + (user.teamPoints ?? 0)}
            </span>
            {(user.teamPoints ?? 0) > 0 && (
              <span className="block text-[10px] text-emerald-700 font-semibold">
                Ekip: +{user.teamPoints}
              </span>
            )}
          </div>
          <div>
            <span className="block text-[10px] text-slate-500 uppercase font-semibold">Rregullime</span>
            <span
              className={clsx(
                'font-bold text-sm',
                (user.adjustmentPoints ?? 0) < 0
                  ? 'text-rose-600'
                  : (user.adjustmentPoints ?? 0) > 0
                  ? 'text-[#007B3D]'
                  : 'text-slate-600'
              )}
            >
              {(user.adjustmentPoints ?? 0) > 0
                ? `+${user.adjustmentPoints}`
                : user.adjustmentPoints ?? 0}
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500 uppercase font-semibold">Totali Aktual</span>
            <span className="font-extrabold text-[#007B3D] text-sm">{currentTotal} pts</span>
            {(user.convertedPoints ?? 0) > 0 && (
              <span className="block text-[10px] text-slate-500">
                Konv: -{user.convertedPoints}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { key: 'DEDUCT', label: '− Zbrit (Shkelje)' },
              { key: 'ADD', label: '+ Shto Bonus' },
              { key: 'SET_TOTAL', label: '= Vendos Totalin' },
            ] as const
          ).map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => {
                setMode(m.key);
                if (m.key === 'SET_TOTAL') setPointsInput(currentTotal);
                else if (pointsInput === currentTotal && m.key === 'DEDUCT') setPointsInput(50);
              }}
              className={clsx(
                'py-2 px-2 rounded-xl border font-bold text-[11px] transition-colors',
                mode === m.key
                  ? m.key === 'DEDUCT'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : m.key === 'ADD'
                    ? 'bg-[#007B3D] text-white border-[#007B3D]'
                    : 'bg-[#0B253A] text-white border-[#0B253A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            {mode === 'DEDUCT'
              ? 'Pikë për t’u zbritur (penalizim) *'
              : mode === 'ADD'
              ? 'Pikë për t’u shtuar *'
              : 'Totali i ri i pikëve për përdoruesin *'}
          </label>
          <input
            type="number"
            min={0}
            max={100000}
            required
            value={pointsInput}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              setPointsInput(isNaN(v) ? 0 : Math.max(0, v));
            }}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Arsyeja (p.sh. Shkelje rregullash / Ndarje flag-u)
          </label>
          <input
            type="text"
            placeholder="Shkruani arsyen e ndryshimit të pikëve..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
          />
        </div>

        {error && (
          <div className="p-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 font-semibold">
            ⚠ {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
          >
            Anulo
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={clsx(
              'px-4 py-2 rounded-xl text-white font-bold disabled:opacity-50',
              mode === 'DEDUCT'
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-[#007B3D] hover:bg-[#006632]'
            )}
          >
            {submitting ? 'Duke ruajtur...' : 'Ruaj Pikët'}
          </button>
        </div>
      </form>
    </div>
  );
}
