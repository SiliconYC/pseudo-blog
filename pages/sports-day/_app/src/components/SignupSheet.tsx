import { useEffect, useState, type FormEvent } from 'react';
import { Check, LockKeyhole, Trash2 } from 'lucide-react';
import { explain } from '../board';
import {
  ROLE_LABELS, VALIDATION_LIMITS, type RegistrationInput, type RegistrationRecord, type SportsEvent,
} from '../data/events';
import { cleanText, familyName, groupByEvent, normalize } from '../data/signup';
import { companions, type Companion, type Profile } from '../utils/localProfile';
import { Choice, Companions, CopyButton, ErrorMessage, Expand, Sheet, Spinner } from './Shared';

export type Selection = { event: SportsEvent; record?: RegistrationRecord };
type Props = Selection & {
  records: RegistrationRecord[];
  synced: boolean;
  loading: boolean;
  open: boolean;
  preview: boolean;
  admin: boolean;
  profile: Profile;
  close: () => void;
  save: (input: RegistrationInput, companion?: Companion) => Promise<void>;
  remove: (record: RegistrationRecord) => Promise<void>;
};

export function SignupSheet({ event, record, records, synced, loading, open, preview, admin, profile, close, save, remove }: Props) {
  const [child, setChild] = useState(record?.childName ?? profile.childName);
  const [companion, setCompanion] = useState<Companion>(() => {
    if (!record) return profile.defaultCompanion;
    return companions.find((item) => familyName(record.childName, item) === record.participantName) ?? profile.defaultCompanion;
  });
  const [team, setTeam] = useState<'parent' | 'teacher'>(record?.participantRole === 'teacher' ? 'teacher'
    : record ? 'parent' : profile.identityMode);
  const [titles, setTitles] = useState(() => ({
    parent: record?.participantRole === 'parent' ? record.participantName :
      child ? child + (companion === '全家' ? '妈妈' : companion) : '',
    teacher: record?.participantRole === 'teacher' ? record.participantName : profile.teacherName,
  }));
  const [note, setNote] = useState(record?.note ?? '');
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
  const title = (record ? '修改报名' : admin ? '补录报名' : preview ? '试填报名' : '报名') + ' · ' + event.name;
  const manualText = ['运动会报名申请（待老师确认）', event.name + ' · ' + ROLE_LABELS[role], participant,
    input.note && '备注 ' + input.note].filter(Boolean).join('\n');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || closed || full || confirm || loading) return;
    setError(undefined);
    try {
      const clean = normalize(input);
      if (!synced) {
        setManual(true);
        return;
      }
      setBusy(true);
      await save(clean, event.isFamilyEvent ? companion : undefined);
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

  return <Sheet title={title} close={close} locked={busy && !slow}>
    <form onSubmit={submit}>
      <p className="sheet-caption">
        {loading ? '正在核实名额，可以先填好信息。' :
          !synced ? '尚未连接，无法核实名额。可以把报名信息私发老师。' :
          preview ? '本机体验，试填不会进入班级名单。' :
          closed ? '报名已截止，请联系老师。' :
          remaining === null ? '全班参与 · 已有 ' + list.length + ' 人确认' :
          full ? '名额刚刚报满了，看看其他项目吧。' :
          '限 ' + event.maxSlots + ' ' + event.unit + ' · 还剩 ' + remaining + ' ' + event.unit}
      </p>
      <fieldset className="form-stack" disabled={busy || closed}>
        {event.allowRoleChoice ? <>
          <Choice label="选择参赛阵营" options={[['parent', '家长队'], ['teacher', '教师队']]}
            value={team} onChange={setTeam} />
          <label>
            {team === 'teacher' ? '老师称呼' : '家长称呼'}
            <input name="participant" required value={titles[team]} maxLength={VALIDATION_LIMITS.participantNameMax}
              autoComplete="off" placeholder={team === 'teacher' ? '例如 王老师' : '例如 乐乐爸爸'}
              onChange={(e) => setTitles({ ...titles, [team]: e.target.value })} />
          </label>
          <Expand show={team === 'parent' && Boolean(name)}>
            <div className="quick">{['妈妈', '爸爸', '爷爷', '奶奶'].map((relation) =>
              <button key={relation} type="button" onClick={() => setTitles({ ...titles, parent: name + relation })}>{name}{relation}</button>)}</div>
          </Expand>
        </> : <label>
          宝贝小名
          <input name="childName" required value={child} maxLength={VALIDATION_LIMITS.childNameMax}
            autoComplete="off" placeholder="例如 乐乐" onChange={(e) => setChild(e.target.value)} />
        </label>}
        {event.isFamilyEvent && <div>
          <Companions value={companion} onChange={setCompanion} />
          <Expand show={Boolean(name)}><p className="help">名单上显示为「{participant}」</p></Expand>
        </div>}
        <label>备注 <small>选填 · 仅本人和管理员可见</small>
          <input value={note} maxLength={VALIDATION_LIMITS.noteMax} onChange={(e) => setNote(e.target.value)}
            placeholder="例如 可帮忙搬道具" autoComplete="off" />
        </label>
        <Expand show={Boolean(duplicate)}>
          <p className="warning">名单里已有「{duplicate && duplicate.participantName}」，请核对是否重复报名。重名时可加一个区分字。</p>
        </Expand>
        {!preview && !admin && <p className="privacy"><LockKeyhole />
          <span>持班级链接的人能看到接龙称呼。请由监护人填写孩子小名，不填电话和住址。报名表存于香港，本机会记住称呼。</span>
        </p>}
        <ErrorMessage message={error} />
        <Expand show={busy && slow}>
          <p className="warning" role="status">正在等待服务器确认，请勿重复提交。若先关闭窗口，请稍后在「{admin ? '报名管理' : '我的报名'}」核对结果。</p>
        </Expand>
        {!confirm && <button className="primary wide" type="submit" disabled={loading || full || (Boolean(record) && !synced)}>
          {busy ? <><Spinner />正在保存…</> :
            loading ? <><Spinner />正在核实名额…</> :
            full ? '已报满' : !synced ? '生成报名信息' : record ? '保存修改' :
            preview ? '保存试填' : admin ? '确认补录' : <><Check />确认报名</>}
        </button>}
        <Expand show={!synced && manual && Boolean(participant)}>
          <div className="manual">
            <p>尚未报名。请私发老师，等老师回复确认。</p>
            <pre>{manualText}</pre>
            <CopyButton text={manualText} label="复制报名信息" />
          </div>
        </Expand>
        {record && !confirm && <button type="button" className="danger-text wide" disabled={!synced} onClick={() => setConfirm(true)}>
          <Trash2 />取消该项目报名</button>}
        <Expand show={confirm}>
          <div className="confirm"><p>确定取消「{record?.participantName}」的报名并释放名额吗？</p>
            <div className="actions">
              <button type="button" className="soft" onClick={() => setConfirm(false)}>再想想</button>
              <button type="button" className="danger" disabled={!synced} onClick={cancel}>{busy ? '正在取消…' : '确认取消报名'}</button>
            </div>
          </div>
        </Expand>
      </fieldset>
    </form>
  </Sheet>;
}
