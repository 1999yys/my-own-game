# 初入七侠镇 v0.3

Windows 下双击 start.cmd，保留窗口，打开 http://127.0.0.1:3210 。Ctrl+C 停止。脚本优先使用 NVM 安装的 Node 22.22.2。Node 22.13+ 环境也可以运行 npm start 和 npm test，无需安装依赖。当前 Node 22 的 SQLite 实验性提示不影响启动。

public/ 是原型页面和素材，server/main.mjs 提供本地 HTTP 接口及 SQLite 持久化。game.test.mjs 使用隔离测试库。停止服务后备份 data/game.sqlite，该目录不进入 Git。

在家中醒来会新建独立角色。刷新首页后选择继续。自动记录早饭、客栈到访、点餐进度、结账及布价见闻。未完成餐单读档回大堂，主动离店取消订单，其他情况读档回家。时间固定，八文仅为对白。限本机单人使用。

地图与客栈来自用户提供的 wulin_prototype，yard.svg 是新增小院示意。

## v0.4 户外地图
出门后按 WASD 或方向键行走，点击地面或下方地点自动寻路，手动方向键中断。E 互动，R 试骑。白点是自己，金点是去处。室内仍沿用原型。读档暂不恢复户外坐标与骑乘。public/world.js 绘制场景并处理移动与碰撞。
