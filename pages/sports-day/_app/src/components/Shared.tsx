import { useId, useRef, useState, useLayoutEffect, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react';
import { ArrowLeft, Check, Copy, LoaderCircle, X } from 'lucide-react';
import { useSheetViewport } from '../viewport';
import { copyText } from '../data/signup';
import type { EventId } from '../data/events';

// 两行五列的绘本图集。栏目排序改变时仍按项目编号取图。
const stickers: Record<EventId, number> = {
  relay_crawl: 0, relay_seed: 1, relay_harvest: 2, relay_cart: 3, relay_sugarcane: 4,
  kids_tug: 5, family_pole: 6, family_corn: 7, pk_snake: 8, pk_tug: 9,
};
export function EventIcon({ id }: { id: EventId }) {
  const cell = stickers[id];
  return <span className="event-icon" aria-hidden="true"
    style={{ backgroundPosition: (cell % 5) * 25 + '% ' + (cell < 5 ? '0%' : '100%') }} />;
}

function View({ children }: { children: ReactNode }) {
  const present = useIsPresent();
  return <motion.div className="view" inert={!present} aria-hidden={!present}
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0, transition: { duration: .29, ease: [.2, .85, .28, 1] } }}
    exit={{ opacity: 0, y: -4, transition: { duration: .17, ease: 'easeOut' } }}>
    {children}
  </motion.div>;
}

export function SwitchView({ id, children, restore }: {
  id: string; children: ReactNode; restore?: { from: number; to: number };
}) {
  const reduce = useReducedMotion();
  const host = useRef<HTMLDivElement>(null);
  const last = useRef<{ id: string; height: number; animation?: Animation; card?: Animation } | null>(null);
  useLayoutEffect(() => {
    const el = host.current!;
    const previous = last.current;
    const from = previous?.animation?.playState === 'running' ? el.offsetHeight : previous?.height;
    previous?.animation?.cancel();
    previous?.card?.cancel();
    const height = el.offsetHeight;
    const state: NonNullable<typeof last.current> = { id, height };
    last.current = state;
    // 只改变容器高度。连续切换从动画当前帧继续，文字和图标始终保持原比例。
    const catalog = el.parentElement?.classList.contains('catalog');
    const restoringScroll = !catalog && restore && restore.to > 0;
    if (!reduce && !restoringScroll && el.animate && from && Math.abs(from - height) > 1 && previous?.id !== id) {
      const timing = { duration: 435, easing: 'cubic-bezier(.24,.78,.25,1)' };
      state.animation = el.animate([
        { height: from + 'px', overflow: 'clip' }, { height: height + 'px', overflow: 'clip' },
      ], timing);
      // 短列表也有可见的下边缘，收起时最多留一行的余量，防止撑出大片空白。
      const card = el.querySelector<HTMLElement>(':scope > .view:not([inert]) > .single-category > .category');
      if (card && from > height) {
        state.card = card.animate([{ height: Math.min(from, height + 86) + 'px' }, { height: height + 'px' }], timing);
      }
    }
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (state.animation?.playState !== 'running') state.height = el.offsetHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [id, reduce, restore]);
  useLayoutEffect(() => {
    if (!restore) return;
    // 新页在首帧前归位。旧页在原位置淡出，避免内容跟着浏览器滚动。
    window.scrollTo(0, restore.to);
    const oldView = host.current?.querySelector<HTMLElement>(':scope > [inert]');
    // 快速点回时 React 会复用正在退场的节点。偏移量只在 inert 期间生效。
    if (oldView) oldView.style.setProperty('--leave-offset', (window.scrollY - restore.from) + 'px');
  }, [restore]);
  return <div className="view-host" ref={host}>
    {reduce ? <div key={id}>{children}</div> : <AnimatePresence initial={false}>
      <View key={id}>{children}</View>
    </AnimatePresence>}
  </div>;
}

export function Expand({ show, children }: { show: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  return <AnimatePresence initial={false}>
    {show && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }} transition={{ duration: reduce ? 0 : 0.26 }} style={{ overflow: 'hidden' }}>
      {children}
    </motion.div>}
  </AnimatePresence>;
}

