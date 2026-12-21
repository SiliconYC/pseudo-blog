import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Check, ChevronRight, LockKeyhole, Trash2 } from 'lucide-react';
import { explain } from '../board';
import {
  EVENT_CATEGORIES, ROLE_LABELS, VALIDATION_LIMITS, type RegistrationInput, type RegistrationRecord, type SportsEvent,
} from '../data/events';
import { cleanText, familyName, groupByEvent, normalize } from '../data/signup';
import { companions, type Companion, type Profile } from '../utils/localProfile';
import { Choice, Companions, CopyButton, ErrorMessage, Expand, Sheet, Spinner } from './Shared';

export type Selection = { event?: SportsEvent; record?: RegistrationRecord };
type Props = Selection & {
  records: RegistrationRecord[];
  synced: boolean;
  loading: boolean;
  open: boolean;
  preview: boolean;
  admin: boolean;
  profile: Profile;
  close: () => void;
  save: (input: RegistrationInput, companion?: Companion, record?: RegistrationRecord) => Promise<void>;
  remove: (record: RegistrationRecord) => Promise<void>;
};

function initialFields(profile: Profile, record?: RegistrationRecord) {
  const child = record?.childName ?? profile.childName;
  const companion = record ? companions.find((item) => familyName(record.childName, item) === record.participantName)
    ?? profile.defaultCompanion : profile.defaultCompanion;
  const team: Profile['identityMode'] = record ? record.participantRole === 'teacher' ? 'teacher' : 'parent' : profile.identityMode;
  const titles = {
    parent: record?.participantRole === 'parent' ? record.participantName :
      child ? child + (companion === '全家' ? '妈妈' : companion) : '',
    teacher: record?.participantRole === 'teacher' ? record.participantName : profile.teacherName,
  };
  return { child, companion, team, titles, note: record?.note ?? '' };
}
type Fields = ReturnType<typeof initialFields>;

