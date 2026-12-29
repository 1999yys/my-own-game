# 七侠镇 vNext · 灯市街品质基准

03 与 04 已接入客栈九张地图和生活设施演示。参见 [进度、场景连接、操作与验收记录](../docs/INN_21.md)。运行 npm run test:journey 复查路线。

本目录与上级原型并行。只复用上级的 server/main.mjs。旧版继续从上级 start.cmd 启动，端口 3210。请保留父目录结构。

2026-12-20 已确认灯市街品质基准。参见 [恢复与工程边界](../docs/BASELINE.md)、[美术规范](../docs/ART_DIRECTION.md)、[操作规范](../docs/INTERACTION_GUIDELINES.md)、[验收流程](../docs/REGRESSION.md)。参考图保存在 docs/baseline/dengshi-v1，测试只往 artifacts 写入候选图或测量结果。

制作新地点时先读 [场景制作指南](../docs/SCENE_CREATION.md)。包含室内模板、出入口、居民和声音配置以及 F3 验收步骤。

### 03 与 04 空间修订

后院左侧蓝帘接大堂，西翼和厨房共用转角，东墙饲养棚分栏，南侧晾洗。厨房东墙和男寝左侧通过 C15 相连，入寝需权限。木梯和旧窗仅供查看。F3 后按 P 切换标识与锚点。参见 [配置方法与验收](../docs/SCENE_CREATION.md) 和 [空间图](../docs/locations/同福客栈v2.1.md)。

## 启动

Windows 双击本目录 start.cmd。脚本优先用 %NVM_HOME% 下的 v22.22.2，找不到时使用 PATH 中的 Node。首次缺少依赖会执行 npm ci。保持终端运行，浏览器访问 http://127.0.0.1:5174/ 。Ctrl+C 结束。不要重复启动同一套服务。

开发终端需要 Node 22.13+，本机 PATH 默认指向 Node 18，可在当前 PowerShell 窗口临时指定。下列命令从本目录运行。

```powershell
$env:Path = "$env:NVM_HOME\v22.22.2;" + $env:Path
node -v
npm.cmd ci
npm.cmd run dev
```

已安装依赖时可跳过 ci。开发服务运行时另开同版本 Node 终端执行测试。

