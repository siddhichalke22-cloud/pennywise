import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
} from 'react-native';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';
import BalanceCard from '../../components/group/BalanceCard';
import GroupCard from '../../components/group/GroupCard';
import ExpenseCard from '../../components/expense/ExpenseCard';
import CustomButton from '../../components/common/CustomButton';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import EmptyState from '../../components/common/EmptyState';
import Avatar from '../../components/common/Avatar';
import OfflineNotice from '../../components/common/OfflineNotice';
import offlineStorage from '../../services/storage/offlineStorage';
import { useAuth } from '../../hooks/useAuth';
import { useNetwork } from '../../hooks/useNetwork';
import { userApi } from '../../services/api/userApi';
import { notificationApi } from '../../services/api/notificationApi';
import { registerForPushNotificationsAsync } from '../../services/notifications/pushNotificationService';
import { formatCurrency } from '../../utils/currencyFormatter';
import { formatDate } from '../../utils/dateFormatter';

/**
 * Pennywise Home Dashboard
 * Connected exclusively to real backend APIs (GET /api/users/dashboard).
 * Displays:
 * 1. Welcome message with the user's name
 * 2. Total amount others owe the user & total amount the user owes
 * 3. Create Group & Join Group action buttons
 * 4. All groups
 * 5. Recent expenses (with Lent/Owe filters)
 * 6. Recent settlements
 */
