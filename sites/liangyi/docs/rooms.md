# 邀请房间

在大厅点「在线对战」，创建房间后把邀请码或邀请链接发给朋友。朋友在同一网页粘贴邀请码，也可以直接打开邀请链接。房主选择场次后开局，1 至 4 名真人均可开局，剩余座位由电脑补齐，首局庄家随机决定。每局结算后在场真人分别确认，全部确认后继续。刷新网页可以在原浏览器标签恢复席位。离开对局后，该席位由电脑接手。连接中断超过 90 秒时同样由电脑接手。

## 启动与部署

- 本机和局域网运行 `npm start -- --host 0.0.0.0 --port 8080`。默认也是 `0.0.0.0:8080`，支持 `HOST` 和 `PORT`。本机打开 `http://localhost:8080`，局域网联机时，各方用主机的局域网 IP 和相同端口访问，例如 `http://192.168.1.10:8080`。创建邀请链接时使用朋友能访问的地址。Node 进程重启会清除内存房间。
- Worker 路由用 `import { handleRoom } from './server/rooms.js'` 和 `import { createD1RoomStore } from './server/store.js'`，将 `/api/room` 的请求交给 `handleRoom(request, createD1RoomStore(env.DB))`。把 `drizzle/0000_rooms.sql` 迁移到 D1 `DB`，再发布 Worker。`dist/` 为静态文件根目录。
- 单文件离线版可以从联机面板转为同屏对局，也提供联机网页入口。联机网页的访问权限由站点所有者管理。

## HTTP 接口

`POST /api/room` 接收 `application/json`，游戏客户端只请求当前站点。请求体以 `op` 指定操作。

| `op` | 其余字段 | 用途 |
| --- | --- | --- |
| `create` | `profile` | 创建房间，第一个席位归房主。 |
| `join` | `code, profile` | 添加未开局的空席。 |
| `poll` | `code, token` | 恢复席位或同步当前牌局，必要时推进一次电脑决策。 |
| `start` | `code, token, length, tieBreak` | 房主开局。场次可以是 `single`、`east`、`south`。 |
| `act` | `code, token, window, nonce, action` | 送交本席位的一项合法选择。 |
| `leave` | `code, token` | 退出，返回 `{left:true}`。 |

`profile` 是 `{name, avatar}`，头像为 0 至 3，名称最长 12 个 Unicode 码位。邀请码为不区分输入大小写的七位字符。每个席位有独立随机凭据。`create` 和 `join` 在成功响应中提供本席的 `token`，邀请链接仅含邀请码。网页把凭据存于 `sessionStorage`。

成功的房间响应包含 `id, code, seat, owner, seats, phase, window, status, view, pollAfter`。房间 `id` 在对局和刷新期间稳定。`phase` 是 `lobby` 或 `game`。`seats` 按座位列出公开的 `{name, avatar, human}` 或空席。`view` 是 [引擎个人视图](./engine-api.md)，等候开局时为空。`window` 是该回合、鸣牌窗口或结算的事件序号，客户端把界面提供的整个 `action` 照原样提交。`nonce` 是客户端为每次选择生成的 24 位十六进制字符串。相同选择重试使用原来的 `window` 和 `nonce`。`act` 响应包含 `accepted`，窗口已变或选择无效时返回最新视图和提示。HTTP 错误返回 `{error:{code,message}}`。主动离开会清除本标签的凭据。刷新页面会保留凭据。

服务端通过条件写入处理重叠操作。不同真人在同一个鸣牌窗口可以同时回应。胜负、摸牌和所有授权动作均由引擎计算。每次成功推进电脑最多执行一项选择，再由后续轮询继续。轮询间隔由服务器建议，客户端在网络异常时退避。房间在最后一名真人离开后关闭，静置过期的房间会在创建新房间时分批清理。无人轮询时计算会暂停。

## 验证

`node --test --test-isolation=none tests/rooms*.mjs`。协议测试用标准 `Request` 和 `Response` 直接调用房间处理器，用 Node SQLite 适配器执行 D1 迁移及原子更新语句。界面测试以 JSDOM 验证离线入口、邀请链接、两标签入座和刷新恢复。