| 命令 | 用途 |
| --- | --- |
| npm run dev | 本地 Vite 开发服务和独立 API 实例 |
| npm run typecheck | 严格 TypeScript 检查，不生成 JS |
| npm test | tsx 调用 Node 测试，仅运行 tests/*.spec.ts，避免旧版默认测试发现规则 |
| npm run test:browser | 需运行开发服务及本机 Chrome，使用 Playwright Core，实机截图写到 artifacts/ |
| npm run test:street | 需运行开发服务及本机 Chrome，实走生成 1600 × 900 的九张游戏图与一张带标尺的参照图，写入 artifacts/dengshi/ |
| npm run test:inn | [大堂和柜台](../docs/INN_BATCH_1.md) 实走，验证 C01、C02、C03、C05 与灯光状态 |
| npm run test:scenes | Chrome 实走门口和 F3 反复换图，记录对象、监听、纹理、音轨、JS 堆和截图到 artifacts/scenes/ |
| npm run test:visual | 运行街面与多窗口检查，对照 14 张正式参考图。结果位于 artifacts/regression/ |
| npm run test:perf | 单独运行五组浏览器帧间隔测量，结果位于 artifacts/performance.json |
| npm run build | 先检查类型，再输出 dist/。Phaser 3.90 单独分包，约 1.21 MB，Vite 会提示体积较大 |
| npm run preview | 先停止 dev，使用相同端口预览构建产物，无 F3 调试 |

Vite 启动独立的旧服务端进程，指定 GAME_PORT=3211、GAME_DB=vNext/.local/dev.sqlite 的绝对路径。通过同源 GET /api/saves 读取并验证隔离库接口。未使用旧版数据库、未导入旧角色，也没有把坐标或灯光状态写入存档。开发及预览服务均绑定本机。端口冲突时应关闭重复实例，不能改接 3210。

## 如何试走

1. 从街面开始。按 WASD 或方向键，或点石板路。键盘输入打断自动寻路。尝试在行走途中点远处的装饰墙，此次无效指令不会清空旧路线。
2. 点击右侧花灯，主角走向最近可用的左侧或右侧站位。按 E 或画面底部的互动键开关灯。走到灯后测试人物遮挡，从一侧点到对侧测试绕行。
3. 点牌匾、正门或台阶，靠近后按 E。室内点击画面下方栏杆中间的开口，靠近后按 E 返回。灯光保持到刷新为止。刷新会回到初始位置。
4. 点击左手布庄的布匹、右手包子铺的蒸笼或沿河果摊，走近后点底部按钮即可查看。点击槐树下的石板，沿着树根和驳岸间的窄道再绕回来。客栈右侧有一条巷子，贴着瓦檐往里走可到月洞门。
5. 开发版按 F3 或右下按钮，检查通行面、障碍占地、点选区、站位、当前路径、人物脚底、镜头中心、渲染尺寸和启动时的 API 状态。右下选择「场景测试 · 室内」体验无灯台的茶桌、东门和两轨测试音。普通模式不显示路线。

## 代码边界

| 文件 | 责任 |
| --- | --- |
| src/main.ts / BootScene.ts | Phaser 3 生命周期、加载与校验、纹理页和帧锚点 |
| src/TownScene.ts | 按场景 ID 与命名落点组装可重启的通用场景，订阅 Phaser 更新事件，切换时清理输入和观察器 |
| src/Player.ts | 主角精灵、脚底影、位移驱动步相和深度 |
| src/InputController.ts | 键盘、焦点丢失、指针坐标逆投影 |
| src/MovementSystem.ts | 统一脚底碰撞、键盘沿墙滑动、直达检查和小规模可见图 A* |
| src/CameraController.ts | 独立缓冲区尺寸、窗口和 DPR 响应、边界与平滑跟随 |
| src/InteractionSystem.ts | 命中物件、选择站位、无效操作保留当前路径、判定可互动距离 |
| src/MapLoader.ts | Tiled 数据解析、类型和站位校验 |
| src/scenes.ts | 场景 ID、地名、地图、镜头、人物比例、裁框、背景音乐与环境音 |
| src/SceneAssets.ts | 按需加载、合成地面、景物打包、双场景缓存、音轨播放与释放 |
| src/Scenery.ts / Hud.ts | 底图、灯光、世界遮挡、界面和开发调试层 |
| src/api.ts / vite.config.ts | 只读 API 检查与开发库隔离 |

## 地图及素材制作约定

街面加载 [dengshi.tmj](public/maps/dengshi.tmj)，包括地面图块、独立景物、行走区域、碰撞与交互对象。旧街面 street.tmj 保留备查。室内沿用 [room.tmj](public/maps/room.tmj) 图像层和对象层。floor 为可走矩形，solid 为实心占地，spawn 为唯一出生点，anchor 为站位。door、lamp、inspect 的 stand 属性引用站位对象 ID，alternate 可引用第二个站位。door 的 to 指向目标场景 ID，entry 指向该地图上的命名落点，默认 spawn。

街景默认镜头 1600 × 900，世界宽高 1672 × 940。独立景物按原图比例缩放，地表用原图的前 940 行。CSS 控制容器尺寸，缓冲区按 CSS 尺寸乘 DPR 取整。镜头以统一缩放把世界投影到缓冲区，Phaser 把指针映射到缓冲像素，再用相机反算世界位置。只对最终镜头偏移取整。

当前限制包括三名居民仅有静态姿势、主角沿用三行行走测试图并左右镜像、客栈沿用室内建筑底图，已叠加独立家具和柱子，主座使用正面帧遮挡模拟坐姿。商铺与果摊只支持近看，月洞门是本段终点。未新增交易、对话、剧情或存档。高 DPR 能改善渲染采样，地面原画的细节仍以源文件为限。

## 实测记录

Windows、Node 22.22.2、本机 Chrome。16 项单测、严格类型检查、构建、14 张视觉回归及两组各 30 次切换通过。1366×768 和 1920×1080 各覆盖 DPR 1、2。窗口调整、缓冲区、点地行走、摄像机跟随、误点不中断、灯座和河岸碰撞、键盘连续输入、客栈进出、再次进入及刷新均通过。另用 1600 × 900 实走和检查门口、槐树、屋檐、包子铺、果摊、布帘、侧巷。尚未进行低端机长时帧率、移动端或跨浏览器专项验收。

## 05 房顶与 06 持续回归 · 2026-12-21

二楼两间客房之间的木门为唯一入口。点门后按 E，首次等阿禾邀请并同意，再按 E 登顶。回廊 F3 可展开房顶试演。浏览器独立保存体验记录，试演副本用「恢复普通」退出。见[房顶操作、变更与逐项验收](../docs/ROOF.md)。启动后 npm run test:roof 执行正常路线、交互和性能检查。

## R03-C 公共素材图鉴

在 vNext 使用 Node 22.13+。未启动开发服时运行 `npm run library` 生成本地索引并打开[素材图鉴](http://127.0.0.1:5174/tools/library/index.html)。开发服已运行时直接打开此地址。首次使用或调整登记、地图、图片后执行 `npm run assets:check`，再刷新页面。索引位于 `artifacts/r03-c/index.json`，正式游戏无需该文件。开发服运行时可用 `node tests/library.mjs` 验证页面和游戏。

搜索中文名、标签或 ID，按类别、登记状态、复用范围筛选。点卡片查看场景尺寸、来源、依赖，点击复制 ID。实际摆放与动态声明、可选配置分别统计。扫描覆盖 catalog 地图及已映射设施，未覆盖独立启动和房顶等专用加载路径，未发现引用不能作为删除依据。

新增示例（假设已有 public/props/woven-basket.png），在 src/assets/registry.ts 的 entries 数组中增加一项。

```ts
{
  id: 'decor.woven-basket', name: '竹筐', category: '器物',
  status: '候选', scope: '条件复用', form: '单件',
  source: { file: '/props/woven-basket.png' }, tags: ['收纳']
},
```

ID 使用小写英文点分段，词内可用连字符，改名时保持 ID。图集在 source 中加 crop（从左上角起的 x、y、宽、高，单位为原图像素）。同文件同裁框自动匹配，可用 bindings 指定并校验场景/局部键。登记本身不会把物件放进地图。正式场景需要共享来源时参考 src/assets/tea.ts，只导入单项定义。

## R04-B 双井试验院

开发服 5174 按 F3，右下选择「R04 · 双井试验院」，再按 F3 收起调试。点击中庭井，等到打水结束。用 S 再 A 走到左下南井前，出现打水提示后按 E，观察另一只桶。点击中庭井可以返回，方向键可中断动作。试验院没有正式出口，按 F3 选回同福客栈后院。

- 手工输入在 [tools/wells.ts](tools/wells.ts) 的 placements。素材 facility.well 对应井图，prefab.well.standard 读取正式 yard.tmj 的唯一打水层，uid 仅标记本图实例。测试地图 test-scenes/r04-wells.tmj 是生成结果，随代码保留，请勿手改。
- 加第三口井可在数组末尾追加 `{ uid: 'orchard', x: 390, y: 430 },`。坐标是图层原点（井图底中），可选 detail 替换完成提示。运行 `npm run wells`、`npm run assets:check` 后刷新游戏和图鉴。工具重建开发地图并检查可达性，仍需实走确认景物和生活动线。
- 运行 `npm test` 验证生成与负例，开发服启动后以 `node tests/wells.mjs` 复查默认双井位置。实机证据在 artifacts/r04-b。测试只验证单玩家行为，不写正式存档。

## R04-C 河岸双磨

开发版 F3 选择「R04 · 河岸双磨」。保持调试开启，H 隐藏辅助线，G 依次演示西磨、东磨、结束。点击任意空凳先坐下，切组时玩家继续占座。原后院仍按围坐、练功、结束循环。

[制作脚本](tools/mills.ts) 读取 test-scenes/bank.tmj，保留岸边地面、通行面和出生点。[共用展开步骤](tools/expand.ts) 从 yard.tmj 的唯一打水层和推磨层复制对象，按实例 UID 为子座位加前缀，重映射 owner、stand、seat。手改 placements 后运行 `npm run mills` 和 `npm run assets:check` 再刷新。r04-mills.tmj 是输出文件，不手改。双井继续用 `npm run wells`。

换图时另备原始地图与输出路径，核对相对图片路径，在 src/scenes.ts 的开发分支配置场景、镜头、人物比例和用到的帧。井需要 frames.well 和 effects.bucket，磨盘需要 frames.mill、frames.stool 和 effects.lever。位置用世界坐标。生成会检查引用、主体热区相交、站位与可达性，仍需手查围坐空间、遮挡及与其他物件的距离。默认布局的浏览器测试为 `node tests/mills.mjs`，修改布局后需同步点击坐标和磨杆截图区域。

## R05-D 房宽与住宅布局

开发版 F3 选择「R05 · 紧凑 A 窗下针线」或「R05 · 紧凑 B 围桌待客」。F3 收起辅助线，L 切换受光层，点击家具走近，E 近看。使用 R02 住宅开发入口的光层逻辑，不启用 E1 坐姿实验。

- [制作输入](tools/rooms.ts) 读取 test-scenes/r02/a.tmj 与 b.tmj 的家具对象层。布局相对位置在 compose，单件微调保留在 adjustments，例如 b 的 stool-2 向右 12。层偏移带动占地、站位、命中和图像，接地影固定深度 10。B 沿用旧版床与箱的北沿贴墙余量 2、1。保留一件家具一组、一处占地与一个交互对象的约定。
- test-scenes/r05/empty.png 来自小美 R05-C 紧凑空房，SHA256 为 BCB33521DE8AD8341B8A13841375B6FFC0AF53C0B82F8045A0AE3522376F63AF。只复制空壳。无需离线实验目录。两张同目录 TMJ 是生成结果，不能直接在上面保留手工修改。
- 在 vNext 执行 `npm run rooms`，两套均通过校验才写入。再执行 `npm run assets:check` 并刷新。新增固定宽度需另备同尺度空壳，补 shells、场景标识和输出路径、开发登记及对应测试，人工核对墙挂、窗光、床影、过道和入口。仅支持保持进深、入口和窗位的两档。
- `npm test` 跑四种组合和冲突反例。开发服开启后 `node tests/rooms.mjs` 走查默认布局。用 `npx --no-install tsx tools/rooms-bench.ts` 输出内存计时，不含磁盘与图像加载。
