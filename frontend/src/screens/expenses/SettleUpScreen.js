import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  RefreshControl,
} from 'react-native';
import Header from '../../components/common/Header';
import Avatar from '../../components/common/Avatar';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import EmptyState from '../../components/common/EmptyState';
import { groupApi } from '../../services/api/groupApi';
import { useAuth } from '../../hooks/useAuth';
import { formatCurrency } from '../../utils/currencyFormatter';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';

/**
 * SettleUpScreen
 * Fetches the authoritative simplified settlement plan from GET /api/groups/:groupId/settlements
 * and displays who should pay whom and how much.
 */
export const SettleUpScreen = ({ route, navigation }) => {
  const { groupId } = route.params;
  const { user } = useAuth();
  const currentUserId = (user?.id || user?._id || '').toString();

  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchSettlementPlan = useCallback(async () => {
    try {
      setError(null);
      const res = await groupApi.getGroupSettlements(groupId);
      setPlan(res.data);
    } catch (err) {
      setError(err.message || 'Unable to load settlement plan.');
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    fetchSettlementPlan();
  }, [fetchSettlementPlan]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchSettlementPlan();
    setRefreshing(false);
  }, [fetchSettlementPlan]);

  if (loading) {
    return (
      <View style={styles.container}>
        <Header title="Simplified Settlements" showBack onBack={() => navigation.goBack()} />
        <LoadingIndicator fullScreen text="Calculating optimal settlement plan..." />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <Header title="Simplified Settlements" showBack onBack={() => navigation.goBack()} />
        <View style={styles.centerBox}>
          <EmptyState
            icon="🔒"
            title="Unable to Load Settlements"
            description={error}
            actionTitle="Retry"
            onAction={() => {
              setLoading(true);
              fetchSettlementPlan();
            }}
          />
        </View>
      </View>
    );
  }

  const settlements = plan?.settlements || [];
  const currency = plan?.currency || 'USD';

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <Header
        title="Simplified Settlements"
        subtitle={plan?.groupName || 'Minimum payments needed'}
        showBack
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {/* Summary Hero Card */}
        <View style={styles.heroCard}>
          <Text style={styles.heroBadge}>⚡ DEBT SIMPLIFIER</Text>
          <Text style={styles.heroTitle}>
            {settlements.length === 0
              ? 'All Balances Settled'
              : `${settlements.length} ${
                  settlements.length === 1 ? 'Payment' : 'Payments'
                } Needed`}
          </Text>
          <Text style={styles.heroSubtitle}>
            Total transfer volume:{' '}
            {formatCurrency(plan?.totalSettlementAmount || 0, currency)}
          </Text>
        </View>

        {settlements.length === 0 ? (
          <EmptyState
            icon="🎉"
            title="Everyone is settled up!"
            description="No payments are required right now in this group."
            actionTitle="Back to Group"
            onAction={() => navigation.goBack()}
          />
        ) : (
          <View>
            <Text style={styles.sectionTitle}>Suggested Settlement Plan</Text>

            {settlements.map((tx, idx) => {
              const fromUser = tx.from || {};
              const toUser = tx.to || {};
              const fromId = (fromUser._id || fromUser.id || '').toString();
              const toId = (toUser._id || toUser.id || '').toString();
              const isFromMe = fromId === currentUserId;
              const isToMe = toId === currentUserId;

              return (
                <View key={`${fromId}_${toId}_${idx}`} style={styles.txCard}>
                  <View style={styles.participantsRow}>
                    <View style={styles.userCol}>
                      <Avatar
                        name={fromUser.name || 'Payer'}
                        uri={fromUser.avatar}
                        size={moderateScale(44)}
                      />
                      <Text style={styles.userName} numberOfLines={1}>
                        {isFromMe ? 'You' : fromUser.name?.split(' ')[0] || 'Member'}
                      </Text>
                      <Text style={styles.roleTag}>Pays</Text>
                    </View>

                    <View style={styles.centerArrowCol}>
                      <View style={styles.amountPill}>
                        <Text style={styles.amountText}>
                          {formatCurrency(tx.amount, currency)}
                        </Text>
                      </View>
                      <Text style={styles.arrowText}>──────➔</Text>
                    </View>

                    <View style={styles.userCol}>
                      <Avatar
                        name={toUser.name || 'Recipient'}
                        uri={toUser.avatar}
                        size={moderateScale(44)}
                      />
                      <Text style={styles.userName} numberOfLines={1}>
                        {isToMe ? 'You' : toUser.name?.split(' ')[0] || 'Member'}
                      </Text>
                      <Text style={styles.roleTag}>Receives</Text>
                    </View>
                  </View>

                  <View style={styles.divider} />
                  <Text style={styles.summaryLine}>
                    <Text style={styles.bold}>
                      {isFromMe ? 'You' : fromUser.name}
                    </Text>{' '}
                    {isFromMe ? 'pay' : 'pays'}{' '}
                    <Text style={styles.bold}>
                      {isToMe ? 'You' : toUser.name}
                    </Text>{' '}
                    <Text style={styles.boldAmount}>
                      {formatCurrency(tx.amount, currency)}
                    </Text>
                  </Text>
                </View>
              );
            })}
          </View>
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
    backgroundColor: colors.primaryDark,
    borderRadius: spacing.borderRadius.xl,
    padding: moderateScale(20),
    marginBottom: moderateScale(18),
    ...spacing.shadows.purpleGlow,
  },
  heroBadge: {
    ...typography.caption,
    color: colors.secondarySoft,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  heroTitle: {
    ...typography.h2,
    color: colors.white,
    marginTop: moderateScale(6),
  },
  heroSubtitle: {
    ...typography.bodySmall,
    color: colors.secondarySoft,
    marginTop: moderateScale(4),
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.text,
    fontSize: moderateScale(17),
    marginBottom: moderateScale(10),
  },
  txCard: {
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.lg,
    padding: moderateScale(16),
    marginBottom: moderateScale(12),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  participantsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  userCol: {
    alignItems: 'center',
    width: moderateScale(84),
  },
  userName: {
    ...typography.bodyBold,
    color: colors.text,
    marginTop: moderateScale(6),
  },
  roleTag: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: moderateScale(10),
  },
  centerArrowCol: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: moderateScale(6),
  },
  amountPill: {
    backgroundColor: colors.secondarySubtle,
    borderRadius: spacing.borderRadius.full,
    paddingHorizontal: moderateScale(12),
    paddingVertical: moderateScale(5),
    borderWidth: 1,
    borderColor: colors.borderPurple,
    marginBottom: moderateScale(4),
  },
  amountText: {
    ...typography.h4,
    color: colors.primaryDark,
    fontWeight: '800',
  },
  arrowText: {
    color: colors.primaryLight,
    fontSize: moderateScale(13),
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: moderateScale(12),
  },
  summaryLine: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  bold: {
    color: colors.text,
    fontWeight: '700',
  },
  boldAmount: {
    color: colors.primaryDark,
    fontWeight: '800',
  },
});

export default SettleUpScreen;
