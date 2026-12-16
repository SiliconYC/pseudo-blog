'use strict';

const $ = id => document.getElementById(id);
const icon = name => '<svg class="i" aria-hidden="true"><use href="#' + name + '"/></svg>';
const savedKey = 'uncle-zhou:want:v1';
let favorites = new Set();
try {
  favorites = new Set(JSON.parse(localStorage.getItem(savedKey) || '[]'));
} catch { /* Private mode can block storage. Keep the list in memory. */ }
let city = '全部', savedOnly = false, visible = [], lastPick, timer;
const cityNames = ['全部', '厦门', '上海', '汕头', '杭州', '广州', '重庆', '武汉', '北京'];
const jump = el => el.scrollIntoView({block:'start', behavior:reduceMotion.matches?'instant':'smooth'});

function toast(message) {
  clearTimeout(timer);
  $('toast').textContent = message;
  timer = setTimeout(() => $('toast').textContent = '', 2100);
}

function mapLink(p) {
  const query = encodeURIComponent(p.name);
  const region = encodeURIComponent(p.city);
  if (p.poi) return 'https://ditu.amap.com/ssr/search/poi_detail?query=' + query +
    '&city=' + region + '&src=uriapi&callnative=0&innersrc=uriapi&id=' + p.poi + '&source=search_result';
  return 'https://uri.amap.com/search?keyword=' + query + '&city=' + region + '&callnative=0';
}

function card(p, index) {
  const [title, branch] = p.name.replace(/）$/, '').split('（');
  const image = p.art ? 'dish' + p.art + '.webp' : p.key + '.jpg';
  const warn = {旧址:'历史地址',候选:'候选分店',位置:'大致位置',分歧:'店名待核',参考:'地址参考'}[p.state];
  const label = p.poi ? (p.state === '候选' ? '高德候选店' : '高德地图') : '高德搜索';
  const source = p.source ? `<a class="source" href="${p.source}" target="_blank" rel="noopener noreferrer">地址来源</a>` : '';
  const summary = p.review ? `<a class="note" href="${p.via}" target="_blank" rel="noopener noreferrer">${p.review}<small>食评来源${icon('external')}</small></a>` : '';
  const info = p.note || warn ? `<p class="caution">${warn ? '<b>'+warn+'</b>' : ''}${p.note}${source}</p>` : '';
  return `<article aria-label="${p.name}" data-key="${p.key}">
    <div class="photo${p.art ? ' art' : ''}">
      <img src="images/${image}" alt="${p.name}${p.art ? '菜品示意' : ' · 店铺图片'}" loading="${index < 3 ? 'eager':'lazy'}">
      ${p.art ? '<small>菜品示意</small>' : ''}
      <span class="city">${icon('pin')}${p.city}</span>
      <button class="like" aria-pressed="${favorites.has(p.key)}" aria-label="想吃 · ${p.name}">${icon('heart')}</button>
    </div>
    <div class="content">
      <h2>${title}</h2>
      <div class="meta">${branch ? '<span>'+branch+'</span>':''}<span>${p.food}</span>${p.price ? '<span>人均 <strong>¥'+p.price+'</strong></span>':''}</div>
      ${summary}
      <div class="where">
        <p class="address">${icon('pin')}<span>${p.address}</span></p>
        ${info}
        <div class="actions">
          <button class="copy">${icon('copy')}复制地址</button>
          <a class="solid" href="${mapLink(p)}" target="_blank" rel="noopener noreferrer">${icon('nav')}${label}</a>
        </div>
      </div>
    </div>
  </article>`;
}

function updateCount() {
  $('count').textContent = favorites.size || '';
  $('saved').setAttribute('aria-pressed', savedOnly);
}

