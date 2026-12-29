# 两仪立直印刷规则书

从仓库根目录生成规则书及网页下载文件。

```sh
python3 tools/booklet.py --review-dir /workspace/review/print
cmp dist/liangyi-rules.pdf /workspace/output/pdf/liangyi-rules.pdf
```

脚本通过 Node.js 读取 `dist/book/chapters.js` 的定稿，以及 `dist/ui/tiles.js` 的牌面。白底封面使用 `dist/art/daylight.webp` 和 `dist/art/crest.svg`。正文图版沿用封面玻璃桌面的反光。目录各行可跳至正文或附录，正文左上方的页眉可返回目录。正文、表格和注释可选中，牌面保留矢量路径。

生成依赖 Node.js、Python 3.10+、PyMuPDF、FontTools、Inkscape、ImageMagick、Poppler，以及 Noto Sans CJK SC Regular、Bold 和 Noto Serif CJK SC Bold 的 TTC 字体。脚本从 `/usr/share/fonts/opentype/noto` 的字体集合读取简体中文面。可用 `--output` 和 `--dist-output` 指定两份输出位置。

每次生成都会校验页数、书签、目录目的地及每一行文字的 Poppler 和 PyMuPDF 提取结果。加上 `--review-dir` 时，再用两个引擎将各页都渲染为 PNG，供检查字形、牌面和版式。
