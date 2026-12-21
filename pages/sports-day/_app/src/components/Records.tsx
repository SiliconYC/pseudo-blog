import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, ClipboardList, Pencil, Search, Send, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { explain } from '../board';
import { EVENT_CATEGORIES, EVENT_MAP, ROLE_LABELS, type RegistrationRecord } from '../data/events';
import { cleanText, eventSummary, formatWeChatSummary, match } from '../data/signup';
import { blankProfile, type Profile } from '../utils/localProfile';
import type { PickEvent } from './Events';
import { Choice, Companions, CopyButton, ErrorMessage, EventIcon, Expand, SheetButton, Spinner, SwitchView } from './Shared';

interface RecordsProps {
  records: RegistrationRecord[];
  onPick: PickEvent;
  editable: boolean;
  admin?: boolean;
  onRemove?: (record: RegistrationRecord) => Promise<void>;
}

export function Records({ records, onPick, editable, admin, onRemove }: RecordsProps) {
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
          const canChange = editable && (record.mine || admin);
          return <motion.li key={record.id} layout="position" initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <div className="record">
              <div>
                <h3><EventIcon id={event.id} />{event.name}</h3>
                <p>{record.participantName}{(admin || event.allowRoleChoice) && ' · ' + ROLE_LABELS[record.participantRole]}</p>
                {admin && record.childName !== record.participantName && <p>登记称呼 · {record.childName}</p>}
                {record.note && <p className="remark">备注 · {record.note}</p>}
                {admin && <small>{new Date(record.createdAtMs).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}</small>}
              </div>
              {canChange && <div className="record-actions">
                <SheetButton className="icon-button" aria-label={'修改 ' + event.name + ' 报名'} onClick={() => onPick(event, record)}><Pencil />修改</SheetButton>
                {onRemove && <button className="icon-button danger-text" aria-label={'取消 ' + event.name + ' 报名'}
                  onClick={() => setConfirmId(record.id)}><Trash2 />取消</button>}
              </div>}
            </div>
            <Expand show={confirmId === record.id && Boolean(canChange)}>
              <div className="actions inline-confirm">
                <button disabled={busy} className="soft" onClick={() => setConfirmId(undefined)}>保留</button>
                <button disabled={busy} className="danger" onClick={() => cancel(record)}>{busy ? '正在退出…' : '确认退出'}</button>
              </div>
            </Expand>
          </motion.li>;
        })}
      </AnimatePresence>
    </ul>
    <ErrorMessage message={error} />
  </>;
}

export function SearchField({ value, change, hint }: { value: string; change: (value: string) => void; hint: string }) {
  return <label className="search"><Search /><input type="search" aria-label={hint} placeholder={hint}
    value={value} onChange={(e) => change(e.target.value)} /></label>;
}

