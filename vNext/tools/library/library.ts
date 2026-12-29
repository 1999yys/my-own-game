import type { Index } from './scan'
type Item = Index['items'][number]
const paths: Record<string, string> = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list: 'M4 5h1m4 0h12M4 12h1m4 0h12M4 19h1m4 0h12',
  家具: 'M3 9h18V6H3zM5 9l-1 12M19 9l1 12M6 13h12M7 4h10',
  人物: 'M9 5a3 3 0 1 1 6 0M5 9l2-4h10l2 4zM8 10a4 4 0 0 0 8 0M3 21q1-6 6-6l4 6 3-6q4 1 5 6',
  器物: 'M6 9q-6-7-4 3l5 4M7 8h10q6 12-5 12T7 8M18 11l4-3-3 7M7 5h10M11 3h2',
  设施: 'M3 8l9-6 9 6H3M6 8v8m12-8v8M4 16h16v5H4zM12 8v4m-2 0h4v3',
  动物: 'M8 21q-6-1 0-7t9 0q6 7-1 7l-4-1zM4 8a2 3 0 1 0 .1 0M10 3a2 3 0 1 0 .1 0M16 3a2 3 0 1 0 .1 0M21 8a2 3 0 1 0 .1 0',
  建筑: 'M2 9q6 0 10-6 4 6 10 6l-3 3H5zM6 12v8m12-8v8M3 21h18M10 21v-6h4v6',
  环境: 'M2 19l7-12 5 8 3-5 5 9zM16 3a2 2 0 1 0 .1 0',
  search: 'M17 10A7 7 0 1 1 3 10a7 7 0 0 1 14 0M15 15l6 6',
  close: 'M5 5l14 14M19 5L5 19',
  ok: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 11l3 3 5-6',
  copy: 'M8 8h12v13H8zM15 5V3H3v12h2',
  folder: 'M2 6V4h7l3 3h10v13H2zM2 10h20',
  contrast: 'M12 3a9 9 0 1 0 .01 0M12 3v18M15 6v12m3-10v8',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  reset: 'M4 5v6h6M4 10A8 8 0 1 1 6 18',
}
const icon = (name: string) =>
  '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[name] +
  '"/></svg>'
const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!
const esc = (v: unknown) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const size = (a: readonly number[]) => a.map((n) => Number(n.toFixed(2))).join(' × ')
const input = $<HTMLInputElement>('input'),
  status = $<HTMLSelectElement>('#status'),
  scope = $<HTMLSelectElement>('#scope'),
  grid = $('#grid'),
  detail = $('article'),
  dialog = $<HTMLDialogElement>('dialog')
let cat = '全部素材',
  active = '',
  bg = '',
  timer = 0
