// F3 display keys B and shared fragments S. Conditions refer to the speaker's own life.
export type Voice = {
  id: string
  job: '猎户' | '渔夫'
  interest: string
  past: string[]
}
export const voices: Voice[] = [
  { id: '17', job: '猎户', interest: '体贴', past: ['唱曲'] },
  { id: '42', job: '渔夫', interest: '钓鱼', past: ['换竿'] },
  { id: '08', job: '猎户', interest: '山路', past: ['松针', '旧毡'] },
  { id: '56', job: '猎户', interest: '吃食', past: ['连中'] },
  { id: '31', job: '渔夫', interest: '行船', past: [] },
  { id: '63', job: '猎户', interest: '山路', past: [] },
]
const fish = {
  place: '西凉河',
  verb: '网',
  unit: '条',
  trade: '渔夫',
  wait: true,
}
export const goods = {
  野兔: { place: '南山', verb: '打', unit: '只', trade: '猎户', wait: true },
  鲫鱼: fish,
  鲤鱼: fish,
}
export type Item = keyof typeof goods
export type Line = {
  code: string
  group: string
  text: string
  past?: string
  follow?: [string, Line]
}
export const branches: Record<string, Line> = {
  体贴: { code: 'S02', group: '关心', text: '这一趟，累不累？' },
  钓鱼: {
    code: 'B02',
    group: '耐心',
    past: '换竿',
    text: '你倒坐得住。我在河边守一根竿，半天没动静，早拔起来换地方了。',
    follow: [
      '换了就有鱼？',
      {
        code: 'B04',
        group: '趣事',
        text: '有啊。回头一瞧，原先那地方，鱼打花儿呢！',
        past: '换竿',
      },
    ],
  },
  山路: {
    code: 'B05',
    group: '路况',
    text: '在哪儿等的？',
    follow: [
      '半山腰，那棵歪脖子松树底下。',
      {
        code: 'B07',
        group: '下山',
        text: '树底下……你从哪边下来的？',
        follow: [
          '沿着石阶。',
          {
            code: 'B09',
            group: '险路',
            past: '松针',
            text: '那就好。我上回抄近道，踩着一层松针，底下全是空的。',
          },
        ],
      },
    ],
  },
  吃食: {
    code: 'B10',
    group: '炖肉',
    text: '两只！你家那口锅，盖子还盖得上么？',
    follow: [
      '怎么，你还想替我分一只？',
      {
        code: 'B12',
        group: '蒜',
        text: '肉你留着。锅底下那几个蒜瓣儿，得给我留着。',
      },
    ],
  },
  弓箭: {
    code: 'I01',
    group: '握弓',
    text: '你等那半天，弓搁哪儿了？我就怕手心出汗，临了握不稳。',
  },
  行船: {
    code: 'B16短',
    group: '耐心',
    text: '好耐性！这半天工夫，够划回家了。',
  },
}
export const mountain: Line = {
  code: 'H02',
  group: '蹲守',
  past: '旧毡',
  text: '我带块旧毡子，拣个背风的地方坐。你那儿能坐下么？',
}
export const arrows: Line = {
  code: 'B42',
  group: '准头',
  text: '好！你倒说说，头一箭就中了，第二箭手抖没抖？',
  follow: [
    '有那么一点儿。',
    {
      code: 'B44',
      past: '连中',
      group: '趣事',
      text: '嘿，我头一回连中两只，手倒没抖。回去走错了岔道。',
    },
  ],
}
export const companion = voices[0]!
export const ridgeLines = {
  song: ['你会唱曲儿么？', '我娘倒会唱。她一唱起来，就拿筷子敲碗沿。'],
  sing: ['你唱两句我听听？', '今儿饶了我吧。'],
  bowl: [
    '我娘要见我敲碗，准拿筷子敲我的手。',
    '我也挨过。她自个儿敲得，偏我敲不得。',
  ],
  plan: ['明儿我想进趟山。', '那今儿这壶，咱就别喝见底了。'],
  leave: ['再坐会儿。', '好，我先下去了。纸包我带下去了。'],
} as const
