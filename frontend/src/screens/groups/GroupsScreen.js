import React, { useEffect } from 'react';
import { View, FlatList, StyleSheet, StatusBar } from 'react-native';
import Header from '../../components/common/Header';
import CustomButton from '../../components/common/CustomButton';
import GroupCard from '../../components/group/GroupCard';
import EmptyState from '../../components/common/EmptyState';
import OfflineNotice from '../../components/common/OfflineNotice';
import { useGroups } from '../../hooks/useGroups';
import { useNetwork } from '../../hooks/useNetwork';
import colors from '../../theme/colors';
import { moderateScale } from '../../utils/responsive';

export const GroupsScreen = ({ navigation }) => {
  const { groups, loading, lastSynchronized, isOffline, fetchGroups } = useGroups();
  const { requireOnline } = useNetwork();

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const handleJoin = () => {
    if (!requireOnline('join a group')) return;
    navigation.navigate('JoinGroup');
  };

  const handleCreate = () => {
    if (!requireOnline('create a group')) return;
    navigation.navigate('CreateGroup');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <Header
        title="Your Groups"
        subtitle={
          isOffline
            ? 'Offline Mode (Read-Only)'
            : 'Shared expense communities'
        }
        rightAction={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <CustomButton
              title="🔑 Join"
              size="sm"
              variant="secondary"
              onPress={handleJoin}
            />
            <CustomButton
              title="+ New"
              size="sm"
              variant="primary"
              onPress={handleCreate}
            />
          </View>
        }
      />

      {/* Offline Mode Indicator */}
      <OfflineNotice lastSynchronized={lastSynchronized} />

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
              icon={isOffline ? '⚡' : '👥'}
              title={isOffline ? 'No cached groups found' : 'No groups yet'}
              description={
                isOffline
                  ? 'Connect to the internet to load and sync your groups.'
                  : 'Create a group for your trip, apartment, or dinner club to start splitting bills.'
              }
              actionTitle={isOffline ? undefined : '+ Create First Group'}
              onAction={isOffline ? undefined : handleCreate}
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
