import { useId, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, ChevronDown, ChevronRight, Flag, Pencil, Plus } from 'lucide-react';
import {
  EVENT_CATEGORIES, EVENT_MAP, HERO_IMAGE_PATH, TOTAL_CAPPED_SLOTS, ROLE_LABELS,
  type SportsEvent, type CategoryId, type EventCategory, type RegistrationRecord,
} from '../data/events';
import { Count, Expand, SheetButton, SwitchView } from './Shared';
import { groupByEvent } from '../data/signup';

export type PickEvent = (event: SportsEvent, record?: RegistrationRecord) => void;
export interface EventsProps {
  records: RegistrationRecord[];
  preview: boolean;
  synced: boolean;
  open: boolean;
  loading: boolean;
  onPick: PickEvent;
}

export function Hero({ synced, open, loading, preview, start }: Omit<EventsProps, 'onPick'> & { start: () => void }) {
  const closed = synced && !open;
  const status = preview ? '本机体验' : loading ? '正在同步名额' : !synced ? '未连接' : open ? '报名进行中' : '报名已截止';
  return <section className="hero" aria-label="运动会概览">
    <img className="hero-art" alt="妈妈和举着接力棒的孩子手拉手跑过田野" src={HERO_IMAGE_PATH} fetchPriority="high" />
    <div className="hero-content">
      <div className={'status ' + (synced && open && !preview ? 'live' : '')} role="status">
        <i /><span key={status}>{status}</span>
      </div>
      <h1>亲子运动会</h1>
      <p>{closed ? '可在接龙汇总里查看' : '免注册，填小名即可'}</p>
      <SheetButton className="start" onClick={start} disabled={closed}>
        {closed ? '报名已截止' : preview ? '选项目试填' : !synced && !loading ? '填写报名信息' : '选项目报名'}
        {!closed && <ArrowRight />}
      </SheetButton>
    </div>
  </section>;
}

function EventRow({ event, records, open, synced, preview, loading, onPick, index }: EventsProps & {
  event: SportsEvent; index: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const list = groupByEvent(records, event);
  const mine = list.find((record) => record.mine);
  const capped = event.maxSlots !== null;
  const full = synced && event.maxSlots !== null && list.length >= event.maxSlots;
  const closed = synced && !open;
  const edit = !!(mine && synced && !closed);
  const disabled = closed || (full && !mine);
  const label = closed ? '已截止' : edit ? '已报名' : full ? '已满' : !synced && !loading ? '填信息' : preview ? '试报名' : '报名';
  const unit = event.isFamilyEvent ? '组' : '人';
  const shown = expanded ? list : list.slice(0, 3);
  const detail = event.categoryId === 'relay' ? event.subtitle.split(' · ')[1] :
    event.allowRoleChoice ? '家长队或教师队' : event.isFamilyEvent ? event.subtitle : '';
  return <div className={'event-row' + (edit ? ' enrolled' : '')}>
    <SheetButton className={'signup' + (edit ? ' joined' : '')} type="button" disabled={disabled}
      onClick={() => onPick(event, edit ? mine : undefined)}>
      {event.categoryId === 'relay' && <span className="relay-number">{'0' + (index + 1)}</span>}
      <span className="row-info">
        <span className="row-title">{event.name}</span>
        {detail && <span className="row-detail">{detail}</span>}
        <span className="row-quota">
          {event.categoryId === 'relay' && <span>第{['一', '二', '三', '四', '五'][index]}棒<i /></span>}
          {capped ? <>
            {synced ? <><span>剩 <Count value={event.maxSlots! - list.length} /> {unit}</span>
              <span className="cap-total"> / 共 {event.maxSlots} {unit}</span></> : '共 ' + event.maxSlots + ' ' + unit}
          </> : <>不限名额{synced && <> · 已有 <Count value={list.length} /> 人参加</>}</>}
        </span>
      </span>
      <span className="join-action">
        {edit && <Check />}
        <span key={label}>{label}</span>
        {!disabled && !edit && <ChevronRight />}
      </span>
    </SheetButton>
    <Expand show={list.length > 0}>
      <div className="roster">
        <ol>
          <AnimatePresence initial={false}>
            {shown.map((record) => <motion.li key={record.id} initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }}>
              {event.allowRoleChoice && <small>{ROLE_LABELS[record.participantRole]} · </small>}
              {record.mine && synced && open ? <SheetButton className="my-name" onClick={() => onPick(event, record)}
                aria-label={'修改或取消 ' + record.participantName + ' 的报名'}>{record.participantName} <Pencil /></SheetButton> :
                <span>{record.participantName}</span>}
            </motion.li>)}
          </AnimatePresence>
        </ol>
        {list.length > 3 && <button className="subtle roster-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? '收起名单' : '查看全部 ' + list.length + ' ' + unit}<ChevronDown className={expanded ? 'up' : ''} />
        </button>}
        {edit && !full && <SheetButton className="extra" onClick={() => onPick(event)}><Plus />{event.isFamilyEvent ? '再报一组' : '再报一位'}</SheetButton>}
      </div>
    </Expand>
  </div>;
}

