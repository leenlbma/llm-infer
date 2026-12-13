<div align="center">

# 推理加速手册

**用户发出问题后，要等多久才能看到第一个 token？**<br>
一套可交互的中文教程：10 篇正文、1 篇硬件番外、11 张架构图，配一台共用参数的模拟器，从一次请求讲到一张 GPU 账单。

[![检查](https://github.com/leenlbma/llm-infer/actions/workflows/test.yml/badge.svg)](https://github.com/leenlbma/llm-infer/actions/workflows/test.yml)
[![许可](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![离线可读](https://img.shields.io/badge/离线可读-无需联网-2ea44f.svg)

**[在线阅读 →](https://leenlbma.github.io/llm-infer/)**　·　[从第一课开始](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-1-pian-man-zai-na/#learn-goal)　·　[按基础选路线](https://leenlbma.github.io/llm-infer/#learn)　·　[章节目录](https://leenlbma.github.io/llm-infer/#syllabus)

<a href="https://leenlbma.github.io/llm-infer/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-home-dark.jpg">
    <img alt="手册首页：左侧是标题和入口，右侧是一次请求的慢放演示，先等首个 token，再按固定间隔生成后续 token。" src="docs/images/readme-home-light.jpg" width="880">
  </picture>
</a>

</div>

## 先试一道题

同一个问题原本答 50 个 token，现在改答 500 个。**第一个 token 会更晚出现吗？**

在[第一课的延迟实验](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-1-pian-man-zai-na/#practice)里先做预测，再对照首 token 等待和整段耗时。每课都有一道可以运行的对照题和一道换条件的自测题。

## 按你的基础选一条路线

| 从哪里开始 | 建议顺序 | 学完试着解释 |
| --- | --- | --- |
| 刚接触推理 | 01 → 02 → 06 | 为什么等待首 token、显存不足和达标吞吐低，要查不同的环节？ |
| 已了解一次生成 | 03 → 04 → 05 | 减少中间结果搬运、压缩权重、让小模型打草稿，各改变哪项开销？ |
| 要做部署判断 | 07 → 08 → 09 → 10 → 硬件番外 | 什么能用公式估算，什么需要同负载的实测才能下结论？ |

已有具体业务参数时，可以直接[试算显存和延迟](https://leenlbma.github.io/llm-infer/#scenario)、[比较两种部署的卡费](https://leenlbma.github.io/llm-infer/#compare)，或用[单卡 H100 的 800 条公开记录](https://leenlbma.github.io/llm-infer/benchmarks/h100/)检验预测。

## 从一个问题开始

| 你遇到的问题 | 可以动手做的实验 |
| --- | --- |
| 首 token 等得久，还是生成时一个个往外蹦得慢？ | [拆开一次请求的延迟](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-1-pian-man-zai-na/#lab)，分别改变输入、输出长度。 |
| 权重放得下，为什么并发一高就缺显存？ | [算一笔 KV Cache 显存账](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-2-pian-kv-cache/#calc)，看上下文和并发如何吃掉剩余空间。 |
| batch 越大，达标的请求也越多吗？ | [调节批量和延迟目标](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-6-pian-pi-chu-li-yu-diao-du/#goodput)，比较总吞吐与达标吞吐。 |
| 同一批流量，买 API 和自建各要多少钱？ | [对照两份月账单](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-10-pian-cheng-ben-yu-rong-liang/#breakeven)，看流量何时需要再加一个完整副本。 |

## 读起来是什么样

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-chapter-dark.jpg">
  <img alt="第 2 篇的 KV 显存计算器：左侧是全部章节，中间是可拖动的上下文和并发滑块与实时读数，右侧是本页目录。" src="docs/images/readme-chapter-light.jpg" width="880">
</picture>

- **每篇都能动手。** 滑块、分段按钮和实时读数取代静态表格，拖一下就能看到显存、延迟或卡费怎么变。
- **一份配置贯穿全书。** 总览和第 1、2、8、10 篇共用同一组模型、硬件和负载参数，跨篇切换不用重填，配置也能用链接分享。
- **11 张架构图，颜色有固定含义。** 橙色表示计算和 Prefill，蓝色表示显存和 Decode，与正文、模拟器保持一致。每张图都附有逐步的文字读图说明。
- **为长时间阅读设计。** 宽屏三栏布局：左侧章节栏标出读过的篇，右侧目录随滚动高亮。顶栏显示阅读进度，深色模式跟随系统。

| 快捷键 | 作用 |
| --- | --- |
| <kbd>⌘</kbd> <kbd>K</kbd> 或 <kbd>/</kbd> | 搜索并跳转到任意章节或小节 |
| <kbd>[</kbd>　<kbd>]</kbd> | 上一篇 / 下一篇 |

更喜欢纯文本？可以[读纯文字版](https://leenlbma.github.io/llm-infer/chapters/text/)，或[下载 TXT 全集](https://leenlbma.github.io/llm-infer/chapters/text/handbook.txt)。公式、算例和实测条件都写在文中，图也有文字说明。

## 全部章节

| 主题 | 在线阅读 |
| --- | --- |
| 理解瓶颈 | [01 · Prefill 与 Decode](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-1-pian-man-zai-na/) · [02 · KV Cache](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-2-pian-kv-cache/) · [03 · FlashAttention](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-3-pian-flashattention/) |
| 加速生成 | [04 · 量化](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-4-pian-liang-hua/) · [05 · 推测解码](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-5-pian-tui-ce-jie-ma/) |
| 部署服务 | [06 · 批处理与调度](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-6-pian-pi-chu-li-yu-diao-du/) · [07 · 并行](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-7-pian-bing-xing/) · [08 · PD 分离](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-8-pian-pd-fen-chi/) |
| 做工程决策 | [09 · 框架选型](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-9-pian-kuang-jia-xuan-xing-shi-zhan/) · [10 · 成本与容量](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-10-pian-cheng-ben-yu-rong-liang/) · [番外 · HBM 与 SRAM](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-fan-wai-ying-jian-lu-xian-zhi-zheng/) |

源文件统一放在 [chapters/](chapters/)。

## 数字从哪里来

**估算。** 手册里的 70B / H100 数字基于[公开参数和明示的教学假设](docs/model.md)，比如算力利用率 40%、带宽利用率 80%、每层两次同步。这些都是可替换的假设，文中会标明哪些量能用公式估算、哪些必须实测。

**实测：复用前缀，省在哪一步？** 在 Apple M3 Pro 上用 llama.cpp 跑 SmolLM2-135M-Instruct（Q4_K_M），比较两组各 100 个串行请求：输入相同，每次生成 24 个 token。允许复用共享前缀后，**首 token 延迟中位数从 33.91 ms 降到 4.97 ms**；后续 token 的平均间隔中位数两组都约为 **3.03 ms**。

![共享前缀实测的首 token 延迟中位数。禁用复用为 33.91 ms，允许复用为 4.97 ms。](docs/images/prefix-cache-ttft.svg)

这两组取自四组共 400 次的本机回放，只覆盖这个小模型、这台机器和并发 1 的条件。[查看复现方法](benchmarks/README.md) · [查看原始 JSON](https://leenlbma.github.io/llm-infer/benchmarks/smollm2-m3pro.json)

## 本地阅读与开发

```sh
git clone https://github.com/leenlbma/llm-infer.git && cd llm-infer
open index.html                                   # 直接离线阅读；Windows 上双击即可
python3 -m http.server 8000 --bind 127.0.0.1      # 可选：通过 HTTP 加载内置样本
npm test                                          # 公式、实测数据、页面链接与导航（Node.js 20+，无需安装依赖）
```

页面只用系统字体和本地文件，不依赖外网。导入自己的观测文件时，数据只留在浏览器本地。

```text
core/                 计算模型：模型、硬件、显存、Roofline、并行、调度、成本（scenario.js 统一传参）
ui/design.css         全站设计系统：颜色与排版 token、共享组件
ui/shell.js           顶栏、章节栏、本页目录与 ⌘K 跳转；导航由 build-shell.cjs 写成静态 HTML
chapters/             11 篇交互文章
chapters/text/        纯文字版原稿（UTF-8 TXT），也是图题和读图说明的来源
chapters/diagrams/    11 张架构图，由 draw.cjs 统一生成
benchmarks/           本机回放与单卡 H100 公开记录的复算
tests/                单元测试与 Playwright 浏览器回归
```

**修改内容后需要同步的地方**

| 改了什么 | 运行 |
| --- | --- |
| 章节列表或某篇的小节 | `node ui/build-shell.cjs` |
| [纯文字版原稿](chapters/text/)的正文、图题或读图说明 | `node chapters/text/build.cjs` |
| [架构图](chapters/diagrams/)的画法 | `node chapters/diagrams/draw.cjs`，然后运行上一行 |

`npm test` 会检查这些生成结果是否最新。浏览器回归测试使用 Playwright：依次运行 `npm ci`、`npx playwright install chromium` 和 `BROWSER_CHANNEL=chromium npm run test:browser`。如果已安装 Google Chrome，`npm ci` 后可以直接运行 `npm run test:browser`。

[核心计算](core/)由[共享配置](core/scenario.js)统一传参。[参考资料](references/README.md)按技术问题索引论文和官方文档，[路线图](docs/roadmap.md)记录已完成和待验证的工作。

## 许可

代码和原创文章采用 [MIT 许可](LICENSE)。分发副本时请保留版权与许可声明。引用的论文、外部文档和模型权重遵循各自的许可。
