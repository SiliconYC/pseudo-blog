import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronRight, CircleHelp, CircleUserRound, ClipboardList, Flag, RefreshCw, RotateCcw, UserRound } from 'lucide-react';
import { explain, type Board, type Route } from './board';
import { useBoard } from './useBoard';
import { usePageControls } from './viewport';
import { EVENT_MAP, type RegistrationInput, type RegistrationRecord } from './data/events';
import { rename, SignupError } from './data/signup';
import { blankProfile, loadProfile, profileKey, saveProfile, type Profile } from './utils/localProfile';
import { Events, Hero, type Filter, type PickEvent } from './components/Events';
import { Mine, Summary } from './components/Records';
import { SignupSheet, type Selection } from './components/SignupSheet';
import { Sheet, SheetButton, Spinner, SwitchView } from './components/Shared';

const tabs = [
  { id: 'events', label: '项目报名', icon: Flag },
  { id: 'mine', label: '我的报名', icon: UserRound },
  { id: 'summary', label: '接龙汇总', icon: ClipboardList },
] as const;

type Tab = (typeof tabs)[number]['id'];
type Toast = { message: string; detail?: string; undo?: RegistrationRecord };

function Navigation({ tab, select, count }: { tab: Tab; select: (tab: Tab) => void; count: number }) {
  return <nav aria-label="主导航">
    {tabs.map(({ id, label, icon: Icon }) =>
      <button type="button" key={id} onClick={() => select(id)} aria-current={tab === id ? 'page' : undefined}>
        <Icon /><span>{label}</span>{id === 'mine' && count > 0 && <b>{count}</b>}
        {tab === id && <motion.i layoutId="tab" />}
      </button>)}
  </nav>;
}

