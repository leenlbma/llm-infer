# 单卡 H100 的公式与逐请求实测

[打开交互案例](https://leenlbma.github.io/llm-infer/benchmarks/h100/)或直接用浏览器打开本目录的 [index.html](index.html)。页面不访问外部服务。选择采样批次，输入 TTFT、TPOT 目标和每卡每小时的美元租金，就能重算达标输出和窗口成本。

## 可复算的第三方样本

数据来自 [KVWarden 固定提交](https://github.com/coconut-labs/kvwarden/tree/dfb9a436d1978aa9a46290dd3ce0202cb2099cde/results/results_vllm_h100-sxm_20260416_182420)。[上游客户端](https://github.com/coconut-labs/kvwarden/blob/dfb9a436d1978aa9a46290dd3ce0202cb2099cde/profiling/scripts/profiling_utils.py)记录到达、首个数据事件和结束时间，并以非空文本片段近似输出 token。上游输入计数优先用模型 tokenizer，缺依赖时可能回退为近似值。[上游负载脚本](https://github.com/coconut-labs/kvwarden/blob/dfb9a436d1978aa9a46290dd3ce0202cb2099cde/profiling/scripts/profile_vllm_scheduler.py)用 seed 42 生成 ShareGPT 风格输入，输出上限 256。相同种子的两批为重复采集，不能验证新提示分布的泛化。

环境由 run_metadata、profiling/run_config 和 engine_server.log 确认。2026-04-16，单张 H100 SXM 80 GB，驱动 580.126.09，vLLM 0.19.0，Llama-3.1-8B-Instruct，BF16，TP=1，开启前缀缓存、异步调度和分块 Prefill。上游没有记录模型权重修订号。这里取封闭负载下并发 1、8，各两次，每次 200 条。没有针对任何一批调整默认效率。第二批用于检验原有公式。

[source/](source/) 保留 4 个未经编辑的 CSV 和相应窗口汇总，遵循[上游 MIT 许可](source/LICENSE)。离线运行以下命令，可核对网页数据与 CSV 是否一致，并打印四批结果。

```sh
node benchmarks/h100/build.cjs --check
node benchmarks/h100/build.cjs
```

更新源数据时才使用 `--write` 重新生成 runs.js。TTFT 和 TPOT 的 P50 采用常规中位数，逐请求估算输入取源记录中的实际形状。对成功记录，估算总吞吐 = 总输出 / Σ(逐请求 Prefill 时间 + Decode 时间 / 假设批量)。实测吞吐的分母直接取上游 summary 的完整 wall_time_ms，可能与上游用首末请求时间算的吞吐略有差别。全部失败请求保留在分母中。估算没有排队、缓存命中和引擎开销，高并发时也未验证每步实际批量。

例取并发 8 第二批，TTFT ≤50 ms、TPOT ≤7 ms，单卡按示例价 4 美元/小时。200 条中 171 条同时达标，对应约 43,776 个输出 token。在约 43.79 秒的窗口内，每百万达标输出约 1.11 美元。计算为窗口秒数 × 卡数 × 时租 × 1,000,000 / (3,600 × 达标请求的输出数之和)。零达标时不能报价。租金、可用区、电力及主机账单均非实采。

## 按不同长度和到达率采集新样本

本节是可执行的测量协议，仓库没有用它声称新的 H100 实机成绩。准备独占的一张 H100 SXM 80 GB、已授权访问的同一模型快照、vLLM 0.19.0 和 Node 20+。保存 nvidia-smi、服务端启动日志和实际快照提交号。关闭前缀复用以隔离输入长度的影响。下列命令在有硬件的主机运行，服务仅绑定本机。

```sh
# REV 为已下载的 meta-llama/Llama-3.1-8B-Instruct 权重的 40 位提交号
vllm serve meta-llama/Llama-3.1-8B-Instruct --revision "$REV" --tokenizer-revision "$REV" \
  --dtype bfloat16 --tensor-parallel-size 1 --no-enable-prefix-caching --host 127.0.0.1
# 另开终端，每个组合的每批先预热 1 次，目标目录必须是新目录
node benchmarks/h100/open-loop.cjs ./h100-run "$REV" 100
node benchmarks/h100/report.cjs ./h100-run/short-1rps-run2.json 50 7 4
```

三种输入/输出形状为 128/64、2048/64、128/512。每种分别按 1 和 4 请求/s 固定间隔发起，不等待前一个请求。无并发封顶，单请求超时 300 秒。报告最大发送滞后，可据此识别客户端未跟上目标到达率的批次。每批用确定性、非特殊 token ID 生成输入，计数与服务 usage 交叉校验。以单调时钟记录开始、首末输出 ID 和流结束。保留失败和未完整结束的请求。测量窗口从首个计划到达时刻到最后一个请求流结束，预热不计费。引擎版本会通过端点核查，GPU、精度和模型修订需用服务日志核对。第一批供诊断，冻结参数后查看第二批。每个文件可在手册第 9 篇导入。

## 读者验收（待执行）

找 5 位第一次做部署选型的工程师，每人独立操作 10 分钟。给一份固定负载和卡价，请参与者固定混部方案、切换 B 为分池，记录卡数和预算差异，分享可复现的链接，再用公开 H100 记录解释为什么服务时间与客户端 TTFT 不同。记录完成时间、卡住的步骤和对证据的理解。自动化测试覆盖操作流程，人体验收结果需单独记录。
