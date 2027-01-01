import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { flushSync } from 'react-dom';

export const THEME_STORAGE_KEY = 'techconnect-theme';

export const themeInitScript =
  "try{var t=localStorage.getItem('techconnect-theme');document.documentElement.classList.toggle('dark',t==='dark');}catch(e){}";

export type ThemeToggleEvent = {
  currentTarget?: EventTarget | null;
};

type ThemeContextValue = {
  dark: boolean;
  setTheme: (nextDark: boolean) => void;
  toggleTheme: (event?: ThemeToggleEvent) => void;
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

  const toggleTheme = useCallback(
    (event?: ThemeToggleEvent) => {
      const nextDark = !dark;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
        };
      };
      const reduceMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (!doc.startViewTransition || reduceMotion) {
        applyTheme(nextDark);
        return;
      }

      let x = window.innerWidth / 2;
      let y = 32;
      const el = event?.currentTarget;
      if (el instanceof HTMLElement) {
        const rect = el.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );

      document.documentElement.classList.add('tc-theme-transitioning');
      const transition = doc.startViewTransition(() => {
        flushSync(() => {
          applyTheme(nextDark);
        });
      });
      void transition.ready.then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 420,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      });
      void transition.finished.finally(() => {
        document.documentElement.classList.remove('tc-theme-transitioning');
      });
    },
    [applyTheme, dark],
  );

  return (
    <ThemeContext.Provider value={{ dark, setTheme: applyTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
