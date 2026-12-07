# 推理实测与复现

[单卡 H100 案例](h100/README.md)收录第三方公开的 800 条 vLLM 请求，并附新开环测量脚本。下文是本项目在 Apple M3 Pro 上自行采集的另一组数据。

## 本机推理回放

[400 条原始请求观测](smollm2-m3pro.json)可以在第 9 篇的「导入实测结果」中打开。每组 100 次，均为并发 1 的固定长度生成，没有使用线上流量。输入在请求开始计时前转成 token ID，因此 TTFT 不含客户端分词。每条记录都来自客户端单调时钟，未包含提示词、模型输出或本机账户信息。

| 负载 | TTFT 中位数 / P99（ms） | TPOT 中位数 / P99（ms） | 成功输出 token/s |
| --- | ---: | ---: | ---: |
| 短交互 | 5.00 / 5.83 | 2.89 / 2.98 | 344.7 |
| 共享前缀，禁用复用 | 33.91 / 34.94 | 3.03 / 3.08 | 233.0 |
| 共享前缀，允许复用 | 4.97 / 5.53 | 3.03 / 3.08 | 324.0 |
| 长输出 | 5.48 / 5.86 | 2.89 / 2.96 | 345.1 |

共享前缀两组使用相同的 100 个输入和输出预算，输出均为 24 token。逐条记录中的 `evaluatedPromptTokens` 来自引擎的 prompt 计算计数。禁用复用时为 492–493，允许复用时为 9–10。长输出组固定生成 128 token。各组按顺序运行，未随机交叉；主机其他活动、温度与功耗未受控。P99 采用最近秩，100 个样本不足以描述生产长尾。

## 用后半段请求检查预测

第 9 篇的[预测与实测对照](https://leenlbma.github.io/llm-infer/chapters/tui-li-jia-su-di-9-pian-kuang-jia-xuan-xing-shi-zhan/#comparison)从同一文件读取模型、设备、精度和引擎。每组按起始时刻排序，前 50 条用于拟合，后 50 条用于验证。四组共 200 条留出请求，与上表全量汇总的口径不同。

按负载和逻辑输入长度，取拟合段的 TTFT 和 TPOT 中位数作为下一次等长请求的预测值。预测墙钟时长等于所有预测 TTFT、生成间隔、平均收尾耗时，再加上请求之间的平均空隙。固定生成长度来自拟合段。验证段只提供输入形状，计时和引擎事后报告的缓存命中量均不参与预测。这个经验模型只覆盖已见输入长度的串行、成功、固定输出请求。

以短交互为例。留出段 TTFT P50 预测 4.99 ms，实测 5.00 ms；TPOT P50 预测 2.90 ms，实测 2.83 ms；输出吞吐预测 334.07 token/s，实测 348.27 token/s（−4.08%）。同次采样中的抖动和主机负载可能影响这些偏差。尚无独立采集批次或数据中心 GPU 的校准记录。

## 复现条件

- 测量日期为 2026-12-07。设备为 Apple M3 Pro、18 GB 统一内存、macOS 27.2.1，服务端日志确认 31/31 层卸载到 MTL0。此样本不测 H100，也不支持 vLLM / SGLang / TensorRT-LLM 的性能排序。
- 使用 [llama.cpp b12977](https://github.com/ggml-org/llama.cpp/releases/tag/b12977) 的官方 macOS arm64 包。压缩包 SHA-256 为 `3eca6041c3a4e1a42c56136c34b88c55f5dc52028b8947f3e688548de1d7b1c9`。
- 模型为 [SmolLM2-135M-Instruct Q4_K_M](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/tree/09816acd5d99df7be770d85ea30822623dab342c)，GGUF SHA-256 为 `2e8040ceae7815abe0dcb3540b9995eaa1fa0d2ca9e797d0a635ae4433c68c2d`。仓库无需分发权重或二进制。
- 服务以一个 slot、上下文 2,048 运行。每组先预热一次并排除该请求。采样温度 0，固定 seed 和输出预算，忽略 EOS；测的是生成性能，未测回答质量。

从仓库根目录运行，以下命令中的可执行文件与模型路径应换成本机位置。

```sh
llama-server -m /path/to/SmolLM2-135M-Instruct-Q4_K_M.gguf -c 2048 -np 1 -ngl 99 --device MTL0 --host 127.0.0.1 --port 18742 --no-ui
```

另开终端采集。程序使用 llama.cpp 原生的 /tokenize 与 /completion SSE 接口，要求逐 token ID 与完整的结束事件，不会把中断当成成功。用自己的设备名和引擎版本标注新文件。

```sh
node benchmarks/replay.cjs --url http://127.0.0.1:18742 --model SmolLM2-135M-Instruct --precision Q4_K_M --engine llama.cpp-b12977 --device 'Apple M3 Pro · Metal MTL0' --out observations.json --repeats 100
```

## 导入其他观测

文件顶层需要 `schema: "llm-infer.observations.v1"`、`meta` 与 `requests`。元数据需要 model、engine、device、precision、protocol。网页只在本地读取所选文件，不上传。

| 字段 | 含义 |
| --- | --- |
| id、scenario、ok | 唯一请求编号、可比较的负载组、是否成功 |
| startMs、endMs | 同一单调时钟下的请求开始与流结束时间，失败也要保留 |
| firstMs、lastMs | 成功请求首末 token 到达客户端的时刻 |
| inputTokens、outputTokens | 实际 token 数；成功至少有一个输出 token |
| evaluatedPromptTokens | 引擎实际重新计算的输入 token 数，可选 |

分位数取成功请求。单 token 输出没有 TPOT，若 TTFT 达标就视为达标。失败请求计入总请求数和时间窗口，不计入有效输出。每组吞吐分母是从该组最早开始到最晚结束的墙钟时间，包含空闲间隔和失败耗时。
