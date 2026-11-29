import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import Header from '../../components/common/Header';
import ExpenseCard from '../../components/expense/ExpenseCard';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import EmptyState from '../../components/common/EmptyState';
import CustomButton from '../../components/common/CustomButton';
import OfflineNotice from '../../components/common/OfflineNotice';
import { useExpenses } from '../../hooks/useExpenses';
import { useAuth } from '../../hooks/useAuth';
import { useNetwork } from '../../hooks/useNetwork';
import { groupApi } from '../../services/api/groupApi';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';

const getDateOffsetISO = (daysAgo) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().split('T')[0];
};

const DATE_PRESETS = [
  { id: 'ALL', label: 'All Time' },
  { id: '7D', label: 'Last 7 Days' },
  { id: '30D', label: 'Last 30 Days' },
  { id: 'CUSTOM', label: 'Custom Range' },
];

export const ExpenseHistoryScreen = ({ route, navigation }) => {
  const { groupId, groupName, members: passedMembers } = route.params;
  const { user } = useAuth();
  const currentUserId = (user?.id || user?._id || '').toString();

  const { isOffline, requireOnline } = useNetwork();

  const {
    expenses,
    pagination,
    loading,
    loadingMore,
    error,
    lastSynchronized,
    isFromCache,
    fetchExpenses,
  } = useExpenses(groupId);

  const [members, setMembers] = useState(passedMembers || []);
  const [selectedPayer, setSelectedPayer] = useState(''); // '' = All Payers
  const [datePreset, setDatePreset] = useState('ALL');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Load group members if not passed via route params
  useEffect(() => {
    if (!passedMembers || passedMembers.length === 0) {
      groupApi
        .getGroupById(groupId)
        .then((res) => {
          const grp = res.data?.group || res.data;
          if (grp?.members) {
            setMembers(grp.members.map((m) => m.user).filter(Boolean));
          }
        })
        .catch(() => {});
    }
  }, [groupId, passedMembers]);

  const computeDateRange = useCallback(() => {
    if (datePreset === '7D') {
      return { startDate: getDateOffsetISO(7), endDate: getDateOffsetISO(0) };
    }
    if (datePreset === '30D') {
      return { startDate: getDateOffsetISO(30), endDate: getDateOffsetISO(0) };
    }
    if (datePreset === 'CUSTOM') {
      return {
        startDate: customStart.trim() || undefined,
        endDate: customEnd.trim() || undefined,
      };
    }
    return {};
  }, [datePreset, customStart, customEnd]);

  const loadPage = useCallback(
    (pageNum = 1, append = false) => {
      const { startDate, endDate } = computeDateRange();
      fetchExpenses({
        page: pageNum,
        limit: 15,
        paidBy: selectedPayer || undefined,
        startDate,
        endDate,
        append,
      });
    },
    [fetchExpenses, computeDateRange, selectedPayer]
  );

  // Refetch from page 1 whenever payer/preset changes or screen regains focus after Edit/Delete
  useEffect(() => {
    if (datePreset !== 'CUSTOM') {
      loadPage(1, false);
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadPage(1, false);
    });
    return unsubscribe;
  }, [selectedPayer, datePreset, loadPage, navigation]);

  const handleLoadMore = () => {
    if (!loading && !loadingMore && pagination.hasMore) {
      loadPage(pagination.page + 1, true);
    }
  };

  const handleClearFilters = () => {
    setSelectedPayer('');
    setDatePreset('ALL');
    setCustomStart('');
    setCustomEnd('');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <Header
        title="Expense History"
        subtitle={`${groupName || 'Group'} • ${pagination.total} ${
          pagination.total === 1 ? 'bill' : 'bills'
        }`}
        showBack
        onBack={() => navigation.goBack()}
        rightAction={
          <CustomButton
            title="+ Add"
            size="sm"
            variant="primary"
            onPress={() => {
              if (!requireOnline('add an expense')) return;
              navigation.navigate('AddExpense', { groupId });
            }}
          />
        }
      />

      <OfflineNotice
        lastSynchronized={lastSynchronized}
        showBanner={isOffline || isFromCache}
      />

      {/* Filter Controls Section */}
      <View style={styles.filtersContainer}>
        {/* Payer Filter Pills */}
        <Text style={styles.filterLabel}>Filter by Payer</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillsRow}
        >
          <TouchableOpacity
            style={[styles.pill, selectedPayer === '' && styles.pillActive]}
            onPress={() => setSelectedPayer('')}
          >
            <Text
              style={[
                styles.pillText,
                selectedPayer === '' && styles.pillTextActive,
              ]}
            >
              All Payers
            </Text>
          </TouchableOpacity>

          {members.map((m) => {
            const uid = (m._id || m.id).toString();
            const isSelected = selectedPayer === uid;
            return (
              <TouchableOpacity
                key={uid}
                style={[styles.pill, isSelected && styles.pillActive]}
                onPress={() => setSelectedPayer(uid)}
              >
                <Text
                  style={[styles.pillText, isSelected && styles.pillTextActive]}
                >
                  {uid === currentUserId ? 'You' : m.name.split(' ')[0]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Date Range Filter Pills */}
        <Text style={[styles.filterLabel, { marginTop: moderateScale(10) }]}>
          Filter by Date
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillsRow}
        >
          {DATE_PRESETS.map((preset) => {
            const isSelected = datePreset === preset.id;
            return (
              <TouchableOpacity
                key={preset.id}
                style={[styles.pill, isSelected && styles.pillActive]}
                onPress={() => setDatePreset(preset.id)}
              >
                <Text
                  style={[styles.pillText, isSelected && styles.pillTextActive]}
                >
                  {preset.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Custom Date Range Inputs */}
        {datePreset === 'CUSTOM' ? (
          <View style={styles.customDateRow}>
            <TextInput
              style={styles.dateInput}
              placeholder="From YYYY-MM-DD"
              placeholderTextColor={colors.textMuted}
              value={customStart}
              onChangeText={setCustomStart}
            />
            <TextInput
              style={styles.dateInput}
              placeholder="To YYYY-MM-DD"
              placeholderTextColor={colors.textMuted}
              value={customEnd}
              onChangeText={setCustomEnd}
            />
            <CustomButton
              title="Apply"
              size="sm"
              variant="primary"
              onPress={() => loadPage(1, false)}
            />
          </View>
        ) : null}
      </View>

      {/* Paginated Expenses List */}
      {loading && expenses.length === 0 ? (
        <LoadingIndicator fullScreen text="Loading expense history..." />
      ) : error && expenses.length === 0 ? (
        <View style={styles.centerBox}>
          <EmptyState
            icon="⚠️"
            title="Unable to load expenses"
            description={error}
            actionTitle="Retry"
            onAction={() => loadPage(1, false)}
          />
        </View>
      ) : (
        <FlatList
          data={expenses}
          keyExtractor={(item) => item._id || item.id}
          contentContainerStyle={styles.listContent}
          refreshing={loading && expenses.length > 0}
          onRefresh={() => loadPage(1, false)}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.3}
          renderItem={({ item }) => (
            <ExpenseCard
              expense={item}
              currentUserId={currentUserId}
              onPress={() =>
                navigation.navigate('ExpenseDetail', {
                  expenseId: item._id || item.id,
                })
              }
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="🧾"
              title="No matching expenses"
              description="No expenses match your current date or payer filters."
              actionTitle="Reset Filters"
              onAction={handleClearFilters}
            />
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.footerText}>Loading more expenses...</Text>
              </View>
            ) : pagination.hasMore ? (
              <CustomButton
                title={`Load More (${expenses.length} of ${pagination.total})`}
                variant="secondary"
                size="md"
                onPress={handleLoadMore}
                style={styles.loadMoreBtn}
              />
            ) : expenses.length > 0 ? (
              <Text style={styles.endText}>
                Showing all {pagination.total} expenses
              </Text>
            ) : null
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  filtersContainer: {
    backgroundColor: colors.white,
    paddingVertical: moderateScale(12),
    paddingHorizontal: moderateScale(16),
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  filterLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: moderateScale(6),
  },
  pillsRow: {
    gap: moderateScale(8),
  },
  pill: {
    paddingVertical: moderateScale(6),
    paddingHorizontal: moderateScale(12),
    borderRadius: spacing.borderRadius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillActive: {
    backgroundColor: colors.secondarySubtle,
    borderColor: colors.primary,
  },
  pillText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  pillTextActive: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  customDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: moderateScale(8),
    marginTop: moderateScale(10),
  },
  dateInput: {
    flex: 1,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: spacing.borderRadius.sm,
    paddingHorizontal: moderateScale(10),
    height: moderateScale(38),
    fontSize: moderateScale(12),
    color: colors.text,
  },
  centerBox: {
    flex: 1,
    padding: moderateScale(16),
    justifyContent: 'center',
  },
  listContent: {
    padding: moderateScale(16),
    paddingBottom: moderateScale(36),
    flexGrow: 1,
  },
  footerLoader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: moderateScale(16),
    gap: moderateScale(8),
  },
  footerText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  loadMoreBtn: {
    marginTop: moderateScale(12),
  },
  endText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: moderateScale(14),
  },
});

export default ExpenseHistoryScreen;
