import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Check, ChevronRight, UsersRound, Trash2 } from 'lucide-react';
import { explain } from '../board';
import {
  EVENT_CATEGORIES, EVENT_MAP, VALIDATION_LIMITS, type RegistrationInput, type RegistrationRecord, type SportsEvent,
} from '../data/events';
import { cleanText, groupByEvent, normalize } from '../data/signup';
import { type Profile } from '../utils/localProfile';
import { Progress, CopyButton, ErrorMessage, EventIcon, Expand, Sheet, Spinner } from './Shared';

export type Selection = { event?: SportsEvent; record?: RegistrationRecord; additional?: boolean };
type Props = Selection & {
  records: RegistrationRecord[];
  synced: boolean;
  loading: boolean;
  open: boolean;
  preview: boolean;
  recover: (name: string) => void;
  profile: Profile;
  close: () => void;
  save: (input: RegistrationInput, record?: RegistrationRecord, separate?: boolean) => Promise<void>;
  remove: (record: RegistrationRecord) => Promise<void>;
};

export function SignupSheet({ event: preset, record, additional, records, synced, loading, open, preview, recover, profile, close, save, remove }: Props) {
  const formId = useId();
  const nameField = useRef<HTMLInputElement>(null);
  const [event, setEvent] = useState(preset);
  const [child, setChild] = useState(record?.childName ?? (additional ? '' : profile.childName));
  const [fieldError, setFieldError] = useState<string>();
  const [separate, setSeparate] = useState(profile.separate ?? false);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, [busy]);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const [manual, setManual] = useState(false);

  if (!event) {
    return <Sheet title="选个项目报名" close={close} locked={false} kind="picker"
      caption={open || loading || !synced ? profile.childName ? '点选项目，确认报名' : '点选项目，填写孩子姓名' : '本次报名已截止'}>
      <div className="picker">
        {EVENT_CATEGORIES.map((group) => <section key={group.id} className={'pick-group ' + group.id}>
          <h3>{group.title}</h3>
          <div className="pick-grid">
            {group.events.map((item) => {
              const enrolled = groupByEvent(records, item);
              const left = item.maxSlots === null ? null : item.maxSlots - enrolled.length;
              const mine = enrolled.some((row) => row.mine || row.recovered);
              const disabled = mine || (synced && (!open || left === 0));
              const availability = synced && !open ? '已截止' : !synced ? (loading ? '同步中' : '填信息') :
                mine ? (preview ? '已试填' : '已报名') : left === 0 ? '已满' : left === null ? '不限' : '余 ' + left;
              return <button type="button" key={item.id} className={'picker-item' + (mine ? ' enrolled' : '')} disabled={disabled}
                onClick={() => setEvent(item)}>
                <EventIcon id={item.id} />
                <span>{item.name}<Progress name={item.name} count={enrolled.length} max={item.maxSlots} /></span>
                <small>{availability}</small>
                {!disabled && <ChevronRight />}
              </button>;
            })}
          </div>
        </section>)}
      </div>
    </Sheet>;
  }
  const list = groupByEvent(records, event);
  const remaining = event.maxSlots === null ? null : Math.max(0, event.maxSlots - list.length);
  const full = synced && !record && remaining === 0;
  const closed = synced && !open;
  const fixed = !additional && !record && Boolean(profile.childName);
  const name = fixed ? profile.childName : cleanText(child);
  const input = { eventId: event.id, childName: name };
  const already = !record && !additional && list.some(row => row.mine || row.recovered);
  const matches = !fixed && !record && !additional && !separate && name
    ? records.filter(r => !r.mine && r.childName === name) : [];
  const found = synced && matches.some(r => r.eventId === event.id);
  const duplicate = name && records.some(row => row.id !== record?.id && row.childName === name &&
    (!row.mine || row.eventId === event.id));
  const title = (record ? '修改报名' : preview ? '试填' : additional ? '另一个孩子' : '报名') + ' · ' + event.name;
  const caption = loading ? '正在核实名额' :
    already ? '这项已报好，可在「我的报名」中修改' :
    !synced ? '暂时无法连接，可将信息私发老师确认' :
    preview ? '仅供试填，不会进入班级名单' :
    closed ? '报名已截止，请联系老师' :
    remaining === null ? '全班参加 · 已有 ' + list.length + ' 人确认' :
    full ? '名额刚刚报满了，看看其他项目吧' :
    record ? '保存后将更新报名姓名' :
    event.isFamilyEvent ? '还可报名 ' + remaining + ' 组家庭' : '还可报名 ' + remaining + ' 人';

  function back() {
    setError(undefined);
    setFieldError(undefined);
    setManual(false);
    setConfirm(false);
    setEvent(undefined);
  }
  const manualText = ['运动会报名申请（待老师确认）', event.name, name].join('\n');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!event || busy || already || confirm || loading) return;
    if (found) return recover(name);
    if (closed || full) return;
    setError(undefined);
    let clean: RegistrationInput;
    try {
      clean = normalize(input);
    } catch (reason) {
      setFieldError(name ? explain(reason) : '请填写孩子姓名');
      nameField.current?.focus({ preventScroll: true });
      return;
    }
    try {
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
      if (!synced) {
        setManual(true);
        return;
      }
      setBusy(true);
      await save(clean, record, separate);
      close();
    } catch (reason) {
      setError(explain(reason));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!record || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await remove(record);
      close();
    } catch (reason) {
      setError(explain(reason));
    } finally {
      setBusy(false);
    }
  }

  return <Sheet title={title} caption={caption} close={close} locked={busy && !slow}
    back={preset || busy ? undefined : back}
    footer={confirm ? <div className="confirm">
      <p>确定取消「{record?.childName}」的报名并释放名额吗？</p>
      <div className="actions">
        <button type="button" className="soft" disabled={busy} onClick={() => setConfirm(false)}>再想想</button>
        <button type="button" className="danger" disabled={busy || !synced} onClick={cancel}>{busy ? '正在取消…' : '确认取消报名'}</button>
      </div>
    </div> : manual && !synced && !loading && name ?
      <CopyButton text={manualText} label="复制报名信息" className="primary wide" /> :
      <button className="primary wide" form={formId} type="submit"
        disabled={busy || loading || ((closed || full) && !found) || already || (Boolean(record) && !synced)}>
        {busy ? <><Spinner />正在保存…</> :
          loading ? <><Spinner />正在核实名额…</> :
          found ? '找回已有报名' : closed ? '报名已截止' : already ? '已报名' : full ? '已报满' : !synced ? '生成报名信息' : record ? '保存修改' :
          preview ? '保存试填' : <><Check />确认报名</>}
      </button>
    }>
    <form id={formId} noValidate onSubmit={submit}>
      <fieldset className="form-stack" disabled={busy || closed}>
        <Progress name={event.name} count={list.length} max={event.maxSlots} />
        {fixed ? <div className="confirmed-name"><span>报名姓名</span><strong>{name}</strong></div> : <label>孩子姓名
          {fieldError && <small role="alert" className="field-error">{fieldError}</small>}
          <input ref={nameField} name="childName" required aria-label="孩子姓名" aria-invalid={Boolean(fieldError) || undefined} value={child}
            maxLength={VALIDATION_LIMITS.childNameMax} enterKeyHint="done" autoComplete="off" placeholder="请输入孩子姓名"
            onChange={(e) => { setChild(e.target.value); setSeparate(false); setFieldError(undefined); setError(undefined); setManual(false); }} />
        </label>}
        {matches.length ? <div className="warning">
          <p>同名已报：{matches.map(r => EVENT_MAP[r.eventId].name).join('、')}。{found ? '不用重复报名。' : '之前的项目会一起显示。'}</p>
          <button type="button" className="subtle" onClick={() => setSeparate(true)}>只是同名，单独报名</button>
        </div> : duplicate && !fixed && !separate && <p role="status" className="warning">接龙中已有同名记录，请核对。重名仍可继续报名。</p>}
        {!preview && <p className="privacy"><UsersRound />
          <span>班级内可见姓名，登记同名可修改或取消报名。数据存于香港。</span>
        </p>}
        <ErrorMessage message={error} />
        <Expand show={busy && slow}>
          <p className="warning" role="status">正在等待服务器确认，请勿重复提交。若先关闭窗口，请稍后在「我的报名」核对结果。</p>
        </Expand>

        <Expand show={!synced && manual && Boolean(name)}>
          <div className="manual">
            <p>尚未报名。请私发老师，等老师回复确认。</p>
            <pre>{manualText}</pre>
          </div>
        </Expand>
        {record && !confirm && <button type="button" className="danger-text wide" disabled={!synced} onClick={() => setConfirm(true)}>
          <Trash2 />取消该项目报名</button>}

      </fieldset>
    </form>
  </Sheet>;
}
