import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';
import CustomButton from '../../components/common/CustomButton';
import CustomInput from '../../components/common/CustomInput';
import Header from '../../components/common/Header';
import { useAuth } from '../../hooks/useAuth';
import { isValidEmail } from '../../utils/validators';

/**
 * Fintech Branded LoginScreen
 * Connects directly to backend POST /api/auth/login via Axios in AuthContext.
 * Features:
 * - Email & Password inputs with visibility toggle
 * - Client-side validation & error banners
 * - ActivityIndicator loading state on submit button
 * - Instant transition to HomeScreen on successful login
 * - Secure token storage via Expo SecureStore
 * - Navigation links to Register and ForgotPassword
 */
export const LoginScreen = ({ navigation }) => {
  const { login, loginDemo, pendingJoinCode } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const handleLogin = async () => {
    setErrorMessage(null);

    // 1. Client-side input validation
    if (!email.trim()) {
      setErrorMessage('Please enter your email address');
      return;
    }

    if (!isValidEmail(email)) {
      setErrorMessage('Please enter a valid email address');
      return;
    }

    if (!password) {
      setErrorMessage('Please enter your password');
      return;
    }

    // 2. Submit credentials to backend API via Axios
    try {
      setLoading(true);
      await login(email, password);
      // On success, AuthContext updates state, automatically navigating to Home
    } catch (err) {
      console.error('[LoginScreen] Login error:', err);
      const serverMessage =
        err.message || 'Invalid email address or password. Please try again.';
      setErrorMessage(serverMessage);
      Alert.alert('Sign In Failed', serverMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async () => {
    try {
      setDemoLoading(true);
      await loginDemo();
    } catch (err) {
      Alert.alert('Demo Error', err.message);
    } finally {
      setDemoLoading(false);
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
          title=""
          showBack={navigation.canGoBack()}
          onBack={() => navigation.goBack()}
          transparent
        />

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Title Area */}
          <View style={styles.titleSection}>
            <View style={styles.badgePill}>
              <Text style={styles.badgeText}>SECURE ACCESS</Text>
            </View>
            <Text style={styles.title}>Welcome back 👋</Text>
            <Text style={styles.subtitle}>
              Log in to manage your shared expenses, track group balances, and settle up.
            </Text>
          </View>

          {/* Pending Join Code Banner */}
          {pendingJoinCode ? (
            <View style={styles.pendingJoinBanner}>
              <Text style={styles.pendingJoinText}>
                🔑 Sign in to automatically join group ({pendingJoinCode})
              </Text>
            </View>
          ) : null}

          {/* Inline Error Banner */}
          {errorMessage ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerIcon}>⚠️</Text>
              <Text style={styles.errorBannerText}>{errorMessage}</Text>
            </View>
          ) : null}

          {/* Input Form */}
          <View style={styles.formCard}>
            <CustomInput
              label="Email Address"
              placeholder="e.g. alex@example.com"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (errorMessage) setErrorMessage(null);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            <CustomInput
              label="Password"
              placeholder="Enter your password"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (errorMessage) setErrorMessage(null);
              }}
              secureTextEntry
            />

            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => navigation.navigate('ForgotPassword')}
              style={styles.forgotBtn}
            >
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>

            <CustomButton
              title="Sign In"
              size="lg"
              variant="primary"
              fullWidth
              loading={loading}
              disabled={loading}
              onPress={handleLogin}
              style={styles.signInBtn}
            />

            {/* Quick Demo Mode Button */}
            <CustomButton
              title="⚡ Instant Demo Sign-In"
              size="md"
              variant="secondary"
              fullWidth
              loading={demoLoading}
              disabled={loading || demoLoading}
              onPress={handleQuickDemo}
              style={styles.demoBtn}
            />
          </View>

          {/* Social / Alternative divider */}
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or continue with</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.socialRow}>
            <TouchableOpacity
              style={styles.socialBtn}
              activeOpacity={0.8}
              onPress={() => handleQuickDemo()}
            >
              <Text style={styles.socialIcon}>🍏</Text>
              <Text style={styles.socialText}>Apple</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.socialBtn}
              activeOpacity={0.8}
              onPress={() => handleQuickDemo()}
            >
              <Text style={styles.socialIcon}>🌐</Text>
              <Text style={styles.socialText}>Google</Text>
            </TouchableOpacity>
          </View>

          {/* Bottom Switch Link */}
          <View style={styles.footerLinkRow}>
            <Text style={styles.footerPrompt}>Don't have an account? </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Register')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.footerLink}>Create One</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => navigation.navigate('JoinGroup')}
            style={styles.joinCodeLinkBtn}
          >
            <Text style={styles.joinCodeLinkText}>
              🔑 Have a group join code? Join a Group
            </Text>
          </TouchableOpacity>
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
    backgroundColor: colors.white,
  },
  scrollContent: {
    paddingHorizontal: moderateScale(22),
    paddingBottom: moderateScale(36),
  },
  titleSection: {
    marginTop: moderateScale(8),
    marginBottom: moderateScale(20),
  },
  badgePill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.secondarySubtle,
    borderRadius: spacing.borderRadius.xs,
    paddingHorizontal: moderateScale(10),
    paddingVertical: moderateScale(3),
    marginBottom: moderateScale(8),
  },
  badgeText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  title: {
    ...typography.h1,
    color: colors.text,
    fontSize: moderateScale(30),
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: moderateScale(6),
    lineHeight: moderateScale(22),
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
    marginBottom: moderateScale(16),
  },
  errorBannerIcon: {
    fontSize: moderateScale(16),
    marginRight: moderateScale(8),
  },
  errorBannerText: {
    ...typography.bodySmallBold,
    color: colors.dangerDark,
    flex: 1,
  },
  formCard: {
    backgroundColor: colors.white,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginBottom: moderateScale(20),
    marginTop: -moderateScale(6),
  },
  forgotText: {
    ...typography.bodySmallBold,
    color: colors.primary,
  },
  signInBtn: {
    marginBottom: moderateScale(10),
  },
  demoBtn: {
    marginBottom: moderateScale(10),
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: moderateScale(20),
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.borderLight,
  },
  dividerText: {
    ...typography.caption,
    color: colors.textMuted,
    marginHorizontal: moderateScale(12),
  },
  socialRow: {
    flexDirection: 'row',
    gap: moderateScale(12),
    marginBottom: moderateScale(24),
  },
  socialBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: spacing.borderRadius.md,
    paddingVertical: moderateScale(12),
  },
  socialIcon: {
    fontSize: moderateScale(18),
    marginRight: moderateScale(8),
  },
  socialText: {
    ...typography.buttonSmall,
    color: colors.text,
  },
  footerLinkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: moderateScale(8),
  },
  footerPrompt: {
    ...typography.body,
    color: colors.textSecondary,
  },
  footerLink: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  pendingJoinBanner: {
    backgroundColor: colors.secondarySubtle,
    borderRadius: spacing.borderRadius.md,
    padding: moderateScale(12),
    marginBottom: moderateScale(14),
    borderWidth: 1,
    borderColor: colors.borderPurple,
  },
  pendingJoinText: {
    ...typography.bodySmallBold,
    color: colors.primaryDark,
    textAlign: 'center',
  },
  joinCodeLinkBtn: {
    marginTop: moderateScale(18),
    alignItems: 'center',
    paddingVertical: moderateScale(8),
  },
  joinCodeLinkText: {
    ...typography.bodySmallBold,
    color: colors.primary,
  },
});

export default LoginScreen;
