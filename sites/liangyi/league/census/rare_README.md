# 罕见和牌原始索引打包

`rare_archive.py` 读取 `raw_root/cycles/0001.cnt` 等计数文件及对应的 `.rare.gz`。`.cnt` 的前三列依次为轮次、局数、和牌手数；每个 `.rare.gz` 记录按 `fold.cpp` 的 `#pragma pack(1)` 写入，固定 43 字节，整数按本机小端存储。本工具按小端格式解码，逐条流式处理，不会把全部稀有和牌载入内存。

## 生成归档

```sh
python3 sites/liangyi/league/census/rare_archive.py archive /workspace/output/census /workspace/output/census/rare-archive 1200
```

产物为 `rare-archive/rare.bin.gz` 和 `rare-archive/rare_csv.zip`。二进制文件解压后是完整、连续的原始 43 字节结构；记录按全局局号递增，和牌手号索引也严格递增，重复或倒序索引会报错。CSV 按每 100 轮分卷，使用 UTF-8 BOM 和中文表头，只存在 ZIP 内，不另写未压缩明细。列中含全局局号、全局和牌手号、半庄号、半庄内局序、轮次、程序号、座位、和张、役满倍数及天然/累计役满标记、役种、打点、符翻、种子、程序阵容和原始役种掩码。实际役种按 `league/defs.py` 的 `names` 位序生成。

若某轮存在同名 `.local` 文件，仅该轮的 `Rare.hand` 与 `Rare.numWins` 是从 1 起的轮内序号，工具分别加上此前轮 `.cnt` 的完整局数、和牌手数。没有 `.local` 的轮次，这两个字段已经是全局序号。`match` 始终是从 1 起的全局半庄号，不做偏移。合并记录会验证局号范围、和牌手号严格递增和重复。

## 导出 capture.cpp 的命中清单

```sh
python3 sites/liangyi/league/census/rare_archive.py hits /workspace/output/census /workspace/review/census/hits.tsv 1200 --hand 123456 --type six
python3 sites/liangyi/league/census/rare_archive.py hits /workspace/output/census /workspace/review/census/four.tsv 1200 --program 12 --type four
```

`--hand` 按全局局号筛选；`--program` 按程序号筛选，程序出现在任一桌位即匹配。`--type six` 专筛六役（立直、自摸、混一色、平和、全带幺九、两般高），`--type four` 专筛四杠子，`--type any` 返回所有 Rare 记录。输出表头与 `capture.cpp` 读取顺序一致，字段名为 `type hand winners match num seed first id0 id1 id2 id3 handSeed seat mask fu han yak points tile`。序号口径保持原索引：hand、winners、match 从 1 起，座位、first 从 0 起，id0..id3 保持索引中的 1 起程序号，便于直接供原 capture 程序读取。

指定的 `end_cycle` 范围为 1 到 1200，要求从第 1 轮到该轮的 `.cnt` 和 `.rare.gz` 都存在。