const pages = new Map();
let selectedPage;
function filterPlaces(rewind = true, direction = 0) {
  const words = $('q').value.toLowerCase().trim().split(/\s+/);
  visible = places.filter(p => {
    if (city !== '全部' && city !== p.city) return false;
    if (savedOnly && !favorites.has(p.key)) return false;
    const text = [p.name,p.city,p.food,p.address,p.review,p.note].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
  updateCount();
  for (const button of $('cities').children) button.setAttribute('aria-pressed', button.textContent === city);
  motion.alignTab(!!direction);
  $('random').disabled = !visible.length;

  // 常用城市保留已排版的卡片。搜索和收藏结果随时会变化，不加入缓存。
  const reuse = !savedOnly && !words[0];
  let page = reuse && pages.get(city);
  if (!page) {
    page = $('page').content.firstElementChild.cloneNode(true);
    page.order = cityNames.indexOf(city) + (savedOnly ? cityNames.length : 0);
    const cards = page.querySelector('.cards');
    cards.innerHTML = visible.map(card).join('');
    const lost = page.querySelector('.lost');
    lost.hidden = savedOnly || city !== '全部' || !!words[0];
    page.querySelector('.result').textContent = lost.hidden && visible.length ?
      [savedOnly?'想吃清单':'',city === '全部'?'':city, visible.length+' 家'].filter(Boolean).join(' · ') : '';
    const empty = page.querySelector('.empty');
    empty.hidden = !!visible.length;
    if (!visible.length) {
      const first = savedOnly && !favorites.size;
      empty.querySelector('h2').textContent = first ? '还没选好想吃的店' : '没找到合适的店';
      empty.querySelector('p').textContent = first ? '点一下店铺右上角的爱心，就能收藏到这里。' : '换个关键词，或试试别的城市。';
    }
    page.querySelector('.reset').onclick = resetFilters;
    if (reuse) pages.set(city, page);
  }
  for (const button of page.querySelectorAll('.like')) {
    const liked = String(favorites.has(button.closest('article').dataset.key));
    if (button.getAttribute('aria-pressed') !== liked) button.setAttribute('aria-pressed', liked);
  }
  selectedPage = page;
  motion.show(page, rewind, !!direction);
}

async function copyAddress(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('地址已复制');
  } catch {
    const box = $('manual').querySelector('textarea');
    box.value = text;
    $('manual').showModal();
    box.focus();
    box.select();
    box.setSelectionRange(0, text.length);
  }
}

for (const name of cityNames) {
  const button = document.createElement('button');
  button.textContent = name;
  button.onclick = () => {
    if (city === name) return;
    const direction = Math.sign(cityNames.indexOf(name) - cityNames.indexOf(city));
    city = name;
    filterPlaces(true, direction);
  };
  $('cities').append(button);
}

document.querySelector('.rail').onclick = e => {
  const button = e.target.closest('button');
  if (!button || !button.closest('.cards')) return;
  const key = button.closest('article').dataset.key;
  const place = places.find(p => p.key === key);
  if (button.matches('.copy')) return copyAddress(place.address);
  if (favorites.has(key)) favorites.delete(key);
  else favorites.add(key);
  button.setAttribute('aria-pressed', favorites.has(key));
  try {
    localStorage.setItem(savedKey, JSON.stringify([...favorites]));
    toast(favorites.has(key)?'已加入想吃清单':'已移出想吃清单');
  } catch { toast('清单仅在本次浏览中保留'); }
  if (savedOnly) filterPlaces(false);
  else updateCount();
};

$('q').oninput = () => filterPlaces();
$('q').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); };
$('saved').onclick = () => {
  savedOnly = !savedOnly;
  city = '全部';
  $('q').value = '';
  filterPlaces(true, savedOnly ? 1 : -1);
};
function resetFilters() {
  savedOnly = false;
  city = '全部';
  $('q').value = '';
  filterPlaces(true, -1);
}

const shop = key => selectedPage.querySelector('[data-key="'+key+'"]');
$('random').onclick = () => {
  motion.finish();
  motion.show(selectedPage, false, false);
  const current = visible.find(p => {
    const rect = shop(p.key).getBoundingClientRect();
    return rect.top < innerHeight * .5 && rect.bottom > innerHeight * .5;
  });
  const pool = visible.filter(p => p.key !== (current?.key || lastPick));
  const pick = pool[Math.floor(Math.random()*pool.length)] || visible[0];
  if (!pick) return;
  lastPick = pick.key;
  const el = shop(lastPick);
  document.querySelector('.chosen')?.classList.remove('chosen');
  jump(el);
  el.classList.add('chosen');
  toast('今天吃 · ' + pick.name.split('（')[0]);
};
$('top').onclick = () => {
  motion.finish();
  motion.show(selectedPage, false, false);
  window.scrollTo({top:0,behavior:reduceMotion.matches?'instant':'smooth'});
};
let previousY = scrollY;
addEventListener('scroll', () => {
  if (Math.abs(previousY - scrollY) < 6) return;
  $('top').hidden = scrollY < innerHeight || scrollY > previousY;
  previousY = scrollY;
}, {passive:true});
const compact = matchMedia('(max-width: 390px)');
function adaptHint() {
  $('q').placeholder = compact.matches ? '搜店名或地址' : '搜店名、菜品或地址';
}
compact.addEventListener('change', adaptHint);
adaptHint();
filterPlaces(false);
