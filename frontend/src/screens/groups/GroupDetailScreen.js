import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  StatusBar,
  TouchableOpacity,
} from 'react-native';
import Header from '../../components/common/Header';
import CustomButton from '../../components/common/CustomButton';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import EmptyState from '../../components/common/EmptyState';
import GroupInfoCard from '../../components/group/GroupInfoCard';
import MemberBalanceItem from '../../components/group/MemberBalanceItem';
import ExpenseCard from '../../components/expense/ExpenseCard';
import { groupApi } from '../../services/api/groupApi';
import { useAuth } from '../../hooks/useAuth';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';

export const GroupDetailScreen = ({ route, navigation }) => {
  const { groupId, groupName } = route.params;
  const { user } = useAuth();
  const currentUserId = user?.id || user?._id;

  const [group, setGroup] = useState(null);
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [memberBalances, setMemberBalances] = useState([]);
  const [recentExpenses, setRecentExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchGroupDetails = useCallback(async () => {
    try {
      setError(null);
      const res = await groupApi.getGroupById(groupId);
      const data = res.data;

      if (data?.group) {
        setGroup(data.group);
        setTotalExpenses(data.totalExpenses || 0);
        setMemberBalances(data.memberBalances || []);
        setRecentExpenses(data.recentExpenses || []);
      } else {
        setGroup(data);
      }
    } catch (err) {
      setError(err.message || 'Unable to load group details.');
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    fetchGroupDetails();
    const unsubscribe = navigation.addListener('focus', () => {
      fetchGroupDetails();
    });
    return unsubscribe;
  }, [fetchGroupDetails, navigation]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchGroupDetails();
    setRefreshing(false);
  }, [fetchGroupDetails]);

  if (loading) {
    return (
      <View style={styles.container}>
        <Header
          title={groupName || 'Group Details'}
          showBack
          onBack={() => navigation.goBack()}
        />
        <LoadingIndicator fullScreen text="Loading group details..." />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <Header
          title={groupName || 'Group Details'}
          showBack
          onBack={() => navigation.goBack()}
        />
        <View style={styles.errorContainer}>
          <EmptyState
            icon="🔒"
            title="Unable to Open Group"
            description={error}
            actionTitle="Retry"
            onAction={() => {
              setLoading(true);
              fetchGroupDetails();
            }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <Header
        title={group?.name || groupName || 'Group'}
        subtitle={`${memberBalances.length} ${
          memberBalances.length === 1 ? 'member' : 'members'
        }`}
        showBack
        onBack={() => navigation.goBack()}
        rightAction={
          <CustomButton
            title="+ Add Bill"
            size="sm"
            variant="primary"
            onPress={() => navigation.navigate('AddExpense', { groupId })}
          />
        }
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
        {/* 1. Group Info, Description, Total Expenses & Copyable Join Code */}
        <GroupInfoCard group={group} totalExpenses={totalExpenses} />

        {/* Quick Settle Up Action */}
        <CustomButton
          title="⇄ Settle Up Group Balances"
          variant="secondary"
          size="md"
          fullWidth
          onPress={() => navigation.navigate('SettleUp', { groupId })}
          style={styles.settleBtn}
        />

        {/* 2. Group Members & Individual Balances */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Members & Balances ({memberBalances.length})
          </Text>
        </View>

        {memberBalances.length === 0 ? (
          <EmptyState
            icon="👥"
            title="No members found"
            description="Invite friends using the group join code above."
          />
        ) : (
          memberBalances.map((item) => {
            const memberUser = item.user || {};
            const uid = memberUser._id || memberUser.id;
            return (
              <MemberBalanceItem
                key={uid}
                member={memberUser}
                role={item.role}
                netBalance={item.netBalance}
                totalPaid={item.totalPaid}
                totalOwed={item.totalOwed}
                currency={group?.currency || 'USD'}
                isCurrentUser={
                  currentUserId && uid?.toString() === currentUserId.toString()
                }
              />
            );
          })
        )}

        {/* 3. Recent Expense Activity */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>
            Recent Expense Activity ({recentExpenses.length})
          </Text>
          <TouchableOpacity
            onPress={() =>
              navigation.navigate('ExpenseHistory', {
                groupId,
                groupName: group?.name || groupName,
                members: memberBalances.map((m) => m.user).filter(Boolean),
              })
            }
          >
            <Text style={styles.seeAllText}>History & Filters →</Text>
          </TouchableOpacity>
        </View>

        {recentExpenses.length === 0 ? (
          <EmptyState
            icon="🧾"
            title="No expenses yet"
            description="Start splitting expenses in this group by tapping Add Bill."
            actionTitle="+ Add First Expense"
            onAction={() => navigation.navigate('AddExpense', { groupId })}
          />
        ) : (
          recentExpenses.map((expense) => (
            <ExpenseCard
              key={expense._id || expense.id}
              expense={expense}
              currentUserId={currentUserId}
              onPress={() =>
                navigation.navigate('ExpenseDetail', {
                  expenseId: expense._id || expense.id,
                })
              }
            />
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  errorContainer: {
    flex: 1,
    padding: moderateScale(16),
    justifyContent: 'center',
  },
  scrollContent: {
    padding: moderateScale(16),
    paddingBottom: moderateScale(40),
  },
  settleBtn: {
    marginBottom: moderateScale(18),
  },
  sectionHeader: {
    marginTop: moderateScale(8),
    marginBottom: moderateScale(10),
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: moderateScale(14),
    marginBottom: moderateScale(10),
  },
  seeAllText: {
    ...typography.bodySmallBold,
    color: colors.primary,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.text,
    fontSize: moderateScale(17),
  },
});

export default GroupDetailScreen;
