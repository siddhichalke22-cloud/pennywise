import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Header from '../../components/common/Header';
import CustomInput from '../../components/common/CustomInput';
import CustomButton from '../../components/common/CustomButton';
import OfflineNotice from '../../components/common/OfflineNotice';
import { useAuth } from '../../hooks/useAuth';
import { useGroups } from '../../hooks/useGroups';
import { useNetwork } from '../../hooks/useNetwork';
import { groupApi } from '../../services/api/groupApi';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';

/**
 * JoinGroupScreen
 * Supports both:
 * 1. Authenticated users: calls POST /api/groups/join directly and updates HomeScreen.
 * 2. Unauthenticated users: validates the code first, saves pendingJoinCode in AuthContext,
 *    and routes to Register or Login so they are added automatically after authentication.
 */
export const JoinGroupScreen = ({ navigation }) => {
  const { isAuthenticated, setPendingJoinCode } = useAuth();
  const { joinGroupByCode } = useGroups();
  const { requireOnline, isOffline } = useNetwork();

  const [joinCode, setJoinCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [verifiedGroup, setVerifiedGroup] = useState(null);

  const handleJoinOrValidate = async () => {
    setErrorMessage(null);

    if (!requireOnline('join a group')) return;

    const cleanedCode = joinCode.trim().toUpperCase();

    if (!cleanedCode) {
      setErrorMessage('Please enter a group join code.');
      return;
    }

    if (cleanedCode.length < 6) {
      setErrorMessage('Join code must be at least 6 characters.');
      return;
    }

    try {
      setLoading(true);

      if (isAuthenticated) {
        // Authenticated user: join immediately via POST /api/groups/join
        const res = await joinGroupByCode(cleanedCode);
        const joinedGroup = res.data;

        Alert.alert(
          'Joined Group! 🎉',
          res.message || `You are now a member of "${joinedGroup?.name}".`,
          [
            {
              text: 'View Home',
              onPress: () => navigation.navigate('Home'),
            },
          ]
        );
      } else {
        // Unauthenticated user: validate join code first
        const res = await groupApi.validateJoinCode(cleanedCode);
        setVerifiedGroup(res.data);
        setPendingJoinCode(res.data.joinCode);
      }
    } catch (err) {
      const msg = err.message || 'Unable to join group. Please check the code.';
      setErrorMessage(msg);
      setVerifiedGroup(null);
      Alert.alert('Join Group Notice', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
        <Header
          title="Join a Group"
          subtitle={
            isOffline
              ? 'Internet required to join groups'
              : 'Enter a 6-character invite code'
          }
          showBack
          onBack={() => navigation.goBack()}
        />

        <OfflineNotice />

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {errorMessage ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorIcon}>⚠️</Text>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <View style={styles.heroIconCircle}>
              <Text style={styles.heroEmoji}>🔑</Text>
            </View>
            <Text style={styles.cardTitle}>Have a Group Code?</Text>
            <Text style={styles.cardSubtitle}>
              Ask your friend or roommate for the 6-character code from their Pennywise group card.
            </Text>

            <CustomInput
              label="Group Join Code"
              placeholder="e.g. X7K9P2"
              value={joinCode}
              onChangeText={(text) => {
                setJoinCode(text.toUpperCase());
                setVerifiedGroup(null);
                if (errorMessage) setErrorMessage(null);
              }}
              autoCapitalize="characters"
              maxLength={10}
              autoCorrect={false}
            />

            {!verifiedGroup ? (
              <CustomButton
                title={isAuthenticated ? 'Join Group' : 'Verify Code & Continue'}
                size="lg"
                variant="primary"
                fullWidth
                loading={loading}
                disabled={loading}
                onPress={handleJoinOrValidate}
                style={styles.primaryBtn}
              />
            ) : (
              /* Unauthenticated User Verified Preview */
              <View style={styles.verifiedBox}>
                <View style={styles.verifiedBadge}>
                  <Text style={styles.verifiedBadgeText}>✓ GROUP FOUND</Text>
                </View>
                <Text style={styles.verifiedName}>{verifiedGroup.name}</Text>
                <Text style={styles.verifiedMeta}>
                  {verifiedGroup.membersCount}{' '}
                  {verifiedGroup.membersCount === 1 ? 'member' : 'members'} •{' '}
                  {verifiedGroup.category}
                </Text>

                <Text style={styles.authPrompt}>
                  Sign in or create an account to automatically join this group:
                </Text>

                <CustomButton
                  title="Create Account & Join"
                  size="lg"
                  variant="primary"
                  fullWidth
                  onPress={() => navigation.navigate('Register')}
                  style={styles.authActionBtn}
                />

                <CustomButton
                  title="I Already Have an Account (Sign In)"
                  size="md"
                  variant="secondary"
                  fullWidth
                  onPress={() => navigation.navigate('Login')}
                />
              </View>
            )}
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: moderateScale(16),
    paddingBottom: moderateScale(40),
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerLight,
    borderRadius: spacing.borderRadius.md,
    paddingHorizontal: moderateScale(12),
    paddingVertical: moderateScale(10),
    marginBottom: moderateScale(14),
  },
  errorIcon: {
    fontSize: moderateScale(16),
    marginRight: moderateScale(8),
  },
  errorText: {
    ...typography.bodySmallBold,
    color: colors.dangerDark,
    flex: 1,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: spacing.borderRadius.xl,
    padding: moderateScale(22),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  heroIconCircle: {
    width: moderateScale(60),
    height: moderateScale(60),
    borderRadius: moderateScale(30),
    backgroundColor: colors.secondarySubtle,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: moderateScale(12),
  },
  heroEmoji: {
    fontSize: moderateScale(28),
  },
  cardTitle: {
    ...typography.h3,
    color: colors.text,
    textAlign: 'center',
  },
  cardSubtitle: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: moderateScale(4),
    marginBottom: moderateScale(20),
    lineHeight: moderateScale(18),
  },
  primaryBtn: {
    marginTop: moderateScale(6),
  },
  verifiedBox: {
    marginTop: moderateScale(12),
    backgroundColor: colors.secondaryGhost,
    borderRadius: spacing.borderRadius.lg,
    padding: moderateScale(16),
    borderWidth: 1,
    borderColor: colors.borderPurple,
  },
  verifiedBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.successSoft,
    borderRadius: spacing.borderRadius.xs,
    paddingHorizontal: moderateScale(8),
    paddingVertical: moderateScale(3),
    marginBottom: moderateScale(8),
  },
  verifiedBadgeText: {
    ...typography.caption,
    color: colors.successDark,
    fontWeight: '700',
  },
  verifiedName: {
    ...typography.h3,
    color: colors.text,
  },
  verifiedMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    textTransform: 'capitalize',
    marginTop: moderateScale(2),
    marginBottom: moderateScale(12),
  },
  authPrompt: {
    ...typography.bodySmall,
    color: colors.primaryDark,
    fontWeight: '500',
    marginBottom: moderateScale(12),
  },
  authActionBtn: {
    marginBottom: moderateScale(10),
  },
});

export default JoinGroupScreen;
