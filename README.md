# 两仪立直

本次快照保存于 2026 年 12 月 29 日，训练已暂停。第 26 轮保存了四个角色的完整候选。第 27 轮已完成 3、2、1 号的开发筛选，0 号尚未完成。**这批候选还没有通过正式验收。**

| 内容 | 位置 |
| --- | --- |
| 游戏、规则与联赛源码 | [项目说明](sites/liangyi/README.md) |
| 训练和评测脚本 | [训练工坊](sites/liangyi/league/academy/challenge/) |
| 四个候选模型 | [0 号](review/study/v14/models/0.json) · [1 号](review/study/v14/models/1.json) · [2 号](review/study/v14/models/2.json) · [3 号](review/study/v14/models/3.json) |
| 四个候选共用的权重和校验值 | [focus15-0026](review/study/v14/bundles/focus15-0026/) |
| 开发结果与最新进度 | [第 26 轮统计](review/study/v14/models/development.json) · [第 27 轮进度](review/study/v14/run15/0027/working.json) |
| 高影响牌例复核 | [133 个弃牌局面](review/study/v14/focus/detail15/summary.json) · [追加复算](review/study/v14/focus/hard17/) |
| 后续听牌和吃碰实验 | [对照网络](review/study/v14/pivots/) · [整场比较](review/study/v14/metrics/ablate17/results.json) |

## 校验和还原

在仓库根目录使用 Python 3.10 或更高版本执行 `python checkpoints/verify.py`。脚本只使用标准库，会核对模型参数、权重摘要、对手池和历史记录。校验不会启动训练。

如需展开历史记录，执行 `python checkpoints/verify.py --restore work/v14`。目标目录须尚未创建。脚本会把共用的权重复制回各轮目录，完成后逐文件核验。还原的是已保存的检查点和实验记录，不含暂停进程中的内存状态。

本次同步省略约 31 GB 的原始模拟数据、环境依赖和本机编译产物。仓库保留了 [64,000 个半庄的生成计划](review/study/v14/corpora/golden/plan.json)、[生成程序](sites/liangyi/league/academy/challenge/local_corpus.py)与各批次的校验记录。各角色的达标条件见 [验收脚本](sites/liangyi/league/academy/challenge/protocol.py)。后续实验网络与第 26 轮的权重分开保存。

## 原工作区归档

以下为项目原有的工作区下载说明，归档与本次训练快照分别保存。

### Liangyi workspace archive

Download all five `Liangyi-Workspace.zip.*.part` assets from the [workspace-2026-12-29 release](https://github.com/qz-i/liangyi-richi/releases/tag/workspace-2026-12-29).

Concatenate the parts in filename order:

```sh
cat Liangyi-Workspace.zip.*.part > Liangyi-Workspace.zip
sha256sum Liangyi-Workspace.zip
```

Expected SHA-256:

`1b580520dad0bff7e0f72b6f3801c1f103932161fbf4dff30263cb4fe643c084`

Extract the archive with `unzip`. It contains the full workspace and a `README-START.md` with local continuation instructions.
