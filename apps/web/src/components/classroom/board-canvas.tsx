import type {
  ExcalidrawImperativeAPI,
  ExcalidrawInitialDataState,
} from '@excalidraw/excalidraw/types';
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  GridFourIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import type { ClassroomBoard } from '@techconnect/contracts';
import {
  type ComponentType,
  type MutableRefObject,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useTheme } from '../../lib/theme';
import { Button } from '../ui/button';

type Scene = { elements: Record<string, unknown>[]; grid: boolean };
type ExcalidrawComponent = ComponentType<{
  excalidrawAPI?: (api: ExcalidrawImperativeAPI) => void;
  initialData?: ExcalidrawInitialDataState | null;
  viewModeEnabled?: boolean;
  gridModeEnabled?: boolean;
  theme?: 'light' | 'dark';
  UIOptions?: Record<string, unknown>;
  onChange?: (
    elements: readonly { type: string; [key: string]: unknown }[],
    appState: { gridModeEnabled?: boolean },
  ) => void;
}>;

const allowedElementTypes = new Set([
  'rectangle',
  'ellipse',
  'diamond',
  'arrow',
  'line',
  'freedraw',
  'text',
  'frame',
  'selection',
]);

export default function BoardCanvas({
  initial,
  readOnly,
  save,
  load,
  reloadRef,
}: {
  initial: ClassroomBoard;
  readOnly: boolean;
  save: (scene: Scene, version: number) => Promise<number>;
  load: () => Promise<ClassroomBoard>;
  reloadRef?: MutableRefObject<(() => Promise<void>) | null>;
}) {
  const { dark } = useTheme();
  const [ExcalidrawComp, setExcalidrawComp] =
    useState<ExcalidrawComponent | null>(null);
  const api = useRef<ExcalidrawImperativeAPI | null>(null);
  const version = useRef(initial.version);
  const scene = useRef<Scene>({
    elements: initial.elements,
    grid: initial.grid,
  });
  const history = useRef<Scene[]>([]);
  const redo = useRef<Scene[]>([]);
  const dirty = useRef(false);
  const saving = useRef(false);
  const mountedChanges = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [grid, setGrid] = useState(initial.grid);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [notice, setNotice] = useState('');
  const saveRef = useRef(save);
  const loadRef = useRef(load);
  saveRef.current = save;
  loadRef.current = load;

  function showNotice(text: string, autoHideMs?: number) {
    if (noticeTimer.current) {
      clearTimeout(noticeTimer.current);
      noticeTimer.current = null;
    }
    setNotice(text);
    if (autoHideMs) {
      noticeTimer.current = setTimeout(() => {
        setNotice('');
      }, autoHideMs);
    }
  }

  function syncHistoryFlags() {
    setCanUndo(history.current.length > 0);
    setCanRedo(redo.current.length > 0);
  }

  useEffect(() => {
    let active = true;
    void Promise.all([
      import('@excalidraw/excalidraw'),
      import('@excalidraw/excalidraw/index.css'),
    ]).then(([mod]) => {
      if (active)
        setExcalidrawComp(() => mod.Excalidraw as ExcalidrawComponent);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (readOnly && timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      dirty.current = false;
    }
  }, [readOnly]);

  async function flush() {
    if (!dirty.current || saving.current) return;
    const snapshot = scene.current;
    saving.current = true;
    try {
      version.current = await saveRef.current(snapshot, version.current);
      dirty.current = scene.current !== snapshot;
      showNotice(
        dirty.current ? 'Saving…' : 'Saved.',
        dirty.current ? undefined : 2600,
      );
      if (dirty.current) timer.current = setTimeout(() => void flush(), 700);
    } catch {
      showNotice(
        'Save failed or another participant changed the board. Reload to resolve.',
      );
    } finally {
      saving.current = false;
    }
  }
  function change(next: Scene, record = true) {
    if (readOnly || JSON.stringify(next) === JSON.stringify(scene.current))
      return;
    if (record) {
      history.current.push(scene.current);
      if (history.current.length > 50) history.current.shift();
      redo.current = [];
      syncHistoryFlags();
    }
    scene.current = next;
    dirty.current = true;
    showNotice('Saving…');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 700);
  }
  function apply(next: Scene) {
    setGrid(next.grid);
    api.current?.updateScene({
      elements: next.elements as never,
      appState: { gridModeEnabled: next.grid },
    });
  }
  function undo() {
    const previous = history.current.pop();
    if (!previous) return;
    redo.current.push(scene.current);
    syncHistoryFlags();
    change(previous, false);
    apply(previous);
  }
  function redoChange() {
    const next = redo.current.pop();
    if (!next) return;
    history.current.push(scene.current);
    syncHistoryFlags();
    change(next, false);
    apply(next);
  }
  async function reload() {
    try {
      const board = await loadRef.current();
      if (timer.current) clearTimeout(timer.current);
      version.current = board.version;
      dirty.current = false;
      history.current = [];
      redo.current = [];
      syncHistoryFlags();
      scene.current = { elements: board.elements, grid: board.grid };
      apply(scene.current);
      showNotice('Reloaded.', 2400);
    } catch {
      showNotice('Could not reload.', 3600);
    }
  }

  useEffect(() => {
    if (reloadRef) reloadRef.current = reload;
    return () => {
      if (reloadRef) reloadRef.current = null;
    };
  });

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  return (
    <section
      className="tc-board-stage relative h-full w-full overflow-hidden p-2 sm:p-3"
      aria-label="Whiteboard"
    >
      {notice ? (
        <div
          role="status"
          className="pointer-events-none fixed bottom-20 left-4 z-40 inline-flex items-center gap-2 rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)]/95 px-3 py-1.5 text-xs font-medium text-[var(--tc-ink)] shadow-lg backdrop-blur-sm animate-in fade-in slide-in-from-bottom-1 duration-150 motion-reduce:animate-none lg:bottom-5"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          <span>{notice}</span>
        </div>
      ) : (
        <p role="status" className="sr-only" />
      )}

      <div className="h-full w-full overflow-hidden rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-surface)] shadow-sm">
        {ExcalidrawComp ? (
          <ExcalidrawComp
            excalidrawAPI={(value) => {
              api.current = value;
            }}
            initialData={{
              elements:
                initial.elements as unknown as ExcalidrawInitialDataState['elements'],
              appState: { gridModeEnabled: initial.grid },
            }}
            theme={dark ? 'dark' : 'light'}
            viewModeEnabled={readOnly}
            gridModeEnabled={grid}
            UIOptions={{
              tools: { image: false },
              canvasActions: {
                loadScene: false,
                saveToActiveFile: false,
                export: false,
                toggleTheme: false,
              },
            }}
            onChange={(elements, state) => {
              mountedChanges.current += 1;
              if (mountedChanges.current === 1 && initial.elements.length > 0)
                return;
              const safe = elements
                .filter((e) => allowedElementTypes.has(e.type))
                .map((e) => ({ ...e, link: null }));
              change({
                elements: safe,
                grid: Boolean(state.gridModeEnabled),
              });
            }}
          />
        ) : (
          <div className="grid h-full place-items-center text-sm text-[var(--tc-muted)]">
            Loading whiteboard…
          </div>
        )}
      </div>

      {!readOnly && (
        <div
          role="toolbar"
          aria-label="Whiteboard controls"
          className="absolute bottom-16 left-1/2 z-20 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-0.5 rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)]/95 p-1 shadow-[var(--tc-shadow)] backdrop-blur-sm sm:bottom-4 sm:gap-1"
        >
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!canUndo}
            onClick={undo}
            className="h-8 gap-1 whitespace-nowrap px-2 text-xs sm:px-2.5"
          >
            <ArrowCounterClockwiseIcon
              className="h-3.5 w-3.5 shrink-0"
              weight="regular"
            />
            <span>Undo</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!canRedo}
            onClick={redoChange}
            className="h-8 gap-1 whitespace-nowrap px-2 text-xs sm:px-2.5"
          >
            <ArrowClockwiseIcon
              className="h-3.5 w-3.5 shrink-0"
              weight="regular"
            />
            <span>Redo</span>
          </Button>
          <span
            aria-hidden="true"
            className="mx-0.5 h-4 w-px shrink-0 bg-[var(--tc-border)]"
          />
          <Button
            type="button"
            size="sm"
            variant={grid ? 'default' : 'ghost'}
            onClick={() => {
              const next = { ...scene.current, grid: !scene.current.grid };
              change(next);
              apply(next);
            }}
            className="h-8 gap-1 whitespace-nowrap px-2 text-xs sm:px-2.5"
          >
            <GridFourIcon className="h-3.5 w-3.5 shrink-0" weight="regular" />
            <span>Toggle grid</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              const next = { ...scene.current, elements: [] };
              change(next);
              apply(next);
            }}
            className="h-8 gap-1 whitespace-nowrap px-2 text-xs sm:px-2.5"
          >
            <TrashIcon className="h-3.5 w-3.5 shrink-0" weight="regular" />
            <span>Clear</span>
          </Button>
        </div>
      )}
    </section>
  );
}
