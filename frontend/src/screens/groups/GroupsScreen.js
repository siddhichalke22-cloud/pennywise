import React, { useEffect } from 'react';
import { View, FlatList, StyleSheet, StatusBar } from 'react-native';
import Header from '../../components/common/Header';
import CustomButton from '../../components/common/CustomButton';
import GroupCard from '../../components/group/GroupCard';
import EmptyState from '../../components/common/EmptyState';
import { useGroups } from '../../hooks/useGroups';
import colors from '../../theme/colors';
import { moderateScale } from '../../utils/responsive';

export const GroupsScreen = ({ navigation }) => {
  const { groups, loading, fetchGroups } = useGroups();

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <Header
        title="Your Groups"
        subtitle="Shared expense communities"
        rightAction={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <CustomButton
              title="🔑 Join"
              size="sm"
              variant="secondary"
              onPress={() => navigation.navigate('JoinGroup')}
            />
            <CustomButton
              title="+ New"
              size="sm"
              variant="primary"
              onPress={() => navigation.navigate('CreateGroup')}
            />
          </View>
        }
      />
      <FlatList
        data={groups}
        keyExtractor={(item) => item._id || item.id}
        refreshing={loading}
        onRefresh={fetchGroups}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <GroupCard
            group={item}
            onPress={() =>
              navigation.navigate('GroupDetail', {
                groupId: item._id || item.id,
                groupName: item.name,
              })
            }
          />
        )}
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              icon="👥"
              title="No groups yet"
              description="Create a group for your trip, apartment, or dinner club to start splitting bills."
              actionTitle="+ Create First Group"
              onAction={() => navigation.navigate('CreateGroup')}
            />
          ) : null
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  list: {
    padding: moderateScale(16),
    flexGrow: 1,
  },
});

export default GroupsScreen;
