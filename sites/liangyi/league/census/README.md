# 两仪立直全赛程研究

本次联赛固定 24 个程序、客风雀头 0 符的规则和预先指定的 1,200 轮种子。原 43,809,502 局是前缀。主报告只有一套从第 1 局连续汇总的计数。历史文件用于核对，详见 [统计方案](PLAN.md)、[指标说明](NOTES.md)。

网页入口是 `dist/league.html` 和 `dist/replay.html`。下载的离线版应让这两个文件保留在同一目录。整套稀有和牌逐巡回放另用 `library.html`。程序和计分器沿用上级目录的版本。

## 用已交付的计数复核

依赖 Linux、Python 3.10 或以上、NumPy 和 SciPy。完整报告还需要 Node 24、npm、C++17、zlib 开发文件。纸本导出另需 Playwright、PyMuPDF、支持中文字体的 Chromium。以下命令从项目根目录开始。

```sh
npm ci
python3 -m pip install numpy scipy playwright pymupdf
cd league/census
python3 report_data.py /path/to/Census.npz ./report
python3 features.py ./report
node build-report.mjs ./report
CHROMIUM=/usr/bin/chromium python3 print_report.py ./report
python3 release.py small ./report
```

`Review.zip` 内的 `Census.npz` 保存结算后各类整数计数、分布、分轮记录、分程序成绩、目标牌例和摸牌机会，不含普通局逐打动作。解码禁用 pickle，并重新检查局数、役种交叉、名次、净点、组冠军和前缀。可直接用它生成全部 CSV。网页中的部分长表只提供在 CSV 包内。复盘生成器另根据原始种子从对应半庄起点走到目标局，并用 JavaScript 计分器逐手复核。纸本与网页读取同一份数据。

## 重新跑完整赛程

这一步耗时较长，建议使用独立目录。尚未跑完时重复同一命令会略过已完成轮次。并行仅按整轮拆分。每轮局数因连庄而变，局号和和牌手号在汇总时按原顺序累加。

```sh
D=/path/to/census
python3 run.py "$D" --fast --jobs 2 --start 1 --end 1200 --build "$D/build"
python3 report_data.py "$D" "$D/report" --end 1200
python3 features.py "$D/report"
node build-report.mjs "$D/report"
python3 print_report.py "$D/report"
python3 release.py small "$D/report"
```

去掉 `--fast` 可用原策略逐打生成。测试时可用 `--check` 对照加速实现的每次决策。相同程序与种子的实际耗时可能不同。每轮写入局数清单、计分汇总、稀有赢家索引、目标记录和摸牌机会。报告核对 35 个历史整轮及当时保留的 43 条关键记录，时间接点在第 36 轮内。

## 逐打牌谱归档

```sh
python3 reel.py "$D" ../fixtures/models.dat "$D/reels" 1 1200
python3 rare_archive.py archive "$D" "$D/rare" 1200
node bundle-library.mjs "$D/report/library.html"
python3 release.py large "$D/report"
```

按 100 轮分卷。打包器逐条对照动作档与赢家索引的局号、程序、座位、种子、役种、支付、翻符及和张，并检查每卷行数和文件校验。完整格式见 [逐打牌谱包](reel_README.md) 和 [稀有赢家索引](rare_README.md)。CSV 中的程序号为 1 至 24，座位和起庄位置为 0 至 3。天然役满标记涵盖单倍、双倍和复合役满，累计役满另列。

本研究没有为命中特定牌型改变摸打策略，也没有使用人工构造的和牌补入统计。

## 附录中的大牌选集

完整版还提供 `highlights.html`。它从稀有赢家索引取出符合七组条件的全部牌例。额外筛选包括至少 20 牌翻的累计役满、三倍役满、三杠子复合天然役满、混老头与三色同刻累计役满、清老头、两仪和附二翻累计役满、两仪和与混老头累计役满。去重键为局号和赢家座位，允许一手在多个分组出现。每例都由 C++ 和 JavaScript 分别核算。

从下载的源代码包复算时，`report` 目录已预放 `picks.tsv` 和 `selection.json`。在执行上文的 `features.py` 之后、`build-report.mjs` 之前加入以下三步。

```sh
python3 spotlight.py ./report
node bundle-library.mjs ./report/library.html
node gallery.mjs ./report
```

如果已有完整稀有索引，第一条可以改成 `python3 spotlight.py ./report --index "$D/rare/rare.bin.gz"`，重新提取选例。选集的 CSV 属于逐手附录，不另计入 62 张统计表。
