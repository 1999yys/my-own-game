# R07-D 住宅实机样本，限开发版

从 vNext 执行 node test-scenes/r07/pack.mjs 重建三张 TMJ、catalog.json、sun 裁片和局部受光帧。需要本机 Chrome。运行游戏无需执行生成器。F3 选择 R07，关闭 F3 后点击针线篮、蓝册或账册，走近按 E 或点底部按钮，点地移动，点桌回原槽或 E 进入落地预览，左键确认，右键或 Esc 退一步。Shift 关闭吸附。换户保留本页已确认位置，取消手持，刷新还原。

输入来自小美 R07-C 离线候选的 layout.json、sources.json（图集裁框溯源）、assets 下十二个分件、farm-empty、三组 floor/top 灰度蒙版及 contact 透明接地层。table-b 和 stool-b 取 R02-C1，其他旧件直接引用 ../r02。源路径由 pack 的 src 转换，运行和重建均不读取 artifacts。图集原稿不随运行发布。1600×900 世界像素，左上原点，solid 为 xyxy，bottom 为视觉底中，按实体底边排序。床脚比图底高 12。接地与光斑只适用于当前布局，搬动固定家具要重算。随身小件落地使用无窗光帧，未模拟动态投影。小物接触影未另绘。

新增同尺度样本须提供相同格式的布局、底图和三层光影输入，补 pack 的 config 与 names，复用 desk、单件拿放和两段地面约定。不能直接套用于多桌、多层承载或异形房间。改动后执行 npm test、npm run assets:check、npm run build 和开发服务下的 node tests/r07.mjs。专项检测用 node_modules/.bin/tsx.cmd --test tests/r07.spec.ts。
