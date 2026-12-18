const $ = (id) => document.getElementById(id)
const pieces = [
  {
    name: '费加罗的婚礼',
    title: '费加罗的婚礼 · 序曲',
    subtitle: 'Le nozze di Figaro, K. 492 — Overture',
    artist: 'W. A. Mozart · 捷克国家交响乐团',
    pick: 0,
  },
  { name: 'Cipher', subtitle: '电子乐 · 低音与合成器', artist: 'Kevin MacLeod · Electronic', pick: 0 },
  {
    name: 'Darkest Child',
    subtitle: '氛围配乐 · 拨弦与钟声',
    artist: 'Kevin MacLeod · Atmospheric',
    pick: 2,
  },
]
const readings = [
  [
    '把最后一击留到余响散尽',
    '急促的弦乐逐渐汇成齐奏。最后几下和弦之间，停顿越拉越开。我会从最后一击往回剪，向后多留约一秒，让大厅里的回声落定。',
  ],
  [
    '轻声之后，突然推开舞台',
    '开头的木管只走了几步，整个乐队就迎上来。适合揭幕。尾部弦乐正掀起下一句，若要停在这里，听感会有些悬。',
  ],
  [
    '向前赶的弦乐',
    '高音弦乐一层层往上翻，低声部用短促的重音回应。比起收束，更适合让一连串运动镜头越走越快。',
  ],
  [
    '让滑音领着节拍走',
    '低音沉下去，拍手声把节奏立住，上方的合成器来回滑动。复剪时我往前找了一次拍手过门，让第一道滑音也有起势。',
  ],
  [
    '鼓组进来，前景却空出来',
    '细亮的旋律先退开，鼓和低音才进来。反差很明确，随后旋律让出了位置，适合在这里接一句解说。',
  ],
  [
    '把脉动留给长镜头',
    '底鼓和清脆的反拍反复交替，背后是拖长的和声。推进很稳，但少了 A 段那道能立即辨认的滑音。',
  ],
  [
    '低处缓缓积起的紧张',
    '低弦托着几颗稀疏的亮音，拨弦一再回应。它让人等着事情发生，适合把悬念留在画面之外。',
  ],
  [
    '响得更亮，织体却更薄',
    '开始几声渐渐消失，随后钟琴般的高音突然靠近，一串短音反复追逐。反差来自音色，适合短提示，未必适合铺满高潮。',
  ],
  [
    '两层声音绷紧同一根弦',
    '钟声与拨弦之间有低音持续托住，中途弦乐向上涌起再松开。我会保留上行前的呼吸，等高音回应完再收尾。',
  ],
]
const rules = [
  '优先保留连续强度较高、低频稳定的区间。',
  '比较前后能量与音色差异，保留变化之前的铺垫。',
  '优先选择短促起音密集、低频脉动明显的区间。',
]
const audio = $('audio'),
  seek = $('seek')
let current = 0,
  mode = 'single',
  playingFrame = 0,
  lastDraw = -100,
  energy = 0
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let motion = !reduced.matches
const fmt = (t) =>
  String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0')
const exact = (t) => {
  const cs = Math.round(t * 100)
  return fmt(cs / 100) + '.' + String(cs % 100).padStart(2, '0')
}
const duration = () => audio.duration || clips[current].end - clips[current].start
const label = document.querySelector('.label')
const signal = document.querySelector('.signal')
let width, height, scale

