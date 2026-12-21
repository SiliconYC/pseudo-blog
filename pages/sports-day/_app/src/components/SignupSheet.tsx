import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ChevronRight } from 'lucide-react';
import { explain } from '../board';
import {
  EVENT_CATEGORIES, VALIDATION_LIMITS, type RegistrationInput, type RegistrationRecord, type SportsEvent,
} from '../data/events';
import { cleanText, groupByEvent, normalize } from '../data/signup';
import { type Profile } from '../utils/localProfile';
import { Progress, CopyButton, ErrorMessage, EventIcon, Expand, Sheet, Spinner } from './Shared';

export type Selection = { event?: SportsEvent };
type Props = Selection & {
  records: RegistrationRecord[];
  synced: boolean;
  loading: boolean;
  open: boolean;
  preview: boolean;
  recover: (name: string) => void;
  profile: Profile;
  close: () => void;
  save: (input: RegistrationInput) => Promise<void>;
};

export function SignupSheet({ event: preset, records, synced, loading, open, preview, recover, profile, close, save }: Props) {
  const formId = useId();
  const nameField = useRef<HTMLInputElement>(null);
  const [event, setEvent] = useState(preset);
  const [child, setChild] = useState(profile.childName);
  const [fieldError, setFieldError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), 1800);
    return () => clearTimeout(timer);
  }, [busy]);
  const [error, setError] = useState<string>();
  const [manual, setManual] = useState(false);

  if (!event) {
    return <Sheet title="选个项目报名" close={close} locked={false} kind="picker">
      <div className="picker">
        {EVENT_CATEGORIES.map((group) => <section key={group.id} className={'pick-group ' + group.id}>
          <h3>{group.title}</h3>
          <div className="pick-grid">
            {group.events.map((item) => {
              const enrolled = groupByEvent(records, item);
              const left = item.maxSlots === null ? null : item.maxSlots - enrolled.length;
              const mine = enrolled.some((row) => row.mine);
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
  const full = synced && event.maxSlots !== null && list.length >= event.maxSlots;
  const closed = synced && !open;
  const fixed = Boolean(profile.childName);
  const name = fixed ? profile.childName : cleanText(child);
  const already = list.some(row => row.mine);
  const found = !fixed && synced && !!name && list.some(r => r.childName === name);
  const title = fixed
    ? name + (preview ? '要试填' : '要报名') + '「' + event.name + '」吗？'
    : (preview ? '试填' : '报名') + ' · ' + event.name;

  function back() {
    setError(undefined);
    setFieldError(undefined);
    setManual(false);
    setEvent(undefined);
  }
  const manualText = ['运动会报名申请（待老师确认）', event.name, name].join('\n');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!event || busy || already || loading) return;
    if (found) return recover(name);
    if (closed || full) return;
    setError(undefined);
    let clean: RegistrationInput;
    try {
      clean = normalize({ eventId: event.id, childName: name });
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
      await save(clean);
      close();
    } catch (reason) {
      setError(explain(reason));
    } finally {
      setBusy(false);
    }
  }

  if (busy) return <Sheet kind="confirm" title="正在报名" close={close} locked>
    <div className="sending" role="status">
      <Spinner />
      <h2>{slow ? '等待云端确认…' : '正在提交…'}</h2>
      <p>{name} · {event.name}</p>
    </div>
  </Sheet>;

  const blocked = loading || ((closed || full) && !found) || already;
  const action = loading ? <><Spinner />正在核实名额…</> :
    found ? '找回已有报名' : closed ? '报名已截止' : already ? '已报名' :
    full ? '已报满' : !synced ? '生成报名信息' : preview ? '保存试填' : '确认报名';

  return <Sheet kind={fixed ? 'confirm' : 'form'} title={title} close={close} locked={false}
    back={preset || fixed ? undefined : back}
    footer={<>
      {fixed && <button type="button" className="soft close" onClick={close}>取消</button>}
      {manual && !synced && !loading && name ?
        <CopyButton text={manualText} label="复制报名信息" className="primary wide" /> :
        <button className="primary wide" form={formId} type="submit" disabled={blocked}>{action}</button>}
    </>}>
    <form id={formId} noValidate onSubmit={submit}>
      <fieldset className="form-stack">
        {fixed ? <h2 className="signup-question">{title}</h2> :
          <label>孩子姓名
            {fieldError && <small role="alert" className="field-error">{fieldError}</small>}
            <input ref={nameField} name="childName" required aria-label="孩子姓名" aria-invalid={Boolean(fieldError) || undefined}
              value={child} maxLength={VALIDATION_LIMITS.childNameMax} enterKeyHint="done" autoComplete="off"
              placeholder="请输入孩子姓名" onChange={(e) => {
                setChild(e.target.value); setFieldError(undefined); setError(undefined); setManual(false);
              }} />
          </label>}
        {found && <p className="help">这个姓名已报过该项目。</p>}
        <ErrorMessage message={error} />
        <Expand show={!synced && manual && Boolean(name)}>
          <div className="manual">
            <p>尚未报名，请私发老师确认。</p>
            <pre>{manualText}</pre>
          </div>
        </Expand>
      </fieldset>
    </form>
  </Sheet>;
}
