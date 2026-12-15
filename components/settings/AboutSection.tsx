import { Alert, Linking, Pressable, Text, View } from 'react-native';
import { MenuRow } from '@/components/ui';
import { spacing } from '@/lib/theme';
import { settingsStyles as styles } from './settings-styles';

const KOFI_URL = 'https://ko-fi.com/128bit';

/** The tip jar and the data credits, at the foot of Settings. */
export function AboutSection() {
  return (
    <>
      {/* A tip jar, nothing more: every feature stays free whether or not anyone uses it. */}
      <Pressable
        style={[styles.charCard, { marginTop: spacing.lg }]}
        onPress={() =>
          void Linking.openURL(KOFI_URL).catch(() =>
            Alert.alert('Could not open the browser', `The page is ${KOFI_URL}`)
          )
        }
        accessibilityRole="link"
        accessibilityLabel="Buy me a Ko-fi"
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.aiTitle}>Buy me a Ko-fi ☕</Text>
          <Text style={styles.muted}>Like the app? A tip helps keep it going. Optional — everything here stays free →</Text>
        </View>
      </Pressable>

      <MenuRow
        icon="ⓘ"
        name="About & data licences"
        sub="USDA, Canadian Nutrient File, Open Food Facts, free-exercise-db"
        href="/settings/about"
      />
    </>
  );
}
