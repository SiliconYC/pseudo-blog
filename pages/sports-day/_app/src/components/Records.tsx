import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, ClipboardList, Pencil, LogOut, Download, Send, Trash2, UserRound } from 'lucide-react';
import { Invite } from './Invite';
import { explain } from '../board';
import { EVENT_CATEGORIES, EVENT_MAP, VALIDATION_LIMITS, type RegistrationRecord } from '../data/events';
import { downloadCsv, cleanText, fullName, eventSummary, formatWeChatSummary } from '../data/signup';
import { type Profile } from '../utils/localProfile';
import type { PickEvent } from './Events';
import { Progress, CopyButton, ErrorMessage, EventIcon, Expand, SheetButton, Spinner } from './Shared';

interface RecordsProps {
  records: RegistrationRecord[];
  onPick: PickEvent;
  editable: boolean;
  primary?: string;
  onRemove?: (record: RegistrationRecord) => Promise<void>;
}

export function Records({ records, onPick, editable, primary, onRemove }: RecordsProps) {
  const [confirmId, setConfirmId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function cancel(record: RegistrationRecord) {
    setError(undefined);
    setBusy(true);
    try {
      await onRemove?.(record);
      setConfirmId(undefined);
    } catch (reason) {
      setError(explain(reason));
    } finally {
      setBusy(false);
    }
  }
  return <>
    <ul className="records">
      <AnimatePresence initial={false}>
        {records.map((record) => {
          const event = EVENT_MAP[record.eventId];
          const canChange = editable && (record.mine || record.recovered);
          return <motion.li key={record.id} layout="position" initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <div className="record">
              <div>
                <h3><EventIcon id={event.id} />{event.name}</h3>
                <p>{record.childName}</p>
              </div>
              {canChange && <div className="record-actions">
                {primary !== record.childName && <SheetButton className="icon-button" aria-label={'修改 ' + event.name + ' 报名'} onClick={() => onPick(event, record)}><Pencil />修改</SheetButton>}
                {onRemove && <button className="icon-button danger-text" aria-label={'取消 ' + event.name + ' 报名'}
                  onClick={() => setConfirmId(record.id + record.version)}><Trash2 />取消</button>}
              </div>}
            </div>
            <Expand show={confirmId === record.id + record.version && Boolean(canChange)}>
              <p className="help">取消「{record.childName}」的{event.name}报名并释放名额？</p>
              <div className="actions inline-confirm">
                <button disabled={busy} className="soft" onClick={() => setConfirmId(undefined)}>保留</button>
                <button disabled={busy} className="danger" onClick={() => cancel(record)}>{busy ? '正在取消…' : '确认取消报名'}</button>
              </div>
            </Expand>
          </motion.li>;
        })}
      </AnimatePresence>
    </ul>
    <ErrorMessage message={error} />
  </>;
}

export function Mine({ records, editable, onPick, onRemove, profile, saveProfile, logout, go, rename, clear, preview, synced }: RecordsProps & {
  profile: Profile;
  logout: () => void;
  saveProfile: (profile: Profile, renamed?: number) => void;
  go: () => void;
  rename: (records: RegistrationRecord[], name: string) => Promise<void>;
  clear: (records: RegistrationRecord[]) => Promise<void>;
  preview: boolean;
  synced: boolean;
}) {
  const [draft, setDraft] = useState(profile);
  const [editing, setEditing] = useState(!profile.childName);
  const [addFamily, setAddFamily] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState<RegistrationRecord[]>();
  const [leaving, setLeaving] = useState(false);
  const visible = records.filter(r => r.mine || r.recovered);
  const mine = visible.filter(r => r.childName === profile.childName);
  const recovered = mine.filter(r => r.recovered).length;
  const more = [...new Set(mine.map((row) => row.eventId))].filter((id) =>
    records.filter((r) => r.eventId === id).length < (EVENT_MAP[id].maxSlots ?? Infinity));
  const childName = cleanText(draft.childName);
  const next = { ...draft, childName };
  const changed = profile.childName && childName && childName !== profile.childName;
  const linked = changed ? mine.filter((r) => r.childName === profile.childName) : [];
  async function batch(which: 'clear' | 'rename') {
    setError(undefined);
    setBusy(true);
    try {
      if (which === 'clear') {
        if (confirm) await clear(confirm);
        setConfirm(undefined);
      } else {
        if (linked.length && !editable) return;
        fullName(childName);
        if (linked.length) await rename(linked, childName);
        saveProfile(next, linked.length);
        setEditing(false);
      }
    } catch (reason) {
      setError(explain(reason));
    } finally {
      setBusy(false);
    }
  }
  return <div className="content-pair mine">
    <section className="panel card-panel">
      {editing ? <form onSubmit={(e) => { e.preventDefault(); void batch('rename'); }}>
        <fieldset className="form-stack" disabled={busy}>
          {!profile.childName && records.length > 0 && <p className="desc">换人请填新姓名，找回报名请填原名。</p>}
          <label>孩子姓名<input value={draft.childName} onChange={(e) => { setDraft({ ...draft, childName: e.target.value }); setError(undefined); }}
            maxLength={VALIDATION_LIMITS.childNameMax} autoComplete="off" enterKeyHint="done" placeholder="请输入孩子姓名" /></label>
          {childName && records.some(r => r.childName === childName && !linked.includes(r)) &&
            <p className="warning">接龙中已有同名记录，登记后可修改或取消这些报名。</p>}
          <p className="desc">{linked.length ? '将同步更新这个名字下的 ' + linked.length + ' 项报名。' : '姓名保存在本机。'}请核对姓名后再操作。</p>
          <ErrorMessage message={error} />
          <div className="actions">
            {profile.childName && <button type="button" className="soft" onClick={() => setEditing(false)}>取消</button>}
            <button type="submit" className="primary wide" disabled={Boolean(profile.childName) && (!synced || Boolean(linked.length && !editable))}>
              {busy ? <Spinner /> : <Check />}{profile.childName ? '保存修改' : '确认登记'}
            </button>
          </div>
        </fieldset>
      </form> : <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}>
        <div className="panel-heading">
          <h2><UserRound />报名姓名</h2>
          <button className="subtle" disabled={busy || !synced || (!editable && mine.length > 0)}
            onClick={() => { setLeaving(false); setConfirm(undefined); setDraft(profile); setError(undefined); setEditing(true); }}><Pencil />修改姓名</button>
        </div>
        <div className="confirmed-name" role="status"><strong>{profile.childName}</strong><span><Check />已登记</span></div>
        {leaving ? <div className="confirm">
          <p>退出「{profile.childName}」？已报项目和名额都会保留，重新登记原名即可找回。</p>
          <div className="actions">
            <button className="soft" onClick={() => setLeaving(false)}>暂不退出</button>
            <button className="primary" onClick={logout}>确认退出</button>
          </div>
        </div> : <>
          {recovered > 0 ? <>
            <p className="desc">按姓名找回 {recovered} 项，请核对后再修改或取消。</p>
            <button className="subtle" onClick={() => saveProfile({ ...profile, separate: true })}>只是同名，不合并</button>
          </> : profile.separate ? <button className="subtle" onClick={() => saveProfile({ ...profile, separate: false })}>重新匹配同名报名</button>
            : <p className="desc">选好项目后，直接确认报名即可。</p>}
          <button className="subtle leave-name" disabled={busy} onClick={() => { setLeaving(true); setConfirm(undefined); setError(undefined); }}>
            <LogOut />退出当前姓名
          </button>
        </>}
      </motion.div>}
    </section>
    <div className="stack personal">
      <section className="panel my-records">
        <div className="panel-heading"><h2><ClipboardList />{preview ? '本机试填记录' : '我已报名的项目'}</h2>
          <span className="meta">{!profile.childName ? '未登记' : synced ? visible.length + ' 项' : '未同步'}</span>
        </div>
        {!synced ? <p className="desc">还未获取最新记录，请联网后刷新核实。</p> : visible.length ? <>
          {!editing && <ErrorMessage message={error} />}
          <Records primary={profile.childName} records={visible} editable={editable && !leaving && !editing} onPick={onPick} onRemove={onRemove} />
          {editable && !leaving && !editing && mine.length > 0 && more.length > 0 && <div className="other-family">
            <button className="subtle" aria-expanded={addFamily} onClick={() => setAddFamily(!addFamily)}>
              为另一个孩子报名<ChevronDown className={addFamily ? 'up' : ''} />
            </button>
            <Expand show={addFamily}>{more.map((id) => <SheetButton className="soft" key={id}
              onClick={() => onPick(EVENT_MAP[id], undefined, true)}><EventIcon id={id} />{EVENT_MAP[id].name}</SheetButton>)}
            </Expand>
          </div>}
          <Expand show={editable && !leaving && !editing && mine.length >= 2}>
            {confirm ? <div className="confirm"><p>确定取消「{profile.childName}」的 {confirm.length} 项报名并释放名额吗？</p>
              <div className="actions">
                <button className="soft" disabled={busy} onClick={() => setConfirm(undefined)}>先保留</button>
                <button className="danger" disabled={busy} onClick={() => batch('clear')}>确认全部取消</button>
              </div></div> :
              <button className="danger-text wide" onClick={() => setConfirm(mine)}><Trash2 />取消全部 {mine.length} 项报名</button>}
          </Expand>
        </> : <div className="empty">
          <img src="./media/relay.webp" alt="" />
          <p>{profile.childName ? '还没选项目，选好后点确认即可' : '登记姓名后，在这里查看已报项目'}</p>
          <button className="primary" onClick={go}>去挑选项目</button>
        </div>}
      </section>

    </div>
  </div>;
}

