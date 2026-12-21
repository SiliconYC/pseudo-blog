import { useState, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, CirclePlus, Flag, Leaf, Pencil, Plus, Sprout, UsersRound } from 'lucide-react';
import {
  EVENT_CATEGORIES, EVENT_MAP, HERO_IMAGE_PATH, TOTAL_CAPPED_SLOTS, ROLE_LABELS,
  type SportsEvent, type CategoryId, type EventCategory, type RegistrationRecord,
} from '../data/events';
import { groupByEvent } from '../data/signup';
import { Count, Expand, SheetButton, SwitchView } from './Shared';

export type PickEvent = (event: SportsEvent, record?: RegistrationRecord) => void;
export interface EventsProps {
  records: RegistrationRecord[];
  preview: boolean;
  synced: boolean;
  open: boolean;
  loading: boolean;
  onPick: PickEvent;
}

export function Hero({ records, synced, open, loading, preview }: Omit<EventsProps, 'onPick'>) {
  const filled = records.filter((r) => EVENT_MAP[r.eventId].maxSlots !== null).length;
  const status = preview ? '本机体验' : loading ? '正在同步' : !synced ? '未连接' : open ? '报名进行中' : '报名已截止';
  return <section className="hero" aria-label="运动会概览">
    <div className="hero-art">
      <img alt="金色农田里，家长在彩旗下加油，孩子们推着丰收的小木车跑过草地" src={HERO_IMAGE_PATH} />
    </div>
    <div className="hero-content">
      <div className={'status ' + (synced && open && !preview ? 'live' : '')}><i />{status}</div>
      <h1>
        <span>阳光田园<svg className="bloom" viewBox="0 0 54 48" aria-hidden="true">
          <path d="M13 38C5 27 4 14 8 4c12 8 18 23 5 34Z" fill="#78ae49" />
          <path d="M19 40C21 20 34 10 50 11c-4 14-11 27-31 29Z" fill="#4c8d42" />
          <path d="m18 44 17-21m-19 20-5-22" stroke="#416d36" strokeWidth="2.7" fill="none" strokeLinecap="round"/>
        </svg></span>
        <span>亲子运动会</span>
      </h1>
      <div className="hero-stats">
        <div><span>已报名</span><b><Count value={synced ? records.length : '—'} /></b><span>人次</span></div>
        <i />
        <div><span>限额项目剩余</span><b><Count value={synced ? TOTAL_CAPPED_SLOTS - filled : '—'} /></b><span>/ {TOTAL_CAPPED_SLOTS} 席</span></div>
      </div>
    </div>
  </section>;
}

function EventRow({ event, records, open, synced, preview, loading, onPick }: EventsProps & { event: SportsEvent }) {
  const [expanded, setExpanded] = useState(false);
  const list = groupByEvent(records, event);
  const mine = list.find((record) => record.mine);
  const full = synced && event.maxSlots !== null && list.length >= event.maxSlots;
  const closed = synced && !open;
  const edit = full && mine && !closed;
  const showList = expanded || list.length <= 3;
  const count = synced ? list.length : '—';
  const label = loading ? '先填写' : closed ? '已截止' : edit ? '已报名' : full ? '已满' :
    !synced ? '填信息' : mine ? '再报一个' : preview ? '试报名' : '报名';
  return <div className="event-row">
    <div className="row-line">
      <div className="row-info">
        <div className="row-title">
          <h3>{event.name}</h3>
          {event.maxSlots === null ? <span className="unlimited">不限名额</span> :
            <span className="slot"><Count value={count} /> / {event.maxSlots} {event.unit}</span>}
        </div>
        <p>{event.subtitle}</p>
      </div>
      <SheetButton className={'signup ' + (mine && synced ? 'joined' : '')}
        disabled={closed || Boolean(full && !mine)}
        onClick={() => onPick(event, edit ? mine : undefined)} aria-label={event.name + ' · ' + label}>
        {edit ? <Check /> : !closed && !full ? mine ? <CirclePlus /> : <Plus /> : null}
        {label}
      </SheetButton>
    </div>
    {event.maxSlots !== null && <div className="progress" role="progressbar" aria-label={event.name + '报名进度'}
      aria-valuemin={0} aria-valuemax={event.maxSlots} aria-valuenow={synced ? list.length : undefined}>
      <i style={{ transform: 'scaleX(' + (list.length / event.maxSlots) + ')' }} />
    </div>}
    {event.maxSlots === null && <div className="confirmed"><UsersRound size={15} />已确认 <Count value={count} /> 人</div>}
    <Expand show={list.length > 0}>
      <div className="roster">
        {list.length > 3 && <button className="subtle roster-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? '收起名单' : '查看接龙'} · {list.length} <ChevronDown className={expanded ? 'up' : ''} />
        </button>}
        <Expand show={showList}>
          <ol>
            <AnimatePresence initial={false}>
              {list.map((record) => <motion.li key={record.id} initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
                {event.allowRoleChoice && <small>{ROLE_LABELS[record.participantRole]} · </small>}
                {record.mine && synced && open ? <SheetButton className="my-name" onClick={() => onPick(event, record)}
                  aria-label={'修改或取消 ' + record.participantName + ' 的报名'}>{record.participantName} <Pencil /></SheetButton> :
                  <span>{record.participantName}</span>}
              </motion.li>)}
            </AnimatePresence>
          </ol>
        </Expand>
      </div>
    </Expand>
  </div>;
}

