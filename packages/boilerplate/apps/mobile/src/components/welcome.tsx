import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../lib/theme';
import { messages } from '../i18n';

export interface WelcomeProps {
  title?: string;
  description?: string;
}

export function Welcome({
  title = messages.welcome.title,
  description = messages.welcome.description,
}: WelcomeProps) {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>{messages.welcome.eyebrow}</Text>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}

const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: {
      flex: 1,
      justifyContent: 'center',
      padding: 28,
      backgroundColor: colors.background,
      gap: 16,
    },
    eyebrow: {
      color: colors.accent,
      fontSize: 12,
      fontWeight: '700',
      letterSpacing: 2,
    },
    title: {
      color: colors.text,
      fontSize: 36,
      fontWeight: '700',
    },
    description: {
      color: colors.muted,
      fontSize: 18,
      lineHeight: 28,
    },
  });
