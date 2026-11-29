import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
  Alert,
} from 'react-native';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';
import Header from '../../components/common/Header';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import EmptyState from '../../components/common/EmptyState';
import notificationApi from '../../services/api/notificationApi';
import { formatDate } from '../../utils/dateFormatter';

/**
 * Return appropriate emoji and color styling based on notification type
 */
const getNotificationMeta = (type) => {
  switch (type) {
    case 'EXPENSE_ADDED':
      return { icon: '💸', bg: '#ECFDF5', color: '#059669' };
    case 'EXPENSE_UPDATED':
      return { icon: '✏️', bg: '#EFF6FF', color: '#2563EB' };
    case 'EXPENSE_DELETED':
      return { icon: '🗑️', bg: '#FEF2F2', color: '#DC2626' };
    case 'MEMBER_JOINED':
      return { icon: '👋', bg: '#F5F3FF', color: '#7C3AED' };
    case 'SETTLEMENT_RECORDED':
      return { icon: '🤝', bg: '#F0FDF4', color: '#16A34A' };
    case 'REMINDER':
      return { icon: '⏰', bg: '#FFFBEB', color: '#D97706' };
    default:
      return { icon: '🔔', bg: '#EDE9FE', color: colors.primary };
  }
};

/**
 * Format timestamp to friendly string
 */
const formatNotificationTime = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffSec = Math.floor((now - date) / 1000);

  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return formatDate(dateStr);
};

export const NotificationsScreen = ({ navigation }) => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState(null);

  const fetchNotifications = useCallback(async () => {
    try {
      setError(null);
      const res = await notificationApi.getNotifications();
      if (res?.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch (err) {
      setError(err.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchNotifications();
    setRefreshing(false);
  }, [fetchNotifications]);

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    try {
      setMarkingAll(true);
      await notificationApi.markAllAsRead();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true, readAt: new Date() }))
      );
      setUnreadCount(0);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not mark all as read');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleNotificationPress = async (item) => {
    // If unread, mark it as read on backend & locally
    if (!item.isRead) {
      try {
        await notificationApi.markAsRead(item._id);
        setNotifications((prev) =>
          prev.map((n) =>
            n._id === item._id ? { ...n, isRead: true, readAt: new Date() } : n
          )
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch (err) {
        console.warn('Failed to mark notification as read:', err.message);
      }
    }

    // Deep navigation based on payload data
    const data = item.data || {};
    if (data.screen === 'ExpenseDetail' && data.expenseId && data.groupId) {
      navigation.navigate('ExpenseDetail', {
        expenseId: data.expenseId,
        groupId: data.groupId,
      });
    } else if (data.screen === 'SettleUp' && data.groupId) {
      navigation.navigate('SettleUp', { groupId: data.groupId });
    } else if (data.groupId) {
      navigation.navigate('GroupDetail', { groupId: data.groupId });
    }
  };

  const renderItem = ({ item }) => {
    const meta = getNotificationMeta(item.type);
    const isUnread = !item.isRead;

    return (
      <TouchableOpacity
        style={[styles.notificationCard, isUnread && styles.unreadCard]}
        activeOpacity={0.8}
        onPress={() => handleNotificationPress(item)}
      >
        <View style={[styles.iconContainer, { backgroundColor: meta.bg }]}>
          <Text style={styles.iconText}>{meta.icon}</Text>
        </View>

        <View style={styles.contentContainer}>
          <View style={styles.titleRow}>
            <Text
              style={[styles.title, isUnread && styles.unreadTitle]}
              numberOfLines={1}
            >
              {item.title}
            </Text>
            {isUnread && <View style={styles.unreadDot} />}
          </View>

          <Text style={styles.message} numberOfLines={2}>
            {item.message}
          </Text>

          <View style={styles.footerRow}>
            <Text style={styles.timeText}>
              {formatNotificationTime(item.createdAt)}
            </Text>
            {item.group?.name ? (
              <View style={styles.groupBadge}>
                <Text style={styles.groupBadgeText} numberOfLines={1}>
                  {item.group.name}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />

      <Header
        title="Notifications"
        subtitle={
          unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'
        }
        showBack
        onBack={() => navigation.goBack()}
        rightAction={
          unreadCount > 0 ? (
            <TouchableOpacity
              onPress={handleMarkAllRead}
              disabled={markingAll}
              activeOpacity={0.7}
              style={styles.markAllButton}
            >
              <Text style={styles.markAllText}>
                {markingAll ? 'Updating...' : 'Mark all read'}
              </Text>
            </TouchableOpacity>
          ) : null
        }
      />

      {loading && !refreshing ? (
        <LoadingIndicator fullScreen text="Loading notifications..." />
      ) : error && notifications.length === 0 ? (
        <View style={styles.centerContainer}>
          <EmptyState
            icon="⚠️"
            title="Unable to load notifications"
            message={error}
            buttonTitle="Try Again"
            onButtonPress={fetchNotifications}
          />
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="🔔"
              title="No Notifications Yet"
              message="You're all caught up! When members add expenses, join your groups, or record settlements, they will appear here."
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
    backgroundColor: '#F8F9FA',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.layout.screenPadding,
  },
  listContent: {
    padding: spacing.layout.screenPadding,
    paddingBottom: moderateScale(40),
  },
  markAllButton: {
    paddingVertical: moderateScale(6),
    paddingHorizontal: moderateScale(10),
    backgroundColor: colors.lavenderSoft || '#EDE9FE',
    borderRadius: moderateScale(8),
  },
  markAllText: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.primary,
  },
  notificationCard: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: moderateScale(14),
    padding: moderateScale(14),
    marginBottom: moderateScale(10),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.card,
  },
  unreadCard: {
    backgroundColor: '#FAF5FF',
    borderColor: '#E9D5FF',
  },
  iconContainer: {
    width: moderateScale(44),
    height: moderateScale(44),
    borderRadius: moderateScale(22),
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: moderateScale(12),
  },
  iconText: {
    fontSize: moderateScale(20),
  },
  contentContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: moderateScale(2),
  },
  title: {
    ...typography.body2,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
  },
  unreadTitle: {
    fontWeight: '700',
    color: colors.textPrimary,
  },
  unreadDot: {
    width: moderateScale(8),
    height: moderateScale(8),
    borderRadius: moderateScale(4),
    backgroundColor: colors.primary,
    marginLeft: moderateScale(8),
  },
  message: {
    ...typography.body2,
    color: colors.textSecondary,
    fontSize: moderateScale(13),
    lineHeight: moderateScale(18),
    marginBottom: moderateScale(6),
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeText: {
    ...typography.caption,
    color: colors.textMuted,
    fontSize: moderateScale(11),
  },
  groupBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: moderateScale(8),
    paddingVertical: moderateScale(2),
    borderRadius: moderateScale(6),
    maxWidth: '50%',
  },
  groupBadgeText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: moderateScale(10),
    fontWeight: '600',
  },
});

export default NotificationsScreen;