function Category({ category, ...props }: EventsProps & { category: EventCategory }) {
  const cap = category.events.reduce((sum, event) => sum + (event.maxSlots ?? 0), 0);
  const filled = category.events.reduce((sum, event) => sum + groupByEvent(props.records, event).length, 0);
  return <section className={'category ' + category.id} aria-labelledby={category.id}
    style={{ '--accent': category.accentHex, '--tint': category.softTintBg } as CSSProperties}>
    <div className="category-heading">
      <img src={category.imagePath} alt={category.imageAlt} width="96" height="96" />
      <div>
        <h2 id={category.id}>{category.title}</h2>
        <p>{category.summaryText}</p>
      </div>
      {cap > 0 && <span className="capacity">{props.synced ? <>剩 <Count value={cap - filled} /> {category.id === 'family' ? '组' : '人'}</> : '—'}</span>}
    </div>
    {category.events.map((event) => <EventRow key={event.id} event={event} {...props} />)}
  </section>;
}

export type Filter = 'all' | CategoryId;
const categories = [{ id: 'all' as const, title: '全部' }, ...EVENT_CATEGORIES];

export function Events({ selected, select, ...props }: EventsProps & { selected: Filter; select: (id: Filter) => void }) {
  const chosen = EVENT_CATEGORIES.find((category) => category.id === selected);
  return <div>
    <div className="event-heading">
      <h2><Flag fill="currentColor" />运动项目</h2>
      <div className="filter" role="group" aria-label="按类别筛选运动项目">
        {categories.map((option) => <button type="button" key={option.id} aria-pressed={selected === option.id}
          onClick={(e) => {
            select(option.id);
            const parent = e.currentTarget.parentElement!;
            if (parent.scrollWidth > parent.clientWidth) {
              parent.scrollTo({ left: e.currentTarget.offsetLeft - (parent.clientWidth - e.currentTarget.offsetWidth) / 2,
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
            }
          }}>
          {selected === option.id && <motion.span className="filter-active" layoutId="filter" />}
          <span>{option.title}</span>
        </button>)}
      </div>
    </div>
    <SwitchView id={selected}>
      {chosen ? <div className="single-category"><Category category={chosen} {...props} /></div> :
        <div className="categories">
          {EVENT_CATEGORIES.map((category, index) =>
            <motion.div className={'block-' + category.id} key={category.id}
              initial={{ opacity: 0, y: 13 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.045 * index, duration: 0.36 }}>
              <Category category={category} {...props} />
            </motion.div>)}
        </div>}
    </SwitchView>
    <div className="closing-note"><Leaf />大手拉小手，田园里见<Sprout /></div>
  </div>;
}
