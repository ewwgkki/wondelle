import { Link } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';

/**
 * Top-right entry point into the Account/Settings/About menu, shared by the
 * three tab screens (none of which have a common header component today).
 */
export function MenuButton() {
  return (
    <Link href="/menu" asChild>
      <Pressable hitSlop={12}>
        <ThemedText type="title" style={styles.icon}>
          ☰
        </ThemedText>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  icon: {
    fontSize: 22,
  },
});
