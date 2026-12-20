# 七侠镇 vNext · 灯市街品质基准

2026-12-20，制作人已确认当前街景、人物、清晰度与操作体验。该版本固定为 `baseline/dengshi-v1`。本次只整理规范、保存参考图、补充验收工具。运行代码、美术和地图保持确认时的内容。

[美术规范](ART_DIRECTION.md) · [操作规范](INTERACTION_GUIDELINES.md) · [截图与性能回归](REGRESSION.md) · [历史设计总纲](DESIGN_HISTORY.md) · [启动说明](../vNext/README.md)

## 恢复时先用新目录

开发机上的 Git 根目录是 `D:\game\myGame\my-own-game`。建立基准时 main 仍在 `4d04539`，vNext 尚未纳入该分支，服务器、原型和文档另有本地修改。仅恢复 main 不能取回当前版本。基准使用独立 Git 索引记录，未移动 main、改动用户暂存区或推送远端。

- `e9c95f2c4b9a54e57eeb242f66e6f41025e6695c` 是写新规范之前的原始工作区快照，含旧原型、所需服务端、vNext、当时的测试及设计文件。
- `baseline/dengshi-v1` 指向附有本轮文档、截图与验证工具的后续提交，日常恢复用这个标签。两次快照的游戏运行文件一致。标签为本地引用，GitHub 上没有这份备份。
- 两个版本均排除 `data/`、`vNext/.local/`、依赖、构建输出、临时截图目录和仓库根部的压缩包。恢复的是工程，不会回退玩家进度。独立副本启动时会创建自己的空开发库。

### 本地仓库还在

在 PowerShell 中指定一个**尚不存在**的目标目录。以下命令保留原目录，可用于同时查看旧代码与当前开发代码。

```powershell
Set-Location D:\game\myGame\my-own-game
git show -s --oneline baseline/dengshi-v1
git -c core.autocrlf=false worktree add --detach ..\dengshi-review baseline/dengshi-v1
Set-Location ..\dengshi-review\vNext
.\start.cmd
```

要在恢复副本上继续开发，可在副本内运行 `git switch -c restore/dengshi-v1`。若只是查看，无需建分支。启动副本前在原开发服务终端用 Ctrl+C 释放 5174 和 3211。双击副本的 vNext/start.cmd 会安装缺少的依赖并打开 http://127.0.0.1:5174/ 。新版和旧版 3210 可独立运行。不要把新工程连向原型的数据库。

### 本地仓库不可用

独立 Git 备份位于 `D:\game\myGame\灯市街基准-v1\dengshi-v1.bundle`。该文件与原仓库同盘，建议随项目离机备份。首次安装依赖需要 npm 缓存或网络。检查文件的 SHA-256 与同目录的校验记录，再从外部包克隆到新目录。

```powershell
Set-Location D:\game\myGame
$bundle = '.\灯市街基准-v1\dengshi-v1.bundle'
if ((Get-FileHash -LiteralPath $bundle).Hash -ne (Get-Content "$bundle.sha256").Trim()) { throw '备份校验失败' }
git clone -c core.autocrlf=false --branch baseline/dengshi-v1 $bundle .\dengshi-recovered
Set-Location .\dengshi-recovered\vNext
.\start.cmd
```

Git 检出标签后提示 detached HEAD 属正常现象。运行 `npm.cmd run test:visual` 需开发服务和 Chrome。恢复过程不需要 reset、clean、覆盖现有目录或复制任何存档。

## 已实现的链路

以下记录固定在 `baseline/dengshi-v1`。当前工作区的配置、地图、资源缓存与切换流程见[场景制作指南](SCENE_CREATION.md)。

