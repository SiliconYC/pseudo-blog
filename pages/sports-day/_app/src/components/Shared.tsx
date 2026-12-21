import { useId, useRef, useState, useLayoutEffect, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Copy, LoaderCircle, X } from 'lucide-react';
import { copyText } from '../data/signup';
import { companions, type Companion } from '../utils/localProfile';

export function SwitchView({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  return <AnimatePresence initial={false} mode="wait">
    <motion.div key={id}
      initial={{ opacity: 0, y: reduce ? 0 : 12 }}
      animate={{ opacity: 1, y: 0, transition: { duration: reduce ? 0 : 0.32 } }}
      exit={{ opacity: 0, y: reduce ? 0 : -5, transition: { duration: reduce ? 0 : 0.13 } }}>
      {children}
    </motion.div>
  </AnimatePresence>;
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

export function Sheet({ children, title, close, locked }: {
  children: ReactNode; title: string; close: () => void; locked: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const reduce = useReducedMotion();
  useLayoutEffect(() => {
    const node = dialog.current!;
    const previous = document.body.style.overflow;
    const focus = document.activeElement;
    document.body.style.overflow = 'hidden';
    if (node.showModal) node.showModal();
    else node.setAttribute('open', '');
    node.querySelector<HTMLButtonElement>('.close')?.focus({ preventScroll: true });
    return () => {
      node.close?.();
      document.body.style.overflow = previous;
      if (focus instanceof HTMLElement && focus.isConnected) focus.focus({ preventScroll: true });
    };
  }, []);
  return <motion.dialog ref={dialog} aria-label={title} className="overlay"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    transition={{ duration: reduce ? 0 : 0.22 }}
    onCancel={(e) => { e.preventDefault(); if (!locked) close(); }}
    onClick={(e) => { if (e.target === e.currentTarget && !locked) close(); }}>
    <motion.div className="sheet" initial={{ y: reduce ? 0 : 65, scale: reduce ? 1 : 0.97 }}
      animate={{ y: 0, scale: 1 }} exit={{ y: reduce ? 0 : 44, opacity: 0, transition: { duration: reduce ? 0 : 0.18 } }}>
      <div className="sheet-top">
        <h2>{title}</h2>
        <button className="close icon-button" type="button" aria-label="关闭弹窗" disabled={locked} onClick={close}><X /></button>
      </div>
      <div className="sheet-body">{children}</div>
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

export function Companions({ value, onChange }: { value: Companion; onChange: (value: Companion) => void }) {
  return <div>
    <p className="field-title">陪同家人</p>
    <Choice options={companions.map((name) => [name, name] as const)} value={value} label="陪同家人" onChange={onChange} />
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
