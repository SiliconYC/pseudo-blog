'use strict';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const motion = (() => {
  const feed = document.querySelector('.feed');
  const tools = document.querySelector('.tools');
  const cards = document.querySelector('#cards');
  const mobile = matchMedia('(max-width: 650px)');
  const nav = document.querySelector('#cities');
  let slide, outgoing, gesture, frame, destination;
  const smooth = () => reduceMotion.matches ? 'instant' : 'smooth';

  function alignTab(reveal) {
    const tab = nav.querySelector('[aria-pressed=true]');
    if (!tab) return;
    nav.style.setProperty('--pill-x', tab.offsetLeft + 'px');
    nav.style.setProperty('--pill-width', tab.offsetWidth + 'px');
    if (!reveal) return;
    const left = tab.offsetLeft - nav.scrollLeft;
    if (left < 12 || left + tab.offsetWidth > nav.clientWidth - 12) {
      nav.scrollTo({left:tab.offsetLeft - (nav.clientWidth-tab.offsetWidth)/2, behavior:smooth()});
    }
  }
  new ResizeObserver(() => alignTab(true)).observe(nav);

  function stopSlide() {
    if (slide) {
      slide.onfinish = null;
      slide.cancel();
    }
    outgoing?.remove();
    outgoing = slide = null;
  }

  // 只保留屏幕内的旧卡片，避免从列表深处切换时复制整条长列表。
  function snapshot() {
    const layer = document.createElement('div');
    layer.className = 'outgoing';
    layer.inert = true;
    layer.setAttribute('aria-hidden','true');
    const edge = tools.getBoundingClientRect().bottom;
    layer.style.clipPath = 'inset(' + edge + 'px 0 0)';
    for (const node of feed.querySelectorAll('.result,article,.empty,.lost,footer')) {
      const r = node.getBoundingClientRect();
      if (r.bottom <= edge || r.top >= innerHeight || !r.height) continue;
      const copy = node.cloneNode(true);
      copy.removeAttribute('id');
      for (const child of copy.querySelectorAll('[id]')) child.removeAttribute('id');
      Object.assign(copy.style, {
        position:'absolute', left:r.left+'px', top:r.top+'px',
        width:r.width+'px', height:r.height+'px', margin:0
      });
      layer.append(copy);
    }
    return layer;
  }

  function switchPage(direction, render) {
    stopSlide();
    stopStep();
    if (!direction || reduceMotion.matches || !feed.animate) {
      render();
      return;
    }
    outgoing = snapshot();
    document.body.append(outgoing);
    render();
    const timing = {duration:410, easing:'cubic-bezier(.22,.78,.22,1)'};
    const at = x => ({transform:'translate3d(' + x + '%,0,0)'});
    outgoing.animate([at(0),at(-direction*100)], timing);
    slide = feed.animate([at(direction*100),at(0)], timing);
    slide.onfinish = stopSlide;
  }

  function stopStep() {
    cancelAnimationFrame(frame);
    destination = null;
    gesture = null;
  }

  // 顶部工具栏下留出间距。卡片过高时增加停靠点，保证地址和操作区可以完整读到。
  function stops() {
    const height = innerHeight;
    const offset = tools.offsetHeight + 16;
    const max = Math.max(0, document.documentElement.scrollHeight - height);
    const points = [0];
    const add = y => {
      const position = Math.min(max, Math.round(y));
      if (position > points[points.length - 1] + 3) points.push(position);
    };
    for (const card of cards.children) {
      const rect = card.getBoundingClientRect();
      const start = scrollY + rect.top - offset;
      const end = scrollY + rect.bottom - height + 12;
      if (card !== cards.firstElementChild || end > 0) add(start);
      const stride = Math.max(100, height - offset - 60);
      for (let y = start + stride; y < end; y += stride) add(y);
      add(end);
    }
    add(max);
    return points;
  }

  function settle(y) {
    stopStep();
    const start = scrollY;
    const distance = y - start;
    if (reduceMotion.matches || Math.abs(distance) < 2) {
      window.scrollTo(0,y);
      return;
    }
    destination = y;
    const begin = performance.now();
    const duration = Math.min(450, 245 + Math.abs(distance) * .29);
    function tick(time) {
      const t = Math.min(1,Math.max(0,(time-begin)/duration));
      window.scrollTo(0, start + distance * (1 - (1-t)**4));
      if (t < 1) frame = requestAnimationFrame(tick);
      else destination = null;
    }
    frame = requestAnimationFrame(tick);
  }

  function nearest(points, position) {
    return points.reduce((best,y,i) =>
      Math.abs(y-position) < Math.abs(points[best]-position) ? i : best, 0);
  }

  function active() {
    return mobile.matches && cards.childElementCount &&
      (!window.visualViewport || visualViewport.scale === 1) &&
      !document.querySelector('dialog[open]');
  }

  cards.addEventListener('touchstart', e => {
    gesture = null;
    if (e.touches.length !== 1 || !active() || !getSelection().isCollapsed) return;
    const touch = e.touches[0];
    gesture = {x:touch.clientX, y:touch.clientY, time:e.timeStamp, moving:false};
  }, {passive:true});

  cards.addEventListener('touchmove', e => {
    if (!gesture) return;
    if (!e.cancelable || e.touches.length !== 1 || !getSelection().isCollapsed) {
      gesture = null;
      return;
    }
    const touch = e.touches[0];
    const dy = gesture.y - touch.clientY;
    if (!gesture.moving) {
      if (Math.abs(dy) < Math.abs(gesture.x - touch.clientX)) {
        gesture = null;
        return;
      }
      const points = stops();
      const index = nearest(points, destination ?? scrollY);
      cancelAnimationFrame(frame);
      destination = null;
      Object.assign(gesture, {points,index,origin:scrollY,moving:true});
    }
    e.preventDefault();
    if (reduceMotion.matches) return;
    // 拖动只预览一小段，松手后再按方向移动一格，不把惯性传给长列表。
    const {points,index,origin} = gesture;
    const next = points[index+Math.sign(dy)] ?? points[index];
    const limit = Math.min(130, Math.abs(next-origin));
    window.scrollTo(0, origin + Math.sign(dy)*Math.min(limit,Math.abs(dy)*.54));
  }, {passive:false});

  cards.addEventListener('touchend', e => {
    const drag = gesture;
    gesture = null;
    if (!drag?.moving) return;
    const dy = drag.y - e.changedTouches[0].clientY;
    const threshold = e.timeStamp - drag.time < 230 ? 22 : 44;
    const step = Math.abs(dy) >= threshold ? Math.sign(dy) : 0;
    settle(drag.points[drag.index + step] ?? drag.points[drag.index]);
  }, {passive:true});
  cards.addEventListener('touchcancel', () => {
    if (gesture?.moving) settle(gesture.points[gesture.index]);
    gesture = null;
  }, {passive:true});

  // 窄屏设备接入触控板时，一串惯性滚轮事件只翻一次。
  let wheelTime = -Infinity;
  cards.addEventListener('wheel', e => {
    if (!active() || e.ctrlKey || !e.cancelable || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    const elapsed = e.timeStamp - wheelTime;
    wheelTime = e.timeStamp;
    if (elapsed < 150) return;
    const points = stops();
    const index = nearest(points, destination ?? scrollY);
    settle(points[index + Math.sign(e.deltaY)] ?? points[index]);
  }, {passive:false});

  addEventListener('orientationchange', () => {
    stopStep();
    stopSlide();
  });
  return {alignTab,switchPage,stopStep,stopSlide};
})();
