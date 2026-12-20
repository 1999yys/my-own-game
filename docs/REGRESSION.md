# 灯市街回归验收

基准 `baseline/dengshi-v1`，2026-12-20。图片与测量结果位于 [baseline/dengshi-v1](baseline/dengshi-v1/)。原有 13 张 PNG 按原字节保留，增加一张从出生点走近书生的实机截图。`scale.png` 是唯一带额外测量标记的图。正式基准不放在会被测试重写的 artifacts 下。

## 快速复测

先在 `vNext` 启动开发服务，建议用 [start.cmd](../vNext/start.cmd)。在另一个 PowerShell 窗口从仓库根目录运行。需要本机 Chrome 和 Node 22.13 以上版本。

```powershell
Set-Location .\vNext
$env:Path = "$env:NVM_HOME\v22.22.2;" + $env:Path
npm.cmd test
npm.cmd run build
npm.cmd run test:visual
npm.cmd run test:perf
```

1. 单测检查地图、目标、碰撞、路径、DPR 与错误数据。构建含严格类型检查。大于 500 kB 的 Phaser 分包会收到 Vite 体积提示。
2. [test:visual](../vNext/tests/visual.mjs) 校验 [参考图 SHA-256 与局部框](baseline/dengshi-v1/screens.json)，再依次运行 [街面实走](../vNext/tests/street.mjs) 和 [多窗口与交互](../vNext/tests/browser.mjs)。使用浏览器真实指针和键盘事件，不注入人物坐标。生成的候选图与 comparison.json 在 `vNext/artifacts/regression/`。调试信息只用于确认坐标，验收画面已关闭。请勿用 preview 或旧版 3210 运行此检查。
3. 像素检查用同一 Chrome 解码两张图。尺寸不同直接失败。RGB 中任一通道绝对差超过 24 计一个变化像素。全图变化比例上限 1.5%，局部上限 3%。局部框是 PNG 像素坐标，覆盖人物、遮挡或标尺。阈值是本次新设的**复核触发值**，允许灯串与船的相位差，不能自动批准风格变化。参考图损坏、缺图、交互断言或差异超限时命令返回失败。
4. 公共渲染改动后，必须同时比图与实走。检查同一街段里人物与门洞比例，键盘连续横移时鞋底是否滑动、瓦棱有无闪烁、镜头是否抖动。确认低分辨率下字可读、动作按钮不压住目标、DPR 2 点击和绘制一致。小于阈值的局部错位仍应修正。报告差异时附参考图、候选图、环境与重现路径。只有制作人确认换基准后，才新建版本目录、清单与标签，保留旧版本。

## 画面对照

| 实机截图 | 复现方式 | 重点看 |
| --- | --- | --- |
| [01 默认街景](baseline/dengshi-v1/01-street.png) | 1600 × 900，DPR 1，刷新 | 焦点、店铺用途、路面留白、HUD |
| [02 客栈门前](baseline/dengshi-v1/02-inn.png) · [标尺](baseline/dengshi-v1/scale.png) | 点匾，停在 (716,500) | 鞋底与台阶、门洞比例、进入提示 |
| [03 树后](baseline/dengshi-v1/03-tree.png) | (1216,682) | 树身保持实色，主角部分被挡 |
| [04 檐角](baseline/dengshi-v1/04-eaves.png) | (1011,398) | 屋檐压在人物前，脚仍在巷中 |
| [05 包子铺](baseline/dengshi-v1/05-shop.png) | 点蒸笼，走到 (1429,523) | 柜台与人物分离，确认可查看 |
| [06 果摊](baseline/dengshi-v1/06-stall.png) | 从右侧走到 (520,731) | 摊主、货物、主角三者有间隔 |
| [07 布庄](baseline/dengshi-v1/07-curtain.png) | (210,496) | 发髻经过门帘，脚底落在门内 |
| [08 侧巷](baseline/dengshi-v1/08-alley.png) | (1091,189) | 穿过灯串，巷口通往月洞门 |
| [09 靠近书生](baseline/dengshi-v1/09-npc.png) | 刷新，点地走到 (982,651) | 两人高度、间隔、遮挡，当前无交谈按钮 |
| 1366 × 768 · [DPR 1](baseline/dengshi-v1/street-1366x768@1.png) · [DPR 2](baseline/dengshi-v1/street-1366x768@2.png) | 切换窗口，刷新 | 缓冲区分别 1366 × 768、2732 × 1536 |
| 1920 × 1080 · [DPR 1](baseline/dengshi-v1/street-1920x1080@1.png) · [DPR 2](baseline/dengshi-v1/street-1920x1080@2.png) | 由小窗口放大 | 缓冲区分别 1920 × 1080、3840 × 2160 |

首次对照的 [14 项结果](baseline/dengshi-v1/comparison.json) 全部通过，整图最大变化 0.0772%，局部检查区超出通道阈值的像素为 0。已检查角色连续横移、店前、帘下、树后和居民并排的画面。已完成 11 项单测、构建和四种窗口/DPR 的灯台开关、键鼠移动、碰撞、误点不中断、客栈往返、重进和刷新。

## 性能记录

[原始数据](baseline/dengshi-v1/performance.json) · [复测脚本](../vNext/tests/performance.mjs)

Windows 本机，i5-8300H、GTX 1050，ANGLE D3D11 WebGL，Node 22.22.2，Playwright Core 1.66.1 控制无头 Chrome 158.0.8127.89。Vite 本地开发模式。各组使用新浏览器上下文，等待地点文字出现，预热 1.5 秒，关闭调试层，交替按住 A、D 每次约 1 秒，共 9 次。用脚底位置确认移动。每组测一次，不并行跑其他游戏测试。

| CSS 窗口 | DPR | 地点出现 ms | 回调/秒 | 间隔 P50 / P95 / P99 ms | 最大间隔 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| 1366 × 768 | 1 | 2853 | 144.0 | 6.9 / 7.3 / 7.3 | 7.9 |
| 1600 × 900 | 1 | 2091 | 144.0 | 6.9 / 7.2 / 7.3 | 7.4 |
| 1920 × 1080 | 1 | 1902 | 143.3 | 6.9 / 7.3 / 7.3 | 14.1 |
| 1366 × 768 | 2 | 1836 | 143.7 | 6.9 / 7.2 / 7.3 | 14.2 |
| 1920 × 1080 | 2 | 1811 | 144.0 | 6.9 / 7.2 / 7.3 | 7.4 |

五组都未观察到超过 33.33 ms 的浏览器回调间隔。`requestAnimationFrame` 反映浏览器调度，不能证明 GPU 每秒交付同样数量的完整画面。地点出现指从导航到检测到 HUD 地点文本，包含本地开发服务与加载开销，不能视为首帧上屏时间。首组和后续组可能有磁盘及 Vite 缓存差异。长时间运行、显存峰值、大量动态 NPC、其他浏览器、移动设备和低配机尚未验收。

`npm run test:perf` 输出到 `vNext/artifacts/performance.json`。同设备、相同 Chrome 模式和窗口下关注 P95、P99、超过 33.33 ms 的次数和启动耗时。异常时先关闭其他负载复测，再检查新纹理页、路径预计算或每帧分配。不要把 144 设为跨设备硬性门槛。
