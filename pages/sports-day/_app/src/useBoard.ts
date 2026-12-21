import { useEffect, useState } from 'react';
import { explain, previewBoard, type Board, type Route, type Snapshot } from './board';

type Model = Snapshot & {
  board?: Board;
  message?: string;
  loading: boolean;
};
const initial: Model = { loading: true, synced: false, records: [], open: false };

export function useBoard(route: Route) {
  const [attempt, setAttempt] = useState(0);
  const [model, setModel] = useState(initial);
  const retry = () => setAttempt((n) => n + 1);
  useEffect(() => {
    let stopped = false;
    let unsubscribe: (() => void) | undefined;
    setModel(initial);
    const timer = window.setTimeout(() => {
      if (!stopped) setModel({ ...initial, loading: false, message: '连接时间较长，请检查网络或稍后重试。' });
    }, 10000);
    function fail(error: unknown) {
      clearTimeout(timer);
      if (!stopped) setModel({ ...initial, loading: false, message: explain(error) });
    }
    async function start() {
      const board = route.mode === 'preview' ? previewBoard() : await (await import('./cloud')).connect(route);
      if (stopped) return;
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

  // 实时监听断流时，同一 Firestore 实例会沿用断开的通道和缓存。
  // 仅手动重试时重新建立页面连接，网络恢复事件仍在原页重连，保留输入。
  function manualRetry() {
    if (model.board && !model.synced && route.mode === 'class') window.location.reload();
    else retry();
  }
  return { ...model, retry: manualRetry };
}
