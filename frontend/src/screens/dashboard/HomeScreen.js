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
import ExpenseCard from '../../components/expense/ExpenseCard';
import EmptyState from '../../components/common/EmptyState';
import Avatar from '../../components/common/Avatar';
import { useAuth } from '../../hooks/useAuth';
import { useGroups } from '../../hooks/useGroups';
import {
  currentUser as mockUser,
  dummyBalance,
  dummyExpenses,
} from '../../data/dummyData';

const CATEGORY_EMOJI_MAP = {
  trip: '✈️',
  home: '🏠',
  couple: '💕',
  other: '🧾',
};

/**
 * Fintech HomeScreen
 * Displays authenticated user's BalanceCard, quick actions,
 * live groups fetched from GET /api/groups (including newly created groups),
 * and recent expenses feed.
 */
export const HomeScreen = ({ navigation }) => {
  const { user } = useAuth();
  const { groups, loading: groupsLoading, fetchGroups } = useGroups();

  const [activeFilter, setActiveFilter] = useState('ALL'); // 'ALL' | 'LENT' | 'OWE'
  const [refreshing, setRefreshing] = useState(false);
  const [expenses] = useState(dummyExpenses);

  const displayUser = user || mockUser;
  const firstName = (displayUser?.name || 'Friend').split(' ')[0];

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchGroups();
    setRefreshing(false);
  }, [fetchGroups]);

  // Filter expenses dynamically based on selected pill
  const filteredExpenses = expenses.filter((exp) => {
    if (activeFilter === 'LENT') return exp.userImpact?.type === 'lent';
    if (activeFilter === 'OWE') return exp.userImpact?.type === 'owe';
    return true;
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />

      {/* Top Header: Avatar, Greeting, Notification Bell */}
      <View style={styles.topHeader}>
        <View style={styles.userProfileRow}>
          <Avatar
            name={displayUser.name}
            uri={displayUser.avatar}
            size={moderateScale(44)}
          />
          <View style={styles.greetingWrapper}>
            <Text style={styles.greetingSub}>WELCOME BACK</Text>
            <Text style={styles.greetingName}>{firstName} 👋</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.notificationBell}
          activeOpacity={0.7}
          onPress={() => navigation.navigate('Activity')}
        >
          <Text style={styles.bellIcon}>🔔</Text>
          <View style={styles.notificationDot} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing || groupsLoading}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {/* Reusable BalanceCard */}
        <BalanceCard
          netBalance={dummyBalance.netBalance}
          totalOwed={dummyBalance.totalOwed}
          totalOwe={dummyBalance.totalOwe}
          currency={displayUser?.defaultCurrency || dummyBalance.currency}
          onAddExpense={() =>
            navigation.navigate('GroupsTab', {
              screen: 'AddExpense',
              params: { groupId: groups[0]?._id || 'grp_1' },
            })
          }
          onSettleUp={() =>
            navigation.navigate('GroupsTab', {
              screen: 'SettleUp',
              params: { groupId: groups[0]?._id || 'grp_1' },
            })
          }
        />

        {/* Quick Actions Row */}
        <View style={styles.quickActionsContainer}>
          <TouchableOpacity
            style={styles.quickActionBtn}
            activeOpacity={0.75}
            onPress={() =>
              navigation.navigate('GroupsTab', {
                screen: 'AddExpense',
                params: { groupId: groups[0]?._id || 'grp_1' },
              })
            }
          >
            <View style={styles.quickActionCircle}>
              <Text style={styles.quickActionEmoji}>＋</Text>
            </View>
            <Text style={styles.quickActionLabel}>Add Bill</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickActionBtn}
            activeOpacity={0.75}
            onPress={() =>
              navigation.navigate('GroupsTab', { screen: 'CreateGroup' })
            }
          >
            <View style={styles.quickActionCircle}>
              <Text style={styles.quickActionEmoji}>👥</Text>
            </View>
            <Text style={styles.quickActionLabel}>New Group</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickActionBtn}
            activeOpacity={0.75}
            onPress={() =>
              navigation.navigate('GroupsTab', {
                screen: 'SettleUp',
                params: { groupId: groups[0]?._id || 'grp_1' },
              })
            }
          >
            <View style={styles.quickActionCircle}>
              <Text style={styles.quickActionEmoji}>⇄</Text>
            </View>
            <Text style={styles.quickActionLabel}>Settle</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickActionBtn}
            activeOpacity={0.75}
            onPress={() =>
              navigation.navigate('GroupsTab', { screen: 'JoinGroup' })
            }
          >
            <View style={styles.quickActionCircle}>
              <Text style={styles.quickActionEmoji}>🔑</Text>
            </View>
            <Text style={styles.quickActionLabel}>Join Group</Text>
          </TouchableOpacity>
        </View>

        {/* Your Groups Section (Live from Backend via GroupContext) */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Your Groups</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('GroupsTab')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.seeAllText}>See all ({groups.length}) →</Text>
          </TouchableOpacity>
        </View>

        {groups.length === 0 && !groupsLoading ? (
          <View style={styles.emptyGroupsBox}>
            <EmptyState
              icon="👥"
              title="No groups yet"
              description="Create your first group to start splitting bills with friends or roommates."
              actionTitle="+ Create Group"
              onAction={() =>
                navigation.navigate('GroupsTab', { screen: 'CreateGroup' })
              }
            />
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.groupsScrollRow}
          >
            {groups.map((grp) => {
              const groupId = grp._id || grp.id;
              const membersCount =
                grp.membersCount ||
                (Array.isArray(grp.members) ? grp.members.length : 1);
              const emoji =
                grp.emoji ||
                CATEGORY_EMOJI_MAP[(grp.category || '').toLowerCase()] ||
                '👥';

              return (
                <TouchableOpacity
                  key={groupId}
                  activeOpacity={0.8}
                  onPress={() =>
                    navigation.navigate('GroupsTab', {
                      screen: 'GroupDetail',
                      params: { groupId, groupName: grp.name },
                    })
                  }
                  style={styles.groupCardMini}
                >
                  <View style={styles.groupCardHeader}>
                    <View style={styles.groupCardEmojiWrapper}>
                      <Text style={styles.groupCardEmoji}>{emoji}</Text>
                    </View>
                    {grp.joinCode ? (
                      <View style={styles.joinCodeBadge}>
                        <Text style={styles.joinCodeText}>{grp.joinCode}</Text>
                      </View>
                    ) : null}
                  </View>

                  <Text style={styles.groupCardName} numberOfLines={1}>
                    {grp.name}
                  </Text>
                  <Text style={styles.groupCardMeta} numberOfLines={1}>
                    👥 {membersCount} {membersCount === 1 ? 'member' : 'members'} •{' '}
                    {grp.category || 'other'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* Expenses Feed Header & Filter Tabs */}
        <View style={styles.feedHeaderSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Recent Expenses</Text>
            <Text style={styles.feedCounterText}>
              {filteredExpenses.length} records
            </Text>
          </View>

          {/* Interactive Filter Pills */}
          <View style={styles.filterRow}>
            <TouchableOpacity
              style={[
                styles.filterPill,
                activeFilter === 'ALL' && styles.filterPillActive,
              ]}
              onPress={() => setActiveFilter('ALL')}
            >
              <Text
                style={[
                  styles.filterPillText,
                  activeFilter === 'ALL' && styles.filterPillTextActive,
                ]}
              >
                All Bills
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterPill,
                activeFilter === 'LENT' && styles.filterPillActive,
              ]}
              onPress={() => setActiveFilter('LENT')}
            >
              <Text
                style={[
                  styles.filterPillText,
                  activeFilter === 'LENT' && styles.filterPillTextActive,
                ]}
              >
                You Lent (Green)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterPill,
                activeFilter === 'OWE' && styles.filterPillActive,
              ]}
              onPress={() => setActiveFilter('OWE')}
            >
              <Text
                style={[
                  styles.filterPillText,
                  activeFilter === 'OWE' && styles.filterPillTextActive,
                ]}
              >
                You Owe (Red)
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Dynamic Expenses Feed */}
        <View style={styles.expensesFeed}>
          {filteredExpenses.length === 0 ? (
            <EmptyState
              icon="🎉"
              title="No bills under this filter"
              description="You have no pending splits in this category. You're completely up to date!"
              actionTitle="View All Expenses"
              onAction={() => setActiveFilter('ALL')}
            />
          ) : (
            filteredExpenses.map((expense) => (
              <ExpenseCard
                key={expense.id}
                expense={expense}
                onPress={() =>
                  navigation.navigate('GroupsTab', {
                    screen: 'ExpenseDetail',
                    params: { expenseId: expense.id },
                  })
                }
              />
            ))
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
  },
  greetingWrapper: {
    marginLeft: moderateScale(10),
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
    position: 'relative',
  },
  bellIcon: {
    fontSize: moderateScale(18),
  },
  notificationDot: {
    position: 'absolute',
    top: moderateScale(8),
    right: moderateScale(8),
    width: moderateScale(8),
    height: moderateScale(8),
    borderRadius: moderateScale(4),
    backgroundColor: colors.danger,
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  scrollContent: {
    paddingBottom: moderateScale(40),
  },
  quickActionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: moderateScale(16),
    marginTop: moderateScale(6),
    marginBottom: moderateScale(14),
  },
  quickActionBtn: {
    alignItems: 'center',
  },
  quickActionCircle: {
    width: moderateScale(52),
    height: moderateScale(52),
    borderRadius: spacing.borderRadius.lg,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  quickActionEmoji: {
    fontSize: moderateScale(22),
    color: colors.primary,
  },
  quickActionLabel: {
    ...typography.caption,
    color: colors.text,
    fontWeight: '600',
    marginTop: moderateScale(6),
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: moderateScale(16),
    marginBottom: moderateScale(8),
    marginTop: moderateScale(6),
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
  emptyGroupsBox: {
    paddingHorizontal: moderateScale(16),
  },
  groupsScrollRow: {
    paddingHorizontal: moderateScale(16),
    paddingBottom: moderateScale(12),
    gap: moderateScale(12),
  },
  groupCardMini: {
    width: moderateScale(170),
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.lg,
    padding: moderateScale(14),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  groupCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: moderateScale(10),
  },
  groupCardEmojiWrapper: {
    width: moderateScale(36),
    height: moderateScale(36),
    borderRadius: spacing.borderRadius.sm,
    backgroundColor: colors.secondarySubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupCardEmoji: {
    fontSize: moderateScale(18),
  },
  joinCodeBadge: {
    backgroundColor: colors.secondaryGhost,
    borderRadius: spacing.borderRadius.xs,
    paddingHorizontal: moderateScale(6),
    paddingVertical: moderateScale(2),
    borderWidth: 1,
    borderColor: colors.borderPurple,
  },
  joinCodeText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
    fontSize: moderateScale(10),
  },
  groupCardName: {
    ...typography.h4,
    color: colors.text,
    fontSize: moderateScale(14),
    marginBottom: moderateScale(2),
  },
  groupCardMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: moderateScale(11),
    textTransform: 'capitalize',
  },
  feedHeaderSection: {
    marginTop: moderateScale(10),
  },
  feedCounterText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: moderateScale(16),
    marginVertical: moderateScale(8),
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
  expensesFeed: {
    paddingHorizontal: moderateScale(16),
  },
});

export default HomeScreen;
