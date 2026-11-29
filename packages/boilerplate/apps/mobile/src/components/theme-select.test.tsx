import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeProvider, useTheme } from '../lib/theme';
import { ThemeSelect } from './theme-select';
import { Text, TextInput } from './themed-controls';

// The RN preset otherwise replaces this subscription hook with a constant light mock.
jest.unmock('react-native/Libraries/Utilities/useColorScheme');

function Preview() {
  const { mode } = useTheme();
  return (
    <>
      <ThemeSelect />
      <Text>{mode} preview</Text>
      <TextInput accessibilityLabel="Example input" />
    </>
  );
}

beforeEach(async () => {
  jest.restoreAllMocks();
  await AsyncStorage.clear();
  jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('dark');
});

test('restores, changes and persists the native choice independently of system appearance', async () => {
  await AsyncStorage.setItem('ui-mode', 'light');
  await render(
    <ThemeProvider>
      <Preview />
    </ThemeProvider>,
  );
  expect(await screen.findByText('light preview')).toBeVisible();
  expect(
    screen.getByRole('radio', { name: 'Light', checked: true }),
  ).toBeVisible();
  await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
  expect(screen.getByText('dark preview')).toBeVisible();
  expect(screen.getByLabelText('Example input')).toHaveProp(
    'keyboardAppearance',
    'dark',
  );
  await waitFor(async () =>
    expect(await AsyncStorage.getItem('ui-mode')).toBe('dark'),
  );
  await screen.unmount();
  await render(
    <ThemeProvider>
      <Preview />
    </ThemeProvider>,
  );
  expect(await screen.findByText('dark preview')).toBeVisible();
  await fireEvent.press(screen.getByRole('radio', { name: 'System' }));
  await waitFor(async () =>
    expect(await AsyncStorage.getItem('ui-mode')).toBeNull(),
  );
});

test('invalid preferences default to system and track live native appearance changes', async () => {
  await AsyncStorage.setItem('ui-mode', 'invalid');
  const listeners = new Set<
    (preferences: { colorScheme: 'light' | 'dark' }) => void
  >();
  jest.spyOn(Appearance, 'addChangeListener').mockImplementation((listener) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) };
  });
  await render(
    <ThemeProvider>
      <Preview />
    </ThemeProvider>,
  );
  expect(await screen.findByText('dark preview')).toBeVisible();
  expect(
    screen.getByRole('radio', { name: 'System', checked: true }),
  ).toBeVisible();
  jest.mocked(Appearance.getColorScheme).mockReturnValue('light');
  await act(() => {
    listeners.forEach((listener) => listener({ colorScheme: 'light' }));
  });
  expect(screen.getByText('light preview')).toBeVisible();
  await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
  await act(() => {
    listeners.forEach((listener) => listener({ colorScheme: 'light' }));
  });
  expect(screen.getByText('dark preview')).toBeVisible();
});

test('storage failure does not block rendering or in-memory theme changes', async () => {
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValue(new Error('Denied'));
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValue(new Error('Denied'));
  await render(
    <ThemeProvider>
      <Preview />
    </ThemeProvider>,
  );
  expect(await screen.findByText('dark preview')).toBeVisible();
  await fireEvent.press(screen.getByRole('radio', { name: 'Light' }));
  expect(screen.getByText('light preview')).toBeVisible();
});