| 环节 | 实际状态与入口 |
| --- | --- |
| 工程 | Node 22.22.2、SQLite（node:sqlite）、TypeScript 5.9.3、Vite 7.3.8、Phaser 3.90.0。ES Modules，目标 ES2022，strict、noUncheckedIndexedAccess、exactOptionalPropertyTypes。锁定依赖见 [package-lock](../vNext/package-lock.json) |
| 入口与渲染 | [main.ts](../vNext/src/main.ts) 启用 Phaser.AUTO、Scale.NONE、抗锯齿、LINEAR_MIPMAP_LINEAR，roundPixels 和 autoRound 关闭。实测 WebGL。游戏使用单画布，HTML/CSS 覆盖 HUD。全屏 CSS 尺寸与实际缓冲区分算，摄像机和主角绘制进行最终像素对齐 |
| 加载与切换 | [BootScene](../vNext/src/BootScene.ts) 预载街景和室内两张地图与 13 张 PNG，解析、打包、校验后把 Area 存入 registry。[TownScene](../vNext/src/TownScene.ts) 按 street/room 创建对象，进出通过场景重启切换。退出清理输入、更新回调、ResizeObserver 和提示。灯态跨重启，刷新清空 |
| 数据与资源 | [MapLoader](../vNext/src/MapLoader.ts) 读取 Tiled 有限正交 JSON。街道以 19×10 个 88×94 地砖一次合成，独立图片集合以底中对齐，矩形图集物件按左上定位。室内沿用 1774×887 图像层。`StreetAtlas`（现已并入 [SceneAssets](../vNext/src/SceneAssets.ts)） 制作带边距的纹理页，释放原始纹理键。阴影按轮廓单独缓存。十张街景 PNG 共 23,935,590 字节，实际载入的 13 张 PNG 共 30,638,875 字节，均为文件体积 |
| 人物与动画 | [Player](../vNext/src/Player.ts) 用前、侧、背三行与镜像表现四向，按位移推进步相。三名居民静态。吊灯、船和灯台微动。树、摊、檐、帘与角色有遮挡关系 |
| 通行与动作 | [移动](../vNext/src/MovementSystem.ts) 共用 12 单位脚底余量、矩形通行面和障碍、直接视线及拐点图 A*。[交互](../vNext/src/InteractionSystem.ts) 区分入口、灯、近看，支持双站位。鼠标左键靠近、E 或底部按钮确认。键盘可中断寻路 |
| 镜头 | [CameraController](../vNext/src/CameraController.ts) 街面以 1600×900 为基准，纵向偏移 162，大堂 1500×824、偏移 96，最低显示倍率 0.72，跟随衰减参数 11，边界夹紧。详见操作规范 |
| 接口 | [Vite 配置](../vNext/vite.config.ts) 在 5174 旁启动 [同一服务端](../server/main.mjs) 的独立 3211 实例，开发库 `vNext/.local/dev.sqlite`。仅允许 GET /api/saves，[api.ts](../vNext/src/api.ts) 检查响应结构。接口失败时可离线试走。当前无新版位置、灯态或角色的存读档逻辑 |

## 基准建立时的差距

| 制作环节 | 可直接沿用 | 下一处需要补齐的部分 |
| --- | --- | --- |
| 地图接入 | Tiled 点、矩形、站位引用、角色、输入、调试层 | 当前 MapKey 只有 street 与 room，加载清单、首张地表路径、190 个格号、两套镜头及地点文本有专用判断。新增场景应显式配置资源、地表规格、镜头和场景 ID，逐步解除这些固定值 |
| 门与返回位置 | 门口接近、按键确认、场景生命周期 | 当前返回只用第一扇门的站位加 48。多入口场景需要来源门与目的锚点配对，校验双向可达和出生点净空 |
| 分层与素材 | 人物比例、阴影、图集、深度与前景裁切 | 每处仍要交付独立地面、建筑、交互物、遮挡层、占地与站位。现有阴影、可透视物、裁切和灯台有街景特例。没有灯台时当前会提前返回，复用前要把前景与投影从灯台逻辑分离 |
| 行走与性能 | 静态矩形场景和小规模路径图 | 斜墙、多边形、动态避让、按需加载和纹理回收尚未通用化。先按新场景实际形状和测量决定是否需要，避免提前铺设整镇框架 |
| 居民与验证 | 独立形象和静态脚底占位，实走、基准图和性能脚本 | 动态角色目标、作息和对话均未接入。静态场景可先独立制作。新图需补自己的测试路线、参考图和不同窗口实机检查，仍要复测本街区 |

以上为能力边界与建议顺序，不自动开启新地图或玩法。
