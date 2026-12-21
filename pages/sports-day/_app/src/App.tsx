import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronRight, CircleHelp, CircleUserRound, ClipboardList, Flag, RefreshCw, RotateCcw, ShieldCheck, UserRound } from 'lucide-react';
import { explain, type Board, type Route } from './board';
import { useBoard } from './useBoard';
import { usePageControls } from './viewport';
import { EVENT_MAP, type RegistrationInput, type RegistrationRecord } from './data/events';
import { rename, SignupError } from './data/signup';
import { blankProfile, loadProfile, profileKey, saveProfile, type Companion, type Profile } from './utils/localProfile';
import { Events, Hero, type Filter, type PickEvent } from './components/Events';
import { adminHref, Mine, Summary } from './components/Records';
import { SignupSheet, type Selection } from './components/SignupSheet';
import { Sheet, SheetButton, Spinner, SwitchView } from './components/Shared';
import { Admin } from './components/Admin';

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
  const admin = route.mode === 'admin';
  const preview = route.mode === 'preview';
  const key = profileKey(route.code);
  const [profile, setProfile] = useState<Profile>(() => admin ? blankProfile : loadProfile(key));
  const model = useBoard(route);
  const { records, open, synced, board, loading } = model;
  const mine = records.filter((r) => r.mine);
  const activeName = profile.identityMode === 'teacher' ? profile.teacherName : profile.childName;

  useEffect(() => {
    document.title = '阳光田园亲子运动会 · ' + (admin ? '报名管理' : tab === 'events' ? '报名接龙' : tab === 'mine' ? '我的报名' : '接龙汇总');
  }, [admin, tab]);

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
  const pick: PickEvent = (event, record, additional) => {
    setSelection({ event, record, additional });
    setToast(undefined);
  };
  function store(next: Profile) {
    setProfile(next);
    return saveProfile(key, next);
  }
  async function submit(input: RegistrationInput, companion?: Companion, record?: RegistrationRecord) {
    const event = EVENT_MAP[input.eventId];
    if (record) {
      await ready().change([{ record, input }]);
      setToast({ message: '已更新「' + event.name + '」' });
      return;
    }
    await ready().create(input);
    let remembered = true;
    if (!admin && !selection?.additional) {
      const next = { ...profile };
      if (input.participantRole === 'teacher') {
        next.identityMode = 'teacher';
        next.teacherName = input.participantName;
      } else {
        next.identityMode = 'parent';
        if (!event.allowRoleChoice) next.childName = input.childName;
        if (companion) next.defaultCompanion = companion;
      }
      remembered = store(next);
    }
    const result = preview ? '已保存试填，未正式报名' : admin ? '已补录 · ' + event.name : '报名成功';
    setToast({
      message: result + (remembered ? '' : '，名片未保存在本机'),
      detail: admin ? undefined : input.participantName + ' · ' + event.name,
    });
  }
  async function remove(record: RegistrationRecord) {
    await ready().change([{ record }]);
    // 管理员代删后不能用自己的身份冒充原报名人恢复。
    setToast({ message: '已取消「' + EVENT_MAP[record.eventId].name + '」', undo: admin ? undefined : record });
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
        <button className="brand" onClick={() => admin ? location.assign('./') : select('events')}>
          <img src="./icon.svg" width="42" height="42" alt="" />阳光田园
        </button>
        {!admin && <>
          <Navigation tab={tab} select={select} count={mine.length} />
          {activeName && tab !== 'mine' ?
            <button className="profile-button" onClick={() => select('mine')}><CircleUserRound /><span>{activeName}</span></button> :
            <SheetButton className="profile-button" onClick={() => setHelp(true)}><CircleHelp />报名须知</SheetButton>}
        </>}
        {admin && <span className="meta">亲子运动会 · 管理端</span>}
      </div>
    </header>
    <main className="page-width">
      {admin ? <Admin model={model} onPick={pick} /> : <>
        {preview ? <div className="notice preview">仅供本机试填，正式报名请用班级群里的链接。</div> :
          !synced && !loading ? <div className="notice offline" role="status">
            <span>{model.message || '当前网络已断开。'} 可先填信息，私发老师确认。</span>
            <button onClick={model.retry}><RefreshCw />重试</button></div> :
          synced && !open && <div className="notice">本次报名已截止，如需变更请联系老师。</div>}
        <SwitchView id={tab} restore={restore}>
          {tab === 'events' ? <>
            <Hero {...state} start={start} />
            <Events {...state} selected={filter} select={setFilter} onPick={pick} />
          </> : tab === 'mine' ? <Mine records={records} editable={open && synced} synced={synced} preview={preview}
            profile={profile} onPick={pick} onRemove={remove} go={() => select('events')}
            saveProfile={(next, renamed) => {
              const saved = store(next);
              const message = saved ? next.teacherName || next.childName ? '名片已保存在本机' : '已清除名片，不影响报名' : '浏览器未允许保存名片';
              setToast({ message: renamed ? '已同步修改 ' + renamed + ' 项报名，' + message : message });
            }}
            rename={async (items, next) => {
              await ready().change(items.map((record) => ({ record, input: rename(record, next) })));
            }}
            clear={async (items) => {
              await ready().change(items.map((record) => ({ record })));
              setToast({ message: '已清空我的 ' + items.length + ' 项报名' });
            }} /> : <Summary preview={preview} synced={synced} records={records} />}
        </SwitchView>
        {tab !== 'summary' && <footer><a className="admin-link" href={adminHref}><ShieldCheck />管理员入口</a></footer>}
      </>}
    </main>

    <AnimatePresence>
      {help && <Sheet key="help" title="报名须知" kind="info" locked={false} close={() => setHelp(false)}>
        <div className="help-content">
          <h3>怎样参加？</h3>
          <p>点「选项目报名」或直接点列表里的项目。填写小名后点「确认报名」，看到「报名成功」就报好了。可以报多个项目。</p>
          <h3>怎样修改或取消？</h3>
          <p>用原来的手机和浏览器打开同一链接，在「我的报名」里修改或取消。想给其他家人报同一项，也可以在那里选「为其他家人报名」。换设备后可按称呼查找，再联系老师修改。</p>
          <h3>谁能看到报名信息？</h3>
          <p>班级链接里会展示接龙称呼，备注仅本人和管理员可见。请由监护人填写小名，不留电话或住址。报名表存于香港。</p>
          <h3>一直连不上怎么办？</h3>
          <p>可以把小名和项目私发老师，等回复确认。试填或生成文字都不会占用名额。</p>
        </div>
      </Sheet>}
      {selection && <SignupSheet {...selection} {...state} admin={admin} profile={profile}
        close={() => setSelection((current) => current === selection ? undefined : current)} save={submit} remove={remove} />}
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
