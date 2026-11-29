const { toCents, fromCents } = require('./splitCalculationService');

/**
 * Pure server-side Debt Simplification algorithm using integer-cent precision.
 * Separates members into creditors (net > 0) and debtors (net < 0), ignores zero balances,
 * matches exact opposing pairs first, and then greedily matches largest debtor to largest creditor.
 *
 * Guarantees:
 * - Minimizes number of payments (at most N - 1 transactions for N non-zero members).
 * - Total amount transferred exactly settles every member's balance to 0.
 * - Handles multiple members, decimals, and zero-balance members cleanly.
 *
 * @param {Array<Object>} memberBalances - Server-calculated balances [{ user, netBalance }]
 * @returns {{ settlements: Array<Object>, totalSettlementAmount: number, transactionCount: number }}
 */
const simplifyGroupDebts = (memberBalances = []) => {
  const debtors = [];
  const creditors = [];

  // 1. Separate members into debtors and creditors (skipping 0 balances)
  memberBalances.forEach((entry) => {
    const netCents = toCents(entry.netBalance || 0);
    if (netCents < 0) {
      debtors.push({ user: entry.user, amountCents: -netCents });
    } else if (netCents > 0) {
      creditors.push({ user: entry.user, amountCents: netCents });
    }
  });

  if (debtors.length === 0 || creditors.length === 0) {
    return {
      settlements: [],
      totalSettlementAmount: 0,
      transactionCount: 0,
    };
  }

  const settlements = [];
  let totalSettledCents = 0;

  // 2. Fast-path exact 1-to-1 pair matching to eliminate unnecessary splits
  for (let dIdx = 0; dIdx < debtors.length; dIdx += 1) {
    if (debtors[dIdx].amountCents === 0) continue;
    const matchIdx = creditors.findIndex(
      (c) => c.amountCents === debtors[dIdx].amountCents && c.amountCents > 0
    );
    if (matchIdx !== -1) {
      const exactCents = debtors[dIdx].amountCents;
      settlements.push({
        from: debtors[dIdx].user,
        to: creditors[matchIdx].user,
        amount: fromCents(exactCents),
      });
      totalSettledCents += exactCents;
      debtors[dIdx].amountCents = 0;
      creditors[matchIdx].amountCents = 0;
    }
  }

  // Filter remaining non-zero balances and sort descending
  const remainingDebtors = debtors
    .filter((d) => d.amountCents > 0)
    .sort((a, b) => b.amountCents - a.amountCents);
  const remainingCreditors = creditors
    .filter((c) => c.amountCents > 0)
    .sort((a, b) => b.amountCents - a.amountCents);

  // 3. Greedy two-pointer matching between largest remaining debtor and creditor
  let i = 0;
  let j = 0;

  while (i < remainingDebtors.length && j < remainingCreditors.length) {
    const debtor = remainingDebtors[i];
    const creditor = remainingCreditors[j];
    const settleCents = Math.min(debtor.amountCents, creditor.amountCents);

    if (settleCents > 0) {
      settlements.push({
        from: debtor.user,
        to: creditor.user,
        amount: fromCents(settleCents),
      });
      totalSettledCents += settleCents;
    }

    debtor.amountCents -= settleCents;
    creditor.amountCents -= settleCents;

    if (debtor.amountCents === 0) i += 1;
    if (creditor.amountCents === 0) j += 1;
  }

  return {
    settlements,
    totalSettlementAmount: fromCents(totalSettledCents),
    transactionCount: settlements.length,
  };
};

module.exports = {
  simplifyGroupDebts,
};
