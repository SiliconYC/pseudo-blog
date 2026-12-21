import { useEffect, useLayoutEffect, type RefObject } from 'react';

function editing(element: Element | null): element is HTMLInputElement | HTMLTextAreaElement {
  return (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) &&
    !element.readOnly && !element.disabled;
}

function frame() {
  const view = window.visualViewport;
  return {
    top: Math.max(0, Math.round(view?.offsetTop ?? 0)),
    height: Math.floor(view?.height || window.innerHeight),
  };
}

// Safari 和部分微信内置浏览器会分别发送可视区平移和缩放事件。
// 键盘动画进行中按帧合并，动画结束后再检查一次，避免漏掉最终高度。
function observeViewport(update: () => void) {
  const view = window.visualViewport;
  let raf = 0;
  let timer = 0;
  const tick = () => {
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); });
  };
  const settle = () => {
    tick();
    clearTimeout(timer);
    timer = window.setTimeout(tick, 380);
  };
  view?.addEventListener('resize', tick);
  view?.addEventListener('scroll', tick);
  window.addEventListener('resize', settle);
  window.addEventListener('orientationchange', settle);
  document.addEventListener('focusin', settle);
  document.addEventListener('focusout', settle);
  update();
  return () => {
    view?.removeEventListener('resize', tick);
    view?.removeEventListener('scroll', tick);
    window.removeEventListener('resize', settle);
    window.removeEventListener('orientationchange', settle);
    document.removeEventListener('focusin', settle);
    document.removeEventListener('focusout', settle);
    cancelAnimationFrame(raf);
    clearTimeout(timer);
  };
}

export function usePageControls() {
  useEffect(() => {
    const root = document.documentElement;
    const keyboard = (e: KeyboardEvent) => {
      if (e.key === 'Tab') root.setAttribute('data-keyboard', '');
    };
    const pointer = () => root.removeAttribute('data-keyboard');
    document.addEventListener('keydown', keyboard, true);
    document.addEventListener('pointerdown', pointer, true);
    let normalHeight = window.innerHeight;
    let width = window.innerWidth;
    const stop = observeViewport(() => {
      const field = document.activeElement;
      const typing = editing(field) && !field.closest('dialog');
      const { top, height } = frame();
      if (width !== window.innerWidth || !typing) {
        width = window.innerWidth;
        normalHeight = window.innerHeight;
      }
      // 收起输入法后，部分浏览器仍保留输入焦点。此时应当恢复底栏。
      const softKeyboard = typing && Math.max(normalHeight, window.innerHeight) - height > 90;
      root.toggleAttribute('data-typing', softKeyboard);
      if (!typing || !matchMedia('(max-width: 760px)').matches) return;
      const bounds = field.getBoundingClientRect();
      const lower = top + height - 18 - (softKeyboard ? 0 : document.querySelector('nav')?.offsetHeight ?? 0);
      if (bounds.bottom > lower) window.scrollBy(0, bounds.bottom - lower);
      else if (bounds.top < top + 12) window.scrollBy(0, bounds.top - top - 12);
    });
    return () => {
      document.removeEventListener('keydown', keyboard, true);
      document.removeEventListener('pointerdown', pointer, true);
      root.removeAttribute('data-typing');
      root.removeAttribute('data-keyboard');
      stop();
    };
  }, []);
}

export function useSheetViewport(dialog: RefObject<HTMLDialogElement | null>) {
  useLayoutEffect(() => {
    const node = dialog.current!;
    const root = document.documentElement;
    const body = document.body;
    const { scrollX, scrollY } = window;
    const focus = document.activeElement;
    const previous = { position: body.style.position, top: body.style.top,
      width: body.style.width, overflow: body.style.overflow };
    // 保持背景在点击前的位置。只给面板内容滚动，底部主操作留在键盘上方。
    Object.assign(body.style, {
      position: 'fixed', top: -scrollY + 'px', width: '100%', overflow: 'hidden',
    });
    root.setAttribute('data-sheet', '');
    if (node.showModal) node.showModal();
    else node.setAttribute('open', '');
    node.querySelector<HTMLButtonElement>('.close')?.focus({ preventScroll: true });

    const sync = () => {
      const { top, height } = frame();
      node.style.setProperty('--visible-height', height + 'px');
      node.style.setProperty('--visible-top', top + 'px');
      node.toggleAttribute('data-compact', height < 505);
      node.toggleAttribute('data-short', height < 345);
      node.toggleAttribute('data-tiny', height < 240);
      const field = document.activeElement;
      if (!editing(field) || !node.contains(field)) return;
      const viewport = field.closest<HTMLElement>('.sheet-body');
      if (!viewport) return;
      const clip = viewport.getBoundingClientRect();
      const rect = field.getBoundingClientRect();
      const margin = Math.min(9, Math.max(0, Math.floor((clip.height - rect.height) / 2)));
      const overflow = rect.bottom + margin - clip.bottom;
      if (overflow > 0) viewport.scrollTop += Math.ceil(overflow);
      else if (rect.top < clip.top + margin) viewport.scrollTop -= Math.ceil(clip.top + margin - rect.top);
    };
    const stop = observeViewport(sync);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync);
    observer?.observe(node.querySelector('.sheet-body')!);
    return () => {
      stop();
      observer?.disconnect();
      node.close?.();
      root.removeAttribute('data-sheet');
      Object.assign(body.style, previous);
      window.scrollTo(scrollX, scrollY);
      if (focus instanceof HTMLElement && focus.isConnected) focus.focus({ preventScroll: true });
    };
  }, [dialog]);
}
