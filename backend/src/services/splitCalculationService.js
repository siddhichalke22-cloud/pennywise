const { SPLIT_TYPES } = require('../utils/constants');

/**
 * Converts a dollar float to integer cents safely
 */
const toCents = (amount) => Math.round(Number(amount) * 100);

/**
 * Converts integer cents back to 2-decimal number
 */
const fromCents = (cents) => Number((cents / 100).toFixed(2));

/**
 * Calculates member expense shares using exact integer-cent arithmetic
 * @param {number} totalAmount
 * @param {Array<string>} participantIds
 * @param {string} splitType
 * @param {Array<Object>} customSplits
 * @returns {Array<Object>} calculated splits
 */
const calculateSplits = (totalAmount, participantIds, splitType, customSplits = []) => {
  const numericTotal = Number(totalAmount);
  if (!Number.isFinite(numericTotal) || numericTotal <= 0) {
    const err = new Error('Total expense amount must be greater than 0');
    err.statusCode = 400;
    throw err;
  }

  const totalCents = toCents(numericTotal);

  if (splitType === SPLIT_TYPES.EQUAL) {
    const count = participantIds.length;
    if (count === 0) {
      const err = new Error('At least one participant must be selected');
      err.statusCode = 400;
      throw err;
    }

    const baseCents = Math.floor(totalCents / count);
    const remainderCents = totalCents - baseCents * count;

    return participantIds.map((userId, index) => {
      // Distribute leftover cents 1 by 1 to the first remainderCents members
      const memberCents = index < remainderCents ? baseCents + 1 : baseCents;
      return {
        user: userId,
        amount: fromCents(memberCents),
      };
    });
  }

  if (splitType === SPLIT_TYPES.UNEQUAL || splitType === SPLIT_TYPES.EXACT) {
    if (!Array.isArray(customSplits) || customSplits.length === 0) {
      const err = new Error('Individual split amounts are required for unequal splits');
      err.statusCode = 400;
      throw err;
    }

    let sumCents = 0;
    const result = customSplits.map((item) => {
      const amt = Number(item.amount);
      if (!Number.isFinite(amt) || amt < 0) {
        const err = new Error('Each member split amount must be a valid non-negative number');
        err.statusCode = 400;
        throw err;
      }
      const itemCents = toCents(amt);
      sumCents += itemCents;
      return {
        user: item.user,
        amount: fromCents(itemCents),
      };
    });

    if (sumCents !== totalCents) {
      const err = new Error(
        `Split amounts (${fromCents(sumCents).toFixed(2)}) must add up to total amount (${fromCents(totalCents).toFixed(2)})`
      );
      err.statusCode = 400;
      throw err;
    }

    return result;
  }

  if (splitType === SPLIT_TYPES.PERCENTAGE) {
    if (!Array.isArray(customSplits) || customSplits.length === 0) {
      const err = new Error('Percentage splits are required');
      err.statusCode = 400;
      throw err;
    }

    const totalPct = customSplits.reduce((acc, item) => acc + Number(item.percentage || 0), 0);
    if (Math.abs(totalPct - 100) > 0.01) {
      const err = new Error('Split percentages must add up to 100%');
      err.statusCode = 400;
      throw err;
    }

    let allocatedCents = 0;
    return customSplits.map((item, idx) => {
      const pct = Number(item.percentage);
      let memberCents = Math.round((totalCents * pct) / 100);
      if (idx === customSplits.length - 1) {
        memberCents = totalCents - allocatedCents;
      } else {
        allocatedCents += memberCents;
      }
      return {
        user: item.user,
        percentage: pct,
        amount: fromCents(memberCents),
      };
    });
  }

  const err = new Error(`Unsupported split type: ${splitType}`);
  err.statusCode = 400;
  throw err;
};

/**
 * Calculates net balances for each member within a group
 * @param {Array<Object>} expenses
 * @param {Array<Object>} settlements
 * @returns {Object} net balances by user ID
 */
const calculateGroupBalances = (expenses, settlements = []) => {
  const balancesCents = {};

  // Process expenses in integer cents
  expenses.forEach((expense) => {
    const paidBy = expense.paidBy.toString();
    balancesCents[paidBy] = (balancesCents[paidBy] || 0) + toCents(expense.amount);

    expense.splits.forEach((split) => {
      const splitUser = split.user.toString();
      balancesCents[splitUser] = (balancesCents[splitUser] || 0) - toCents(split.amount);
    });
  });

  // Process settlements in integer cents
  settlements.forEach((settlement) => {
    const payer = settlement.payer.toString();
    const payee = settlement.payee.toString();

    balancesCents[payer] = (balancesCents[payer] || 0) + toCents(settlement.amount);
    balancesCents[payee] = (balancesCents[payee] || 0) - toCents(settlement.amount);
  });

  const balances = {};
  Object.entries(balancesCents).forEach(([userId, cents]) => {
    balances[userId] = fromCents(cents);
  });

  return balances;
};

/**
 * Recalculates total expenses and individual member balances directly from
 * authoritative MongoDB Expense and Settlement documents, then syncs the Group document.
 * Never trusts balance values sent by the client.
 * @param {string|ObjectId} groupId
 * @returns {Promise<{ totalExpenses: number, balances: Object }>}
 */
const recalculateGroupBalancesFromDB = async (groupId) => {
  const Group = require('../models/Group');
  const Expense = require('../models/Expense');
  const Settlement = require('../models/Settlement');

  const [group, expenses, settlements] = await Promise.all([
    Group.findById(groupId),
    Expense.find({ group: groupId }).select('amount paidBy splits'),
    Settlement.find({ group: groupId }).select('payer payee amount'),
  ]);

  if (!group) {
    return { totalExpenses: 0, balances: {} };
  }

  const totalCents = expenses.reduce((sum, exp) => sum + toCents(exp.amount || 0), 0);
  const totalExpenses = fromCents(totalCents);
  const balances = calculateGroupBalances(expenses, settlements);

  group.totalExpenses = totalExpenses;
  group.members.forEach((member) => {
    const uid = member.user.toString();
    member.netBalance = balances[uid] !== undefined ? balances[uid] : 0;
  });

  await group.save();
  return { totalExpenses, balances };
};

module.exports = {
  calculateSplits,
  calculateGroupBalances,
  recalculateGroupBalancesFromDB,
  toCents,
  fromCents,
};
