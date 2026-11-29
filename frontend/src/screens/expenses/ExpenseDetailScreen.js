import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  ScrollView,
  StatusBar,
} from 'react-native';
import Header from '../../components/common/Header';
import CustomButton from '../../components/common/CustomButton';
import Avatar from '../../components/common/Avatar';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import EmptyState from '../../components/common/EmptyState';
import OfflineNotice from '../../components/common/OfflineNotice';
import { expenseApi } from '../../services/api/expenseApi';
import offlineStorage from '../../services/storage/offlineStorage';
import { useAuth } from '../../hooks/useAuth';
import { useNetwork } from '../../hooks/useNetwork';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';
import { formatCurrency } from '../../utils/currencyFormatter';
import { formatDate } from '../../utils/dateFormatter';

const CATEGORY_ICONS = {
  food: '🍔',
  transport: '🚗',
  entertainment: '🎬',
  utilities: '⚡',
  groceries: '🛒',
  rent: '🏠',
  travel: '✈️',
  other: '🧾',
};

export const ExpenseDetailScreen = ({ route, navigation }) => {
  const { expenseId } = route.params;
  const { user } = useAuth();
  const { isOffline, requireOnline } = useNetwork();
  const currentUserId = (user?.id || user?._id || '').toString();

  const [expense, setExpense] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [isFromCache, setIsFromCache] = useState(false);
  const [lastSynchronized, setLastSynchronized] = useState(null);
  const [error, setError] = useState(null);

  const fetchExpenseDetails = useCallback(async () => {
    try {
      setError(null);
      const res = await expenseApi.getExpenseById(expenseId);
      setExpense(res.data);
      setIsFromCache(false);
      setLastSynchronized(new Date().toISOString());
    } catch (err) {
      console.log('[ExpenseDetail] Network fetch failed, trying offline cache:', err.message);
      // Attempt to find expense in route params or group cache
      if (route.params?.expense) {
        setExpense(route.params.expense);
        setIsFromCache(true);
      } else {
        setError(err.message || 'Unable to load expense details.');
      }
    } finally {
      setLoading(false);
    }
  }, [expenseId, route.params]);

  useEffect(() => {
    fetchExpenseDetails();
    const unsubscribe = navigation.addListener('focus', () => {
      fetchExpenseDetails();
    });
    return unsubscribe;
  }, [fetchExpenseDetails, navigation]);

  const handleDelete = () => {
    if (!requireOnline('delete an expense')) return;

    Alert.alert(
      'Delete Expense',
      'Are you sure you want to delete this expense? Group balances will be recalculated.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setDeleting(true);
              await expenseApi.deleteExpense(expenseId);
              Alert.alert('Deleted', 'Expense removed successfully.');
              navigation.goBack();
            } catch (err) {
              Alert.alert('Delete Failed', err.message || 'Could not delete expense.');
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <Header title="Expense Details" showBack onBack={() => navigation.goBack()} />
        <LoadingIndicator fullScreen text="Loading expense details..." />
      </View>
    );
  }

  if (error || !expense) {
    return (
      <View style={styles.container}>
        <Header title="Expense Details" showBack onBack={() => navigation.goBack()} />
        <View style={styles.centerBox}>
          <EmptyState
            icon="🔒"
            title="Unable to Load Expense"
            description={error || 'Expense could not be found.'}
            actionTitle="Retry"
            onAction={() => {
              setLoading(true);
              fetchExpenseDetails();
            }}
          />
        </View>
      </View>
    );
  }

  const paidById = (expense.paidBy?._id || expense.paidBy?.id || '').toString();
  const createdById = (expense.createdBy?._id || expense.createdBy?.id || expense.createdBy || '').toString();
  const groupId = (expense.group?._id || expense.group?.id || expense.group || '').toString();
  const currentMemberRecord = (expense.group?.members || []).find(
    (m) => (m.user?._id || m.user)?.toString() === currentUserId
  );
  const canModify =
    currentUserId === createdById ||
    currentUserId === paidById ||
    currentMemberRecord?.role === 'admin';
  const isPaidByMe = paidById === currentUserId;
  const currency = expense.currency || expense.group?.currency || 'USD';
  const categoryIcon =
    CATEGORY_ICONS[(expense.category || 'other').toLowerCase()] || '🧾';

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <Header
        title="Expense Details"
        subtitle={
          isOffline || isFromCache
            ? 'Offline Mode (Read-Only)'
            : expense.group?.name || 'Shared Bill'
        }
        showBack
        onBack={() => navigation.goBack()}
      />

      <OfflineNotice
        lastSynchronized={lastSynchronized}
        showBanner={isOffline || isFromCache}
      />

      <ScrollView contentContainerStyle={styles.content}>
        {/* Hero Summary Card */}
        <View style={styles.heroCard}>
          <View style={styles.badgeRow}>
            <View style={styles.categoryBadge}>
              <Text style={styles.categoryIcon}>{categoryIcon}</Text>
            </View>
            {expense.group?.name ? (
              <View style={styles.groupPill}>
                <Text style={styles.groupText}>{expense.group.name}</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.title}>{expense.title || expense.description}</Text>
          {expense.description && expense.title ? (
            <Text style={styles.descriptionText}>{expense.description}</Text>
          ) : null}

          <Text style={styles.amount}>
            {formatCurrency(expense.amount, currency)}
          </Text>

          <Text style={styles.meta}>
            Date: <Text style={styles.bold}>{formatDate(expense.date)}</Text>
            {expense.createdBy?.name ? ` • Added by ${expense.createdBy.name}` : ''}
          </Text>
        </View>

        {/* Payer Highlight Card */}
        <View style={styles.payerCard}>
          <Text style={styles.sectionHeader}>PAID BY</Text>
          <View style={styles.payerRow}>
            <View style={styles.memberLeft}>
              <Avatar
                name={expense.paidBy?.name || 'Payer'}
                uri={expense.paidBy?.avatar}
                size={moderateScale(40)}
              />
              <View style={styles.memberInfo}>
                <Text style={styles.memberName}>
                  {expense.paidBy?.name || 'Member'}{' '}
                  {isPaidByMe ? '(You)' : ''}
                </Text>
                <Text style={styles.memberEmail}>{expense.paidBy?.email}</Text>
              </View>
            </View>
            <Text style={styles.paidTotalText}>
              {formatCurrency(expense.amount, currency)}
            </Text>
          </View>
        </View>

        {/* Participants & Individual Shares Card */}
        <View style={styles.splitsCard}>
          <Text style={styles.sectionHeader}>
            PARTICIPANTS & SHARES ({expense.splits?.length || 0} •{' '}
            {expense.splitType || 'EQUAL'})
          </Text>

          {(expense.splits || []).map((split, idx) => {
            const splitUser = split.user || {};
            const uid = (splitUser._id || splitUser.id || '').toString();
            const isMe = uid === currentUserId;
            const isPayer = uid === paidById;

            return (
              <View key={uid || idx}>
                {idx > 0 ? <View style={styles.divider} /> : null}
                <View style={styles.splitRow}>
                  <View style={styles.memberLeft}>
                    <Avatar
                      name={splitUser.name || 'Member'}
                      uri={splitUser.avatar}
                      size={moderateScale(36)}
                    />
                    <View style={styles.memberInfo}>
                      <Text style={styles.memberName}>
                        {splitUser.name || 'Member'} {isMe ? '(You)' : ''}
                      </Text>
                      <Text style={styles.memberEmail}>
                        {isPayer ? 'Paid the bill' : splitUser.email}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.splitAmount}>
                    {formatCurrency(split.amount, currency)}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Edit & Delete Actions (Authorized Users Only) */}
        {canModify ? (
          <View style={styles.actionsWrapper}>
            <CustomButton
              title="✏️ Edit Expense"
              variant="secondary"
              size="lg"
              fullWidth
              disabled={deleting}
              onPress={() => {
                if (!requireOnline('edit an expense')) return;
                navigation.navigate('AddExpense', {
                  groupId,
                  expenseId: expense._id || expense.id,
                  expense,
                });
              }}
              style={styles.editBtn}
            />

            <CustomButton
              title="Delete Expense"
              variant="outline"
              size="lg"
              fullWidth
              loading={deleting}
              disabled={deleting}
              onPress={handleDelete}
              textStyle={{ color: colors.dangerDark }}
              style={styles.deleteBtn}
            />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centerBox: {
    flex: 1,
    padding: moderateScale(16),
    justifyContent: 'center',
  },
  content: {
    padding: moderateScale(16),
    paddingBottom: moderateScale(40),
  },
  heroCard: {
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.xl,
    padding: moderateScale(22),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: moderateScale(12),
  },
  categoryBadge: {
    width: moderateScale(48),
    height: moderateScale(48),
    borderRadius: spacing.borderRadius.md,
    backgroundColor: colors.secondarySubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: moderateScale(10),
  },
  categoryIcon: {
    fontSize: moderateScale(24),
  },
  groupPill: {
    backgroundColor: colors.secondaryGhost,
    borderRadius: spacing.borderRadius.xs,
    paddingHorizontal: moderateScale(10),
    paddingVertical: moderateScale(4),
  },
  groupText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
  },
  title: {
    ...typography.h2,
    color: colors.text,
    fontSize: moderateScale(22),
  },
  descriptionText: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: moderateScale(4),
  },
  amount: {
    ...typography.displayBalance,
    color: colors.primaryDark,
    marginVertical: moderateScale(6),
  },
  meta: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  bold: {
    fontWeight: '700',
    color: colors.text,
  },
  payerCard: {
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.lg,
    padding: moderateScale(18),
    marginTop: moderateScale(14),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  sectionHeader: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: moderateScale(12),
  },
  payerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paidTotalText: {
    ...typography.h4,
    color: colors.successDark,
    fontWeight: '700',
  },
  splitsCard: {
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.lg,
    padding: moderateScale(18),
    marginTop: moderateScale(14),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  splitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: moderateScale(10),
  },
  memberLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: moderateScale(10),
  },
  memberInfo: {
    marginLeft: moderateScale(10),
    flex: 1,
  },
  memberName: {
    ...typography.bodyBold,
    color: colors.text,
  },
  memberEmail: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  splitAmount: {
    ...typography.bodyBold,
    color: colors.primaryDark,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight,
  },
  actionsWrapper: {
    marginTop: moderateScale(20),
    gap: moderateScale(10),
  },
  editBtn: {
    marginBottom: 0,
  },
  deleteBtn: {
    borderColor: colors.dangerLight,
  },
});

export default ExpenseDetailScreen;
