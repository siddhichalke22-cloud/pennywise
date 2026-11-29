import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  StatusBar,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Header from '../../components/common/Header';
import CustomInput from '../../components/common/CustomInput';
import CustomButton from '../../components/common/CustomButton';
import OfflineNotice from '../../components/common/OfflineNotice';
import { useGroups } from '../../hooks/useGroups';
import { useNetwork } from '../../hooks/useNetwork';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';

const CATEGORIES = [
  { id: 'trip', label: 'Trip', emoji: '✈️' },
  { id: 'home', label: 'Home', emoji: '🏠' },
  { id: 'couple', label: 'Couple', emoji: '💕' },
  { id: 'other', label: 'Other', emoji: '🧾' },
];

export const CreateGroupScreen = ({ navigation }) => {
  const { createNewGroup } = useGroups();
  const { requireOnline, isOffline } = useNetwork();

  const [name, setName] = useState('');
  const [category, setCategory] = useState('trip');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const handleCreate = async () => {
    setErrorMessage(null);

    if (!requireOnline('create a new group')) return;

    if (!name.trim()) {
      setErrorMessage('Please enter a group name.');
      return;
    }

    if (name.trim().length < 2) {
      setErrorMessage('Group name must be at least 2 characters long.');
      return;
    }

    try {
      setLoading(true);
      const createdGroup = await createNewGroup({
        name: name.trim(),
        description: description.trim(),
        category,
      });

      const joinCodeText = createdGroup?.joinCode
        ? `\n\nShare Join Code: ${createdGroup.joinCode}`
        : '';

      Alert.alert(
        'Group Created! 🎉',
        `"${createdGroup?.name || name.trim()}" is ready.${joinCodeText}`,
        [{ text: 'Done', onPress: () => navigation.goBack() }]
      );
    } catch (err) {
      const msg = err.message || 'Failed to create group. Please try again.';
      setErrorMessage(msg);
      Alert.alert('Creation Failed', msg);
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
          title="Create Group"
          subtitle={
            isOffline
              ? 'Internet required to create groups'
              : 'Shared expense ledger'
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
            <CustomInput
              label="Group Name"
              placeholder="e.g. Hawaii Summer Trip, Apartment 402"
              value={name}
              onChangeText={(text) => {
                setName(text);
                if (errorMessage) setErrorMessage(null);
              }}
              autoCapitalize="words"
            />

            {/* Category Selector Pills */}
            <Text style={styles.sectionLabel}>Category</Text>
            <View style={styles.categoryRow}>
              {CATEGORIES.map((cat) => {
                const isSelected = category === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    activeOpacity={0.8}
                    onPress={() => setCategory(cat.id)}
                    style={[
                      styles.categoryPill,
                      isSelected && styles.categoryPillSelected,
                    ]}
                  >
                    <Text style={styles.categoryEmoji}>{cat.emoji}</Text>
                    <Text
                      style={[
                        styles.categoryText,
                        isSelected && styles.categoryTextSelected,
                      ]}
                    >
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <CustomInput
              label="Description (Optional)"
              placeholder="e.g. Shared expenses for hotel, rental car & meals"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              containerStyle={{ marginTop: moderateScale(10) }}
            />

            <View style={styles.infoNote}>
              <Text style={styles.infoNoteIcon}>🔑</Text>
              <Text style={styles.infoNoteText}>
                A unique short join code will be generated automatically so friends can join your group.
              </Text>
            </View>

            <CustomButton
              title="Create Group"
              size="lg"
              variant="primary"
              fullWidth
              loading={loading}
              disabled={loading}
              onPress={handleCreate}
              style={styles.btn}
            />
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
    padding: moderateScale(20),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...spacing.shadows.subtle,
  },
  sectionLabel: {
    ...typography.label,
    color: colors.text,
    marginBottom: moderateScale(8),
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: moderateScale(8),
    marginBottom: moderateScale(12),
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: spacing.borderRadius.full,
    paddingHorizontal: moderateScale(12),
    paddingVertical: moderateScale(8),
  },
  categoryPillSelected: {
    backgroundColor: colors.secondarySubtle,
    borderColor: colors.primary,
  },
  categoryEmoji: {
    fontSize: moderateScale(15),
    marginRight: moderateScale(6),
  },
  categoryText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  categoryTextSelected: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  infoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.secondaryGhost,
    borderRadius: spacing.borderRadius.md,
    padding: moderateScale(12),
    marginBottom: moderateScale(16),
    borderWidth: 1,
    borderColor: colors.borderPurple,
  },
  infoNoteIcon: {
    fontSize: moderateScale(16),
    marginRight: moderateScale(8),
  },
  infoNoteText: {
    ...typography.caption,
    color: colors.primaryDark,
    flex: 1,
    lineHeight: moderateScale(17),
  },
  btn: {
    marginTop: moderateScale(8),
  },
});

export default CreateGroupScreen;