export function Count({ value }: { value: number | string }) {
  const reduce = useReducedMotion();
  if (reduce) return <span className="count">{value}</span>;
  return <span className="count">
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={value} initial={{ y: '60%', opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        exit={{ y: '-60%', opacity: 0 }} transition={{ duration: 0.26 }}>{value}</motion.span>
    </AnimatePresence>
  </span>;
}

export function SheetButton({ onClick, ...props }: ComponentPropsWithoutRef<'button'>) {
  // WebKit 触摸点击时会先让按钮失去焦点。显式记录触发点，关闭后可回到原处。
  return <button {...props} aria-haspopup="dialog" onClick={(e) => {
    e.currentTarget.focus({ preventScroll: true });
    onClick?.(e);
  }} />;
}

export function Sheet({ children, title, close, locked, footer, caption, back, kind = 'form' }: {
  children: ReactNode; title: string; close: () => void; locked: boolean;
  footer?: ReactNode; caption?: ReactNode; back?: () => void; kind?: 'picker' | 'form' | 'info' | 'confirm';
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const present = useIsPresent();
  const previous = useRef<{ height: number; width: number; title: string } | null>(null);
  const reduce = useReducedMotion();
  const compact = (kind === 'picker' || kind === 'info') && matchMedia('(max-width: 760px)').matches;
  useSheetViewport(dialog);
  useLayoutEffect(() => {
    const body = dialog.current!.querySelector<HTMLElement>('.sheet-body')!;
    const el = panel.current!;
    const last = previous.current;
    if (last && title !== last.title) {
      body.scrollTop = 0;
      dialog.current!.querySelector<HTMLButtonElement>('.close')?.focus({ preventScroll: true });
    }
    const height = el.offsetHeight;
    const width = el.offsetWidth;
    previous.current = { height, width, title };
    if (!last || title === last.title || reduce || !el.animate) return;
    if (kind === 'confirm' && !footer) return;
    if (kind === 'confirm' || kind === 'form') {
      const enter = el.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: 220, easing: 'ease-out' });
      return () => enter.cancel();
    }
    const animation = el.animate([
      { height: last.height + 'px', width: last.width + 'px' },
      { height: height + 'px', width: width + 'px' },
    ],
      { duration: 285, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    return () => animation.cancel();
  }, [title, kind, reduce]);

  return <motion.dialog ref={dialog} aria-label={title} className="overlay" data-kind={kind}
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    transition={{ duration: reduce ? 0 : 0.23 }}
    onCancel={(e) => { e.preventDefault(); if (!locked) close(); }}
    onClick={(e) => { if (e.target === e.currentTarget && !locked) close(); }}>
    <motion.div ref={panel} className="sheet" inert={!present}
      initial={{ y: reduce ? 0 : compact ? '75%' : 24, scale: reduce || compact ? 1 : 0.965 }}
      animate={{ y: 0, scale: 1, transition: { duration: reduce ? 0 : 0.39, ease: [0.19, 1, 0.29, 1] } }}
      exit={{ y: reduce ? 0 : compact ? '50%' : 18, opacity: 0,
        transition: { duration: reduce ? 0 : 0.23, ease: [0.4, 0, 0.95, 0.6] } }}>
      {kind !== 'confirm' && <div className="sheet-top">
        {back && <button type="button" aria-label="重选项目" className="icon-button sheet-back" disabled={locked} onClick={back}>
          <ArrowLeft />
        </button>}
        <div className="sheet-heading" key={title}>
          <h2>{title}</h2>
          {caption && <p className="sheet-caption">{caption}</p>}
        </div>
        <button className="close icon-button" type="button" aria-label="关闭弹窗" disabled={locked} onClick={close}><X /></button>
      </div>}
      <div className="sheet-body">
        <motion.div key={title} className="sheet-view"
          initial={kind === 'confirm' && !footer ? false : { opacity: 0, x: reduce ? 0 : kind === 'picker' ? -12 : 14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: reduce ? 0 : 0.3 }}>
          {children}
        </motion.div>
      </div>
      {footer && <div className="sheet-footer" onPointerDown={(event) => {
        // 输入中点击确认，不让键盘先收起而使按钮在松手前移位。
        if (event.button === 0 && document.activeElement?.matches('input, textarea') &&
          (event.target as Element).closest('button')) event.preventDefault();
      }}>{footer}</div>}
    </motion.div>
  </motion.dialog>;
}

export function Choice<T extends string>({ options, value, onChange, label }: {
  options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void; label: string;
}) {
  const group = useId();
  return <div className="choices" role="group" aria-label={label}>
    {options.map(([key, name]) => <button type="button" key={key} aria-pressed={key === value}
      onClick={() => onChange(key)}>
      {key === value && <motion.i layoutId={group} />}
      {name}
    </button>)}
  </div>;
}


export function CopyButton({ text, label, className = 'primary' }: { text: string; label: string; className?: string }) {
  const [result, setResult] = useState<'ok' | 'manual'>();
  return <>
    <button type="button" className={className} onClick={async () => {
      if (await copyText(text)) {
        setResult('ok');
        window.setTimeout(() => setResult((value) => value === 'ok' ? undefined : value), 4000);
      } else setResult('manual');
    }}>
      {result === 'ok' ? <><Check />已复制</> : <><Copy />{label}</>}
    </button>
    <Expand show={result === 'manual'}><p className="help" role="status">请长按下方文字复制</p>
      <textarea readOnly value={text} onFocus={(e) => e.currentTarget.select()} aria-label="手动复制" /></Expand>
  </>;
}

export function Spinner() {
  return <LoaderCircle aria-hidden className="spinner" />;
}

export function ErrorMessage({ message }: { message?: string }) {
  return <Expand show={Boolean(message)}><p className="error" role="alert">{message}</p></Expand>;
}

export function Progress({ count, max, name }: { count: number; max: number | null; name: string }) {
  if (!max || max <= 1 || count < 1 || count >= max) return null;
  return <span className="seat-progress" role="progressbar" aria-label={name + '报名进度'}
    aria-valuenow={count} aria-valuemin={0} aria-valuemax={max}>
    <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: count / max }} transition={{ duration: .38, ease: 'easeOut' }} />
  </span>;
}
