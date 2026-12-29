# Worker 构建

`npm run build` 将 `dist/` 中的游戏网页、原始 ES modules 和媒体嵌入一个 Worker。`dist/liangyi-rules.pdf` 存在时也会打包。部署包目录为 `outputs/site/`，Worker 入口为 `outputs/site/dist/server/index.js`。构建按资产内容生成 ETag，客户端可以用 `If-None-Match` 进行重新验证。

包内的根目录和 `dist/` 各有一份 `.openai/hosting.json` 与 `drizzle/` 迁移。发布前将 `drizzle/0000_rooms.sql` 应用到 Worker 的 `DB` 绑定。构建会复制源托管清单。源码副本缺少清单时，构建会写入项目标识为空的 `DB` 绑定模板，以便在本地复现。

`node --test tests/worker.test.mjs` 直接加载 Worker。测试使用内存 SQLite 执行已打包的迁移，检查四个座位的私有视图、资源字节、HEAD、缓存验证和包内容。
