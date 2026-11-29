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
import OfflineNotice from '../../components/common/OfflineNotice';
import { groupApi } from '../../services/api/groupApi';
import offlineStorage from '../../services/storage/offlineStorage';
import { useAuth } from '../../hooks/useAuth';
import { useNetwork } from '../../hooks/useNetwork';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';

export const GroupDetailScreen = ({ route, navigation }) => {
  const { groupId, groupName } = route.params;
  const { user } = useAuth();
  const { isOffline, requireOnline } = useNetwork();
  const currentUserId = user?.id || user?._id;

  const [group, setGroup] = useState(null);
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [memberBalances, setMemberBalances] = useState([]);
  const [recentExpenses, setRecentExpenses] = useState([]);
  const [lastSynchronized, setLastSynchronized] = useState(null);
  const [isFromCache, setIsFromCache] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchGroupDetails = useCallback(async () => {
    try {
      setError(null);
      const res = await groupApi.getGroupById(groupId);
      const data = res.data;

      const groupObj = data?.group || data;
      const totalExp = data?.totalExpenses || 0;
      const balances = data?.memberBalances || [];
      const expenses = data?.recentExpenses || [];

      setGroup(groupObj);
      setTotalExpenses(totalExp);
      setMemberBalances(balances);
      setRecentExpenses(expenses);
      setIsFromCache(false);
      setLastSynchronized(new Date().toISOString());

      // 10. Refresh cached data after successful API requests
      await Promise.all([
        offlineStorage.saveGroupDetail(groupId, groupObj),
        offlineStorage.saveBalances(groupId, balances),
        offlineStorage.saveExpenses(groupId, expenses),
      ]);
    } catch (err) {
      console.log('[GroupDetail] Network error, reading from offline cache:', err.message);

      // 5. Display cached information when there is no internet connection
      const [cachedGroup, cachedBalances, cachedExpenses] = await Promise.all([
        offlineStorage.getGroupDetail(groupId),
        offlineStorage.getBalances(groupId),
        offlineStorage.getExpenses(groupId),
      ]);

      if (cachedGroup?.data) {
        setGroup(cachedGroup.data);
        setMemberBalances(cachedBalances?.data || []);
        setRecentExpenses(cachedExpenses?.data || []);
        setLastSynchronized(cachedGroup.lastSynchronized || cachedBalances?.lastSynchronized);
        setIsFromCache(true);
      } else {
        setError(err.message || 'Unable to load group details.');
      }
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

  const handleAddBill = () => {
    if (!requireOnline('add an expense')) return;
    navigation.navigate('AddExpense', { groupId });
  };

  const handleSettleUp = () => {
    navigation.navigate('SettleUp', { groupId });
  };

  if (loading && !group) {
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

  if (error && !group) {
    return (
      <View style={styles.container}>
        <Header
          title={groupName || 'Group Details'}
          showBack
          onBack={() => navigation.goBack()}
        />
        <View style={styles.errorContainer}>
          <EmptyState
            icon={isOffline ? '⚡' : '🔒'}
            title={isOffline ? 'No Offline Data' : 'Unable to Open Group'}
            description={
              isOffline
                ? 'This group has not been cached on this device yet. Connect to the internet to sync.'
                : error
            }
            actionTitle={isOffline ? undefined : 'Retry'}
            onAction={
              isOffline
                ? undefined
                : () => {
                    setLoading(true);
                    fetchGroupDetails();
                  }
            }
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
        subtitle={
          isOffline || isFromCache
            ? 'Offline Mode (Read-Only)'
            : `${memberBalances.length} ${
                memberBalances.length === 1 ? 'member' : 'members'
              }`
        }
        showBack
        onBack={() => navigation.goBack()}
        rightAction={
          <CustomButton
            title="+ Add Bill"
            size="sm"
            variant="primary"
            onPress={handleAddBill}
          />
        }
      />

      {/* Offline Mode Indicator with Stale Balance Warning */}
      <OfflineNotice
        lastSynchronized={lastSynchronized}
        isStaleBalanceWarning={true}
        showBanner={isOffline || isFromCache}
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
          title="⇄ View Settlements & Plan"
          variant="secondary"
          size="md"
          fullWidth
          onPress={handleSettleUp}
          style={styles.settleBtn}
        />

        {/* 2. Group Members & Individual Balances */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Members & Balances ({memberBalances.length})
          </Text>
          {(isOffline || isFromCache) && (
            <Text style={styles.cachedTag}>CACHED</Text>
          )}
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
              />
            );
          })
        )}

        {/* 3. Recent Group Expenses List */}
        <View style={[styles.sectionHeader, { marginTop: moderateScale(22) }]}>
          <Text style={styles.sectionTitle}>Recent Bills</Text>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() =>
              navigation.navigate('ExpenseHistory', {
                groupId,
                groupName: group?.name,
                members: group?.members?.map((m) => m.user) || [],
              })
            }
          >
            <Text style={styles.seeAllText}>View All ›</Text>
          </TouchableOpacity>
        </View>

        {recentExpenses.length === 0 ? (
          <EmptyState
            icon="🧾"
            title="No bills recorded yet"
            description="Split dinner, groceries, or rental costs easily."
            actionTitle={isOffline ? undefined : '+ Add First Expense'}
            onAction={isOffline ? undefined : handleAddBill}
          />
        ) : (
          recentExpenses.slice(0, 5).map((exp) => (
            <ExpenseCard
              key={exp._id || exp.id}
              expense={exp}
              currentUserId={currentUserId}
              onPress={() =>
                navigation.navigate('ExpenseDetail', {
                  expenseId: exp._id || exp.id,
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
    marginTop: moderateScale(12),
    marginBottom: moderateScale(8),
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: moderateScale(16),
    marginBottom: moderateScale(10),
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.text,
  },
  cachedTag: {
    ...typography.caption,
    fontSize: moderateScale(10),
    fontWeight: '800',
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: moderateScale(6),
    paddingVertical: moderateScale(2),
    borderRadius: moderateScale(4),
  },
  seeAllText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
  },
});

export default GroupDetailScreen;
