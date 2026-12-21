import { useEffect, useState } from 'react';
import { explain, previewBoard, type Board, type Route, type Snapshot } from './board';

type Model = Snapshot & {
  board?: Board;
  message?: string;
  login?: boolean;
  loading: boolean;
};
const initial: Model = { loading: true, synced: false, records: [], open: false };

export function useBoard(route: Route) {
  const [attempt, setAttempt] = useState(0);
  const [model, setModel] = useState(initial);
  const [signingIn, setSigningIn] = useState(false);
  const retry = () => setAttempt((n) => n + 1);
  const signIn = async () => {
    setSigningIn(true);
    try {
      await (await import('./cloud')).managerLogin();
      retry();
    } catch (error) {
      setModel({ ...initial, loading: false, login: true, message: explain(error) });
    } finally {
      setSigningIn(false);
    }
  };

  useEffect(() => {
    let stopped = false;
    let unsubscribe: (() => void) | undefined;
    setModel(initial);
    const timer = window.setTimeout(() => {
      if (!stopped) setModel({ ...initial, loading: false, message: '连接时间较长，请检查网络或稍后重试。' });
    }, 10000);
    function fail(error: unknown) {
      clearTimeout(timer);
      if (!stopped) setModel({ ...initial, loading: false, login: route.mode === 'admin', message: explain(error) });
    }
    async function start() {
      const board = route.mode === 'preview' ? previewBoard() : await (await import('./cloud')).connect(route);
      if (stopped) return;
      if (!board) {
        clearTimeout(timer);
        setModel({ ...initial, loading: false, login: true });
        return;
      }
      unsubscribe = board.watch((result) => {
        clearTimeout(timer);
        if (!stopped) setModel({ ...result, board, loading: false });
      }, fail);
    }
    void start().catch(fail);
    const offline = () => setModel((last) => ({ ...last, synced: false, loading: false }));
    if (route.mode !== 'preview') {
      window.addEventListener('offline', offline);
      window.addEventListener('online', retry);
    }
    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe?.();
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', retry);
    };
  }, [route, attempt]);

  return { ...model, signIn, signingIn, retry };
}

export type ModelState = ReturnType<typeof useBoard>;
