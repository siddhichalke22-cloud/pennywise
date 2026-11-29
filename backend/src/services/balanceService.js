const { toCents, fromCents } = require('./splitCalculationService');

/**
 * Pure server-side balance calculation algorithm using integer-cent arithmetic.
 * Guarantees exact decimal precision and zero-sum balances across all members.
 *
 * Rules:
 * - When a member pays an expense, their paid amount is credited (+totalPaid).
 * - Every participant's share is debited (+totalOwed).
 * - Net balance = (Total amount paid - Total amount owed) + settlement adjustments.
 *
 * @param {Array<Object>} members - Group member entries [{ user, role, joinedAt }]
 * @param {Array<Object>} expenses - All group Expense documents
 * @param {Array<Object>} settlements - All completed group Settlement documents
 * @returns {{ totalExpenses: number, memberBalances: Array<Object>, balanceMap: Object }}
 */
const calculateDetailedBalances = (members = [], expenses = [], settlements = []) => {
  const ledger = {};

  // 1. Initialize ledger for every group member in integer cents
  members.forEach((member) => {
    const userObj = member.user || member;
    const uid = (userObj._id || userObj.id || userObj).toString();
    ledger[uid] = {
      user: userObj,
      role: member.role || 'member',
      joinedAt: member.joinedAt,
      paidCents: 0,
      owedCents: 0,
      settledPaidCents: 0,
      settledReceivedCents: 0,
    };
  });

  const ensureLedgerEntry = (uid, userObj = null) => {
    if (!uid) return null;
    if (!ledger[uid]) {
      ledger[uid] = {
        user: userObj && typeof userObj === 'object' ? userObj : { _id: uid, name: 'Former Member' },
        role: 'former',
        joinedAt: null,
        paidCents: 0,
        owedCents: 0,
        settledPaidCents: 0,
        settledReceivedCents: 0,
      };
    }
    return ledger[uid];
  };

  // 2. Credit payers and debit participants from all group expenses
  let totalExpensesCents = 0;

  expenses.forEach((expense) => {
    const expenseCents = toCents(expense.amount || 0);
    totalExpensesCents += expenseCents;

    const paidById = (expense.paidBy?._id || expense.paidBy?.id || expense.paidBy || '').toString();
    const payerEntry = ensureLedgerEntry(paidById, expense.paidBy);
    if (payerEntry) {
      payerEntry.paidCents += expenseCents;
    }

    (expense.splits || []).forEach((split) => {
      const splitUserId = (split.user?._id || split.user?.id || split.user || '').toString();
      const shareCents = toCents(split.amount || 0);
      const splitEntry = ensureLedgerEntry(splitUserId, split.user);
      if (splitEntry) {
        splitEntry.owedCents += shareCents;
      }
    });
  });

  // 3. Account for completed settlements
  settlements.forEach((settlement) => {
    if (settlement.status && settlement.status !== 'completed') return;
    const sCents = toCents(settlement.amount || 0);
    const payerId = (settlement.payer?._id || settlement.payer?.id || settlement.payer || '').toString();
    const payeeId = (settlement.payee?._id || settlement.payee?.id || settlement.payee || '').toString();

    const payerEntry = ensureLedgerEntry(payerId, settlement.payer);
    if (payerEntry) {
      payerEntry.settledPaidCents += sCents;
    }
    const payeeEntry = ensureLedgerEntry(payeeId, settlement.payee);
    if (payeeEntry) {
      payeeEntry.settledReceivedCents += sCents;
    }
  });

  // 4. Compute exact net balances for every member
  const balanceMap = {};
  const memberBalances = Object.entries(ledger).map(([uid, entry]) => {
    const netCents =
      entry.paidCents -
      entry.owedCents +
      (entry.settledPaidCents - entry.settledReceivedCents);

    const netBalance = fromCents(netCents);
    balanceMap[uid] = netBalance;

    return {
      user: entry.user,
      role: entry.role,
      joinedAt: entry.joinedAt,
      totalPaid: fromCents(entry.paidCents),
      totalOwed: fromCents(entry.owedCents),
      netBalance,
      status: netCents > 0 ? 'owed' : netCents < 0 ? 'owe' : 'settled',
    };
  });

  return {
    totalExpenses: fromCents(totalExpensesCents),
    memberBalances,
    balanceMap,
  };
};

/**
 * Fetches complete expense & settlement history for a group from MongoDB
 * and calculates authoritative member balances on the server.
 * Never trusts client-supplied balances.
 *
 * @param {string|ObjectId} groupId
 * @returns {Promise<Object>}
 */
const getGroupBalancesFromDB = async (groupId) => {
  const Group = require('../models/Group');
  const Expense = require('../models/Expense');
  const Settlement = require('../models/Settlement');

  const group = await Group.findById(groupId)
    .populate('members.user', 'name email avatar')
    .populate('createdBy', 'name email avatar');

  if (!group) {
    return null;
  }

  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: group._id })
      .populate('paidBy', 'name email avatar')
      .populate('splits.user', 'name email avatar')
      .sort({ date: -1, createdAt: -1 }),
    Settlement.find({ group: group._id, status: 'completed' }),
  ]);

  const { totalExpenses, memberBalances, balanceMap } = calculateDetailedBalances(
    group.members,
    expenses,
    settlements
  );

  return {
    group,
    expenses,
    settlements,
    totalExpenses,
    expenseCount: expenses.length,
    memberBalances,
    balanceMap,
  };
};

/**
 * Pure aggregation helper computing a user's cross-group dashboard summary:
 * - totalOwed: total amount others owe the user across groups
 * - totalOwe: total amount the user owes across groups
 * - netBalance: totalOwed - totalOwe
 * - enrichedGroups: groups annotated with userNetBalance and userNetStatus
 */
const buildUserDashboardSummary = (userId, groups = [], expenses = [], settlements = []) => {
  const uid = userId.toString();
  let totalOwedCents = 0;
  let totalOweCents = 0;

  const enrichedGroups = groups.map((group) => {
    const gid = (group._id || group.id).toString();
    const groupExpenses = expenses.filter(
      (e) => (e.group?._id || e.group)?.toString() === gid
    );
    const groupSettlements = settlements.filter(
      (s) => (s.group?._id || s.group)?.toString() === gid
    );

    const { totalExpenses, balanceMap } = calculateDetailedBalances(
      group.members || [],
      groupExpenses,
      groupSettlements
    );

    const userNet = balanceMap[uid] || 0;
    const userNetCents = toCents(userNet);

    if (userNetCents > 0) {
      totalOwedCents += userNetCents;
    } else if (userNetCents < 0) {
      totalOweCents += -userNetCents;
    }

    const baseGroup = typeof group.toObject === 'function' ? group.toObject() : { ...group };
    return {
      ...baseGroup,
      totalExpenses,
      userNetBalance: Math.abs(userNet),
      userNetSignedBalance: userNet,
      userNetStatus: userNetCents > 0 ? 'owed' : userNetCents < 0 ? 'owe' : 'settled',
    };
  });

  const netBalanceCents = totalOwedCents - totalOweCents;

  return {
    totalOwed: fromCents(totalOwedCents),
    totalOwe: fromCents(totalOweCents),
    netBalance: fromCents(netBalanceCents),
    enrichedGroups,
  };
};

module.exports = {
  calculateDetailedBalances,
  getGroupBalancesFromDB,
  buildUserDashboardSummary,
};