function modal(title: string, body: string) {
  $('#modal').innerHTML = '<h2>' + esc(title) + '</h2>' + body
  dialog.showModal()
  dialog.scrollTop = 0
}
function toast(s: string) {
  const out = $('output')
  out.hidden = false
  out.textContent = s
  clearTimeout(timer)
  timer = window.setTimeout(() => (out.hidden = true), 1800)
}
const bitmaps = new Map<string, HTMLImageElement>()
function paint(el: HTMLElement, r: Item, full = false) {
  el.replaceChildren()
  const src = r.source.file
  const fail = () => {
    el.textContent = '图片缺失或裁框无效'
  }
  if (!src || r.errors.length) return fail()
  let img = bitmaps.get(src)
  if (!img) {
    img = new Image()
    img.src = src
    bitmaps.set(src, img)
  }
  const bitmap = img,
    canvas = document.createElement('canvas')
  el.append(canvas)
  const draw = () => {
    if (!canvas.isConnected) return
    const [x, y, w, h] =
      !full && r.source.crop ? r.source.crop : [0, 0, bitmap.naturalWidth, bitmap.naturalHeight]
    if (!w || !h || x + w > bitmap.naturalWidth || y + h > bitmap.naturalHeight) return fail()
    const css = getComputedStyle(el)
    const ratio = Math.min(
      (el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)) / w,
      (el.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom)) / h,
      full ? 1 : 3,
    )
    if (ratio <= 0) return
    canvas.width = Math.round(w * ratio * devicePixelRatio)
    canvas.height = Math.round(h * ratio * devicePixelRatio)
    canvas.style.width = w * ratio + 'px'
    canvas.style.height = h * ratio + 'px'
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, x, y, w, h, 0, 0, canvas.width, canvas.height)
    if (full && r.source.crop) {
      ctx.strokeStyle = '#ffc047'
      ctx.lineWidth = 3
      ctx.strokeRect(
        ...(r.source.crop.map((n) => n * ratio * devicePixelRatio) as [
          number,
          number,
          number,
          number,
        ]),
      )
    }
  }
  if (bitmap.complete) draw()
  else {
    bitmap.addEventListener('load', draw, { once: true })
    bitmap.addEventListener('error', fail, { once: true })
  }
}
async function init() {
  const response = await fetch('/artifacts/r03-c/index.json', { cache: 'no-store' })
  const { items, errors, pending, scenes }: Index = await response.json()
  const find = (id: string) => items.find((i) => i.id === id)
  const cats = ['全部素材', '家具', '器物', '人物', '设施', '动物', '建筑', '环境']
  for (const el of document.querySelectorAll<HTMLElement>('[data-i]'))
    el.innerHTML = icon(el.dataset.i!)
  $('#health').innerHTML = icon('ok') + (errors.length ? errors.length + ' 项异常' : '校验通过')
  $('#health').onclick = () =>
    modal(
      '资源检查',
      '<p>已扫描 ' +
        scenes +
        ' 张地图，登记 ' +
        items.length +
        ' 项。启动图集、房顶专用加载及未登记脚本不在扫描范围内。没有引用记录的素材仍需人工核对。</p>' +
        errors.map((e) => '<p class="note">' + esc(e) + '</p>').join('') +
        '<p>在 vNext 执行 npm run assets:check 后刷新。</p>',
    )
  $('#inventory').innerHTML = icon('folder') + '待整理清单'
  $('#inventory').onclick = () =>
    modal(
      '待整理的场景引用',
      '<p>以下局部键未登记公共 ID，相同来源可能出现多次。仅供核对，请勿据此删除文件。</p>' +
        [
          ...new Set(
            pending.map(
              (v) =>
                '<p>' +
                esc(v.scene + ' / ' + v.key + ' · ' + v.kind) +
                '<br><code>' +
                esc(v.file + ' ' + (v.crop?.join(', ') ?? '')) +
                '</code></p>',
            ),
          ),
        ].join(''),
    )
  $('#close').onclick = () => dialog.close()
  $('#clear').innerHTML = icon('reset') + '重置筛选'
  for (const v of new Set(items.map((i) => i.status))) status.add(new Option(v, v))
  for (const v of new Set(items.map((i) => i.scope))) scope.add(new Option(v, v))
  const badge = (r: Item) =>
    '<span class="badge ' + esc(r.status) + '">' + esc(r.status) + '</span>'
  const reset = () => {
    cat = cats[0]!
    input.value = status.value = scope.value = ''
    render()
  }
  const link = (id: string) =>
    '<button class="link" data-id="' +
    esc(id) +
    '">' +
    esc(find(id)?.name ?? id + '（未登记）') +
    '</button>'
  function choose(r: Item, open = true) {
    active = r.id
    for (const card of grid.querySelectorAll<HTMLElement>('.card'))
      card.classList.toggle('chosen', card.dataset.id === active)
    const uses = r.uses.filter((u) => !['动态声明', '可选配置'].includes(u.kind))
    const optional = r.uses.filter((u) => u.kind === '可选配置'),
      dyn = r.uses.filter((u) => u.kind === '动态声明')
    const rows = (uses: Item['uses']) => {
      const groups = new Map<string, number>()
      for (const u of uses) {
        const scene = u.name.replace('同福客栈 · ', '')
        const key =
          '<div class="ref"><span>' +
          esc(scene) +
          (u.owner ? ' · ' + esc(u.owner.split('/')[1]) : '') +
          '</span><small>' +
          esc(u.key) +
          (u.size ? '　' + size(u.size) : '') +
          '</small></div>'
        groups.set(key, (groups.get(key) ?? 0) + 1)
      }
      return [...groups]
        .map(([html, n]) => (n > 1 ? html.replace('</span>', ' × ' + n + '</span>') : html))
        .join('')
    }
    const fields = [
      ['复用范围', r.scope + ' · ' + r.form + (r.source.crop ? ' · 图集裁片' : '')],
      ['来源文件', r.source.file],
      ['原图尺寸', r.pixels.length ? size(r.pixels) + ' px' : '缺失'],
      ['裁框 XYWH', r.source.crop?.join(', ') ?? '整张图片'],
    ]
    if (r.size) fields.push(['参考尺寸', size(r.size) + ' 世界单位'])
    if (r.anchor) fields.push(['显示锚点', r.anchor])
    const requiredBy = items.filter((i) => i.needs.some((d) => d.id === r.id))
    const pairs = new Set([
      ...(r.pairs ?? []),
      ...items.filter((i) => i.pairs?.includes(r.id)).map((i) => i.id),
    ])
    detail.innerHTML =
      '<button id="back">← 返回列表</button><div class="line"><h2>' +
      esc(r.name) +
      '</h2>' +
      badge(r) +
      '</div><div class="copy"><code>' +
      esc(r.id) +
      '</code><button id="copy">' +
      icon('copy') +
      '复制 ID</button></div>' +
      '<div class="hero art ' +
      bg +
      '"></div><dl>' +
      fields.map(([a, b]) => '<dt>' + a + '</dt><dd>' + esc(b) + '</dd>').join('') +
      '</dl>' +
      (r.note ? '<p class="note">' + esc(r.note) + '</p>' : '') +
      (r.needs.length
        ? '<h3>运行必需</h3>' +
          r.needs
            .map(
              (n) =>
                '<div class="ref">' +
                link(n.id) +
                '<small>' +
                esc(n.owner) +
                ' · ' +
                esc(n.frame) +
                ' × ' +
                n.count +
                '</small></div>',
            )
            .join('')
        : '') +
      (requiredBy.length
        ? '<h3>被以下设施使用</h3>' + requiredBy.map((i) => link(i.id)).join('')
        : '') +
      '<h3>实际摆放 · ' +
      uses.length +
      ' 处</h3>' +
      (rows(uses) || '<small>扫描范围内没有直接摆放记录</small>') +
      (dyn.length
        ? '<h3>动态声明 · ' +
          dyn.length +
          ' 处</h3>' +
          rows(dyn) +
          '<small>按场景声明，未必每次显示。</small>'
        : '') +
      (pairs.size ? '<h3>可搭配</h3>' + Array.from(pairs, link).join('') : '') +
      (optional.length
        ? '<details><summary>可选配置 · ' +
          optional.length +
          ' 处</summary>' +
          rows(optional) +
          '</details>'
        : '') +
      '<h3>来源与尺寸</h3><button class="link" id="source">查看完整原图' +
      (r.source.crop ? '及裁框' : '') +
      '</button><p><small>使用尺寸为世界单位，按宽 × 高显示。</small></p>'
    detail.classList.toggle('open', open)
    detail.scrollTop = 0
    $('#back').onclick = () => detail.classList.remove('open')
    function preview() {
      const el = $('.hero')
      el.className = 'hero art ' + bg
      paint(el, r)
      el.insertAdjacentHTML(
        'beforeend',
        '<div class="controls"><button id="contrast" title="切换浅色、深色、透明格" aria-label="切换底色">' +
          icon('contrast') +
          '</button><button id="zoom" title="放大素材" aria-label="放大素材">' +
          icon('expand') +
          '</button></div>',
      )
      $('#contrast').onclick = () => {
        bg = bg === '' ? 'ink' : bg === 'ink' ? 'check' : ''
        preview()
      }
      $('#zoom').onclick = () => {
        modal(r.name, '<div class="art ' + bg + '"></div>')
        paint($('#modal .art'), r)
      }
    }
    preview()
    $('#source').onclick = () => {
      modal('来源原图', '<p>' + esc(r.source.file) + '</p><div class="art ' + bg + '"></div>')
      paint($('#modal .art'), r, true)
    }
    $('#copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(r.id)
        toast('已复制 ' + r.id)
      } catch {
        const sel = getSelection()!
        sel.selectAllChildren($('.copy code'))
        toast('已选中 ID，请按 Ctrl+C')
      }
    }
    for (const el of detail.querySelectorAll<HTMLButtonElement>('[data-id]'))
      el.onclick = () => {
        const item = find(el.dataset.id!)
        if (!item) return toast('此搭配尚未登记')
        active = item.id
        reset()
        choose(item)
        $('.chosen').scrollIntoView({ block: 'nearest' })
      }
  }
  function render() {
    const filtered = items.filter(
      (r) =>
        (!scope.value || r.scope === scope.value) &&
        (!status.value || r.status === status.value) &&
        input.value
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .every((term) =>
            [r.name, r.id, r.category, ...(r.tags ?? [])].join(' ').toLowerCase().includes(term),
          ),
    )
    $('nav').replaceChildren()
    for (const c of cats) {
      const el = document.createElement('button')
      el.innerHTML =
        icon(c === cats[0] ? 'grid' : c) +
        c +
        '<span>' +
        filtered.filter((i) => c === cats[0] || i.category === c).length +
        '</span>'
      el.classList.toggle('active', cat === c)
      el.onclick = () => {
        cat = c
        render()
      }
      $('nav').append(el)
    }
    const results = filtered.filter((i) => cat === cats[0] || cat === i.category)
    $('#title').textContent = cat
    $('#count').textContent = results.length + ' 项'
    grid.replaceChildren()
    detail.classList.remove('open')
    if (!results.length) {
      grid.innerHTML = '<p class="empty">没有匹配项，请调整关键词或重置筛选。</p>'
      detail.innerHTML = '<small>请选择素材查看详情</small>'
      return
    }
    for (const r of results) {
      const card = document.createElement('button')
      card.className = 'card'
      card.dataset.id = r.id
      card.innerHTML =
        '<span class="art"></span>' +
        badge(r) +
        '<span class="desc"><b>' +
        esc(r.name) +
        '</b><small><span>' +
        r.category +
        ' · ' +
        r.form +
        '</span>' +
        size(r.source.crop?.slice(2) ?? r.pixels) +
        '</small></span>'
      card.onclick = () => choose(r)
      grid.append(card)
      paint(card.querySelector('.art')!, r)
    }
    choose(results.find((i) => i.id === active) ?? results[0]!, false)
  }
  $('#clear').onclick = reset
  input.oninput = status.onchange = scope.onchange = render
  for (const id of ['tiles', 'rows'])
    $('#' + id).onclick = () => {
      grid.classList.toggle('list', id === 'rows')
      for (const key of ['tiles', 'rows']) $('#' + key).classList.toggle('active', id === key)
      render()
    }
  window.addEventListener('keydown', (e) => {
    if (e.key === '/' && !dialog.open && document.activeElement !== input) {
      e.preventDefault()
      input.focus()
    }
  })
  let previous = innerWidth
  window.addEventListener('resize', () => {
    if (innerWidth !== previous) {
      previous = innerWidth
      const open = detail.classList.contains('open')
      render()
      if (open && find(active)) choose(find(active)!)
    }
  })
  render()
}
init().catch(() => {
  $('#health').textContent = '索引未就绪'
  grid.innerHTML = '<p class="empty">请在 vNext 执行 npm run assets:check，然后刷新此页。</p>'
})