export function Summary({ records, preview, synced, code }: { records: RegistrationRecord[]; preview: boolean; synced: boolean; code?: string }) {
  const primary = __EMULATOR__ ? location.origin + '/' : 'https://kids-field-day-demo.web.app/';
  const backup = __EMULATOR__ ? location.origin + '/pseudo-blog/pages/sports-day/' : 'https://siliconyc.github.io/pseudo-blog/pages/sports-day/';
  const summary = (preview ? '【本机体验，非正式名单】\n' : '') + formatWeChatSummary(records);
  return <section className="panel centered summary">
    <div className="panel-heading">
      <h2><Send />{preview ? '试填接龙汇总' : '微信群接龙汇总'}</h2>
      {synced && <div><CopyButton label="复制接龙名单" text={summary} /></div>}
    </div>
    {synced ? <>
      <p className="desc">{preview ? '仅为本机试填，非正式名单。' : '包含完整报名姓名，请仅在班级群内分享。'}</p>
      <div className="toolbar">
        <button className="soft" onClick={() => downloadCsv(records)}><Download />导出 CSV</button>
        {code && <Invite primary={primary + '#join=' + code} alternate={backup + '#join=' + code} />}
      </div>
      {EVENT_CATEGORIES.map((group) => <section className="summary-group" key={group.id}>
        <h3 style={{ backgroundColor: group.softTintBg }}>{group.title}</h3>
        <ul>{group.events.map((event) => {
          const { count, names, total } = eventSummary(records, event);
          return <li key={event.id}>
            <EventIcon id={event.id} />
            <div><strong>{event.name}</strong>{names && <p>{names}</p>}<Progress name={event.name} count={total} max={event.maxSlots} /></div>
            <small>{count}</small>
          </li>;
        })}</ul>
      </section>)}
    </> : <p className="desc">重新连接后才能获取最新接龙。</p>}
  </section>;
}
