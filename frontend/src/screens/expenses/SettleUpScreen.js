import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  RefreshControl,
  Alert,
} from 'react-native';
import Header from '../../components/common/Header';
import Avatar from '../../components/common/Avatar';
import CustomButton from '../../components/common/CustomButton';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import EmptyState from '../../components/common/EmptyState';
import OfflineNotice from '../../components/common/OfflineNotice';
import { groupApi } from '../../services/api/groupApi';
import { notificationApi } from '../../services/api/notificationApi';
import offlineStorage from '../../services/storage/offlineStorage';
import { useAuth } from '../../hooks/useAuth';
import { useNetwork } from '../../hooks/useNetwork';
import { formatCurrency } from '../../utils/currencyFormatter';
import { formatDate } from '../../utils/dateFormatter';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';

/**
 * SettleUpScreen
 * 1. Displays suggested payments from the simplified settlement plan (GET /api/groups/:groupId/settlements)
 * 2. Allows members to mark a suggested external payment as settled (POST /api/groups/:groupId/settlements)
 * 3. Displays recorded settlement history (GET /api/groups/:groupId/settlements/history)
 */
export const SettleUpScreen = ({ route, navigation }) => {
  const { groupId } = route.params;
  const { user } = useAuth();
  const { isOffline, requireOnline } = useNetwork();
  const currentUserId = (user?.id || user?._id || '').toString();

  const [plan, setPlan] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [settlingKey, setSettlingKey] = useState(null);
  const [remindingKey, setRemindingKey] = useState(null);
  const [lastSynchronized, setLastSynchronized] = useState(null);
  const [isFromCache, setIsFromCache] = useState(false);
  const [error, setError] = useState(null);

  const fetchSettlementData = useCallback(async () => {
    try {
      setError(null);
      const [planRes, historyRes] = await Promise.all([
        groupApi.getGroupSettlements(groupId),
        groupApi.getSettlementHistory(groupId),
      ]);
      const fetchedPlan = planRes.data;
      const fetchedHistory = historyRes.data?.settlements || [];

      setPlan(fetchedPlan);
      setHistory(fetchedHistory);
      setIsFromCache(false);
      setLastSynchronized(new Date().toISOString());

      // 10. Refresh cached data after successful API requests
      await Promise.all([
        offlineStorage.saveSettlementPlan(groupId, fetchedPlan),
        offlineStorage.saveSettlements(groupId, fetchedHistory),
      ]);
    } catch (err) {
      console.log('[SettleUp] Network request failed, loading cached data:', err.message);

      // 5. Display cached information when there is no internet connection
      const [cachedPlan, cachedHistory] = await Promise.all([
        offlineStorage.getSettlementPlan(groupId),
        offlineStorage.getSettlements(groupId),
      ]);

      if (cachedPlan?.data || cachedHistory?.data) {
        setPlan(cachedPlan?.data || null);
        setHistory(cachedHistory?.data || []);
        setLastSynchronized(cachedPlan?.lastSynchronized || cachedHistory?.lastSynchronized);
        setIsFromCache(true);
      } else {
        setError(err.message || 'Unable to load settlement information.');
      }
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    fetchSettlementData();
  }, [fetchSettlementData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchSettlementData();
    setRefreshing(false);
  }, [fetchSettlementData]);

  const handleMarkAsSettled = (tx, txKey) => {
    // 9. Require an internet connection for recording settlements
    if (!requireOnline('record an external settlement')) return;

    const fromUser = tx.from || {};
    const toUser = tx.to || {};
    const fromId = (fromUser._id || fromUser.id || '').toString();
    const toId = (toUser._id || toUser.id || '').toString();
    const currency = plan?.currency || 'USD';
    const formattedAmt = formatCurrency(tx.amount, currency);

    Alert.alert(
      'Confirm Settlement',
      `Record that ${fromUser.name || 'Sender'} paid ${
        toUser.name || 'Receiver'
      } ${formattedAmt} outside the app?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark as Settled',
          onPress: async () => {
            try {
              setSettlingKey(txKey);
              const idempotencyKey = `${groupId}_${fromId}_${toId}_${Math.round(
                tx.amount * 100
              )}_${Date.now()}`;

              const res = await groupApi.recordSettlement(groupId, {
                sender: fromId,
                receiver: toId,
                amount: tx.amount,
                idempotencyKey,
              });

              const { settlement, updatedSettlementPlan } = res.data || {};
              if (updatedSettlementPlan) {
                setPlan((prev) => ({
                  ...prev,
                  ...updatedSettlementPlan,
                }));
              }
              if (settlement) {
                setHistory((prev) => [settlement, ...prev]);
              }

              Alert.alert(
                'Settlement Recorded! ✅',
                res.message || 'Payment recorded and balances recalculated.'
              );
            } catch (err) {
              Alert.alert(
                'Settlement Failed',
                err.message || 'Could not record settlement.'
              );
            } finally {
              setSettlingKey(null);
            }
          },
        },
      ]
    );
  };

  const handleSendReminder = async (tx, txKey) => {
    // 9. Require an internet connection for sending payment reminders
    if (!requireOnline('send payment reminders')) return;

    const fromUser = tx.from || {};
    const fromId = (fromUser._id || fromUser.id || '').toString();
    try {
      setRemindingKey(txKey);
      await notificationApi.sendPaymentReminder(groupId, fromId, tx.amount);
      Alert.alert(
        'Reminder Sent! ⏰',
        `A payment reminder notification was sent to ${fromUser.name || 'member'}.`
      );
    } catch (err) {
      Alert.alert('Reminder Failed', err.message || 'Could not send reminder.');
    } finally {
      setRemindingKey(null);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <Header
          title="Settle Up"
          showBack
          onBack={() => navigation.goBack()}
        />
        <LoadingIndicator
          fullScreen
          text="Loading settlement plan & history..."
        />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <Header
          title="Settle Up"
          showBack
          onBack={() => navigation.goBack()}
        />
        <View style={styles.centerBox}>
          <EmptyState
            icon="🔒"
            title="Unable to Load Settlements"
            description={error}
            actionTitle="Retry"
            onAction={() => {
              setLoading(true);
              fetchSettlementData();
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
        title="Settle Up"
        subtitle={
          isOffline || isFromCache
            ? 'Offline Mode (Read-Only)'
            : plan?.groupName || 'Record external payments'
        }
        showBack
        onBack={() => navigation.goBack()}
      />

      {/* Offline Indicator & Stale Balance Warning */}
      <OfflineNotice
        lastSynchronized={lastSynchronized}
        isStaleBalanceWarning={true}
        showBanner={isOffline || isFromCache}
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
          <Text style={styles.heroBadge}>⚡ SIMPLIFIED SETTLEMENT PLAN</Text>
          <Text style={styles.heroTitle}>
            {settlements.length === 0
              ? 'All Balances Settled'
              : `${settlements.length} ${
                  settlements.length === 1 ? 'Payment' : 'Payments'
                } Remaining`}
          </Text>
          <Text style={styles.heroSubtitle}>
            Remaining to settle:{' '}
            {formatCurrency(plan?.totalSettlementAmount || 0, currency)}
          </Text>

          {(isOffline || isFromCache) && (
            <View style={styles.unconfirmedBanner}>
              <Text style={styles.unconfirmedBannerText}>
                ⚠️ Cached Plan: These suggested payments are calculated from cached debts (synced{' '}
                {lastSynchronized ? new Date(lastSynchronized).toLocaleTimeString() : 'offline'}).
                Reconnect to confirm current server balances before settling.
              </Text>
            </View>
          )}
        </View>

        {/* Suggested Payments Section */}
        <Text style={styles.sectionTitle}>Suggested Payments</Text>

        {settlements.length === 0 ? (
          <EmptyState
            icon="🎉"
            title="Everyone is settled up!"
            description="All group expenses have been settled. No payments are pending."
          />
        ) : (
          settlements.map((tx, idx) => {
            const fromUser = tx.from || {};
            const toUser = tx.to || {};
            const fromId = (fromUser._id || fromUser.id || '').toString();
            const toId = (toUser._id || toUser.id || '').toString();
            const isFromMe = fromId === currentUserId;
            const isToMe = toId === currentUserId;
            const txKey = `${fromId}_${toId}_${idx}`;

            return (
              <View key={txKey} style={styles.txCard}>
                <View style={styles.participantsRow}>
                  <View style={styles.userCol}>
                    <Avatar
                      name={fromUser.name || 'Sender'}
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
                      name={toUser.name || 'Receiver'}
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

                <CustomButton
                  title="✓ Mark as Settled"
                  variant="secondary"
                  size="md"
                  fullWidth
                  loading={settlingKey === txKey}
                  disabled={settlingKey !== null}
                  onPress={() => handleMarkAsSettled(tx, txKey)}
                  style={styles.settleActionBtn}
                />

                {isToMe && (
                  <CustomButton
                    title="⏰ Send Reminder"
                    variant="outline"
                    size="sm"
                    fullWidth
                    loading={remindingKey === txKey}
                    disabled={remindingKey !== null}
                    onPress={() => handleSendReminder(tx, txKey)}
                    style={{ marginTop: moderateScale(8) }}
                  />
                )}
              </View>
            );
          })
        )}

        {/* Recorded Settlement History Section */}
        <Text style={[styles.sectionTitle, { marginTop: moderateScale(20) }]}>
          Settlement History ({history.length})
        </Text>

        {history.length === 0 ? (
          <View style={styles.emptyHistoryBox}>
            <Text style={styles.emptyHistoryText}>
              No settlements have been recorded in this group yet.
            </Text>
          </View>
        ) : (
          history.map((item) => {
            const payer = item.payer || item.sender || {};
            const payee = item.payee || item.receiver || {};
            const payerId = (payer._id || payer.id || '').toString();
            const payeeId = (payee._id || payee.id || '').toString();

            return (
              <View key={item._id || item.id} style={styles.historyCard}>
                <View style={styles.historyLeft}>
                  <View style={styles.historyIconBox}>
                    <Text style={styles.historyIcon}>✅</Text>
                  </View>
                  <View style={styles.historyInfo}>
                    <Text style={styles.historyTitle}>
                      {payerId === currentUserId ? 'You' : payer.name || 'Member'} paid{' '}
                      {payeeId === currentUserId ? 'You' : payee.name || 'Member'}
                    </Text>
                    <Text style={styles.historyMeta}>
                      {formatDate(item.date || item.settledAt)} •{' '}
                      {(item.status || 'completed').toUpperCase()}
                    </Text>
                  </View>
                </View>

                <Text style={styles.historyAmount}>
                  {formatCurrency(item.amount, item.currency || currency)}
                </Text>
              </View>
            );
          })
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
  unconfirmedBanner: {
    marginTop: moderateScale(12),
    paddingTop: moderateScale(10),
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  unconfirmedBannerText: {
    ...typography.caption,
    color: '#FEF3C7',
    fontSize: moderateScale(11),
    lineHeight: moderateScale(15),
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
  settleActionBtn: {
    marginTop: moderateScale(12),
  },
  emptyHistoryBox: {
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.lg,
    padding: moderateScale(18),
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
  },
  emptyHistoryText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.lg,
    padding: moderateScale(14),
    marginBottom: moderateScale(8),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  historyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: moderateScale(10),
  },
  historyIconBox: {
    width: moderateScale(38),
    height: moderateScale(38),
    borderRadius: spacing.borderRadius.sm,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: moderateScale(10),
  },
  historyIcon: {
    fontSize: moderateScale(18),
  },
  historyInfo: {
    flex: 1,
  },
  historyTitle: {
    ...typography.bodyBold,
    color: colors.text,
    fontSize: moderateScale(14),
  },
  historyMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: moderateScale(2),
  },
  historyAmount: {
    ...typography.bodyBold,
    color: colors.successDark,
    fontSize: moderateScale(15),
  },
});

export default SettleUpScreen;