export const HomeScreen = ({ navigation }) => {
  const { user } = useAuth();
  const { isOffline, requireOnline } = useNetwork();
  const currentUserId = (user?.id || user?._id || '').toString();

  const [dashboard, setDashboard] = useState(null);
  const [activeFilter, setActiveFilter] = useState('ALL'); // 'ALL' | 'LENT' | 'OWE'
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [lastSynchronized, setLastSynchronized] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchDashboard = useCallback(async () => {
    try {
      setError(null);
      const [dashRes, notifRes] = await Promise.allSettled([
        userApi.getDashboard(),
        notificationApi.getNotifications(),
      ]);

      if (dashRes.status === 'fulfilled' && dashRes.value?.data) {
        setDashboard(dashRes.value.data);
        setLastSynchronized(new Date().toISOString());
        offlineStorage.saveDashboard(dashRes.value.data);
      } else {
        // Fallback to cached dashboard
        const cached = await offlineStorage.getDashboard();
        if (cached?.data) {
          setDashboard(cached.data);
          setLastSynchronized(cached.lastSynchronized);
        } else {
          setError(dashRes.reason?.message || 'Unable to load dashboard data.');
        }
      }

      if (notifRes.status === 'fulfilled' && notifRes.value?.data) {
        setUnreadNotifications(notifRes.value.data.unreadCount || 0);
      }
    } catch (err) {
      console.log('[HomeScreen] Error fetching dashboard, loading cache:', err.message);
      const cached = await offlineStorage.getDashboard();
      if (cached?.data) {
        setDashboard(cached.data);
        setLastSynchronized(cached.lastSynchronized);
      } else {
        setError(err.message || 'Unable to load dashboard data.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Attempt Expo Push Notification setup on physical device
    registerForPushNotificationsAsync().catch(() => {});
  }, []);

  useEffect(() => {
    fetchDashboard();
    const unsubscribe = navigation.addListener('focus', () => {
      fetchDashboard();
    });
    return unsubscribe;
  }, [fetchDashboard, navigation]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchDashboard();
    setRefreshing(false);
  }, [fetchDashboard]);

  if (loading && !dashboard) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
        <LoadingIndicator fullScreen text="Loading your dashboard..." />
      </View>
    );
  }

  if (error && !dashboard) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
        <View style={styles.errorCenter}>
          <EmptyState
            icon="⚠️"
            title="Could Not Load Dashboard"
            description={error}
            actionTitle="Retry"
            onAction={() => {
              setLoading(true);
              fetchDashboard();
            }}
          />
        </View>
      </View>
    );
  }

  const summary = dashboard?.summary || {
    totalOwed: 0,
    totalOwe: 0,
    netBalance: 0,
    currency: user?.defaultCurrency || 'USD',
  };
  const groups = dashboard?.groups || [];
  const recentExpenses = dashboard?.recentExpenses || [];
  const recentSettlements = dashboard?.recentSettlements || [];
  const currency = summary.currency || 'USD';

  // Filter recent expenses by user's role (lent vs owe)
  const filteredExpenses = recentExpenses.filter((exp) => {
    if (activeFilter === 'ALL') return true;
    const paidById = (exp.paidBy?._id || exp.paidBy?.id || exp.paidBy || '').toString();
    const isPaidByMe = paidById === currentUserId;
    const mySplit = (exp.splits || []).find(
      (s) => (s.user?._id || s.user?.id || s.user || '').toString() === currentUserId
    );
    if (activeFilter === 'LENT') {
      return isPaidByMe && (exp.amount || 0) - (mySplit?.amount || 0) > 0;
    }
    if (activeFilter === 'OWE') {
      return !isPaidByMe && (mySplit?.amount || 0) > 0;
    }
    return true;
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />

      {/* 1. Welcome Header with User's Name */}
      <View style={styles.topHeader}>
        <TouchableOpacity
          style={styles.userProfileRow}
          activeOpacity={0.8}
          onPress={() => navigation.navigate('Profile')}
        >
          <Avatar
            name={user?.name || 'User'}
            uri={user?.avatar}
            size={moderateScale(44)}
          />
          <View style={styles.greetingWrapper}>
            <Text style={styles.greetingSub}>WELCOME BACK</Text>
            <Text style={styles.greetingName} numberOfLines={1}>
              {user?.name || 'Pennywise Member'} 👋
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.notificationBell}
          activeOpacity={0.7}
          onPress={() => navigation.navigate('Notifications')}
        >
          <Text style={styles.bellIcon}>🔔</Text>
          {unreadNotifications > 0 && (
            <View style={styles.notificationBadge}>
              <Text style={styles.badgeText}>
                {unreadNotifications > 99 ? '99+' : unreadNotifications}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Offline Mode Indicator & Stale Balance Warning */}
      <OfflineNotice
        lastSynchronized={lastSynchronized}
        isStaleBalanceWarning={true}
        showBanner={isOffline}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {/* 2. BalanceCard: Total Owed vs Total Owe */}
        <BalanceCard
          netBalance={summary.netBalance}
          totalOwed={summary.totalOwed}
          totalOwe={summary.totalOwe}
          currency={currency}
          onAddExpense={() => {
            if (!requireOnline('add an expense')) return;
            if (groups.length > 0) {
              navigation.navigate('GroupsTab', {
                screen: 'AddExpense',
                params: { groupId: groups[0]._id },
              });
            } else {
              navigation.navigate('GroupsTab', { screen: 'CreateGroup' });
            }
          }}
          onSettleUp={() => {
            if (groups.length > 0) {
              navigation.navigate('GroupsTab', {
                screen: 'SettleUp',
                params: { groupId: groups[0]._id },
              });
            } else {
              navigation.navigate('GroupsTab', { screen: 'CreateGroup' });
            }
          }}
        />

        {/* 3. Create Group & Join Group Action Buttons */}
        <View style={styles.groupActionsRow}>
          <CustomButton
            title="+ Create Group"
            variant="primary"
            size="md"
            onPress={() => {
              if (!requireOnline('create a group')) return;
              navigation.navigate('GroupsTab', { screen: 'CreateGroup' });
            }}
            style={styles.groupActionBtn}
          />
          <CustomButton
            title="🔑 Join Group"
            variant="secondary"
            size="md"
            onPress={() => {
              if (!requireOnline('join a group')) return;
              navigation.navigate('GroupsTab', { screen: 'JoinGroup' });
            }}
            style={styles.groupActionBtn}
          />
        </View>

        {/* 4. All Groups Section */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>All Groups ({groups.length})</Text>
          <TouchableOpacity onPress={() => navigation.navigate('GroupsTab')}>
            <Text style={styles.seeAllText}>Manage →</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionPadding}>
          {groups.length === 0 ? (
            <EmptyState
              icon="👥"
              title="No groups yet"
              description="Create a new expense group or join an existing one with a code."
              actionTitle="+ Create Group"
              onAction={() =>
                navigation.navigate('GroupsTab', { screen: 'CreateGroup' })
              }
            />
          ) : (
            groups.map((grp) => (
              <GroupCard
                key={grp._id}
                group={grp}
                onPress={() =>
                  navigation.navigate('GroupsTab', {
                    screen: 'GroupDetail',
                    params: { groupId: grp._id, groupName: grp.name },
                  })
                }
              />
            ))
          )}
        </View>

        {/* 5. Recent Expenses Section */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>
            Recent Expenses ({filteredExpenses.length})
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Activity')}>
            <Text style={styles.seeAllText}>All Activity →</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.filterRow}>
          {[
            { id: 'ALL', label: 'All Bills' },
            { id: 'LENT', label: 'You Lent' },
            { id: 'OWE', label: 'You Owe' },
          ].map((pill) => (
            <TouchableOpacity
              key={pill.id}
              style={[
                styles.filterPill,
                activeFilter === pill.id && styles.filterPillActive,
              ]}
              onPress={() => setActiveFilter(pill.id)}
            >
              <Text
                style={[
                  styles.filterPillText,
                  activeFilter === pill.id && styles.filterPillTextActive,
                ]}
              >
                {pill.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.sectionPadding}>
          {filteredExpenses.length === 0 ? (
            <EmptyState
              icon="🧾"
              title="No recent expenses"
              description={
                activeFilter === 'ALL'
                  ? 'Expenses added inside your groups will appear here.'
                  : 'No expenses match this balance filter.'
              }
              actionTitle={activeFilter !== 'ALL' ? 'Show All Bills' : undefined}
              onAction={
                activeFilter !== 'ALL' ? () => setActiveFilter('ALL') : undefined
              }
            />
          ) : (
            filteredExpenses.map((expense) => (
              <ExpenseCard
                key={expense._id}
                expense={expense}
                currentUserId={currentUserId}
                onPress={() =>
                  navigation.navigate('GroupsTab', {
                    screen: 'ExpenseDetail',
                    params: { expenseId: expense._id },
                  })
                }
              />
            ))
          )}
        </View>

        {/* 6. Recent Settlements Section */}
        <View style={[styles.sectionHeaderRow, { marginTop: moderateScale(14) }]}>
          <Text style={styles.sectionTitle}>
            Recent Settlements ({recentSettlements.length})
          </Text>
        </View>

        <View style={styles.sectionPadding}>
          {recentSettlements.length === 0 ? (
            <EmptyState
              icon="🤝"
              title="No settlements recorded yet"
              description="When members settle debts inside any group, payments will show up here."
            />
          ) : (
            recentSettlements.map((item) => {
              const payer = item.payer || {};
              const payee = item.payee || {};
              const payerId = (payer._id || payer.id || '').toString();
              const payeeId = (payee._id || payee.id || '').toString();

              return (
                <TouchableOpacity
                  key={item._id}
                  activeOpacity={0.8}
                  onPress={() =>
                    navigation.navigate('GroupsTab', {
                      screen: 'SettleUp',
                      params: { groupId: item.group?._id || item.group },
                    })
                  }
                  style={styles.settlementCard}
                >
                  <View style={styles.settlementLeft}>
                    <View style={styles.settlementIconBox}>
                      <Text style={styles.settlementIcon}>✅</Text>
                    </View>
                    <View style={styles.settlementInfo}>
                      <Text style={styles.settlementTitle} numberOfLines={1}>
                        {payerId === currentUserId ? 'You' : payer.name || 'Member'}{' '}
                        paid{' '}
                        {payeeId === currentUserId ? 'You' : payee.name || 'Member'}
                      </Text>
                      <Text style={styles.settlementMeta} numberOfLines={1}>
                        {item.group?.name ? `${item.group.name} • ` : ''}
                        {formatDate(item.date || item.settledAt)}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.settlementAmount}>
                    {formatCurrency(
                      item.amount,
                      item.currency || item.group?.currency || currency
                    )}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  errorCenter: {
    flex: 1,
    padding: moderateScale(16),
    justifyContent: 'center',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: moderateScale(16),
    paddingTop: moderateScale(14),
    paddingBottom: moderateScale(10),
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  userProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  greetingWrapper: {
    marginLeft: moderateScale(10),
    flex: 1,
  },
  greetingSub: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  greetingName: {
    ...typography.h4,
    color: colors.text,
    fontSize: moderateScale(16),
  },
  notificationBell: {
    width: moderateScale(40),
    height: moderateScale(40),
    borderRadius: spacing.borderRadius.sm,
    backgroundColor: colors.secondarySubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellIcon: {
    fontSize: moderateScale(18),
  },
  notificationBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: colors.danger || '#EF4444',
    minWidth: moderateScale(18),
    height: moderateScale(18),
    borderRadius: moderateScale(9),
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: moderateScale(4),
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  badgeText: {
    color: colors.white,
    fontSize: moderateScale(9),
    fontWeight: '800',
    textAlign: 'center',
  },
  scrollContent: {
    paddingBottom: moderateScale(40),
  },
  groupActionsRow: {
    flexDirection: 'row',
    paddingHorizontal: moderateScale(16),
    marginTop: moderateScale(4),
    marginBottom: moderateScale(16),
    gap: moderateScale(10),
  },
  groupActionBtn: {
    flex: 1,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: moderateScale(16),
    marginTop: moderateScale(6),
    marginBottom: moderateScale(8),
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.text,
    fontSize: moderateScale(18),
  },
  seeAllText: {
    ...typography.bodySmallBold,
    color: colors.primary,
  },
  sectionPadding: {
    paddingHorizontal: moderateScale(16),
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: moderateScale(16),
    marginBottom: moderateScale(8),
    gap: moderateScale(8),
  },
  filterPill: {
    paddingVertical: moderateScale(6),
    paddingHorizontal: moderateScale(12),
    borderRadius: spacing.borderRadius.full,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterPillActive: {
    backgroundColor: colors.secondarySubtle,
    borderColor: colors.primary,
  },
  filterPillText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  filterPillTextActive: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  settlementCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.lg,
    padding: moderateScale(14),
    marginVertical: moderateScale(5),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  settlementLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: moderateScale(10),
  },
  settlementIconBox: {
    width: moderateScale(40),
    height: moderateScale(40),
    borderRadius: spacing.borderRadius.md,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: moderateScale(12),
  },
  settlementIcon: {
    fontSize: moderateScale(18),
  },
  settlementInfo: {
    flex: 1,
  },
  settlementTitle: {
    ...typography.bodyBold,
    color: colors.text,
    fontSize: moderateScale(14),
  },
  settlementMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: moderateScale(2),
  },
  settlementAmount: {
    ...typography.bodyBold,
    color: colors.successDark,
    fontSize: moderateScale(15),
  },
});

export default HomeScreen;
