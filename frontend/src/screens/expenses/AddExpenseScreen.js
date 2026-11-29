import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  ScrollView,
  StatusBar,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Header from '../../components/common/Header';
import CustomInput from '../../components/common/CustomInput';
import CustomButton from '../../components/common/CustomButton';
import Avatar from '../../components/common/Avatar';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import SplitSelector from '../../components/expense/SplitSelector';
import OfflineNotice from '../../components/common/OfflineNotice';
import { groupApi } from '../../services/api/groupApi';
import { expenseApi } from '../../services/api/expenseApi';
import { useAuth } from '../../hooks/useAuth';
import { useNetwork } from '../../hooks/useNetwork';
import { SPLIT_TYPES } from '../../utils/constants';
import { formatCurrency } from '../../utils/currencyFormatter';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';

const formatLocalYYYYMMDD = (d) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getFormattedDate = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return formatLocalYYYYMMDD(d);
};

const toISODateString = (dateInput) => {
  if (!dateInput) return getFormattedDate(0);
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return getFormattedDate(0);
  return formatLocalYYYYMMDD(d);
};

export const AddExpenseScreen = ({ route, navigation }) => {
  const { groupId, expenseId, expense: existingExpense } = route.params;
  const isEditMode = Boolean(expenseId || existingExpense);

  const { user } = useAuth();
  const { requireOnline, isOffline } = useNetwork();
  const currentUserId = (user?.id || user?._id || '').toString();

  const [members, setMembers] = useState([]);
  const [groupCurrency, setGroupCurrency] = useState(
    existingExpense?.currency || 'USD'
  );
  const [fetchingMembers, setFetchingMembers] = useState(true);

  // Form fields (pre-populated if in Edit mode)
  const [title, setTitle] = useState(
    existingExpense?.title || existingExpense?.description || ''
  );
  const [amount, setAmount] = useState(
    existingExpense?.amount ? String(existingExpense.amount) : ''
  );
  const [paidBy, setPaidBy] = useState(
    (
      existingExpense?.paidBy?._id ||
      existingExpense?.paidBy?.id ||
      existingExpense?.paidBy ||
      currentUserId
    ).toString()
  );
  const [date, setDate] = useState(
    existingExpense?.date ? toISODateString(existingExpense.date) : getFormattedDate(0)
  );
  const [description, setDescription] = useState(
    existingExpense?.title && existingExpense?.description
      ? existingExpense.description
      : ''
  );
  const [splitType, setSplitType] = useState(
    existingExpense?.splitType === SPLIT_TYPES.UNEQUAL ||
      existingExpense?.splitType === SPLIT_TYPES.EXACT
      ? SPLIT_TYPES.UNEQUAL
      : SPLIT_TYPES.EQUAL
  );

  const [selectedIds, setSelectedIds] = useState([]);
  const [unequalAmounts, setUnequalAmounts] = useState({});

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    const loadGroupMembers = async () => {
      try {
        const res = await groupApi.getGroupById(groupId);
        const groupData = res.data?.group || res.data;
        if (groupData) {
          setGroupCurrency(groupData.currency || 'USD');
          const memberList = (groupData.members || []).map((m) => m.user).filter(Boolean);
          setMembers(memberList);

          const allIds = memberList.map((m) => (m._id || m.id).toString());

          if (isEditMode && existingExpense?.splits?.length > 0) {
            const splitIds = existingExpense.splits.map((s) =>
              (s.user?._id || s.user?.id || s.user).toString()
            );
            setSelectedIds(splitIds);

            const prefilledUnequal = {};
            existingExpense.splits.forEach((s) => {
              const uid = (s.user?._id || s.user?.id || s.user).toString();
              prefilledUnequal[uid] = Number(s.amount || 0).toFixed(2);
            });
            setUnequalAmounts(prefilledUnequal);
          } else {
            setSelectedIds(allIds);
          }

          if (!paidBy || !allIds.includes(paidBy)) {
            setPaidBy(allIds.includes(currentUserId) ? currentUserId : allIds[0] || '');
          }
        }
      } catch (err) {
        setErrorMessage(err.message || 'Unable to load group members.');
      } finally {
        setFetchingMembers(false);
      }
    };

    loadGroupMembers();
  }, [groupId, currentUserId, isEditMode, existingExpense]);

  const totalCents = useMemo(() => {
    const num = parseFloat(amount);
    return Number.isFinite(num) && num > 0 ? Math.round(num * 100) : 0;
  }, [amount]);

  const equalSharesMap = useMemo(() => {
    const map = {};
    const count = selectedIds.length;
    if (count === 0 || totalCents === 0) return map;

    const base = Math.floor(totalCents / count);
    const rem = totalCents - base * count;
    selectedIds.forEach((id, idx) => {
      const cents = idx < rem ? base + 1 : base;
      map[id] = (cents / 100).toFixed(2);
    });
    return map;
  }, [selectedIds, totalCents]);

  const unequalSummary = useMemo(() => {
    let allocatedCents = 0;
    selectedIds.forEach((id) => {
      const val = parseFloat(unequalAmounts[id] || '0');
      if (Number.isFinite(val) && val >= 0) {
        allocatedCents += Math.round(val * 100);
      }
    });
    const remainingCents = totalCents - allocatedCents;
    return {
      allocated: allocatedCents / 100,
      remaining: remainingCents / 100,
      isExactMatch: totalCents > 0 && remainingCents === 0,
    };
  }, [selectedIds, unequalAmounts, totalCents]);

  const toggleParticipant = (uid) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSave = async () => {
    setErrorMessage(null);

    if (!requireOnline(isEditMode ? 'edit this expense' : 'record a new expense')) {
      return;
    }

    if (!title.trim()) {
      setErrorMessage('Please enter an expense title.');
      return;
    }

    if (totalCents <= 0) {
      setErrorMessage('Please enter a valid total amount greater than 0.');
      return;
    }

    if (!paidBy) {
      setErrorMessage('Please select who paid for this expense.');
      return;
    }

    if (selectedIds.length === 0) {
      setErrorMessage('Please select at least one member to split with.');
      return;
    }

    let splitsPayload;
    if (splitType === SPLIT_TYPES.UNEQUAL) {
      if (!unequalSummary.isExactMatch) {
        setErrorMessage(
          `Unequal split amounts (${formatCurrency(
            unequalSummary.allocated,
            groupCurrency
          )}) must add up to total amount (${formatCurrency(
            totalCents / 100,
            groupCurrency
          )}).`
        );
        return;
      }

      splitsPayload = selectedIds.map((uid) => ({
        user: uid,
        amount: Number(
          (Math.round(parseFloat(unequalAmounts[uid] || '0') * 100) / 100).toFixed(2)
        ),
      }));
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      amount: Number((totalCents / 100).toFixed(2)),
      paidBy,
      date: date || getFormattedDate(0),
      splitType,
      participants: selectedIds,
      splits: splitsPayload,
    };

    try {
      setLoading(true);

      if (isEditMode) {
        const targetExpenseId = expenseId || existingExpense?._id || existingExpense?.id;
        await expenseApi.updateExpense(targetExpenseId, payload);
        Alert.alert(
          'Expense Updated! 🎉',
          `"${title.trim()}" has been updated and group balances recalculated.`,
          [{ text: 'Done', onPress: () => navigation.goBack() }]
        );
      } else {
        await expenseApi.createExpense(groupId, payload);
        Alert.alert(
          'Expense Added! 🎉',
          `"${title.trim()}" (${formatCurrency(
            totalCents / 100,
            groupCurrency
          )}) has been recorded.`,
          [{ text: 'Done', onPress: () => navigation.goBack() }]
        );
      }
    } catch (err) {
      const msg = err.message || 'Failed to save expense.';
      setErrorMessage(msg);
      Alert.alert('Could Not Save Expense', msg);
    } finally {
      setLoading(false);
    }
  };

  if (fetchingMembers) {
    return (
      <View style={styles.container}>
        <Header
          title={isEditMode ? 'Edit Expense' : 'Add Expense'}
          showBack
          onBack={() => navigation.goBack()}
        />
        <LoadingIndicator fullScreen text="Loading group members..." />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
        <Header
          title={isEditMode ? 'Edit Expense' : 'Add Expense'}
          subtitle={
            isOffline
              ? 'Internet required to record expenses'
              : isEditMode
              ? 'Update bill & recalculate shares'
              : 'Split a shared group bill'
          }
          showBack
          onBack={() => navigation.goBack()}
        />

        <OfflineNotice />

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {errorMessage ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorIcon}>⚠️</Text>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <View style={styles.card}>
            {/* 1. Expense Title */}
            <CustomInput
              label="Expense Title"
              placeholder="e.g. Dinner at Joe's, Groceries, Hotel"
              value={title}
              onChangeText={(text) => {
                setTitle(text);
                if (errorMessage) setErrorMessage(null);
              }}
              autoCapitalize="sentences"
            />

            {/* 2. Total Amount */}
            <CustomInput
              label={`Total Amount (${groupCurrency})`}
              placeholder="0.00"
              value={amount}
              onChangeText={(text) => {
                setAmount(text.replace(/[^0-9.]/g, ''));
                if (errorMessage) setErrorMessage(null);
              }}
              keyboardType="decimal-pad"
            />

            {/* 3. Paid By Selector */}
            <Text style={styles.sectionLabel}>Paid By</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.payerScroll}
            >
              {members.map((m) => {
                const uid = (m._id || m.id).toString();
                const isSelected = paidBy === uid;
                return (
                  <TouchableOpacity
                    key={uid}
                    activeOpacity={0.8}
                    onPress={() => setPaidBy(uid)}
                    style={[
                      styles.payerPill,
                      isSelected && styles.payerPillSelected,
                    ]}
                  >
                    <Avatar name={m.name} uri={m.avatar} size={moderateScale(24)} />
                    <Text
                      style={[
                        styles.payerName,
                        isSelected && styles.payerNameSelected,
                      ]}
                    >
                      {uid === currentUserId ? 'You' : m.name.split(' ')[0]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* 4. Expense Date */}
            <View style={styles.dateHeaderRow}>
              <Text style={styles.sectionLabel}>Expense Date</Text>
              <View style={styles.dateQuickRow}>
                <TouchableOpacity
                  onPress={() => setDate(getFormattedDate(0))}
                  style={styles.dateQuickPill}
                >
                  <Text style={styles.dateQuickText}>Today</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setDate(getFormattedDate(-1))}
                  style={styles.dateQuickPill}
                >
                  <Text style={styles.dateQuickText}>Yesterday</Text>
                </TouchableOpacity>
              </View>
            </View>
            <CustomInput
              placeholder="YYYY-MM-DD"
              value={date}
              onChangeText={setDate}
            />

            {/* 5. Description */}
            <CustomInput
              label="Description / Notes (Optional)"
              placeholder="Add any extra details about this bill"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={2}
            />

            {/* 6. Split Type */}
            <SplitSelector selectedType={splitType} onSelectType={setSplitType} />

            {/* 7. Participants & Individual Shares */}
            <View style={styles.participantsHeader}>
              <Text style={styles.sectionLabel}>
                Split Between ({selectedIds.length}/{members.length})
              </Text>
              {splitType === SPLIT_TYPES.UNEQUAL && totalCents > 0 ? (
                <Text
                  style={[
                    styles.remainingText,
                    unequalSummary.isExactMatch
                      ? styles.remainingOk
                      : styles.remainingWarn,
                  ]}
                >
                  {unequalSummary.isExactMatch
                    ? '✓ Exact match'
                    : `Remaining: ${formatCurrency(
                        unequalSummary.remaining,
                        groupCurrency
                      )}`}
                </Text>
              ) : null}
            </View>

            {members.map((m) => {
              const uid = (m._id || m.id).toString();
              const isSelected = selectedIds.includes(uid);

              return (
                <View key={uid} style={styles.memberSplitRow}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => toggleParticipant(uid)}
                    style={styles.memberCheckArea}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        isSelected && styles.checkboxChecked,
                      ]}
                    >
                      {isSelected ? <Text style={styles.checkmark}>✓</Text> : null}
                    </View>
                    <Avatar name={m.name} uri={m.avatar} size={moderateScale(32)} />
                    <Text style={styles.memberName} numberOfLines={1}>
                      {uid === currentUserId ? `${m.name} (You)` : m.name}
                    </Text>
                  </TouchableOpacity>

                  {isSelected ? (
                    splitType === SPLIT_TYPES.EQUAL ? (
                      <Text style={styles.equalShareText}>
                        {formatCurrency(equalSharesMap[uid] || 0, groupCurrency)}
                      </Text>
                    ) : (
                      <View style={styles.unequalInputBox}>
                        <Text style={styles.currencyPrefix}>$</Text>
                        <TextInput
                          style={styles.unequalInput}
                          placeholder="0.00"
                          placeholderTextColor={colors.textMuted}
                          keyboardType="decimal-pad"
                          value={unequalAmounts[uid] || ''}
                          onChangeText={(val) =>
                            setUnequalAmounts((prev) => ({
                              ...prev,
                              [uid]: val.replace(/[^0-9.]/g, ''),
                            }))
                          }
                        />
                      </View>
                    )
                  ) : (
                    <Text style={styles.excludedText}>Excluded</Text>
                  )}
                </View>
              );
            })}

            <CustomButton
              title={isEditMode ? 'Save Changes' : 'Save Expense'}
              size="lg"
              variant="primary"
              fullWidth
              loading={loading}
              disabled={loading}
              onPress={handleSave}
              style={styles.saveBtn}
            />
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: moderateScale(16),
    paddingBottom: moderateScale(40),
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerLight,
    borderRadius: spacing.borderRadius.md,
    paddingHorizontal: moderateScale(12),
    paddingVertical: moderateScale(10),
    marginBottom: moderateScale(14),
  },
  errorIcon: {
    fontSize: moderateScale(16),
    marginRight: moderateScale(8),
  },
  errorText: {
    ...typography.bodySmallBold,
    color: colors.dangerDark,
    flex: 1,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.xl,
    padding: moderateScale(20),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  sectionLabel: {
    ...typography.label,
    color: colors.text,
    marginBottom: moderateScale(8),
  },
  payerScroll: {
    gap: moderateScale(8),
    marginBottom: moderateScale(16),
  },
  payerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: spacing.borderRadius.full,
    paddingVertical: moderateScale(6),
    paddingHorizontal: moderateScale(12),
    gap: moderateScale(6),
  },
  payerPillSelected: {
    backgroundColor: colors.secondarySubtle,
    borderColor: colors.primary,
  },
  payerName: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  payerNameSelected: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  dateHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateQuickRow: {
    flexDirection: 'row',
    gap: moderateScale(6),
    marginBottom: moderateScale(6),
  },
  dateQuickPill: {
    backgroundColor: colors.secondaryGhost,
    borderRadius: spacing.borderRadius.xs,
    paddingHorizontal: moderateScale(8),
    paddingVertical: moderateScale(3),
  },
  dateQuickText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  participantsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: moderateScale(10),
    marginBottom: moderateScale(6),
  },
  remainingText: {
    ...typography.caption,
    fontWeight: '700',
  },
  remainingOk: {
    color: colors.successDark,
  },
  remainingWarn: {
    color: colors.dangerDark,
  },
  memberSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: moderateScale(10),
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  memberCheckArea: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: moderateScale(10),
  },
  checkbox: {
    width: moderateScale(22),
    height: moderateScale(22),
    borderRadius: spacing.borderRadius.xs,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkmark: {
    color: colors.white,
    fontSize: moderateScale(13),
    fontWeight: '800',
  },
  memberName: {
    ...typography.body,
    color: colors.text,
    fontWeight: '500',
    flex: 1,
  },
  equalShareText: {
    ...typography.bodyBold,
    color: colors.primaryDark,
  },
  unequalInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: spacing.borderRadius.sm,
    paddingHorizontal: moderateScale(8),
    width: moderateScale(94),
    height: moderateScale(38),
  },
  currencyPrefix: {
    ...typography.bodyBold,
    color: colors.textSecondary,
    marginRight: moderateScale(2),
  },
  unequalInput: {
    flex: 1,
    color: colors.text,
    fontSize: moderateScale(14),
    fontWeight: '600',
    textAlign: 'right',
  },
  excludedText: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  saveBtn: {
    marginTop: moderateScale(22),
  },
});

export default AddExpenseScreen;
