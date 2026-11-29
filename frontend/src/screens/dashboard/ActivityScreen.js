import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  StatusBar,
  TouchableOpacity,
} from 'react-native';
import Header from '../../components/common/Header';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import EmptyState from '../../components/common/EmptyState';
import { userApi } from '../../services/api/userApi';
import { useAuth } from '../../hooks/useAuth';
import { formatCurrency } from '../../utils/currencyFormatter';
import { formatDate } from '../../utils/dateFormatter';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';

export const ActivityScreen = ({ navigation }) => {
  const { user } = useAuth();
  const currentUserId = (user?.id || user?._id || '').toString();

  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchActivity = useCallback(async () => {
    try {
      setError(null);
      const res = await userApi.getDashboard();
      const expenses = res.data?.recentExpenses || [];
      const settlements = res.data?.recentSettlements || [];

      const expenseItems = expenses.map((exp) => {
        const paidById = (exp.paidBy?._id || exp.paidBy || '').toString();
        const isMe = paidById === currentUserId;
        return {
          id: `exp_${exp._id}`,
          kind: 'expense',
          rawId: exp._id,
          icon: '🧾',
          title: `${isMe ? 'You' : exp.paidBy?.name || 'Someone'} added "${
            exp.title || exp.description
          }"`,
          subtitle: `${exp.group?.name || 'Group'} • ${formatCurrency(
            exp.amount,
            exp.currency
          )}`,
          timestamp: new Date(exp.date || exp.createdAt).getTime(),
          dateLabel: formatDate(exp.date || exp.createdAt),
        };
      });

      const settlementItems = settlements.map((s) => {
        const payerId = (s.payer?._id || s.payer || '').toString();
        const payeeId = (s.payee?._id || s.payee || '').toString();
        return {
          id: `set_${s._id}`,
          kind: 'settlement',
          rawId: s.group?._id || s.group,
          icon: '✅',
          title: `${payerId === currentUserId ? 'You' : s.payer?.name || 'Member'} paid ${
            payeeId === currentUserId ? 'You' : s.payee?.name || 'Member'
          }`,
          subtitle: `${s.group?.name || 'Group'} • ${formatCurrency(
            s.amount,
            s.currency
          )}`,
          timestamp: new Date(s.date || s.settledAt || s.createdAt).getTime(),
          dateLabel: formatDate(s.date || s.settledAt || s.createdAt),
        };
      });

      const merged = [...expenseItems, ...settlementItems].sort(
        (a, b) => b.timestamp - a.timestamp
      );
      setActivities(merged);
    } catch (err) {
      setError(err.message || 'Failed to load activity.');
    } finally {
      setLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    fetchActivity();
    const unsubscribe = navigation.addListener('focus', fetchActivity);
    return unsubscribe;
  }, [fetchActivity, navigation]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchActivity();
    setRefreshing(false);
  }, [fetchActivity]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <Header
        title="Activity Feed"
        subtitle="Expenses & settlements across all groups"
        rightAction={
          <TouchableOpacity
            onPress={() => navigation.navigate('Notifications')}
            activeOpacity={0.7}
            style={{ padding: 4 }}
          >
            <Text style={{ fontSize: 20 }}>🔔</Text>
          </TouchableOpacity>
        }
      />

      {loading && activities.length === 0 ? (
        <LoadingIndicator fullScreen text="Loading activity feed..." />
      ) : error && activities.length === 0 ? (
        <View style={styles.centerBox}>
          <EmptyState
            icon="⚠️"
            title="Unable to Load Activity"
            description={error}
            actionTitle="Retry"
            onAction={() => {
              setLoading(true);
              fetchActivity();
            }}
          />
        </View>
      ) : (
        <FlatList
          data={activities}
          keyExtractor={(item) => item.id}
          refreshing={refreshing}
          onRefresh={onRefresh}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                if (item.kind === 'expense') {
                  navigation.navigate('GroupsTab', {
                    screen: 'ExpenseDetail',
                    params: { expenseId: item.rawId },
                  });
                } else {
                  navigation.navigate('GroupsTab', {
                    screen: 'SettleUp',
                    params: { groupId: item.rawId },
                  });
                }
              }}
              style={styles.card}
            >
              <View
                style={[
                  styles.iconCircle,
                  item.kind === 'settlement' && styles.settlementCircle,
                ]}
              >
                <Text style={styles.iconEmoji}>{item.icon}</Text>
              </View>
              <View style={styles.textContainer}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.subtitle}>{item.subtitle}</Text>
                <Text style={styles.timeText}>{item.dateLabel}</Text>
              </View>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="⚡"
              title="No activity yet"
              description="Your recent expenses and settlements across all groups will appear here."
            />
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
  centerBox: {
    flex: 1,
    padding: moderateScale(16),
    justifyContent: 'center',
  },
  listContent: {
    padding: moderateScale(16),
    flexGrow: 1,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    padding: moderateScale(16),
    borderRadius: spacing.borderRadius.lg,
    marginBottom: moderateScale(10),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  iconCircle: {
    width: moderateScale(46),
    height: moderateScale(46),
    borderRadius: spacing.borderRadius.md,
    backgroundColor: colors.secondarySubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: moderateScale(14),
  },
  settlementCircle: {
    backgroundColor: colors.successSoft,
  },
  iconEmoji: {
    fontSize: moderateScale(22),
  },
  textContainer: {
    flex: 1,
  },
  title: {
    ...typography.h4,
    color: colors.text,
    fontSize: moderateScale(14),
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: moderateScale(2),
  },
  timeText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
    marginTop: moderateScale(4),
  },
});

export default ActivityScreen;