function resize() {
  const canvas = $('wave')
  width = canvas.clientWidth
  height = canvas.clientHeight
  scale = Math.min(2, devicePixelRatio)
  canvas.width = width * scale
  canvas.height = height * scale
  render()
}
function wave(progress) {
  const c = $('wave').getContext('2d'),
    d = clips[current],
    values = d.wave
  c.setTransform(scale, 0, 0, scale, 0, 0)
  c.clearRect(0, 0, width, height)
  const mid = height * 0.56,
    x = progress * width
  const count = Math.max(1, Math.min(values.length, Math.floor(width / 3.2)))
  const step = width / count
  for (let i = 0; i < count; i++) {
    const start = Math.floor((i * values.length) / count)
    const end = Math.floor(((i + 1) * values.length) / count)
    let peak = 0
    for (let j = start; j < end; j++) peak = Math.max(peak, values[j])
    const a = Math.max(1, (peak * (height - 17)) / 200)
    c.strokeStyle = i * step < x ? '#2766da' : '#799ad0'
    c.lineWidth = step * 0.64
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo((i + 0.5) * step, mid - a)
    c.lineTo((i + 0.5) * step, mid + a)
    c.stroke()
  }
  c.fillStyle = '#245fc2'
  c.fillRect(Math.min(width - 2, x), 9, 2, height - 10)
  c.translate(Math.min(width - 5, Math.max(5, ((d.pk + 0.5) * width) / values.length)), 5)
  c.rotate(Math.PI / 4)
  c.fillStyle = '#cb7918'
  c.fillRect(-3, -3, 6, 6)
}
function render() {
  const t = audio.currentTime,
    progress = Math.min(1, t / duration())
  const v = clips[current].wave
  const target = v[Math.min(v.length - 1, Math.floor(progress * v.length))] / 100
  energy += (target - energy) * 0.22
  $('time').textContent = exact(t)
  seek.value = progress * 1000
  seek.setAttribute('aria-valuetext', t.toFixed(1) + ' 秒')
  wave(progress)
  label.style.transform = 'rotate(' + (motion ? t * 60 : 0) + 'deg)'
  signal.style.opacity = motion && !audio.paused ? 0.38 + 0.62 * energy : 1
}
function tick(now) {
  if (audio.paused || document.hidden) return
  if (now - lastDraw > 32) {
    render()
    lastDraw = now
  }
  playingFrame = requestAnimationFrame(tick)
}
function showMotion() {
  $('motion').setAttribute('aria-pressed', motion)
  $('motion').title = motion ? '关闭唱盘动效' : '开启唱盘动效'
  document.body.classList.toggle('still', !motion)
  render()
}
$('motion').onclick = () => {
  motion = !motion
  showMotion()
}
reduced.onchange = () => {
  motion = !reduced.matches
  showMotion()
}
function setMode(name) {
  mode = name
  $('next').title = mode === 'all' ? '结束连播' : '从第一段开始连播'
  $('next').setAttribute('aria-pressed', mode === 'all')
  $('repeat').setAttribute('aria-pressed', mode === 'repeat')
  $('state').textContent = { all: '九段连播', repeat: '单段循环', single: '单段试听' }[mode]
  audio.loop = mode === 'repeat'
}
function playing(yes) {
  document.body.classList.toggle('playing', yes)
  $('play').setAttribute('aria-label', yes ? '暂停' : '播放')
  cancelAnimationFrame(playingFrame)
  if (yes) playingFrame = requestAnimationFrame(tick)
  else render()
}
function start() {
  $('error').textContent = ''
  audio.play().catch((e) => {
    if (e.name !== 'AbortError') $('error').textContent = '暂时无法播放，请重新点按播放或检查音频文件。'
  })
}
function toggle() {
  audio.paused ? start() : audio.pause()
}
function reveal(el) {
  if (!motion) return
  el.animate(
    [
      { opacity: 0.24, transform: 'translateY(7px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ],
    { duration: 460, easing: 'cubic-bezier(.2,.7,.4,1)' },
  )
}
function select(idx, autoplay = false) {
  const changed = Math.floor(idx / 3) !== Math.floor(current / 3)
  audio.pause()
  current = idx
  energy = 0
  lastDraw = -100
  const k = Math.floor(idx / 3),
    p = pieces[k],
    d = clips[idx],
    dur = d.end - d.start
  const number = String(k + 1).padStart(2, '0')
  $('serial').textContent = number
  $('folio').textContent = 'TRACK ' + number
  $('title').textContent = p.title || p.name
  $('subtitle').textContent = p.subtitle
  $('artist').textContent = p.artist
  Array.from($('works').children).forEach((el, i) => el.setAttribute('aria-pressed', i === k))
  clips.slice(k * 3, k * 3 + 3).forEach((clip, i) => {
    const el = $('options').children[i]
    el.innerHTML =
      '<em>' + clip.id[2] + '</em><span>' + clip.kind + '</span>' + (i === p.pick ? '<b>首选</b>' : '')
    el.setAttribute('aria-pressed', i === idx % 3)
  })
  $('duration').textContent = exact(dur)
  $('stats').textContent = exact(d.start) + ' – ' + exact(d.end)
  const peak = (((d.pk + 0.5) * dur) / d.wave.length).toFixed(1)
  $('peak').textContent = '能量峰值 ' + peak + ' s'
  $('rule').textContent =
    rules[idx % 3] +
    ' 片内能量峰值约在 ' +
    peak +
    ' 秒。' +
    (idx % 3 === 1 ? ' 变化点约在 ' + d.rise.toFixed(1) + ' 秒。' : '')
  $('reviewTitle').textContent = readings[idx][0]
  $('review').textContent = readings[idx][1]
  audio.src = 'audio/' + d.id + '.mp3'
  $('error').textContent = ''
  resize()
  playing(false)
  if (changed) reveal($('heroText'))
  reveal(document.querySelector('.observations'))
  if (autoplay) start()
}
pieces.forEach((p, k) => {
  const b = document.createElement('button')
  b.innerHTML = '<em>' + String(k + 1).padStart(2, '0') + '</em>' + p.name
  b.onclick = () => select(k * 3 + p.pick, !audio.paused)
  $('works').append(b)
  const option = document.createElement('button')
  option.onclick = () => select(Math.floor(current / 3) * 3 + k, true)
  $('options').append(option)
})
$('licenses').innerHTML =
  '<p>Ⅰ　Mozart · The Marriage of Figaro, K. 492 — Overture<br>Czech National Symphony Orchestra / Musopen · CC0 1.0</p><p>Ⅱ　Cipher　 /　Ⅲ　Darkest Child<br>Kevin MacLeod (incompetech.com) · CC BY 4.0</p>'
$('about').onclick = () => $('info').showModal()

function step(n) {
  select((current + n + clips.length) % clips.length, true)
}
$('prev').onclick = () => step(-1)
$('forward').onclick = () => step(1)
$('play').onclick = toggle
$('next').onclick = () => {
  if (mode === 'all') {
    setMode('single')
    audio.pause()
  } else {
    setMode('all')
    select(0, true)
  }
}
function loop() {
  if (mode === 'repeat') setMode('single')
  else {
    setMode('repeat')
    if (audio.paused) start()
  }
}
$('repeat').onclick = loop
audio.onerror = () => {
  playing(false)
  setMode('single')
  $('error').textContent = '未能读取此段录音，请检查 audio 目录是否完整。'
}
audio.onplaying = () => playing(true)
audio.onpause = () => {
  if (audio.paused) playing(false)
}
audio.onended = () => {
  if (mode === 'all' && current < clips.length - 1) select(current + 1, true)
  else setMode('single')
}
audio.ontimeupdate = () => {
  if (audio.paused) render()
}
audio.onseeked = render
audio.onloadedmetadata = render
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) playing(!audio.paused)
})
function updateVolume() {
  const off = audio.muted || !audio.volume
  $('mute').setAttribute('aria-pressed', off)
  $('mute').title = off ? '打开声音' : '静音'
  $('volume').value = off ? 0 : audio.volume * 100
  $('volume').style.setProperty('--level', $('volume').value + '%')
}
$('mute').onclick = () => {
  audio.muted = !audio.muted && audio.volume > 0
  if (!audio.volume) audio.volume = 0.75
}
$('volume').oninput = () => {
  audio.volume = Number($('volume').value) / 100
  audio.muted = false
}
audio.onvolumechange = updateVolume
seek.oninput = () => {
  if (audio.duration) audio.currentTime = (audio.duration * seek.value) / 1000
  render()
}
seek.onpointermove = (e) => {
  const x = Math.max(0, Math.min(width, e.clientX - seek.getBoundingClientRect().left))
  $('hint').textContent = exact((duration() * x) / width)
  $('hint').style.left = Math.max(30, Math.min(width - 30, x)) + 'px'
  $('hint').style.display = 'block'
}
seek.onpointerleave = seek.onpointercancel = seek.onpointerup = () => ($('hint').style.display = 'none')
let keyboardFocus = false
document.addEventListener('pointerdown', () => (keyboardFocus = false))
window.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') keyboardFocus = true
  if (e.altKey || e.ctrlKey || e.metaKey || $('info').open) return
  if (e.target.tagName === 'INPUT' && e.key.startsWith('Arrow')) return
  if (e.code === 'Space' && keyboardFocus && e.target.tagName === 'BUTTON') return
  const key = e.key.toLowerCase()
  const action = { ' ': toggle, arrowleft: () => step(-1), arrowright: () => step(1), r: loop }[key]
  if (action) {
    e.preventDefault()
    if (!e.repeat) action()
  }
})
window.addEventListener('resize', () => {
  lastDraw = -100
  resize()
})
setMode('single')
select(0)
showMotion()
updateVolume()
