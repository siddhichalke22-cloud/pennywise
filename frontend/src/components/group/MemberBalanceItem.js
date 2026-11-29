import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Avatar from '../common/Avatar';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';
import { formatCurrency } from '../../utils/currencyFormatter';

/**
 * Reusable MemberBalanceItem
 * Displays member avatar, full name, email address, admin badge,
 * and individual net balance within the group.
 */
export const MemberBalanceItem = ({
  member,
  role = 'member',
  netBalance = 0,
  totalPaid,
  totalOwed,
  currency = 'USD',
  isCurrentUser = false,
}) => {
  if (!member) return null;

  const isOwed = netBalance > 0.01;
  const isOwe = netBalance < -0.01;

  return (
    <View style={styles.row}>
      <View style={styles.left}>
        <Avatar
          name={member.name}
          uri={member.avatar}
          size={moderateScale(42)}
        />
        <View style={styles.info}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {member.name} {isCurrentUser ? '(You)' : ''}
            </Text>
            {role === 'admin' ? (
              <View style={styles.adminPill}>
                <Text style={styles.adminText}>Admin</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.email} numberOfLines={1}>
            {member.email}
          </Text>
          {totalPaid !== undefined && totalOwed !== undefined ? (
            <Text style={styles.breakdownText} numberOfLines={1}>
              Paid {formatCurrency(totalPaid, currency)} • Share{' '}
              {formatCurrency(totalOwed, currency)}
            </Text>
          ) : null}
        </View>
      </View>

      <View
        style={[
          styles.balanceBadge,
          isOwed
            ? styles.owedBadge
            : isOwe
            ? styles.oweBadge
            : styles.settledBadge,
        ]}
      >
        <Text
          style={[
            styles.balanceLabel,
            isOwed
              ? styles.owedText
              : isOwe
              ? styles.oweText
              : styles.settledText,
          ]}
        >
          {isOwed ? 'gets back' : isOwe ? 'owes' : 'settled'}
        </Text>
        <Text
          style={[
            styles.balanceAmount,
            isOwed
              ? styles.owedText
              : isOwe
              ? styles.oweText
              : styles.settledText,
          ]}
        >
          {isOwed
            ? `+${formatCurrency(netBalance, currency)}`
            : isOwe
            ? `-${formatCurrency(Math.abs(netBalance), currency)}`
            : formatCurrency(0, currency)}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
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
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: moderateScale(10),
  },
  info: {
    marginLeft: moderateScale(12),
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  name: {
    ...typography.h4,
    color: colors.text,
    fontSize: moderateScale(14),
    flexShrink: 1,
  },
  adminPill: {
    backgroundColor: colors.secondarySubtle,
    borderRadius: spacing.borderRadius.xs,
    paddingHorizontal: moderateScale(6),
    paddingVertical: moderateScale(1),
    marginLeft: moderateScale(6),
  },
  adminText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
    fontSize: moderateScale(10),
  },
  email: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: moderateScale(2),
  },
  breakdownText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontSize: moderateScale(11),
    marginTop: moderateScale(2),
    fontWeight: '500',
  },
  balanceBadge: {
    paddingVertical: moderateScale(5),
    paddingHorizontal: moderateScale(10),
    borderRadius: spacing.borderRadius.md,
    alignItems: 'flex-end',
    minWidth: moderateScale(78),
  },
  owedBadge: {
    backgroundColor: colors.successSoft,
  },
  oweBadge: {
    backgroundColor: colors.dangerSoft,
  },
  settledBadge: {
    backgroundColor: colors.background,
  },
  balanceLabel: {
    ...typography.caption,
    fontSize: moderateScale(10),
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  balanceAmount: {
    ...typography.bodySmallBold,
    fontSize: moderateScale(13),
  },
  owedText: {
    color: colors.successDark,
  },
  oweText: {
    color: colors.dangerDark,
  },
  settledText: {
    color: colors.textMuted,
  },
});

export default MemberBalanceItem;
