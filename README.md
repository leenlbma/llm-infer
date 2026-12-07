# 推理加速系列

把大模型推理加速这一系列技术从头讲透的系列文章：深入浅出、零公式，全程工程类比，每篇都带能动手算的模拟器。

在线阅读：https://leenlbma.github.io/llm-infer/

## 目录

| 篇目 | 标题 |
| --- | --- |
| 总览 | [推理加速系列总览](./) |
| 第 01 篇 | [慢在哪：Prefill 与 Decode 是两种完全不同的瓶颈](./tui-li-jia-su-di-1-pian-man-zai-na/) |
| 第 02 篇 | [KV Cache：推理真正的显存大户](./tui-li-jia-su-di-2-pian-kv-cache/) |
| 第 03 篇 | [FlashAttention：数学没变，搬运变了](./tui-li-jia-su-di-3-pian-flashattention/) |
| 第 04 篇 | [量化：少装几个比特，多跑几倍速度](./tui-li-jia-su-di-4-pian-liang-hua/) |
| 第 05 篇 | [推测解码：让小模型打草稿，大模型只批改](./tui-li-jia-su-di-5-pian-tui-ce-jie-ma/) |
| 第 06 篇 | [批处理与调度：把 GPU 喂饱的艺术](./tui-li-jia-su-di-6-pian-pi-chu-li-yu-diao-du/) |
| 第 07 篇 | [并行：一台机器装不下、跑不快的时候](./tui-li-jia-su-di-7-pian-bing-xing/) |
| 第 08 篇 | [PD 分离：把预填充和解码拆到两个集群](./tui-li-jia-su-di-8-pian-pd-fen-chi/) |
| 第 09 篇 | [框架选型实战：vLLM、SGLang、TensorRT-LLM 怎么选](./tui-li-jia-su-di-9-pian-kuang-jia-xuan-xing-shi-zhan/) |
| 第 10 篇 | [成本与容量：一张 token 账单的构成](./tui-li-jia-su-di-10-pian-cheng-ben-yu-rong-liang/) |
| 番外 | [硬件路线之争：HBM 军备竞赛 vs SRAM 路线](./tui-li-jia-su-fan-wai-ying-jian-lu-xian-zhi-zheng/) |

## 模型、验证与下一步

第 1、8、10 篇共用静态 JavaScript 模型。默认示例为 70B BF16、4 张 H100；可以在第 10 篇切换副本大小。参见[模型假设与手算例](docs/model.md)和[项目路线图](docs/roadmap.md)。

本地可以直接打开 `index.html`，也可以在仓库根目录运行 `python3 -m http.server 8000 --bind 127.0.0.1`。无需构建。浏览器不会向服务器提交计算器的输入。

在 Node.js 20 或更高版本下运行 `npm test`，无需安装依赖即可检查计算边界、回放数据、页面脚本和站内链接。要验证浏览器交互，先运行 `npm ci` 安装锁定的 Playwright，再运行 `npx playwright install chromium` 和 `BROWSER_CHANNEL=chromium npm run test:browser`。已安装 Google Chrome 时可省去下载 Chromium 的步骤，直接运行 `npm run test:browser`。

第 9 篇支持载入[本机推理实测](benchmarks/README.md)或自己的请求记录，按 TTFT、TPOT 目标重新计算达标比例及达标吞吐。示例包括 400 次成功请求和完整的复现参数。
