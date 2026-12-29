# 规则书

规则书使用 `dist/book/chapters.js` 的同一份文稿，牌面来自牌桌组件。服务模式下直接打开 `dist/rules.html`，可用 `?rules=mirror` 或 `#mirror` 跳到指定章节。单独打开时第一章直接进入六万与九万的示范。

在牌桌中引入 `./ui/tiles.css` 与 `./book/reader.css` 后调用下列接口。

```js
import { openBook } from './book/reader.js';

const book = openBook(host, {
  chapter: 'first',
  onClose() { /* 还原大厅或牌桌 */ },
  onPlay() { /* 可选。关闭规则书后，进入单人练习设置 */ },
  playSound,
  reducedMotion: false
});
```

把 `host` 放在大厅或牌桌遮罩之外。关闭规则书会调用 `onClose`，并尽可能还原进入前的焦点。程序也可调用 `book.close()`。没有 `onPlay` 时不显示练习入口。目录或搜索结果可直接跳章。按 Esc 先关闭搜索或移动端目录，再关闭嵌入的书。

离线打包工具可生成独立 HTML 文件。

```sh
node tools/offline.mjs dist/rules.html /path/to/liangyi-rules.html
```

单文件版的工具栏可打印全部 15 章。在服务模式下，下载按钮指向同目录的 `liangyi-rules.pdf`，也可使用浏览器的打印功能。浏览器的打印预览会生成独立的全书版式，含封面、两种得点、六组示范、杠牌标记、点数速查及副露对照。

```sh
node --test tests/reader.mjs
```

## 文稿与引用

章号由 `chapters` 的顺序确定。带条号的 `h` 和 `tip` 块使用「章号.条号」及一个全角空格分隔标题。文本中的「第 4.2 条」或「第 5 章」可直接点按。精确检索支持「4.2」与「第 4.2 条」。调整条号后运行 `npm test` 核对引用、图解、得点以及打印内容。

`diagram` 对照图的每项包含标签与若干牌组。两组牌用于表示指示牌与宝牌、搭子与听张。三组牌用于表示吃碰前的手牌、他家弃牌和完成的面子。网页与 PDF 共用牌组、标题、图注和收付速查表。

## 编排参考

查阅了 [M 联赛官方比赛规则](https://m-league.jp/about/) 对和牌、计分和例外的分条方式，以及 [日本职业麻将联盟竞赛规则](https://www.ma-jan.or.jp/activity/game_rule.html) 的项目对照表。两仪立直的章节顺序、役种、翻符、流局与收付规则仍依据本项目文稿和牌局程序。
