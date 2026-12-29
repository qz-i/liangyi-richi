# LYR 逐打牌谱包

`reel.py` 从指定 cycle 范围内的 `.rare.gz` 读取每条稀有和牌记录，用同一套 `records.hpp`/`Game` 逻辑逐局重建，并核对目标和牌的手牌种子、局序、座位、和张、mask、打点、符、翻和役满数。每个 Rare 赢家记录都会得到一条牌谱记录；同一局有多家和时，每条记录都保留完整 `awarded` 列表和相同的动作流，因此不会漏掉其他赢家。中间局只用于推进半庄状态，只有命中局写动作包，不改变联赛计数。

## 运行

```sh
python3 sites/liangyi/league/census/reel.py /workspace/output/census /workspace/sites/liangyi/league/fixtures/models.dat /workspace/review/census/reels 1 1
```

参数依次是 `raw_root models.dat out_dir start_cycle end_cycle`，cycle 范围含首尾。输出名按 100 轮边界分片，例如 `0001-0100.lyr.gz`。`.local` 轮次的 `hand` 和 `numWins` 会分别加上此前完整局数及和牌手数；没有 `.local` 的记录保持原全局编号。`match` 始终是全局编号。脚本只编译本目录的 `reel.cpp`，不改联赛源码或模拟规则。

全量批量生成命令：

```sh
python3 /workspace/sites/liangyi/league/census/reel.py /workspace/output/census /workspace/sites/liangyi/league/fixtures/models.dat /workspace/review/census/reels 1 1200
```

压缩分片先写到输出目录中的 `.tmp` 文件，完成后再原子替换目标分片。每一批只编译一次复盘程序。首卷包含 210,220 条记录，压缩后约 28 MB。运行时间随机器、并行任务和每局长度而异。

## 二进制格式

`.lyr.gz` 解压后为纯 little-endian：

- 文件头 12 字节：`LYR1` (4 ASCII)、version `u16=1`、reserved `u16=0`、记录数 `u32`。
- 每条记录以 `u32 record_bytes` 开始，表示其后 payload 字节数。
- payload 顺序：`u8 type_bytes`、ASCII type；`idx u32`、`match u32`、`ordinal u32`、`matchSeed u32`、`first u8`、`seed u32`；`d,rd,h,pot,seat,turn,from,left,under` 各 `u8`；`mask u64`；`high i32`；`before[4] i32`；`ids[4] u8`；`delta[4] i32`；`actions_count u32` 和对应数量的 `u8 actions`；`awarded_count u8` 和每位赢家的 `seat,fu,han,plus u8, base i32, yak,tile u8`。

字段对应 `capture.cpp` 输出对象：`type,idx,match,ordinal,matchSeed,first,seed,d,rd,h,pot,seat,turn,from,mask,high,left,under,before,ids,delta,actions,awarded`。`mask` 是 `u64`，JavaScript 端建议保留 BigInt 或十进制字符串，避免精度损失。`idx`、`match` 从零起；`ordinal`、`first`、座位、程序 ID 及其他值保持 capture 输出口径。

类型优先级遵循原 chase 命中分类：`four`, `six`, `double`, `near`, `shape`，之后为 `natural`, `kazoe`, `twoyi`，其余 Rare 行为 `rare`。标签和位号按 `defs.py` 的 `names` 动态解析。`actions` 是 `g.ev` 的原字节流，事件格式仍按游戏实现解码；`awarded` 每项是 capture 原输出的七字段数组。
