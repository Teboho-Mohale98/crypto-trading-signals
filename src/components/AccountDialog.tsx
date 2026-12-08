"use client";

import { useEffect, useRef, type FormEvent } from "react";

import { accountStore } from "@/lib/store";
import { ACCOUNT_CURRENCIES, type AccountCurrency } from "@/lib/symbols";

export function AccountDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const account = accountStore.use();

  useEffect(() => ref.current?.showModal(), []);

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    accountStore.set({
      balance: Number(form.get("balance")),
      currency: form.get("currency") as AccountCurrency,
      riskPercent: Number(form.get("risk")),
    });
    ref.current?.close();
  };

  const field = "mt-1 w-full rounded-lg border border-line bg-ground px-3 py-2 text-base";
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="account-title"
      className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl bg-panel p-5 text-ink"
    >
      <form onSubmit={save} className="space-y-4">
        <div>
          <h2 id="account-title" className="text-lg font-semibold">Your account</h2>
          <p className="text-sm text-soft">Used to work out position sizes. Stays in this browser.</p>
        </div>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <label className="text-sm">
            Balance
            <input name="balance" type="number" inputMode="decimal" min="1" step="any" required defaultValue={account.balance} className={field} />
          </label>
          <label className="text-sm">
            Currency
            <select name="currency" defaultValue={account.currency} className={field}>
              {ACCOUNT_CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <label className="block text-sm">
          Risk per trade, %
          <input name="risk" type="number" inputMode="decimal" min="0.1" max="5" step="0.1" required defaultValue={account.riskPercent} className={field} />
          <span className="mt-1 block text-soft">The tests used 1%. Doubling it roughly doubles the worst drop too.</span>
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => ref.current?.close()} className="rounded-lg px-4 py-2 hover:bg-raised">Cancel</button>
          <button type="submit" className="rounded-lg bg-act px-4 py-2 font-semibold text-ground hover:brightness-110">Save</button>
        </div>
      </form>
    </dialog>
  );
}