export default function App({ route }: { route: Route }) {
  usePageControls();
  const [tab, setTab] = useState<Tab>('events');
  const listY = useRef(0);
  const [restore, setRestore] = useState<{ from: number; to: number }>();
  const [filter, setFilter] = useState<Filter>('all');
  const [selection, setSelection] = useState<Selection>();
  const [help, setHelp] = useState(false);
  const [toast, setToast] = useState<Toast>();
  const [restoring, setRestoring] = useState(false);
  const preview = route.mode === 'preview';
  const key = profileKey(route.code);
  const [profile, setProfile] = useState<Profile>(() => loadProfile(key));
  const model = useBoard(route);
  const { records: rows, open, synced, board, loading } = model;
  const activeName = profile.childName;
  const records = rows.map(row => ({ ...row, mine: !!activeName && row.childName === activeName }));
  const mine = records.filter(r => r.mine);

  useEffect(() => {
    function changed(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return;
      setSelection(undefined);
      setToast(undefined);
      setProfile(loadProfile(key));
    }
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [key]);

  useEffect(() => {
    document.title = '阳光田园亲子运动会 · ' + (tab === 'events' ? '报名接龙' : tab === 'mine' ? '我的报名' : '接龙汇总');
  }, [tab]);

  useEffect(() => {
    if (!toast || restoring) return;
    const dismiss = () => setToast(undefined);
    const timer = window.setTimeout(dismiss, toast.undo ? 6800 : toast.detail ? 4800 : 2800);
    // 继续浏览下一项时让出触摸区域，保留撤销操作的完整时间。
    if (toast.detail) {
      window.addEventListener('touchmove', dismiss, { passive: true });
      window.addEventListener('wheel', dismiss, { passive: true });
    }
    return () => {
      clearTimeout(timer);
      window.removeEventListener('touchmove', dismiss);
      window.removeEventListener('wheel', dismiss);
    };
  }, [toast, restoring]);

  function ready(): Board {
    if (!board || !synced) throw new SignupError('尚未连接，请重新同步后再试。');
    return board;
  }
  function select(id: Tab) {
    setToast(undefined);
    if (id === tab) {
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    if (tab === 'events') listY.current = window.scrollY;
    setRestore({ from: window.scrollY, to: id === 'events' ? listY.current : 0 });
    setTab(id);
  }
  function start() {
    setSelection({});
    setToast(undefined);
  }
  const pick: PickEvent = (event) => {
    setSelection({ event });
    setToast(undefined);
  };
  function store(next: Profile) {
    setProfile(next);
    return saveProfile(key, next);
  }
  async function submit(input: RegistrationInput) {
    const event = EVENT_MAP[input.eventId];
    await ready().create(input);
    const remembered = store({ childName: input.childName });
    const result = preview ? '已保存试填，未正式报名' : '报名成功';
    setToast({
      message: result + (remembered ? '' : '，姓名未保存在本机'),
      detail: input.childName + ' · ' + event.name,
    });
  }
  async function remove(record: RegistrationRecord) {
    await ready().change([{ record }]);
    setToast({ message: '已取消「' + EVENT_MAP[record.eventId].name + '」', undo: record });
  }
  async function undo() {
    const record = toast?.undo;
    if (restoring || !record) return;
    setRestoring(true);
    try {
      await ready().create(record);
      setToast({ message: '已恢复「' + EVENT_MAP[record.eventId].name + '」' });
    } catch (reason) {
      setToast({ message: explain(reason) });
    } finally {
      setRestoring(false);
    }
  }
  const state = { records, open, synced, loading, preview };
  return <>
    <header className="topbar">
      <div className="page-width top-inner">
        <button className="brand" onClick={() => select('events')}>
          <img src="./icon.svg" width="42" height="42" alt="" />阳光田园
        </button>
        <Navigation tab={tab} select={select} count={mine.length} />
        {!activeName && synced && records.length > 0 && tab === 'events' ?
          <button className="profile-button" onClick={() => select('mine')}><CircleUserRound />找回报名</button> :
          activeName && tab !== 'mine' ?
          <button className="profile-button" onClick={() => select('mine')}><CircleUserRound /><span>{activeName}</span></button> :
          <SheetButton className="profile-button" onClick={() => setHelp(true)}><CircleHelp />报名须知</SheetButton>}
      </div>
    </header>
    <main className="page-width">
      {preview ? <div className="notice preview">仅供本机试填，正式报名请用班级群里的链接。</div> :
        !synced && !loading ? <div className="notice offline" role="status">
          <span>{model.message || '当前网络已断开。'} 可先填信息，私发老师确认。</span>
          <button onClick={model.retry}><RefreshCw />重试</button></div> :
        synced && !open && <div className="notice">本次报名已截止，如需变更请联系老师。</div>}
      <SwitchView id={tab} restore={restore}>
        {tab === 'events' ? <>
          <Hero {...state} start={start} />
          <Events {...state} selected={filter} select={setFilter} onPick={pick} />
        </> : tab === 'mine' ? <Mine key={profile.childName} records={records} editable={open && synced} synced={synced} preview={preview}
          profile={profile} onRemove={remove} go={() => select('events')}
          logout={() => {
            const cleared = store(blankProfile);
            setToast({ message: cleared ? '已退出姓名，报名已保留' : '已退出，浏览器未能清除本机姓名' });
          }}
          saveProfile={(next, renamed) => {
            const saved = store(next);
            const message = saved ? '姓名已保存' : '本次可用，浏览器未允许保存姓名';
            setToast({ message: renamed ? '已同步修改 ' + renamed + ' 项报名，' + message : message });
          }}
          rename={async (items, next) => {
            await ready().change(items.map((record) => ({ record, input: rename(record, next) })));
          }}
          clear={async (items) => {
            await ready().change(items.map((record) => ({ record })));
            setToast({ message: '已取消 ' + items.length + ' 项报名' });
          }} /> : <Summary code={route.code} preview={preview} synced={synced} records={records} />}
      </SwitchView>
    </main>

    <AnimatePresence>
      {help && <Sheet key="help" title="报名须知" kind="info" locked={false} close={() => setHelp(false)}>
        <div className="help-content">
          <h3>怎样参加？</h3>
          <p>选项目，首次填写孩子姓名，点「确认报名」。可报多项。</p>
          <h3>怎样修改或取消？</h3>
          <p>在「我的报名」修改或取消。换孩子请先退出姓名，原报名保留。</p>
          <h3>谁能看到报名信息？</h3>
          <p>班级链接可查看姓名，登记同名可修改或取消报名。数据存于香港，请勿外传。</p>
          <h3>一直连不上怎么办？</h3>
          <p>请把姓名和项目私发老师确认。</p>
        </div>
      </Sheet>}
      {selection && <SignupSheet {...selection} {...state} profile={profile} recover={(name) => {
        store({ childName: name });
        setSelection(undefined);
        select('mine');
      }}
        close={() => setSelection((current) => current === selection ? undefined : current)} save={submit} />}
    </AnimatePresence>
    <div className="toast-host" aria-live="polite">
      <AnimatePresence>
        {toast && <motion.div key={toast.message + toast.detail} className={'toast' + (toast.detail ? ' success' : '')} role="status"
          initial={{ opacity: 0, y: 18, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.97 }}>
          <span className="toast-check"><Check /></span>
          <span className="toast-text">{toast.message}{toast.detail && <small>{toast.detail}</small>}</span>
          {toast.detail && <button onClick={() => select('mine')}>查看报名<ChevronRight /></button>}
          {toast.undo && <button onClick={undo} disabled={restoring}>{restoring ? <Spinner /> : <RotateCcw />}撤销</button>}
        </motion.div>}
      </AnimatePresence>
    </div>
  </>;
}