export function SignupSheet({ event: preset, record: existing, records, synced, loading, open, preview, admin, profile, close, save, remove }: Props) {
  const formId = useId();
  const nameField = useRef<HTMLInputElement>(null);
  const [event, setEvent] = useState(preset);
  const [draft, setDraft] = useState(() => initialFields(profile, existing));
  // 从选项列表返回时，原报名里的私人备注不能带到另一个项目。
  const [editing, setEditing] = useState<{ record: RegistrationRecord; fields: Fields }>();
  const record = editing?.record ?? existing;
  const { child, companion, team, titles, note } = editing?.fields ?? draft;
  const [missing, setMissing] = useState(false);
  function update(next: Partial<Fields>) {
    if (editing) setEditing({ ...editing, fields: { ...editing.fields, ...next } });
    else setDraft((last) => ({ ...last, ...next }));
    if ('child' in next || next.titles || next.team) setMissing(false);
  }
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
      caption={open || loading || !synced ? '点选项目，下一步填写称呼' : '本次报名已截止'}>
      <div className="picker">
        {EVENT_CATEGORIES.map((group) => <section key={group.id} className={'pick-group ' + group.id}>
          <h3><img alt="" src={group.imagePath} width="36" height="36" />{group.title}</h3>
          <div className="pick-grid">
            {group.events.map((item) => {
              const enrolled = groupByEvent(records, item);
              const left = item.maxSlots === null ? null : item.maxSlots - enrolled.length;
              const mine = synced && open && enrolled.find((row) => row.mine);
              const disabled = synced && (!open || (left === 0 && !mine));
              const availability = synced && !open ? '已截止' : !synced ? (loading ? '同步中' : '填信息') :
                mine ? '已报名' : left === 0 ? '已满' : left === null ? '不限' : '余 ' + left;
              return <button type="button" key={item.id} className={'picker-item' + (mine ? ' enrolled' : '')} disabled={disabled}
                onClick={() => {
                  if (mine) setEditing({ record: mine, fields: initialFields(profile, mine) });
                  setEvent(item);
                }}>
                <span>{item.name}</span>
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
  const closed = synced && !open && !admin;
  const role = event.allowRoleChoice ? team : event.defaultRole;
  const name = cleanText(child);
  const participant = event.allowRoleChoice ? cleanText(titles[team]) :
    event.isFamilyEvent ? familyName(name, companion) : name;
  const input: RegistrationInput = {
    eventId: event.id,
    childName: event.allowRoleChoice ? (team === 'parent' && name ? name : participant.slice(0, 20)) : name,
    participantName: participant, participantRole: role, note: cleanText(note),
  };
  const duplicate = participant && list.find((other) => other.id !== record?.id &&
    (other.participantName === participant || (event.isFamilyEvent && other.participantName.startsWith(name + '一家'))));
  const title = (record ? '修改报名' : admin ? '补录报名' : preview ? '试填' : '报名') + ' · ' + event.name;
  const caption = loading ? '正在核实名额，可以先填写' :
    !synced ? '暂时无法连接，可将信息私发老师确认' :
    preview ? '仅供试填，不会进入班级名单' :
    closed ? '报名已截止，请联系老师' :
    remaining === null ? '全班参加 · 已有 ' + list.length + ' 人确认' :
    full ? '名额刚刚报满了，看看其他项目吧' :
    record ? '修改后将同步更新班级接龙' :
    event.isFamilyEvent ? '还可报名 ' + remaining + ' 组家庭' : '还可报名 ' + remaining + ' 人';

  function back() {
    setError(undefined);
    setMissing(false);
    setEditing(undefined);
    setManual(false);
    setConfirm(false);
    setEvent(undefined);
  }
  const manualText = ['运动会报名申请（待老师确认）', event.name + ' · ' + ROLE_LABELS[role], participant,
    input.note && '备注 ' + input.note].filter(Boolean).join('\n');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!event || busy || closed || full || confirm || loading) return;
    setError(undefined);
    if (!participant) {
      setMissing(true);
      nameField.current?.focus({ preventScroll: true });
      return;
    }
    try {
      const clean = normalize(input);
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
      if (!synced) {
        setManual(true);
        return;
      }
      setBusy(true);
      await save(clean, event.isFamilyEvent ? companion : undefined, record);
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
      <p>确定取消「{record?.participantName}」的报名并释放名额吗？</p>
      <div className="actions">
        <button type="button" className="soft" disabled={busy} onClick={() => setConfirm(false)}>再想想</button>
        <button type="button" className="danger" disabled={busy || !synced} onClick={cancel}>{busy ? '正在取消…' : '确认取消报名'}</button>
      </div>
    </div> : manual && !synced && !loading && participant ?
      <CopyButton text={manualText} label="复制报名信息" className="primary wide" /> :
      <button className="primary wide" form={formId} type="submit"
        disabled={busy || closed || loading || full || (Boolean(record) && !synced)}>
        {busy ? <><Spinner />正在保存…</> :
          loading ? <><Spinner />正在核实名额…</> :
          closed ? '报名已截止' : full ? '已报满' : !synced ? '生成报名信息' : record ? '保存修改' :
          preview ? '保存试填' : admin ? '确认补录' : <><Check />确认报名</>}
      </button>
    }>
    <form id={formId} noValidate onSubmit={submit}>
      <fieldset className="form-stack" disabled={busy || closed}>
        {event.allowRoleChoice ? <>
          <Choice label="选择参赛阵营" options={[['parent', '家长队'], ['teacher', '教师队']]}
            value={team} onChange={(team) => update({ team })} />
          <label>
            {team === 'teacher' ? '老师称呼' : '家长称呼'}
            {missing && <small role="alert" className="field-error">请填写称呼</small>}
            <input ref={nameField} name="participant" required aria-invalid={missing || undefined} value={titles[team]} maxLength={VALIDATION_LIMITS.participantNameMax}
              enterKeyHint="done" autoComplete="off" placeholder={team === 'teacher' ? '例如 王老师' : '例如 乐乐爸爸'}
              onChange={(e) => update({ titles: { ...titles, [team]: e.target.value } })} />
          </label>
          <Expand show={team === 'parent' && Boolean(name)}>
            <div className="quick">{['妈妈', '爸爸', '爷爷', '奶奶'].map((relation) =>
              <button key={relation} type="button" onClick={() => update({ titles: { ...titles, parent: name + relation } })}>{name}{relation}</button>)}</div>
          </Expand>
        </> : <label>
          宝贝小名
          {missing && <small role="alert" className="field-error">请填写宝贝小名</small>}
          <input ref={nameField} name="childName" required aria-invalid={missing || undefined} value={child} maxLength={VALIDATION_LIMITS.childNameMax}
            enterKeyHint="done" autoComplete="off" placeholder="例如 乐乐" onChange={(e) => update({ child: e.target.value })} />
        </label>}
        {event.isFamilyEvent && <div>
          <Companions value={companion} onChange={(companion) => update({ companion })} />
          <p className="help">{name ? '名单上显示为「' + participant + '」' : '请选择陪同宝贝参加的家人'}</p>
        </div>}
        <label>备注 <small>选填 · 仅本人和管理员可见</small>
          <input value={note} maxLength={VALIDATION_LIMITS.noteMax} onChange={(e) => update({ note: e.target.value })}
            placeholder="例如 可帮忙搬道具" enterKeyHint="done" autoComplete="off" />
        </label>
        <Expand show={Boolean(duplicate)}>
          <p className="warning">名单里已有「{duplicate && duplicate.participantName}」，请核对是否重复报名。重名时可加一个区分字。</p>
        </Expand>
        {!preview && !admin && <p className="privacy"><LockKeyhole />
          <span>请用小名，勿填电话和住址。称呼在班级接龙中可见，本机会记住称呼。报名表存于香港。</span>
        </p>}
        <ErrorMessage message={error} />
        <Expand show={busy && slow}>
          <p className="warning" role="status">正在等待服务器确认，请勿重复提交。若先关闭窗口，请稍后在「{admin ? '报名管理' : '我的报名'}」核对结果。</p>
        </Expand>

        <Expand show={!synced && manual && Boolean(participant)}>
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
