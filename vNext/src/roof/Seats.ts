import type Phaser from 'phaser'
export function seats(scene: Phaser.Scene, ridge: { x: number; y: number }) {
  const texture = scene.textures.get('poses')
  if (!texture.has('0-0')) {
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 4; i++)
        texture.add(row + '-' + i, 0, 56 + i * 384, row ? 517 : 0, 294, row ? 489 : 505)
  }
  const group = new Map<
    string,
    { sprite: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Ellipse }
  >()
  return (time: number, ms: number, names: string[]) => {
    for (const [id, v] of group)
      if (!names.includes(id)) {
        v.sprite.destroy()
        v.shadow.destroy()
        group.delete(id)
      }
    const gap = Math.min(172, 1250 / names.length)
    names.forEach((id, i) => {
      const row = i % 2,
        x = ridge.x + (i - (names.length - 1) / 2) * gap
      const phase = (time + i * 4.7) % (16 + i * 1.5)
      const pose =
        phase > 12 && phase < 14
          ? 2
          : names.length > 1 && phase > 4 && phase < 9
            ? phase > 6 && phase < 7.5
              ? 3
              : 1
            : 0
      const frame = row + '-' + pose
      let v = group.get(id)
      if (!v) {
        const shadow = scene.add.ellipse(x, ridge.y + 2, 117, 16, 0x091324, 0.48)
        const sprite = scene.add
          .image(x, ridge.y + 2, 'poses', frame)
          .setOrigin(0.5, row ? 0.732 : 0.765)
          .setDepth(1)
          .setTint([0xd4e4ff, 0xcadfff, 0xe8bdcc, 0x9ed6eb][i % 4]!)
          .setAlpha(0)
        scene.tweens.add({ targets: sprite, alpha: 1, duration: 420 })
        v = { sprite, shadow }
        group.set(id, v)
      }
      v.sprite.x += (x - v.sprite.x) * (1 - Math.exp(-ms / 160))
      v.shadow.x = v.sprite.x
      if (v.sprite.frame.name !== frame) v.sprite.setFrame(frame)
      v.sprite
        .setFlipX(row ? i === 1 && names.length > 2 : i > 0)
        .setScale(0.49, 0.49 + Math.sin(time * (1.42 + i * 0.1) + i) * 0.002)
    })
  }
}
