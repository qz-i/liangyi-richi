# 两仪立直 24 程序串行联赛

全赛程研究、完整报表与逐打牌谱请见 [1,200 轮复核与重建方法](census/README.md)。以下保留最初训练及分阶段实验的说明。

从键盘运行时请在 league 下执行。原有 dist/core 与 dist/ui 收在源码压缩包。前六档模型已冻结，依序运行 node trainer.mjs、node g2.mjs 到 node g6.mjs 生成。第七和八档分别在前一档基础上训练，程序只接受自身手牌和公开牌。前六档使用 JS 原规则与同策略的高速实现。第七档加向听与听张判断，第八档加入有效牌枚数搜索、鸣牌前后向听与防守。牌山 RNG 与动作扰动隔离。

在 Linux 安装 Node 24、Python 3 和 numpy、G++。执行以下指令重跑。跳过 finals.py 并直接使用成品 models.dat 即可复现正式赛。
```
export LEAGUE_OUT="$PWD/output"
mkdir -p "$LEAGUE_OUT/raw"
g++ -O3 -std=c++17 -march=native main.cpp -o /tmp/league24
python3 finals.py
/tmp/league24 "$LEAGUE_OUT/models.dat" 106260 "$LEAGUE_OUT/raw"
python3 extract.py
python3 analysis.py
node verify.mjs
```

完整对局档案解压后把 LEAGUE_OUT 指向包含 raw 的目录。用 Python 的 from defs import * 和 m,h,w=load() 读半庄、局、和牌结构化数组。用 from extract import record 和 record(局号-1) 提取任意局，调用 replay.mjs 的 replay(record) 以原版 JS 规则重播。索引以及场风局序、座位从零起，程序号从一起。hands.bin 的 s 为四家逐局记录，match 按每十个分组，seed 是本局洗牌前种子。wins.bin 的 y 是位集，按 defs.py 中 names 顺序逐位对应。from 为 255 表示自摸，254 流局。events.bin 保存逐动作实际牌编号，按 offset 和 bytes 切片，由 replay.mjs 解码。原生评分器最初在国士无双的非计分翻数中带入混老头和部分两仪和，已根据原规则修正并同步源码，支付结果不变。口径及解读见 HTML。

## 客风 0 符修订版

数牌和客风雀头 0 符。自风、场风各 2 符，兼任时合计 4 符。三元牌雀头 2 符。门前四顺两面且雀头无符可得平和，自摸 20 符、荣和 30 符。副露平和形按两仪规则加 10 符，须有其他役才能和牌。七对子固定 25 符。两个计分器已同步。24 份决策参数保持冻结。

在解压的源码目录安装项目依赖。Node 24、npm、支持 C++17 的 G++、Python 3 和 NumPy 即可。所有命令都在前一个完成后执行。

    npm ci
    cd league
    bash reproduce.sh records

此命令读取 fixtures 中的原始命中清单和完整对局种子，逐个重演至所选局，再由游戏的 JS 引擎确认动作、符翻、点数、和牌者及四家收支。结果见 search/Replay.html、hands.json、hits.csv、summary.json。若要从第一局起重跑全部赛程并继续到两个目标都满足，使用以下命令。默认会覆盖同名生成文件，保留 fixtures 内的原始凭据。

    bash reproduce.sh full

原赛程为 10,626 组各 10 个半庄。第 2 轮起重新从组合表开头遍历，排程随机数沿用上一轮的状态。每组先生成庄位及洗座次用的 4 个随机数，再依次获取 10 个半庄种子。累计局号从修正版第 1 局开始。停止时按当前局截断，最后一个半庄有可能没有打完。联赛统计表仅使用第 1 轮，续跑牌谱不混入分母。

### 稽核方法

* corrections.py 对照旧档和新档的同一半庄。校验座次、庄位、种子完全一致，另查原先跳过的平和，需要开局点数与风位相同、弃牌及鸣牌序列前缀完全一致、修正后的平和为唯一基础役。只报告能直接核实的漏和。
* recount.cpp 读取原始逐张动作，按相同起手和事件还原每一手并使用修正后的算法重新拆牌。它不运行对局程序。改分报告按原手计算，重跑表另含其他玩家反应、连庄和点差的后续变化。
* 不提供旧档时，完整重跑仍会生成全部联赛及追踪样本，旧版差异表和五条对照牌例从 fixtures 读取。若要亲自复算旧版差异，将 ORIGINAL_LEAGUE 设为未修订的旧档目录（其下有 raw）。新版 Full-Records.zip 只包含修订后的首轮。
* chase.cpp 使用同一套 runHand 规则处理每一局。六役指立直、门前清自摸和、混一色、平和、全带幺九、两般高（即二杯口），不要求恰好只有六役。双立直另行记录。四杠子须为同一玩家开完四杠再和。二者各出现至少一次后立即停止。
* run.log 为累计计数，列名为首行。matches 是已经开打的半庄数。all4 为全桌四杠，single4 是单家四杠，four 为四杠子和牌。shape 为混一色、全带幺九与两般高同时成立，shapeRT 还要求普通立直与门前自摸，six 再要求平和。hits.tsv 第一列 four 和 six 是目标命中，near 是部分接近目标的牌例。hits.csv 仅列命中。所有续跑手数均以截停的实际局为准。
* hands.json 内 idx 与 match 从零起算。rd 按东一至南四对应 0 到 7，d、seat 和 first 从 0 开始。tile 编号除以 4 后向下取整，得到 0 至 33 的牌种。summary.json 采用 m、p、s、z，依次表示万、筒、索、字，0 为赤五。字牌按东南西北白发中排列。
