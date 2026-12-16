'use strict';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const motion = (() => {
  const rail = document.querySelector('.rail');
  const tools = document.querySelector('.tools');
  const hero = document.querySelector('.hero');
  const nav = document.querySelector('#cities');
  let current, sliding, pending;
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

  // 首卡完整可见时，一次滑动就能直达第二家。短屏则先收起页头。
  function measure() {
    const bar = tools.offsetHeight;
    document.documentElement.style.setProperty('--bar', (bar + 16) + 'px');
    if (!current) return;
    const first = current.querySelector('article');
    if (!first) return;
    const gap = current.querySelector('.result').offsetHeight + 4;
    const bottom = hero.offsetHeight + bar + gap + 16 + first.offsetHeight;
    current.style.setProperty('--first-gap', gap + 'px');
    current.style.setProperty('--first-stop', bottom > innerHeight ? 'always' : 'normal');
  }

  const sizes = new ResizeObserver(measure);
  function watch() {
    sizes.disconnect();
    sizes.observe(tools);
    sizes.observe(hero);
    const first = current.querySelector('article');
    if (first) sizes.observe(first);
    measure();
  }
  addEventListener('resize', measure);

  // 两页共用一条轨道，旧页保持在原来的阅读位置。快速连点只保留最后一次请求。
  function show(page, rewind, animate) {
    if (sliding) {
      pending = {page, rewind, animate};
      return;
    }
    stopAtPosition();
    const old = current;
    const pinned = tools.getBoundingClientRect().top <= 0;
    const direction = old && Math.sign(page.order - old.order);
    const move = old && page !== old && direction && animate &&
      !reduceMotion.matches && rail.animate;
    const previousY = scrollY;
    current = page;
    if (move) {
      old.inert = true;
      old.style.left = -direction * 100 + '%';
      old.style.width = '100%';
      old.style.top = '0px';
      rail.append(page);
    } else if (old !== page) {
      rail.replaceChildren(page);
    }
    watch();
    if (rewind && pinned) window.scrollTo({top:hero.offsetHeight,behavior:'instant'});
    if (!move) return;

    old.style.top = (scrollY - previousY) + 'px';
    sliding = rail.animate([
      {transform:'translate3d(' + direction*100 + '%,0,0)'},
      {transform:'translate3d(0,0,0)'}
    ], {duration:460, easing:'cubic-bezier(.34,0,.18,1)'});
    sliding.onfinish = () => {
      old.remove();
      old.inert = false;
      old.style.left = old.style.width = old.style.top = '';
      sliding = null;
      if (pending) {
        const next = pending;
        pending = null;
        show(next.page, next.rewind, next.animate);
      }
    };
  }

  function finish() {
    stopAtPosition();
    pending = null;
    if (sliding) {
      const cleanup = sliding.onfinish;
      sliding.onfinish = null;
      sliding.cancel();
      cleanup();
    }
  }

  // 触屏只处理卡片上的单指上下拖动，其他输入保留浏览器滚动。
  const track = document.querySelector('.track');
  const narrow = matchMedia('(max-width: 650px)');
  let start, drag, landing;
  const translate = y => 'translate3d(0,' + y + 'px,0)';

  function anchors() {
    const bar = tools.offsetHeight + 16;
    const height = innerHeight;
    const end = document.documentElement.scrollHeight - height;
    const points = [0];
    const add = position => {
      const y = Math.min(Math.round(position), end);
      if (y > points.at(-1) + 3) points.push(y);
    };
    const base = track.offsetTop;
    const stride = Math.max(100, height - bar - 50);
    for (const card of current.querySelectorAll('article')) {
      const top = base + card.offsetTop;
      const bottom = top + card.offsetHeight - height + 12;
      const start = top - bar;
      if (card.previousElementSibling) add(start);
      else if (bottom > 0 || scrollY >= hero.offsetHeight - 1) add(hero.offsetHeight);
      for (let y = start + stride; y < bottom; y += stride) add(y);
      add(bottom);
    }
    add(end);
    return points;
  }

  function resetDrag() {
    landing?.cancel();
    landing = drag = null;
    track.style.transform = hero.style.transform = tools.style.transform = '';
    document.documentElement.classList.remove('turning');
  }

  function stopAtPosition() {
    start = null;
    if (!drag && !landing) return;
    const transform = getComputedStyle(track).transform;
    const top = scrollY - (transform === 'none' ? 0 : new DOMMatrix(transform).m42);
    resetDrag();
    window.scrollTo({top, behavior:'instant'});
  }

  // 工具栏只跟随页头，抵达顶部后保持固定。
  function draw(y, origin, head) {
    track.style.transform = translate(origin - y);
    if (origin < head || y < head || hero.style.transform) {
      hero.style.transform = translate(origin - y);
      tools.style.transform = translate(Math.max(0,head-y) - Math.max(0,head-origin));
    }
  }

  function begin(touch) {
    const origin = scrollY;
    const head = hero.offsetHeight;
    const points = anchors();
    let position = origin;
    if (landing) {
      position -= new DOMMatrix(getComputedStyle(track).transform).m42;
      resetDrag();
    }
    const index = points.reduce((best,y,i) =>
      Math.abs(y-position) < Math.abs(points[best]-position) ? i : best, 0);
    document.documentElement.classList.add('turning');
    return {origin, head, position, points, index, y:position, start:touch};
  }

  function settle(target) {
    const {origin, head, y} = drag;
    drag = null;
    const distance = target - y;
    const commit = () => {
      resetDrag();
      window.scrollTo({top:target,behavior:'instant'});
    };
    if (Math.abs(distance) < 2 || reduceMotion.matches) return commit();

    // 仅在落位时提交滚动位置。松手后的插值交给合成器，不逐帧滚动页面。
    const opts = {duration:Math.min(510,240+Math.abs(distance)*.43),
      easing:'cubic-bezier(.2,.55,.22,1)',fill:'forwards'};
    const frames = [y,target].map(pos => ({transform:translate(origin-pos)}));
    const animations = [track.animate(frames,opts)];
    if (Math.min(y,target) < head) {
      animations.push(hero.animate(frames,opts));
      const pin = pos => ({transform:translate(Math.max(0,head-pos)-Math.max(0,head-origin))});
      const keys = [pin(y),pin(target)];
      const offset = (head-y)/distance;
      if (offset > 0 && offset < 1) keys.splice(1,0,{...pin(head),offset});
      animations.push(tools.animate(keys,opts));
    }
    landing = {cancel:() => {
      animations[0].onfinish = null;
      animations.forEach(a => a.cancel());
    }};
    animations[0].onfinish = commit;
  }

  track.addEventListener('touchstart', e => {
    start = null;
    if (e.touches.length !== 1) {
      if (drag) settle(drag.points[drag.index]);
      return;
    }
    if (!narrow.matches || sliding || !e.target.closest('.cards') ||
        !getSelection().isCollapsed || window.visualViewport?.scale > 1) return;
    const {clientX, clientY} = e.touches[0];
    start = {clientX, clientY};
  }, {passive:true});

  track.addEventListener('touchmove', e => {
    if (!start || e.touches.length !== 1) return;
    const finger = e.touches[0];
    const delta = start.clientY - finger.clientY;
    if (!drag) {
      if (Math.abs(delta) < 5) return;
      if (Math.abs(delta) < Math.abs(finger.clientX-start.clientX)) {
        start = null;
        return;
      }
      drag = begin(start);
    }
    if (e.cancelable) e.preventDefault();
    const {points,index,position,origin,head} = drag;
    drag.y = Math.max(points[index-1] ?? points[index],
      Math.min(position+delta,points[index+1] ?? points[index]));
    if (!reduceMotion.matches) draw(drag.y,origin,head);
  }, {passive:false});

  function release(e) {
    start = null;
    if (!drag) return;
    const {points,index} = drag;
    const delta = drag.start.clientY - e.changedTouches[0].clientY;
    const step = e.type === 'touchcancel' || Math.abs(delta)<38 ? 0 : Math.sign(delta);
    settle(points[index+step] ?? points[index]);
  }
  track.addEventListener('touchend',release,{passive:true});
  track.addEventListener('touchcancel',release,{passive:true});
  addEventListener('orientationchange',stopAtPosition);

  return {alignTab,show,finish};
})();
