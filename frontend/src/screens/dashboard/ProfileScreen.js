import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Alert,
  StatusBar,
  RefreshControl,
  Platform,
} from 'react-native';
import { useAuth } from '../../hooks/useAuth';
import Header from '../../components/common/Header';
import Avatar from '../../components/common/Avatar';
import CustomInput from '../../components/common/CustomInput';
import CustomButton from '../../components/common/CustomButton';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import { userApi } from '../../services/api/userApi';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';
import { formatDate } from '../../utils/dateFormatter';

const SUPPORTED_CURRENCIES = [
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
  { code: 'INR', symbol: '₹', label: 'INR (₹)' },
  { code: 'CAD', symbol: '$', label: 'CAD ($)' },
  { code: 'AUD', symbol: '$', label: 'AUD ($)' },
];

export const ProfileScreen = ({ navigation }) => {
  const { user, logout, updateUser } = useAuth();

  // Profile data & statistics state
  const [profile, setProfile] = useState(null);
  const [joinedGroups, setJoinedGroups] = useState([]);
  const [stats, setStats] = useState({
    groupsCount: 0,
    expensesCount: 0,
    settlementsCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Edit Profile modal state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCurrency, setEditCurrency] = useState('USD');
  const [editAvatar, setEditAvatar] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Change Password modal state
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // App Information modal state
  const [appInfoModalVisible, setAppInfoModalVisible] = useState(false);

  // Delete Account modal state
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const fetchProfileData = useCallback(async () => {
    try {
      const [profileRes, groupsRes] = await Promise.all([
        userApi.getProfile(),
        userApi.getJoinedGroups(),
      ]);

      if (profileRes?.data) {
        setProfile(profileRes.data.user);
        setStats(profileRes.data.stats || {});
        // Keep auth context synced
        updateUser(profileRes.data.user);
      }
      if (groupsRes?.data) {
        setJoinedGroups(groupsRes.data || []);
      }
    } catch (err) {
      console.warn('Failed to fetch profile details:', err.message);
    } finally {
      setLoading(false);
    }
  }, [updateUser]);

  useEffect(() => {
    fetchProfileData();
  }, [fetchProfileData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchProfileData();
    setRefreshing(false);
  }, [fetchProfileData]);

  // Open Edit Profile Modal
  const handleOpenEditModal = () => {
    setEditName(profile?.name || user?.name || '');
    setEditCurrency(profile?.defaultCurrency || user?.defaultCurrency || 'USD');
    setEditAvatar(profile?.avatar || user?.avatar || '');
    setEditModalVisible(true);
  };

  // Submit Profile Edit
  const handleSaveProfile = async () => {
    if (!editName.trim() || editName.trim().length < 2) {
      Alert.alert('Validation Error', 'Name must be at least 2 characters long.');
      return;
    }

    try {
      setSavingProfile(true);
      const res = await userApi.updateProfile({
        name: editName.trim(),
        defaultCurrency: editCurrency,
        avatar: editAvatar.trim(),
      });

      if (res?.data) {
        setProfile(res.data);
        updateUser(res.data);
        setEditModalVisible(false);
        Alert.alert('Success', 'Profile updated successfully! ✅');
      }
    } catch (err) {
      Alert.alert('Update Failed', err.message || 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  // Submit Password Change
  const handleChangePassword = async () => {
    if (!currentPassword) {
      Alert.alert('Validation Error', 'Please enter your current password.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      Alert.alert('Validation Error', 'New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Validation Error', 'New passwords do not match.');
      return;
    }
    if (currentPassword === newPassword) {
      Alert.alert('Validation Error', 'New password must be different from current password.');
      return;
    }

    try {
      setSavingPassword(true);
      await userApi.changePassword({ currentPassword, newPassword });
      setPasswordModalVisible(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Success', 'Password changed successfully! 🔐');
    } catch (err) {
      Alert.alert('Password Change Failed', err.message || 'Could not update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  // Logout handler with confirmation
  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out of your Pennywise account?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            await logout();
          },
        },
      ]
    );
  };

  // Submit Account Deletion
  const handleDeleteAccount = async () => {
    if (!deletePassword) {
      Alert.alert('Confirmation Required', 'Please enter your password to confirm deletion.');
      return;
    }

    try {
      setDeletingAccount(true);
      await userApi.deleteAccount(deletePassword);
      setDeleteModalVisible(false);
      setDeletePassword('');
      Alert.alert(
        'Account Deleted',
        'Your Pennywise account and all memberships have been permanently deleted.'
      );
      await logout();
    } catch (err) {
      Alert.alert('Deletion Failed', err.message || 'Could not delete account.');
    } finally {
      setDeletingAccount(false);
    }
  };

  const activeUser = profile || user;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <Header title="User Profile & Settings" subtitle="Manage your account & preferences" />

      {loading && !profile ? (
        <LoadingIndicator fullScreen text="Loading profile..." />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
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
          {/* 1. Profile Hero Card */}
          <View style={styles.profileCard}>
            <Avatar
              name={activeUser?.name || 'User'}
              uri={activeUser?.avatar}
              size={moderateScale(76)}
            />
            <Text style={styles.name}>{activeUser?.name}</Text>
            <Text style={styles.email}>{activeUser?.email}</Text>

            <View style={styles.metaRow}>
              <View style={styles.currencyBadge}>
                <Text style={styles.currencyBadgeText}>
                  Currency: {activeUser?.defaultCurrency || 'USD'}
                </Text>
              </View>
              {activeUser?.createdAt && (
                <Text style={styles.memberSinceText}>
                  Member since {formatDate(activeUser.createdAt)}
                </Text>
              )}
            </View>

            <TouchableOpacity
              style={styles.editProfileButton}
              activeOpacity={0.8}
              onPress={handleOpenEditModal}
            >
              <Text style={styles.editProfileButtonText}>✏️ Edit Profile</Text>
            </TouchableOpacity>
          </View>

          {/* 2. Account Statistics */}
          <View style={styles.statsContainer}>
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>{stats.groupsCount || joinedGroups.length}</Text>
              <Text style={styles.statLabel}>Groups</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>{stats.expensesCount || 0}</Text>
              <Text style={styles.statLabel}>Expenses</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>{stats.settlementsCount || 0}</Text>
              <Text style={styles.statLabel}>Settlements</Text>
            </View>
          </View>

          {/* 3. Security & Preferences Section */}
          <Text style={styles.sectionTitle}>Account Settings</Text>
          <View style={styles.menuCard}>
            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={handleOpenEditModal}
            >
              <View style={styles.menuIconContainer}>
                <Text style={styles.menuIcon}>👤</Text>
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Edit Personal Info</Text>
                <Text style={styles.menuSubtitle}>Name, avatar & default currency</Text>
              </View>
              <Text style={styles.menuChevron}>›</Text>
            </TouchableOpacity>

            <View style={styles.menuDivider} />

            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => setPasswordModalVisible(true)}
            >
              <View style={styles.menuIconContainer}>
                <Text style={styles.menuIcon}>🔐</Text>
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Change Password</Text>
                <Text style={styles.menuSubtitle}>Update login credentials securely</Text>
              </View>
              <Text style={styles.menuChevron}>›</Text>
            </TouchableOpacity>

            <View style={styles.menuDivider} />

            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => setAppInfoModalVisible(true)}
            >
              <View style={styles.menuIconContainer}>
                <Text style={styles.menuIcon}>ℹ️</Text>
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Application Information</Text>
                <Text style={styles.menuSubtitle}>Version 1.2.0 • Security & Legal</Text>
              </View>
              <Text style={styles.menuChevron}>›</Text>
            </TouchableOpacity>
          </View>

          {/* 4. Joined Groups Section */}
          <View style={styles.groupsHeaderRow}>
            <Text style={styles.sectionTitle}>Joined Groups ({joinedGroups.length})</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('GroupsTab')}
              activeOpacity={0.7}
            >
              <Text style={styles.seeAllText}>Explore</Text>
            </TouchableOpacity>
          </View>

          {joinedGroups.length === 0 ? (
            <View style={styles.emptyGroupsBox}>
              <Text style={styles.emptyGroupsText}>You have not joined any groups yet.</Text>
            </View>
          ) : (
            joinedGroups.map((group) => (
              <TouchableOpacity
                key={group._id}
                style={styles.groupCard}
                activeOpacity={0.8}
                onPress={() =>
                  navigation.navigate('GroupsTab', {
                    screen: 'GroupDetail',
                    params: { groupId: group._id },
                  })
                }
              >
                <View style={styles.groupIconBox}>
                  <Text style={styles.groupIconText}>👥</Text>
                </View>
                <View style={styles.groupInfoBox}>
                  <Text style={styles.groupName} numberOfLines={1}>
                    {group.name}
                  </Text>
                  <Text style={styles.groupMeta}>
                    {group.memberCount} members • Role: {group.role || 'Member'}
                  </Text>
                </View>
                <View style={styles.groupCurrencyTag}>
                  <Text style={styles.groupCurrencyText}>{group.currency || 'USD'}</Text>
                </View>
              </TouchableOpacity>
            ))
          )}

          {/* 5. Logout Section */}
          <Text style={[styles.sectionTitle, { marginTop: moderateScale(24) }]}>Session</Text>
          <CustomButton
            title="Log Out"
            variant="outline"
            size="md"
            fullWidth
            onPress={handleLogout}
            style={styles.logoutBtn}
          />

          {/* 6. Danger Zone (Account Deletion) */}
          <View style={styles.dangerZoneCard}>
            <Text style={styles.dangerTitle}>Danger Zone</Text>
            <Text style={styles.dangerDescription}>
              Permanently delete your Pennywise account, remove yourself from all groups, and wipe
              personal data.
            </Text>
            <CustomButton
              title="Delete Account"
              variant="danger"
              size="sm"
              fullWidth
              onPress={() => setDeleteModalVisible(true)}
              style={styles.deleteBtn}
            />
          </View>
        </ScrollView>
      )}

      {/* ================= MODAL 1: EDIT PROFILE ================= */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Profile</Text>
            <Text style={styles.modalSubtitle}>Update your display name and default currency</Text>

            <CustomInput
              label="Full Name"
              value={editName}
              onChangeText={setEditName}
              placeholder="e.g. Alex Morgan"
              containerStyle={{ marginBottom: moderateScale(14) }}
            />

            <CustomInput
              label="Avatar Image URL (Optional)"
              value={editAvatar}
              onChangeText={setEditAvatar}
              placeholder="https://example.com/avatar.jpg"
              containerStyle={{ marginBottom: moderateScale(14) }}
            />

            <Text style={styles.currencySelectLabel}>Default Currency</Text>
            <View style={styles.currencySelectorRow}>
              {SUPPORTED_CURRENCIES.map((curr) => {
                const isSelected = editCurrency === curr.code;
                return (
                  <TouchableOpacity
                    key={curr.code}
                    style={[
                      styles.currencyChoicePill,
                      isSelected && styles.currencyChoicePillActive,
                    ]}
                    onPress={() => setEditCurrency(curr.code)}
                  >
                    <Text
                      style={[
                        styles.currencyChoiceText,
                        isSelected && styles.currencyChoiceTextActive,
                      ]}
                    >
                      {curr.code}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalActionsRow}>
              <CustomButton
                title="Cancel"
                variant="outline"
                size="md"
                onPress={() => setEditModalVisible(false)}
                style={{ flex: 1, marginRight: moderateScale(8) }}
              />
              <CustomButton
                title="Save Changes"
                variant="primary"
                size="md"
                loading={savingProfile}
                onPress={handleSaveProfile}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* ================= MODAL 2: CHANGE PASSWORD ================= */}
      <Modal
        visible={passwordModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPasswordModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Change Password</Text>
            <Text style={styles.modalSubtitle}>Enter your current password and a new secure password</Text>

            <CustomInput
              label="Current Password"
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="••••••••"
              secureTextEntry
              containerStyle={{ marginBottom: moderateScale(12) }}
            />

            <CustomInput
              label="New Password"
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="At least 6 characters"
              secureTextEntry
              containerStyle={{ marginBottom: moderateScale(12) }}
            />

            <CustomInput
              label="Confirm New Password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Re-enter new password"
              secureTextEntry
              containerStyle={{ marginBottom: moderateScale(16) }}
            />

            <View style={styles.modalActionsRow}>
              <CustomButton
                title="Cancel"
                variant="outline"
                size="md"
                onPress={() => {
                  setPasswordModalVisible(false);
                  setCurrentPassword('');
                  setNewPassword('');
                  setConfirmPassword('');
                }}
                style={{ flex: 1, marginRight: moderateScale(8) }}
              />
              <CustomButton
                title="Update Password"
                variant="primary"
                size="md"
                loading={savingPassword}
                onPress={handleChangePassword}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* ================= MODAL 3: APPLICATION INFO ================= */}
      <Modal
        visible={appInfoModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAppInfoModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.appIconCircle}>
              <Text style={{ fontSize: moderateScale(32) }}>🦉</Text>
            </View>
            <Text style={styles.appTitle}>Pennywise</Text>
            <Text style={styles.appVersion}>Version 1.2.0 (Build 58.1.0)</Text>

            <View style={styles.appInfoCard}>
              <View style={styles.appInfoRow}>
                <Text style={styles.appInfoLabel}>Engine</Text>
                <Text style={styles.appInfoValue}>Expo SDK 58 / React Native</Text>
              </View>
              <View style={styles.appInfoRow}>
                <Text style={styles.appInfoLabel}>Backend API</Text>
                <Text style={styles.appInfoValue}>Node.js / Express / MongoDB</Text>
              </View>
              <View style={styles.appInfoRow}>
                <Text style={styles.appInfoLabel}>Security</Text>
                <Text style={styles.appInfoValue}>Bcrypt & Stateless JWT</Text>
              </View>
              <View style={styles.appInfoRow}>
                <Text style={styles.appInfoLabel}>Debt Model</Text>
                <Text style={styles.appInfoValue}>Greedy Min-Cash-Flow</Text>
              </View>
            </View>

            <Text style={styles.appNotice}>
              Pennywise tracks split expenses and simplified debts outside the banking system.
              No real bank credentials or payment cards are stored.
            </Text>

            <CustomButton
              title="Close"
              variant="primary"
              size="md"
              fullWidth
              onPress={() => setAppInfoModalVisible(false)}
              style={{ marginTop: moderateScale(16) }}
            />
          </View>
        </View>
      </Modal>

      {/* ================= MODAL 4: DELETE ACCOUNT CONFIRMATION ================= */}
      <Modal
        visible={deleteModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setDeleteModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.deleteModalCard]}>
            <View style={styles.dangerIconCircle}>
              <Text style={{ fontSize: moderateScale(30) }}>⚠️</Text>
            </View>
            <Text style={styles.deleteModalTitle}>Delete Account?</Text>
            <Text style={styles.deleteModalWarning}>
              This action is permanent and irreversible. You will be removed from all groups and all
              your personal data will be erased.
            </Text>

            <CustomInput
              label="Enter Password to Confirm"
              value={deletePassword}
              onChangeText={setDeletePassword}
              placeholder="Your current password"
              secureTextEntry
              containerStyle={{ marginBottom: moderateScale(16), width: '100%' }}
            />

            <View style={styles.modalActionsRow}>
              <CustomButton
                title="Cancel"
                variant="outline"
                size="md"
                onPress={() => {
                  setDeleteModalVisible(false);
                  setDeletePassword('');
                }}
                style={{ flex: 1, marginRight: moderateScale(8) }}
              />
              <CustomButton
                title="Permanently Delete"
                variant="danger"
                size="md"
                loading={deletingAccount}
                onPress={handleDeleteAccount}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  content: {
    padding: moderateScale(16),
    paddingBottom: moderateScale(40),
  },
  profileCard: {
    backgroundColor: colors.white,
    padding: moderateScale(22),
    borderRadius: spacing.borderRadius.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.card,
  },
  name: {
    ...typography.h2,
    color: colors.textPrimary,
    marginTop: moderateScale(12),
  },
  email: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: moderateScale(2),
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: moderateScale(10),
    gap: moderateScale(8),
  },
  currencyBadge: {
    backgroundColor: colors.lavenderSoft || '#EDE9FE',
    borderRadius: spacing.borderRadius.full,
    paddingHorizontal: moderateScale(12),
    paddingVertical: moderateScale(4),
  },
  currencyBadgeText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
  },
  memberSinceText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  editProfileButton: {
    marginTop: moderateScale(14),
    paddingVertical: moderateScale(6),
    paddingHorizontal: moderateScale(16),
    borderRadius: moderateScale(20),
    backgroundColor: '#F3F4F6',
  },
  editProfileButtonText: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  statsContainer: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.lg,
    paddingVertical: moderateScale(14),
    marginTop: moderateScale(14),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    ...typography.h3,
    color: colors.primary,
    fontWeight: '800',
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: moderateScale(2),
  },
  statDivider: {
    width: 1,
    backgroundColor: colors.borderLight,
    height: '60%',
    alignSelf: 'center',
  },
  sectionTitle: {
    ...typography.body1,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: moderateScale(20),
    marginBottom: moderateScale(10),
  },
  menuCard: {
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.lg,
    paddingHorizontal: moderateScale(16),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: moderateScale(14),
  },
  menuIconContainer: {
    width: moderateScale(38),
    height: moderateScale(38),
    borderRadius: moderateScale(19),
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: moderateScale(12),
  },
  menuIcon: {
    fontSize: moderateScale(18),
  },
  menuTextContainer: {
    flex: 1,
  },
  menuTitle: {
    ...typography.body2,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  menuSubtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: moderateScale(1),
  },
  menuChevron: {
    fontSize: moderateScale(20),
    color: colors.textMuted,
    fontWeight: '300',
  },
  menuDivider: {
    height: 1,
    backgroundColor: colors.borderLight,
  },
  groupsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seeAllText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
  },
  emptyGroupsBox: {
    backgroundColor: colors.white,
    padding: moderateScale(16),
    borderRadius: spacing.borderRadius.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  emptyGroupsText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  groupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.md,
    padding: moderateScale(12),
    marginBottom: moderateScale(8),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  groupIconBox: {
    width: moderateScale(40),
    height: moderateScale(40),
    borderRadius: moderateScale(20),
    backgroundColor: colors.lavenderSoft || '#EDE9FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: moderateScale(12),
  },
  groupIconText: {
    fontSize: moderateScale(18),
  },
  groupInfoBox: {
    flex: 1,
  },
  groupName: {
    ...typography.body2,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  groupMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: moderateScale(2),
  },
  groupCurrencyTag: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: moderateScale(8),
    paddingVertical: moderateScale(3),
    borderRadius: moderateScale(6),
  },
  groupCurrencyText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '700',
  },
  logoutBtn: {
    borderRadius: spacing.borderRadius.md,
  },
  dangerZoneCard: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: spacing.borderRadius.lg,
    padding: moderateScale(16),
    marginTop: moderateScale(24),
  },
  dangerTitle: {
    ...typography.body2,
    fontWeight: '700',
    color: '#DC2626',
    marginBottom: moderateScale(4),
  },
  dangerDescription: {
    ...typography.caption,
    color: '#991B1B',
    lineHeight: moderateScale(16),
    marginBottom: moderateScale(12),
  },
  deleteBtn: {
    backgroundColor: '#DC2626',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: moderateScale(20),
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.xl,
    padding: moderateScale(22),
    width: '100%',
    maxWidth: 420,
    ...spacing.shadows.card,
  },
  modalTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    fontWeight: '700',
    textAlign: 'center',
  },
  modalSubtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: moderateScale(4),
    marginBottom: moderateScale(16),
  },
  currencySelectLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: moderateScale(8),
  },
  currencySelectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: moderateScale(8),
    marginBottom: moderateScale(20),
  },
  currencyChoicePill: {
    paddingHorizontal: moderateScale(14),
    paddingVertical: moderateScale(7),
    borderRadius: moderateScale(8),
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: '#F9FAFB',
  },
  currencyChoicePillActive: {
    borderColor: colors.primary,
    backgroundColor: colors.lavenderSoft || '#EDE9FE',
  },
  currencyChoiceText: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  currencyChoiceTextActive: {
    color: colors.primary,
    fontWeight: '800',
  },
  modalActionsRow: {
    flexDirection: 'row',
    marginTop: moderateScale(8),
  },
  appIconCircle: {
    width: moderateScale(64),
    height: moderateScale(64),
    borderRadius: moderateScale(32),
    backgroundColor: colors.lavenderSoft || '#EDE9FE',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: moderateScale(10),
  },
  appTitle: {
    ...typography.h2,
    color: colors.textPrimary,
    fontWeight: '800',
    textAlign: 'center',
  },
  appVersion: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: moderateScale(16),
  },
  appInfoCard: {
    backgroundColor: '#F8F9FA',
    borderRadius: spacing.borderRadius.md,
    padding: moderateScale(12),
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  appInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: moderateScale(6),
  },
  appInfoLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  appInfoValue: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  appNotice: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: moderateScale(14),
    lineHeight: moderateScale(16),
  },
  deleteModalCard: {
    alignItems: 'center',
  },
  dangerIconCircle: {
    width: moderateScale(56),
    height: moderateScale(56),
    borderRadius: moderateScale(28),
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: moderateScale(10),
  },
  deleteModalTitle: {
    ...typography.h3,
    color: '#DC2626',
    fontWeight: '800',
  },
  deleteModalWarning: {
    ...typography.body2,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: moderateScale(6),
    marginBottom: moderateScale(16),
    lineHeight: moderateScale(18),
  },
});

export default ProfileScreen;
