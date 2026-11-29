import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemePreference = 'system' | 'light' | 'dark';

const palettes = {
  light: {
    background: '#f6f8fb',
    surface: '#ffffff',
    text: '#182237',
    muted: '#526078',
    accent: '#3857a6',
    button: '#3857a6',
    border: '#6b7890',
    error: '#a02121',
    selected: '#e2eafa',
  },
  dark: {
    background: '#151d2b',
    surface: '#202d41',
    text: '#e6edfa',
    muted: '#b4c3db',
    accent: '#adc6ff',
    button: '#4165b0',
    border: '#7b8faa',
    error: '#ffaaaa',
    selected: '#30486e',
  },
};

const ThemeContext = createContext<{
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
} | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const [preference, updatePreference] = useState<ThemePreference>('system');
  const [ready, setReady] = useState(false);
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem('ui-mode')
      .then((value) => {
        if (active && (value === 'light' || value === 'dark'))
          updatePreference(value);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  function setPreference(value: ThemePreference) {
    updatePreference(value);
    // Serialize rapid changes so an older write cannot win on the next launch.
    writes.current = writes.current
      .then(() =>
        value === 'system'
          ? AsyncStorage.removeItem('ui-mode')
          : AsyncStorage.setItem('ui-mode', value),
      )
      .catch(() => {});
  }
  return (
    <ThemeContext.Provider value={{ preference, setPreference }}>
      {ready ? children : null}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const system = useColorScheme();
  const context = useContext(ThemeContext);
  const preference = context?.preference ?? 'system';
  const mode =
    preference === 'system'
      ? system === 'dark'
        ? 'dark'
        : 'light'
      : preference;
  return { ...context, preference, mode, colors: palettes[mode] };
}