function Category({ category, ...props }: EventsProps & { category: EventCategory }) {
  const heading = useId();
  const cap = category.events.reduce((sum, event) => sum + (event.maxSlots ?? 0), 0);
  const filled = category.events.reduce((sum, event) => sum + groupByEvent(props.records, event).length, 0);
  return <section className={'category ' + category.id} aria-labelledby={heading}
    style={{ '--accent': category.accentHex, '--tint': category.softTintBg } as CSSProperties}>
    <div className="category-heading">
      <img src={category.imagePath} alt="" width="64" height="64" />
      <div>
        <h3 id={heading}>{category.title}</h3>
        <p>{category.summaryText}</p>
      </div>
      {cap > 0 && props.synced && <div className="capacity">
        <span><Count value={filled} /> / {cap}</span>
        <div className="progress" role="progressbar" aria-label={category.title + '报名进度'} aria-valuemin={0}
          aria-valuemax={cap} aria-valuenow={filled}>
          <i style={{ transform: 'scaleX(' + (filled / cap) + ')' }} />
        </div>
      </div>}
    </div>
    {category.events.map((event, index) => <EventRow key={event.id} event={event} index={index} {...props} />)}
  </section>;
}

export type Filter = 'all' | CategoryId;
const categories = [{ id: 'all' as const, title: '全部' }, ...EVENT_CATEGORIES];

export function Events({ selected, select, ...props }: EventsProps & { selected: Filter; select: (id: Filter) => void }) {
  const chosen = EVENT_CATEGORIES.find((category) => category.id === selected);
  const [restore, setRestore] = useState<{ from: number; to: number }>();
  const filled = props.records.filter((r) => EVENT_MAP[r.eventId].maxSlots !== null).length;
  const reduce = useReducedMotion();
  return <div className="catalog">
    <div className="event-heading">
      <h2><Flag fill="currentColor" />报名项目</h2>
      <div className="hero-stats">
        <span>已报名 <b><Count value={props.synced ? props.records.length : '—'} /></b> 人次</span>
        <i />
        <span>限额项目剩 <b><Count value={props.synced ? TOTAL_CAPPED_SLOTS - filled : '—'} /></b> 席</span>
      </div>
    </div>
    <div className="filter" role="group" aria-label="按类别筛选运动项目">
      {categories.map((option) => <button type="button" key={option.id} aria-pressed={selected === option.id}
        onClick={(e) => {
          const bar = e.currentTarget.parentElement!;
          if (bar.scrollWidth > bar.clientWidth) {
            bar.scrollTo({ left: e.currentTarget.offsetLeft - (bar.clientWidth - e.currentTarget.offsetWidth) / 2,
              behavior: reduce ? 'auto' : 'smooth' });
          }
          if (bar.getBoundingClientRect().top <= 1 && getComputedStyle(bar).position === 'sticky') {
            const gap = parseFloat(getComputedStyle(bar).marginBottom);
            const to = window.scrollY + bar.nextElementSibling!.getBoundingClientRect().top - bar.offsetHeight - gap;
            if (option.id === selected) {
              window.scrollTo({ top: to, behavior: reduce ? 'auto' : 'smooth' });
              return;
            }
            setRestore({ from: window.scrollY, to });
          } else {
            setRestore(undefined);
          }
          select(option.id);
        }}>
        {selected === option.id && <motion.span className="filter-active" layoutId="filter" />}
        <span>{option.title}</span>
      </button>)}
    </div>
    <SwitchView id={selected} restore={restore}>
      {chosen ? <div className="single-category"><Category category={chosen} {...props} /></div> :
        <div className="categories">
          {EVENT_CATEGORIES.map((category, index) =>
            <motion.div className={'block-' + category.id} key={category.id}
              initial={{ opacity: 0, y: reduce ? 0 : 15 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: reduce ? 0 : 0.04 * index, duration: reduce ? 0 : 0.34 }}>
              <Category category={category} {...props} />
            </motion.div>)}
        </div>}
    </SwitchView>
  </div>;
}
