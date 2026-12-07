# llm-infer · 大模型推理加速手册

用户发出问题后，要等多久才能看到第一个 token？把更多请求拼成一批，每秒能多生成多少 token，又有多少请求会超过延迟目标？这套中文交互教程用 **10 篇正文、1 篇硬件番外和可调参数的模拟器**，从一次请求讲到一张 GPU 账单。

**[打开在线手册 →](https://leenlbma.github.io/llm-infer/)**　·　[用一份配置试算显存、延迟和卡费](https://leenlbma.github.io/llm-infer/#scenario)　·　[对照预测与实测](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-9-pian-kuang-jia-xuan-xing-shi-zhan/#comparison)

**[比较两个部署方案](https://leenlbma.github.io/llm-infer/#compare)**，把当前方案固定为 A，在 B 里更改卡数或部署方式，查看差异并分享两列结果。点「看 8B / H200 混部与分池示例」，在每卡每小时 3.50 美元的示例价格下，混部需 1 卡（2,555 美元/月），分池需 2 卡（5,110 美元/月）。[单卡 H100 实测对照](https://leenlbma.github.io/llm-infer/benchmarks/h100/)收录两种并发下的 800 条公开请求，可按自己的延迟目标和卡价复算。

**试一组配置。** 选 [8B / 1 × H200 SXM](https://leenlbma.github.io/llm-infer/?s_model=8b&s_gpu=h200&s_cards=1&s_input=512&s_output=64&s_batch=8&s_rent=#scenario)，每请求输入 512、输出 64 token，并发 8。权重约 16 GB，末步整批 KV 约 0.60 GB。在同一负载下切到第 8 篇看 PD 需要几张卡，再到第 10 篇填入卡价。切换模型和硬件会保留负载与精度，更换 GPU 后需重新填写卡价。要恢复某套示例的全部参数，可在参数区选择「载入完整示例」。点击「复制配置链接」可以分享当前有效的结果。

## 从一个问题开始

| 你遇到的问题 | 可以动手做的实验 |
| --- | --- |
| 首 token 等得久，还是生成时一个个往外蹦得慢？ | [拆开一次请求的延迟](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-1-pian-man-zai-na/#lab)，分别改变输入、输出长度。 |
| 权重放得下，为什么并发一高就缺显存？ | [算一笔 KV Cache 显存账](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-2-pian-kv-cache/#calc)，看上下文和并发如何吃掉剩余空间。 |
| batch 越大，达标的请求也越多吗？ | [调节批量和延迟目标](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-6-pian-pi-chu-li-yu-diao-du/#goodput)，比较总吞吐与达标吞吐。 |
| 同一批流量，买 API 和自建各要多少钱？ | [对照两份月账单](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-10-pian-cheng-ben-yu-rong-liang/#breakeven)，看流量何时需要再加一个完整副本。 |

## 复用前缀，省在哪一步？

在 Apple M3 Pro 上用 llama.cpp 跑 SmolLM2-135M-Instruct（Q4_K_M）。比较两组各 100 个串行请求，输入相同，每次生成 24 个 token。允许复用共享前缀后，**首 token 延迟中位数从 33.91 ms 降到 4.97 ms**。后续 token 的平均间隔中位数，两组都约为 **3.03 ms**。

![共享前缀实测的首 token 延迟中位数。禁用复用为 33.91 ms，允许复用为 4.97 ms。](docs/images/prefix-cache-ttft.svg)

这两组取自四组共 400 次的本机回放，只覆盖这个小模型、这台机器和并发 1 的条件。手册里的 70B / H100 数字是基于[公开参数和教学假设](docs/model.md)的估算。[查看复现方法](benchmarks/README.md) · [查看原始 JSON](https://leenlbma.github.io/llm-infer/benchmarks/smollm2-m3pro.json)

## 全部章节

十篇正文和硬件番外的源文件统一放在 [chapters/](chapters/)。

| 主题 | 在线阅读 |
| --- | --- |
| 理解瓶颈 | [01 · Prefill 与 Decode](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-1-pian-man-zai-na/) · [02 · KV Cache](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-2-pian-kv-cache/) · [03 · FlashAttention](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-3-pian-flashattention/) |
| 加速生成 | [04 · 量化](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-4-pian-liang-hua/) · [05 · 推测解码](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-5-pian-tui-ce-jie-ma/) |
| 部署服务 | [06 · 批处理与调度](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-6-pian-pi-chu-li-yu-diao-du/) · [07 · 并行](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-7-pian-bing-xing/) · [08 · PD 分离](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-8-pian-pd-fen-chi/) |
| 做工程决策 | [09 · 框架选型](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-9-pian-kuang-jia-xuan-xing-shi-zhan/) · [10 · 成本与容量](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-10-pian-cheng-ben-yu-rong-liang/) · [番外 · HBM 与 SRAM](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-fan-wai-ying-jian-lu-xian-zhi-zheng/) |

## 本地阅读与开发

下载仓库后直接打开 `index.html` 即可离线阅读。要通过 HTTP 加载内置样本，可在仓库根目录运行 `python3 -m http.server 8000 --bind 127.0.0.1`，再访问 `http://127.0.0.1:8000/`。导入自己的观测文件时，数据留在浏览器本地。

- [核心计算](core/)包含模型、硬件、显存、Roofline、并行、调度和成本七个领域模块，由[共享配置](core/scenario.js)统一传参。[参考资料](references/README.md)按技术问题索引论文和官方文档，[路线图](docs/roadmap.md)记录已完成和待验证的工作。
- 运行 `npm test` 检查公式、实测数据和页面链接，需要 Node.js 20 或更高版本，无需安装依赖。
- 浏览器回归使用 Playwright。依次运行 `npm ci`、`npx playwright install chromium` 和 `BROWSER_CHANNEL=chromium npm run test:browser`。已安装 Google Chrome 时，可在 `npm ci` 后直接运行 `npm run test:browser`。

代码和原创文章采用 [MIT 许可](LICENSE)。分发副本时请保留版权与许可声明。引用的论文、外部文档和模型权重遵循各自的许可。
