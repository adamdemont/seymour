// Paying debts off (Liabilities, Round 3, December 17): month by month, every minimum paid and
// interest added, with the extra (and each paid-off debt's minimum) put on one debt at a time.
/** Months to pay every debt, paying the minimums and putting the extra (and each paid-off
 * debt's minimum) on one debt at a time, in the order given. @param {{ name: string, balance: number, apr: number, min: number }[]} debts @param {number} extra */
export function payoff(debts, extra) {
  const left = debts.map((d) => ({ ...d, left: d.balance, month: 0, interest: 0 }));
  let month = 0, interest = 0;
  while (left.some((d) => d.left > 0.005) && month < 600) {
    month += 1;
    let spare = extra;
    for (const d of left) {
      if (d.left <= 0.005) { spare += d.min; continue; }
      const due = d.left * d.apr / 1200;
      d.left += due; d.interest += due; interest += due;
      const paid = Math.min(d.left, d.min);
      d.left -= paid; spare += d.min - paid;
    }
    for (const d of left) {
      if (d.left <= 0.005 || spare <= 0) continue;
      const paid = Math.min(d.left, spare);
      d.left -= paid; spare -= paid;
    }
    for (const d of left) if (d.left <= 0.005 && !d.month) d.month = month;
  }
  return { months: left.every((d) => d.left <= 0.005) ? month : null, interest, order: left };
}
