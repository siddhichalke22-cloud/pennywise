import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';
import { formatDate } from '../../utils/dateFormatter';
import { useNetwork } from '../../hooks/useNetwork';

/**
 * Format timestamp into relative or absolute sync label
 */
const formatSyncTime = (isoString) => {
  if (!isoString) return 'Unknown';
  try {
    const date = new Date(isoString);
    const now = new Date();
    const diffSec = Math.floor((now - date) / 1000);

    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return formatDate(isoString);
  } catch (e) {
    return formatDate(isoString);
  }
};

/**
 * Fintech Offline Notice Banner
 * Warns users when data is retrieved from local cache, displays last synchronized timestamp,
 * and warns that cached balances are unconfirmed.
 */
export const OfflineNotice = ({
  lastSynchronized,
  isStaleBalanceWarning = false,
  showBanner,
  style,
}) => {
  const { isOffline } = useNetwork();
  const shouldShow = showBanner !== undefined ? showBanner : isOffline;

  if (!shouldShow) return null;

  return (
    <View style={[styles.bannerContainer, style]}>
      <View style={styles.topRow}>
        <View style={styles.badge}>
          <Text style={styles.badgeIcon}>⚡</Text>
          <Text style={styles.badgeText}>OFFLINE MODE • READ ONLY</Text>
        </View>

        {lastSynchronized ? (
          <Text style={styles.syncText}>
            Synced: {formatSyncTime(lastSynchronized)}
          </Text>
        ) : null}
      </View>

      <Text style={styles.mainText}>
        You are viewing cached data without an active internet connection.
      </Text>

      {isStaleBalanceWarning && (
        <View style={styles.staleWarningBox}>
          <Text style={styles.staleWarningText}>
            ⚠️ Notice: Cached balances are not real-time server-confirmed balances and may be
            stale. Connect to the internet to confirm live debts or record settlements.
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  bannerContainer: {
    backgroundColor: '#FEF3C7', // Soft warm amber
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: spacing.borderRadius.md,
    padding: moderateScale(12),
    marginHorizontal: moderateScale(16),
    marginTop: moderateScale(8),
    marginBottom: moderateScale(12),
    ...spacing.shadows.subtle,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: moderateScale(4),
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F59E0B',
    paddingHorizontal: moderateScale(8),
    paddingVertical: moderateScale(2),
    borderRadius: moderateScale(6),
  },
  badgeIcon: {
    fontSize: moderateScale(11),
    marginRight: moderateScale(4),
    color: colors.white,
  },
  badgeText: {
    fontSize: moderateScale(10),
    fontWeight: '800',
    color: colors.white,
    letterSpacing: 0.4,
  },
  syncText: {
    ...typography.caption,
    fontSize: moderateScale(11),
    color: '#92400E',
    fontWeight: '600',
  },
  mainText: {
    ...typography.caption,
    color: '#78350F',
    fontSize: moderateScale(12),
    lineHeight: moderateScale(16),
  },
  staleWarningBox: {
    marginTop: moderateScale(6),
    paddingTop: moderateScale(6),
    borderTopWidth: 1,
    borderTopColor: '#FDE68A',
  },
  staleWarningText: {
    ...typography.caption,
    color: '#B45309',
    fontSize: moderateScale(11),
    lineHeight: moderateScale(15),
    fontWeight: '500',
  },
});

export default OfflineNotice;
