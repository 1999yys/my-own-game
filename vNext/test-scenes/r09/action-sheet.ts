type XY = [number, number]
type Head = { file: string; anchor: XY; scale: number }
type Action = { part: string; flip: boolean; neck: XY }
type Rig = {
  walking: Record<string, Record<string, Action[]>>
  bodyNeck: Record<string, Record<string, XY>>
  seat: { hip: XY; stool: XY }
  sole: XY
}
const root = '/artifacts/r09-b5-'
async function config(path: string) {
  const r = await fetch(root + path + '.json')
  if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw Error('缺配置 ' + path)
  return r.json()
}
export async function actions() {
  const rig: Rig = await config('5/anchors')
  const heads: Record<string, Head> = await config('4/anchors')
  const { seq } = await config('5/cycle')
  if (
    String(rig.sole) !== '184,632' ||
    String(rig.seat.hip) !== '184,408' ||
    String(rig.seat.stool) !== '29,9'
  )
    throw Error('脚底或凳位规格已变化')
  const files = new Map<string, ImageBitmap>()
  async function part(path: string) {
    if (!files.has(path)) {
      try {
        files.set(path, await createImageBitmap(await (await fetch(root + path + '.png')).blob()))
      } catch {
        throw Error('缺件 ' + path)
      }
    }
    return files.get(path)!
  }
  return async (look: string) => {
    const cloth = look[1]!,
      ratio = Number(look.slice(2)) / 100
    const sheet = new OffscreenCanvas(184 * 13, 320)
    const ctx = sheet.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    let i = 0
    for (const face of ['front', 'back', 'side', 'left', 'sit']) {
      const v = face === 'left' ? 'side' : face === 'sit' ? 'front' : face
      const head = heads[look[0] + '-' + v]
      if (!head || !rig.walking[cloth] || ![1, 0.95].includes(ratio))
        throw Error('未支持 ' + look + ' ' + face)
      const h = await part('4/' + head.file.replaceAll('\\', '/'))
      const scale = head.scale * ratio
      for (const index of face === 'sit' ? [0] : [4, 0, 2]) {
        const a = face === 'sit' ? { part: 'sit', flip: false } : rig.walking[cloth]![face]![index]!
        if (face !== 'sit' && seq[v][index] !== a.part) throw Error('步序不符 ' + face)
        const body = await part('5/parts/' + cloth + '-' + a.part)
        const [x, y] = rig.bodyNeck[cloth]![a.part]!
        if (body.width !== 368 || body.height !== 640 || !(x > 0 && x < 368 && y > 0 && y < 640))
          throw Error('锚点或尺寸异常 ' + a.part)
        ctx.save()
        ctx.translate(184 * (i++ + Number(a.flip)), 0)
        ctx.scale(a.flip ? -0.5 : 0.5, 0.5)
        ctx.beginPath()
        ctx.rect(0, 0, 368, 640)
        ctx.clip()
        ctx.drawImage(body, 0, 0)
        ctx.drawImage(
          h,
          x - head.anchor[0] * scale,
          y - head.anchor[1] * scale,
          h.width * scale,
          h.height * scale,
        )
        ctx.restore()
      }
    }
    return sheet
  }
}
