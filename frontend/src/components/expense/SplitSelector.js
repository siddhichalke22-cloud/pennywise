import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import colors from '../../theme/colors';
import spacing from '../../theme/spacing';
import typography from '../../theme/typography';
import { moderateScale } from '../../utils/responsive';
import { SPLIT_TYPES } from '../../utils/constants';

export const SplitSelector = ({ selectedType, onSelectType }) => {
  const options = [
    { label: 'Equal Split (=)', value: SPLIT_TYPES.EQUAL },
    { label: 'Unequal Split ($)', value: SPLIT_TYPES.UNEQUAL },
  ];

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Split Type</Text>
      <View style={styles.buttonRow}>
        {options.map((opt) => {
          const isSelected = selectedType === opt.value;
          return (
            <TouchableOpacity
              key={opt.value}
              activeOpacity={0.8}
              style={[
                styles.optionButton,
                isSelected && styles.optionSelected,
              ]}
              onPress={() => onSelectType(opt.value)}
            >
              <Text
                style={[
                  styles.optionText,
                  isSelected && styles.optionTextSelected,
                ]}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: moderateScale(10),
  },
  label: {
    ...typography.label,
    color: colors.text,
    marginBottom: moderateScale(6),
  },
  buttonRow: {
    flexDirection: 'row',
    backgroundColor: colors.backgroundAlt,
    borderRadius: spacing.borderRadius.md,
    padding: moderateScale(4),
  },
  optionButton: {
    flex: 1,
    paddingVertical: moderateScale(10),
    alignItems: 'center',
    borderRadius: spacing.borderRadius.sm,
  },
  optionSelected: {
    backgroundColor: colors.white,
    ...spacing.shadows.subtle,
  },
  optionText: {
    ...typography.bodySmallBold,
    color: colors.textSecondary,
  },
  optionTextSelected: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
});

export default SplitSelector;
