import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Share,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';
import { formatCurrency } from '../../utils/currencyFormatter';

/**
 * Reusable Fintech GroupInfoCard
 * Displays group name, description, total group expenses,
 * and an interactive join code box with copy-to-clipboard functionality.
 */
export const GroupInfoCard = ({
  group,
  totalExpenses = 0,
  style,
}) => {
  const [copied, setCopied] = useState(false);

  if (!group) return null;

  const handleCopyCode = async () => {
    if (!group.joinCode) return;
    try {
      if (Clipboard?.setStringAsync) {
        await Clipboard.setStringAsync(group.joinCode);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      // Fallback to native Share sheet if clipboard module is unavailable
      Share.share({
        message: `Join my Pennywise group "${group.name}" using code: ${group.joinCode}`,
      }).catch(() => {
        Alert.alert('Join Code', `Group Join Code: ${group.joinCode}`);
      });
    }
  };

  return (
    <View style={[styles.card, style]}>
      <View style={styles.topRow}>
        <View style={styles.categoryPill}>
          <Text style={styles.categoryText}>
            {(group.category || 'other').toUpperCase()}
          </Text>
        </View>
        <Text style={styles.currencyText}>{group.currency || 'USD'}</Text>
      </View>

      <Text style={styles.groupName}>{group.name}</Text>

      {group.description ? (
        <Text style={styles.description}>{group.description}</Text>
      ) : (
        <Text style={styles.descriptionMuted}>No description provided</Text>
      )}

      {/* Total Group Expenses & Join Code Row */}
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>TOTAL GROUP EXPENSES</Text>
          <Text style={styles.statValue}>
            {formatCurrency(totalExpenses, group.currency || 'USD')}
          </Text>
        </View>

        {group.joinCode ? (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleCopyCode}
            style={[styles.codeBox, copied && styles.codeBoxCopied]}
          >
            <Text style={styles.codeLabel}>JOIN CODE</Text>
            <View style={styles.codeValueRow}>
              <Text style={styles.codeValue}>{group.joinCode}</Text>
              <Text style={styles.copyTag}>
                {copied ? '✓ Copied' : '📋 Copy'}
              </Text>
            </View>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.primaryDark,
    borderRadius: spacing.borderRadius.xl,
    padding: moderateScale(20),
    marginBottom: moderateScale(16),
    ...spacing.shadows.purpleGlow,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: moderateScale(8),
  },
  categoryPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: spacing.borderRadius.xs,
    paddingHorizontal: moderateScale(8),
    paddingVertical: moderateScale(3),
  },
  categoryText: {
    ...typography.caption,
    color: colors.secondarySoft,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  currencyText: {
    ...typography.caption,
    color: colors.secondarySoft,
    fontWeight: '700',
  },
  groupName: {
    ...typography.h2,
    color: colors.white,
    fontSize: moderateScale(24),
  },
  description: {
    ...typography.body,
    color: colors.secondarySoft,
    marginTop: moderateScale(4),
    lineHeight: moderateScale(20),
  },
  descriptionMuted: {
    ...typography.bodySmall,
    color: 'rgba(221, 214, 254, 0.65)',
    fontStyle: 'italic',
    marginTop: moderateScale(4),
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: moderateScale(18),
    gap: moderateScale(10),
  },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: spacing.borderRadius.md,
    padding: moderateScale(12),
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  statLabel: {
    ...typography.caption,
    color: colors.secondarySoft,
    fontSize: moderateScale(10),
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  statValue: {
    ...typography.h3,
    color: colors.white,
    fontWeight: '800',
    marginTop: moderateScale(4),
  },
  codeBox: {
    flex: 1,
    backgroundColor: colors.secondarySubtle,
    borderRadius: spacing.borderRadius.md,
    padding: moderateScale(12),
    justifyContent: 'center',
  },
  codeBoxCopied: {
    backgroundColor: colors.successSoft,
  },
  codeLabel: {
    ...typography.caption,
    color: colors.primaryDark,
    fontSize: moderateScale(10),
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  codeValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: moderateScale(4),
  },
  codeValue: {
    ...typography.h4,
    color: colors.primaryDarker,
    fontWeight: '800',
    letterSpacing: 1,
  },
  copyTag: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
    fontSize: moderateScale(11),
  },
});

export default GroupInfoCard;
