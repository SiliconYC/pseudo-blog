import { useState } from 'react';
import { DoorOpen, Download, LockKeyhole, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { ALL_EVENTS, EVENT_MAP, ROLE_LABELS, type EventId } from '../data/events';
import { downloadCsv, formatWeChatSummary, groupByEvent, match } from '../data/signup';
import { explain } from '../board';
import type { ModelState } from '../useBoard';
import type { PickEvent } from './Events';
import { Records, SearchField } from './Records';
import { Invite } from './Invite';
import { CopyButton, Count, ErrorMessage, EventIcon, Expand, SheetButton, Spinner } from './Shared';

export function Admin({ model, onPick }: { model: ModelState; onPick: PickEvent }) {
  const { synced, open, records, board, signIn, signingIn, loading, message, retry } = model;
  const [term, setTerm] = useState('');
  const [event, setEvent] = useState<EventId | ''>('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const manage = board?.manage;
  const list = records.filter((r) => (!event || event === r.eventId) && match(r, term));
  const selected = event ? EVENT_MAP[event] : null;
  const shareHash = '#join=' + manage?.code;
  const origin = __EMULATOR__ ? location.origin + '/' : 'https://kids-field-day-demo.web.app/';
  const backup = __EMULATOR__ ? location.origin + '/pseudo-blog/pages/sports-day/' :
    'https://siliconyc.github.io/pseudo-blog/pages/sports-day/';

  async function toggleOpen() {
    if (!manage || busy) return;
    setBusy(true);
    try {
      await manage.setOpen(!open);
      setConfirm(false);
      setError(undefined);
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  }

  if (!manage) return <section className="panel login">
    <img src="./icon.svg" width="66" height="66" alt="" />
    <h1>报名管理</h1>
    <p className="desc">仅限本次活动的管理员。请在系统浏览器使用已授权的 Google 账号。</p>
    <ErrorMessage message={message} />
    {loading ? <Spinner /> : <button className="primary wide" onClick={signIn} disabled={signingIn}>
      {signingIn ? <Spinner /> : <LockKeyhole />}使用 Google 登录
    </button>}
    <a className="admin-link" href="./">返回活动首页</a>
  </section>;

  return <div className="admin stack">
    <section className="panel">
      <div className="panel-heading">
        <h1><ShieldCheck />报名管理</h1>
        <button className="subtle" onClick={async () => { await manage.leave(); retry(); }}><DoorOpen />退出登录</button>
      </div>
      <p className="desc">{synced ? open ? '报名进行中' : '报名已截止' : '暂未同步'} · 共 {records.length} 份报名。专属链接仅转发给本班家长，两处共用同一份名单。</p>
      <div className="toolbar">
        <CopyButton label="复制班级链接" text={origin + shareHash} />
        <CopyButton label="复制备用链接" text={backup + shareHash} className="soft" />
        <Invite primary={origin + shareHash} alternate={backup + shareHash} />
        {synced && <CopyButton label="复制接龙名单" text={formatWeChatSummary(records)} className="soft" />}
        {!synced && <button className="soft" onClick={retry}><RefreshCw />重新连接</button>}
        <button className={open ? 'danger-text' : 'soft'} disabled={!synced || busy} onClick={() => setConfirm(true)}>
          {open ? '截止报名' : '重新开放报名'}
        </button>
      </div>
      <Expand show={confirm}>
        <div className="confirm">
          <p>{open ? '截止后家长只能查看，管理员仍能补录和更正。' : '重新开放后，持班级链接的家长可以报名和修改。'}</p>
          <div className="actions">
            <button className="soft" disabled={busy} onClick={() => setConfirm(false)}>先不改</button>
            <button className={open ? 'danger' : 'primary'} disabled={!synced || busy} onClick={toggleOpen}>
              {open ? '确认截止' : '确认开放'}</button>
          </div>
        </div>
      </Expand>
      <ErrorMessage message={error} />
    </section>
    <section className="panel">
      <div className="panel-heading"><h2>项目统计</h2>
        <button className="subtle" onClick={() => { setEvent(''); setTerm(''); }}>查看全部</button>
      </div>
      <div className="admin-events">
        {ALL_EVENTS.map((item) => {
          const group = groupByEvent(records, item);
          return <button key={item.id} aria-pressed={event === item.id} onClick={() => setEvent(event === item.id ? '' : item.id)}>
            <span><EventIcon id={item.id} />{item.name}</span><b><Count value={group.length} /> {item.maxSlots ? '/ ' + item.maxSlots : '人'}</b>
            {item.allowRoleChoice && <small>{(['teacher', 'parent'] as const).map((role) =>
              ROLE_LABELS[role] + ' ' + group.filter((r) => r.participantRole === role).length).join(' · ')}</small>}
          </button>;
        })}
      </div>
    </section>
    <section className="panel">
      <div className="panel-heading">
        <h2>{selected?.name || '全部报名'} · {list.length}</h2>
        <div className="toolbar">
          {selected && <SheetButton className="soft" disabled={!synced} onClick={() => onPick(selected)}><Plus />补录报名</SheetButton>}
          <button className="primary" disabled={!synced || !list.length} onClick={() => downloadCsv(list)}><Download />导出 CSV</button>
        </div>
      </div>
      <p className="desc">选择上方项目可筛选和补录。导出仅包含当前筛选结果，含私人备注，请妥善保管。</p>
      <SearchField value={term} change={setTerm} hint="搜索项目、小名、接龙称呼或备注" />
      <Records records={list} editable={synced} admin onPick={onPick} />
      {!list.length && <p className="empty">暂无符合条件的报名</p>}
    </section>
  </div>;
}