export function Mine({ records, editable, onPick, onRemove, profile, saveProfile, go, rename, clear, preview, synced }: RecordsProps & {
  profile: Profile;
  saveProfile: (profile: Profile, renamed?: number) => void;
  go: () => void;
  rename: (records: RegistrationRecord[], name: string) => Promise<void>;
  clear: (records: RegistrationRecord[]) => Promise<void>;
  preview: boolean;
  synced: boolean;
}) {
  const [draft, setDraft] = useState(profile);
  const [addFamily, setAddFamily] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const [term, setTerm] = useState('');
  const mine = records.filter((r) => r.mine);
  const more = [...new Set(mine.map((row) => row.eventId))].filter((id) =>
    records.filter((r) => r.eventId === id).length < (EVENT_MAP[id].maxSlots ?? Infinity));
  const matches = term.trim() ? records.filter((r) => match(r, term)) : [];
  const childName = cleanText(draft.childName);
  const next = { ...draft, childName, teacherName: cleanText(draft.teacherName) };
  const changed = draft.identityMode === 'parent' && profile.childName && childName && childName !== profile.childName;
  const linked = changed ? mine.filter((r) => r.childName === profile.childName && r.participantRole !== 'teacher') : [];
  async function batch(which: 'clear' | 'rename') {
    setError(undefined);
    setBusy(true);
    try {
      if (which === 'clear') {
        await clear(mine);
        setConfirm(false);
      } else {
        await rename(linked, childName);
        saveProfile(next, linked.length);
      }
    } catch (reason) {
      setError(explain(reason));
    } finally {
      setBusy(false);
    }
  }
  return <div className="content-pair mine">
    <section className="panel card-panel">
      <div className="panel-heading"><h2><UserRound />我的报名名片</h2>
        {(profile.childName || profile.teacherName) &&
          <button className="subtle" onClick={() => { setDraft(blankProfile); saveProfile(blankProfile); }}>清除名片</button>}
      </div>
      <p className="desc">名片只存在本机，下次报名自动填好。</p>
      <fieldset className="form-stack" disabled={busy}>
        <Choice label="选择身份" options={[['parent', '我是家长'], ['teacher', '我是老师']]}
          value={draft.identityMode} onChange={(identityMode) => setDraft({ ...draft, identityMode })} />
        <SwitchView id={draft.identityMode}>
          {draft.identityMode === 'parent' ? <div className="form-stack">
            <label>宝贝小名<input value={draft.childName} onChange={(e) => setDraft({ ...draft, childName: e.target.value })}
              maxLength={20} autoComplete="off" placeholder="例如 乐乐" /></label>
            <Companions value={draft.defaultCompanion} onChange={(defaultCompanion) => setDraft({ ...draft, defaultCompanion })} />
          </div> : <label>老师称呼<input value={draft.teacherName} onChange={(e) => setDraft({ ...draft, teacherName: e.target.value })}
            maxLength={32} autoComplete="off" placeholder="例如 王老师" /></label>}
        </SwitchView>
        <Expand show={editable && linked.length > 0}>
          <div className="warning"><p>要把「{profile.childName}」已报的 {linked.length} 项也改成「{childName}」吗？</p>
            <button className="soft wide" onClick={() => batch('rename')}>同步修改 {linked.length} 项报名</button>
          </div>
        </Expand>
        <button className="primary wide" onClick={() => saveProfile(next)}>{busy ? <Spinner /> : <Check />}{linked.length ? '仅保存名片' : '保存名片'}</button>
        <ErrorMessage message={error} />
      </fieldset>
    </section>
    <div className="stack personal">
      <section className="panel my-records">
        <div className="panel-heading"><h2><ClipboardList />{preview ? '本机试填记录' : '我已报名的项目'}</h2>
          <span className="meta">{synced ? mine.length + ' 项' : '未同步'}</span>
        </div>
        {!synced ? <p className="desc">还未获取最新记录，请联网后刷新核实。</p> : mine.length ? <>
          <Records records={mine} editable={editable} onPick={onPick} onRemove={onRemove} />
          {editable && more.length > 0 && <div className="other-family">
            <button className="subtle" aria-expanded={addFamily} onClick={() => setAddFamily(!addFamily)}>
              为其他家人报名<ChevronDown className={addFamily ? 'up' : ''} />
            </button>
            <Expand show={addFamily}>{more.map((id) => <SheetButton className="soft" key={id}
              onClick={() => onPick(EVENT_MAP[id], undefined, true)}><EventIcon id={id} />{EVENT_MAP[id].name}</SheetButton>)}
            </Expand>
          </div>}
          <Expand show={editable && mine.length >= 2}>
            {confirm ? <div className="confirm"><p>确定退出全部 {mine.length} 项报名并释放名额吗？</p>
              <div className="actions">
                <button className="soft" disabled={busy} onClick={() => setConfirm(false)}>先保留</button>
                <button className="danger" disabled={busy} onClick={() => batch('clear')}>确认清空</button>
              </div></div> :
              <button className="danger-text wide" onClick={() => setConfirm(true)}><Trash2 />清空我的 {mine.length} 项报名</button>}
          </Expand>
        </> : <div className="empty">
          <img src="./media/relay.webp" alt="" />
          <p>这台设备上还没有{preview ? '试填' : '报名'}记录</p>
          <button className="soft" onClick={go}>去挑选项目</button>
        </div>}
      </section>
      <section className="panel lookup-panel">
        <h2>查找接龙</h2>
        <p className="desc">换了手机或入口，可按称呼查找。修改请用原浏览器打开原链接，或请管理员帮忙。</p>
        <SearchField value={term} change={setTerm} hint="输入小名、称呼或项目" />
        <Expand show={Boolean(term.trim())}>
          {matches.length ? <Records records={matches} editable={editable} onPick={onPick} /> :
            <p className="help">{synced ? '没有找到相符的报名记录。' : '暂时无法查询，请重新连接。'}</p>}
        </Expand>
      </section>
    </div>
  </div>;
}

export const adminHref = __EMULATOR__ ? '#admin' : 'https://kids-field-day-demo.web.app/#admin';

export function Summary({ records, preview, synced }: { records: RegistrationRecord[]; preview: boolean; synced: boolean }) {
  const summary = (preview ? '【本机体验，非正式名单】\n' : '') + formatWeChatSummary(records);
  return <section className="panel centered summary">
    <div className="panel-heading">
      <h2><Send />{preview ? '试填接龙汇总' : '微信群接龙汇总'}</h2>
      {synced && <div><CopyButton label="复制接龙名单" text={summary} /></div>}
    </div>
    {synced ? <>
      <p className="desc">{preview ? '仅为本机试填，非正式名单。' : '只展示称呼和队伍，复制到群里也不含备注。'}</p>
      {EVENT_CATEGORIES.map((group) => <section className="summary-group" key={group.id}>
        <h3 style={{ backgroundColor: group.softTintBg }}>{group.title}</h3>
        <ul>{group.events.map((event) => {
          const { names, count } = eventSummary(records, event);
          return <li key={event.id}>
            <EventIcon id={event.id} />
            <div><strong>{event.name}</strong>{names && <p>{names}</p>}</div>
            <small>{count}</small>
          </li>;
        })}</ul>
      </section>)}
    </> : <p className="desc">重新连接后才能获取最新接龙。</p>}
    <a className="admin-link" href={adminHref}><ShieldCheck />管理员入口</a>
  </section>;
}
