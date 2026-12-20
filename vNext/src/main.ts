import Phaser from 'phaser'
import { BootScene } from './BootScene'
import { TownScene } from './TownScene'
import './style.css'

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#292622',
  width: Math.round(innerWidth * devicePixelRatio),
  height: Math.round(innerHeight * devicePixelRatio),
  scale: { mode: Phaser.Scale.NONE, autoRound: false },
  render: { antialias: true, mipmapFilter: 'LINEAR_MIPMAP_LINEAR', roundPixels: false },
  scene: [BootScene, TownScene],
  input: { keyboard: false },
  banner: false,
})
if (import.meta.hot) import.meta.hot.dispose(() => game.destroy(true))
