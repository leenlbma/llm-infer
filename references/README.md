# 参考资料

按要核对的问题查找一手资料。教程采用的具体效率、同步延迟、租金和负载假设列在[计算说明](../docs/model.md)。[本机回放](../benchmarks/README.md)另附引擎版本、模型校验值和请求级观测。

| 核对的问题 | 一手资料 | 仓库中用在哪里 |
| --- | --- | --- |
| 模型结构、总参数和每 token 激活参数 | [The Llama 3 Herd of Models](https://arxiv.org/abs/2407.21783)、[DeepSeek-V2](https://arxiv.org/abs/2405.04434)、[DeepSeek-V3](https://arxiv.org/abs/2412.19437) | [模型预设](../core/models.js)。70B MHA 是教学对照；MoE 的总权重和激活权重分别使用 |
| H100/H200 SXM 峰值算力与带宽 | [NVIDIA H100 规格](https://www.nvidia.com/en-us/data-center/h100/)、[NVIDIA H200 规格](https://www.nvidia.com/en-us/data-center/h200/)、[Roofline 原论文](https://doi.org/10.1145/1498765.1498785) | [硬件参数](../core/hardware.js)和[时间估算](../core/roofline.js)。采用 SXM 的稠密 BF16 峰值。H200 的 1,979 TFLOP/s 含结构化稀疏加速，稠密取约 989 TFLOP/s |
| KV 的大小与块管理 | [GQA](https://arxiv.org/abs/2305.13245)、[PagedAttention](https://arxiv.org/abs/2309.06180) | [显存计算](../core/memory.js)与第 2 篇的分页演示。改变 KV 头数和改变分配方式影响不同的开销 |
| 精确注意力的 IO 和数值差异 | [FlashAttention](https://arxiv.org/abs/2205.14135)、[PyTorch SDPA](https://docs.pytorch.org/docs/stable/generated/torch.nn.functional.scaled_dot_product_attention.html) | 第 3 篇，核对分块、片上存储和不同后端的数值说明 |
| 权重量化与推测解码 | [GPTQ](https://arxiv.org/abs/2210.17323)、[Speculative Decoding](https://arxiv.org/abs/2211.17192) | 第 4、5 篇，分别核对权重量化方法和接受、修正采样规则 |
| TP 集合通信、流水线气泡 | [Megatron-LM](https://arxiv.org/abs/1909.08053)、[GPipe](https://arxiv.org/abs/1811.06965) | [并行计算](../core/parallelism.js)。气泡演示仅计算等时长的前向流水线 |
| 连续批处理、分离部署与延迟目标 | [Orca](https://www.usenix.org/conference/osdi22/presentation/yu)、[DistServe](https://arxiv.org/abs/2401.09670) | [调度与副本数](../core/scheduling.js)。教程中的固定步长、独立取整和容量预算是简化假设 |
| 引擎能力与实测比较 | [vLLM](https://docs.vllm.ai/)、[SGLang](https://docs.sglang.ai/)、[TensorRT-LLM](https://nvidia.github.io/TensorRT-LLM/) | 第 9 篇的测量清单。选型还需同模型、同硬件、同负载的回放 |
