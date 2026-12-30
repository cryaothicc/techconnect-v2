import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

export const THEME_STORAGE_KEY = 'techconnect-theme';

export const themeInitScript =
  "try{var t=localStorage.getItem('techconnect-theme');document.documentElement.classList.toggle('dark',t==='dark');}catch(e){}";

type ThemeContextValue = {
  dark: boolean;
  setTheme: (nextDark: boolean) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  dark: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function readStoredDark(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
  } catch {
    return document.documentElement.classList.contains('dark');
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false);

  const applyTheme = useCallback((nextDark: boolean) => {
    document.documentElement.classList.toggle('dark', nextDark);
    try {
      window.localStorage.setItem(
        THEME_STORAGE_KEY,
        nextDark ? 'dark' : 'light',
      );
    } catch {
      // Ignore storage access restrictions in private contexts.
    }
    setDark(nextDark);
  }, []);

  useEffect(() => {
    const initialDark = readStoredDark();
    document.documentElement.classList.toggle('dark', initialDark);
    setDark(initialDark);

    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const nextDark = event.newValue === 'dark';
      document.documentElement.classList.toggle('dark', nextDark);
      setDark(nextDark);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleTheme = useCallback(() => {
    applyTheme(!dark);
  }, [applyTheme, dark]);

  return (
    <ThemeContext.Provider value={{ dark, setTheme: applyTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
