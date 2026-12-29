import type Phaser from 'phaser'
import { contains, distance, type Point, type Area } from '../../src/MapLoader'
import { MovementSystem } from '../../src/MovementSystem'
import type { InteractionSystem } from '../../src/InteractionSystem'
import { floorStand, inside, overlaps } from '../r06/model'
import catalog from './catalog.json'

export function visit(scene: Phaser.Scene, area: Area) {
  const spec = catalog.find((r) => r.id === area.key)
  if (!spec) return
  const items = spec.small
  const good = items.find((o) => o.id === spec.item)!
  const desk = area.targets.find((t) => t.uid === 'desk')!
  const art = (id: string) => area.art.find((o) => o.frame === id)!
  const table = art('desk'),
    original = art(good.id)
  const key = 'lab:' + area.key + ':' + good.id
  const probe = new MovementSystem(area)
  const bounds = (id: string, p: Point) => {
    const { width, height } = art(id)
    return { x: p.x - width / 2, y: p.y - height, width, height }
  }
  type Location = Point & { stand: Point; depth: number }
  const origin: Location = { ...original, stand: desk.stand }
  function mount(nav: MovementSystem, pages: Map<string, string>, interaction: InteractionSystem) {
    const sprite = scene.children.list.find((o) => o.name === good.id) as Phaser.GameObjects.Image
    const player = nav.position
    let saved: Location = scene.registry.get(key) ?? origin
    let mode: 'idle' | 'carry' | 'place' = 'idle',
      intent = '',
      approach = false,
      shift = false
    let cursor: Point = { x: original.x, y: original.y - original.height / 2 }
    const note = document.createElement('div')
    note.style.cssText =
      'position:fixed;top:16px;left:50%;transform:translateX(-50%);padding:9px 16px;background:#192c29ee;color:#ffe7b1;border:1px solid #ad915c;border-radius:6px;pointer-events:none'
    document.body.append(note)
    const show = (text = '') => {
      note.textContent = text
      note.hidden = !text
    }
    function lighting(top: boolean) {
      const frame = !top && pages.has('neutral') ? 'neutral' : good.id
      if (sprite.frame.name !== frame) {
        sprite.setTexture(pages.get(frame)!, frame).setScale(original.width / sprite.width)
      }
    }
    function restore() {
      lighting(saved.depth === origin.depth && saved.stand === desk.stand)
      sprite
        .setPosition(saved.x, saved.y)
        .setDepth(saved.depth)
        .clearTint()
        .setVisible(mode === 'idle')
      show(mode === 'carry' ? '手持' + good.name + ' · 点地移动，点桌靠近，E 放置，右键还原' : '')
    }
    restore()
    function interrupt() {
      approach = false
      intent = ''
      interaction.release()
    }
    function cancel() {
      nav.cancel()
      interrupt()
      mode = mode === 'place' ? 'carry' : 'idle'
      restore()
    }
    const near = (p: Point) => distance(player, p) < 50 && nav.clear(player, p)
    function preview(commit = false) {
      const x = cursor.x,
        y = cursor.y + original.height / 2
      const on = Math.abs(x - table.x) <= table.width / 2 + 5 && Math.abs(y - table.y + 70) < 35
      let next: Location | undefined,
        why = '请靠近后再放'
      if (on) {
        const dx = x - table.x,
          dy = y - table.y
        const snap = !shift && Math.abs(dx - good.offset[0]!) < 8
        const left = snap ? good.offset[0]! : dx,
          up = snap ? good.offset[1]! : shift ? dy : Math.max(-78, Math.min(-62, dy))
        const blocked = items.find(
          (o) => o !== good && Math.abs(o.offset[0]! - left) < o.half + good.half,
        )
        if (Math.abs(left) + good.half > table.width / 2 || Math.abs(up + 70) > 8)
          why = '请放在桌面内'
        else if (blocked) why = '这里有' + blocked.name
        else if (near(desk.stand))
          next = { x: table.x + left, y: table.y + up, depth: origin.depth, stand: desk.stand }
      } else if (distance(player, cursor) < 145) {
        const foot = {
          x: x - good.half,
          y: y - Math.min(16, original.height / 2),
          width: good.half * 2,
          height: Math.min(16, original.height / 2),
        }
        const stand = floorStand(probe, { x, y })
        why = '请避开门口和家具'
        if (
          stand &&
          inside(foot, area.floors[0]!) &&
          !overlaps(foot, area.floors[1]!) &&
          !area.walls.some((w) => overlaps(w, foot)) &&
          !area.targets.some((t) => overlaps(t, bounds(good.id, { x, y }))) &&
          nav.clear(player, stand)
        )
          next = { x, y, stand, depth: y }
      }
      lighting(on)
      sprite
        .setPosition(next?.x ?? x, next?.y ?? y)
        .setDepth(1800)
        .setVisible(true)
        .setTint(next ? 0xffffff : 0xff6565)
      show((next ? '左键放到' + (on ? '桌面' : '地面') : why) + ' · 右键返回手持')
      if (commit && next) {
        saved = next
        scene.registry.set(key, next)
        mode = 'idle'
        interrupt()
        restore()
      }
    }
    function begin() {
      nav.cancel()
      interrupt()
      mode = 'place'
      preview()
    }
    function click(p: Point) {
      if (mode === 'place') {
        preview(true)
        return true
      }
      cursor = p
      if (mode === 'carry') {
        if (contains(desk, p) || items.some((o) => contains(bounds(o.id, art(o.id)), p))) {
          if (nav.go(desk.stand)) approach = true
        } else if (nav.go(p)) approach = false
        return true
      }
      const hit = items.find((o) => contains(bounds(o.id, o === good ? saved : art(o.id)), p))
      if (hit) {
        if (nav.go(hit === good ? saved.stand : desk.stand)) {
          interrupt()
          intent = hit.id
        }
        return true
      }
      interrupt()
      if (interaction.hit(p)) intent = 'furniture'
      return false
    }
    function action() {
      if (mode === 'carry') return '放置' + good.name
      if (intent === 'furniture') return ''
      if (intent && intent !== good.id)
        return near(desk.stand) ? '查看' + items.find((o) => o.id === intent)!.name : ''
      return near(saved.stand) ? '拿起' + good.name : ''
    }
    function use() {
      if (mode === 'place') return true
      if (mode === 'carry') {
        begin()
        return true
      }
      if (!action()) {
        if (intent === 'furniture') intent = ''
        return false
      }
      if (intent && intent !== good.id) {
        const o = items.find((o) => o.id === intent)!
        show(o.name + ' · 留在桌上')
        scene.time.delayedCall(1300, () => {
          if (mode === 'idle') show()
        })
        interrupt()
        return true
      }
      nav.cancel()
      interrupt()
      mode = 'carry'
      restore()
      return true
    }
    const abort = new AbortController(),
      opt = { signal: abort.signal },
      canvas = scene.game.canvas
    canvas.addEventListener(
      'contextmenu',
      (e) => {
        e.preventDefault()
        cancel()
      },
      opt,
    )
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && !e.repeat) cancel()
        if (e.key === 'Shift') shift = true
      },
      opt,
    )
    window.addEventListener(
      'keyup',
      (e) => {
        if (e.key === 'Shift') shift = false
      },
      opt,
    )
    canvas.addEventListener(
      'pointermove',
      (e) => {
        const r = canvas.getBoundingClientRect()
        cursor = scene.cameras.main.getWorldPoint(
          ((e.clientX - r.left) * canvas.width) / r.width,
          ((e.clientY - r.top) * canvas.height) / r.height,
        )
      },
      opt,
    )
    scene.events.once('shutdown', () => {
      abort.abort()
      note.remove()
    })
    let last = ''
    const b = document.getElementById('use')!
    return {
      interrupt,
      click,
      use,
      paused: false,
      tick() {
        if (approach && !nav.path.length && near(desk.stand)) {
          cursor = { x: origin.x, y: origin.y - original.height / 2 }
          begin()
        }
        if (mode === 'place') {
          const now = [cursor.x, cursor.y, player.x, player.y, shift].join(',')
          if (last !== now) preview()
          last = now
          b.hidden = true
          return
        }
        last = ''
        const label = action()
        if (label) {
          b.hidden = false
          const span = b.querySelector('span')!
          if (span.textContent !== label) span.textContent = label
        }
      },
    }
  }
  return { area, mount }
}
