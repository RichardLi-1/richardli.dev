---
title: Designing the agent context layer and optimizing inference at AMD
page-title: AMD
subtitle: Dec 25, 2026
hero-custom: amd-horizon
below-banner: amd-nda-notice
details:
  - Timeline: 2026 - Present
  - Stats: 1,000,000+ rows and documents indexed
  - Overview: Building a universal data context layer so internal agents can answer questions across systems that don't talk to each other.
  - Technologies: Python, graph-based indexing, Snowflake, Kubernetes, local LLM serving on GPU
mission: Standardize agent data retrieval with a fast, universal, self-evolving source of company data.
---

## Substrate: data layer for every agent {#substrate}

When I joined, Substrate was a README: an idea for a shared data layer. Our team is building AI agents that run the software lifecycle, from choosing which tests to run to reporting on results. Every one of them needs the same company data. I owned Substrate's design, research and development, evaluations, adoption, and more.

### The problem

Internal agents all draw on the same sources: the data warehouse, the code, and the requirements system. Each agent handles its own data access, so as the number of agents grows, similar queries get written and maintained in several places.

Each source is built for its own job, and does it well. Agents bring new types of queries: queries that span several sources at once, and by default, each agent connects data from different sources for itself.

### The hypothesis

Instead of every agent querying every source, they all query through one layer: Substrate.

## The question of scale {#the-question-of-sacle}

Creating a universal data layer brings the question of precision vs. redundancy. We began by designing and testing around one client and its specific retrieval patterns. Do we continue to design and hand-craft Substrate around new clients as they onboard to Substrate, or do we design Substrate to be general, with as much redundancy as possible, so that no special changes or extra effort is required to onboard any new client?

The answer came with inspiration from recursive self-improvement at Anthropic, as well as looking forward at how powerful frontier models will be 5 years from now. The thesis: **frontier models, in a few years, will become powerful enough to reliably organize and shape data at scale. If we design Substrate with an agent at the center to decide and shape Substrate's data structure *and* automatically build retrieval patterns for new clients, we would scale with both precision and redundancy.**

## Early results {#results}

**Efficiency:** Less than half the tokens. A new agent going through Substrate didn't have to work out the sources. Thousands of lines of data code are now written once and shared.

**Adaptability:** Under 20 cents for the Substrate agent to read a client it had never seen and work out what Substrate should add.

::note More info will be added once confidentiality is cleared.

## The question of evaluation {#evals}

**How do you evaluate how well Substrate is doing, and make sure it's improving itself?**

I first implemented **conformance** evals. These tested that the same question always gives the same output, unknown data is admitted unknown, output is given with the correct freshness timestamp, and more.

But beyond conformance, how do you grade the effectiveness of a reasoning system? How do you grade how well Substrate reshapes itself? How to properly evaluate non-deterministic infrastructure, and the best practices, was a relatively new area for me. The vast majority of the weight of evals for this type of work should be this type, rather than conformance, for regression testing and to allow for recursive(-ish) self-improvement.

[This article from Anthropic, Demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents), was very helpful.

I broke down every task Substrate must do and considered these 5 questions to create evals:

1. **What goes in?** What is the input?
2. **How do you get a set of right answers,** and who writes it down?
3. **What does doing well look like,** and how do you count it?
4. **What's good enough?**
5. **How do you keep the right answer hidden?**

### Things I would explore, if I had more time

\- Designing a foundation model around data organization for the agent of Substrate, similar-ish to [Jellyfish: A Large Language Model for Data Preprocessing](https://arxiv.org/abs/2312.01678).

It was awesome to pilot Substrate as an intern before it gets handed off to full-time staff.

## Local inference server {#local-inference}

Near the end of my term I started a third project: a local inference server for coding agents, so our organization can run open models on our own hardware without spending cloud token budgets. It's just getting started. The first phase set out to answer two questions:

1. **For the admin:** is it easy to set up and keep running for a small team?
2. **For the user:** is a local model's output good enough, in quality and speed, for real workflows?

### The plan

**Automated from scratch:** Every setup step scripted, so the server can be rebuilt or moved to other hardware without redoing anything by hand.

**Designed to scale:** Many users and many concurrent agents on one server, with load balancing across GPUs and servers later.

**Know the limits:** The largest model the hardware can serve, how many agents can run at once, and how much context each user gets.

**One harness, many models:** Engineers switch models without switching tools.

**Guardrails:** Keep users isolated from each other, and keep agents from leaking internal data.

### What I did

**Got hardware online:** Set up a server with AMD Radeon AI PRO R9700 GPUs (Navi 48, gfx1201) on Ubuntu 26.04, installed ROCm 7.1 through Ubuntu's own package repository, and compiled the serving engine from source.

**Picked a serving engine:** Compared vLLM against SGLang, llama.cpp, TGI, and graph-compiler approaches like TensorRT-LLM and AMD's own MIGraphX. Chose vLLM: AMD has invested directly in its ROCm support, it supports continuous batching and PagedAttention, and it loads models dynamically rather than needing a separate compile step per model, which makes swapping models easy.

**Picked a client-side harness:** Surveyed coding-agent harnesses that can point at a self-hosted, OpenAI-compatible endpoint (OpenCode, Qwen Code, Cline, Continue, Aider, Codex CLI) and settled on OpenCode to standardize on, given its local-model support. T3 Code, which came up early on, turned out to be a GUI that drives a harness like OpenCode rather than one itself.

**Designed the load balancer:** A config-only load balancer (nginx or HAProxy) is the obvious first choice, but it has no built-in idea of which model a server has loaded or how busy its GPUs are. Instead I scoped a small router service: one that routes by which model a node has loaded, tracks real inference load rather than connection count, health-checks backends, passes streaming responses through without buffering, and degrades gracefully if a node drops. NVIDIA Dynamo and AMD's own ROCm Infera are the production-grade versions of this idea.

### Optimizations explored, with their tradeoffs

**Tensor-parallel sizing:** Matching the degree of parallelism to the GPU count. Low effort, and close to a guaranteed win when it's wrong, since it decides whether every GPU actually gets used.

**ROCm-specific tuning:** The flash-attention backend (Triton vs. Composable Kernel), RCCL settings for multi-GPU communication, and GPU topology, since how the GPUs are actually connected explains a lot of how well tensor parallelism scales.

**Quantization:** Post-training quantization (AWQ, GPTQ, FP8) trades a small amount of output quality for a smaller memory footprint, which usually buys more concurrent requests. I decided to run the quantization and calibration myself rather than pull an already-quantized checkpoint, so the tradeoff is measured.

**Speculative decoding:** N-gram-based speculation, built into vLLM, guesses likely next tokens from patterns already in the prompt, which tends to work well on code. Unlike quantization, it's lossless: the main model verifies every guess, so the output matches normal decoding, just faster when the guesses are right. I considered draft-model and Medusa-style speculation and set them aside: more setup and compatibility risk than the time available justified.

### What's next

Multi-user concurrency testing: running several agent sessions against the server at once to see how throughput and latency hold up.

Evaluate first. The goal is to learn where local models fit, for example routing smaller tasks to the local server, not to replace frontier models. The design is being built with the team that will run it.

## Learning the display stack {#display}

Alongside my own projects, I shadowed engineers working on the Display Abstraction Layer, the layer that lets display code work the same way across different hardware. I followed a the integration of a new upscaling feature (still under NDA), to learn how a change moves through a large, long-lived driver codebase.

I'd like to write about this properly once there's something I can share publicly. Until then, if you want to talk about context layers, graph indexing, or running local inference on-prem, please [reach out](mailto:r575li@uwaterloo.ca?subject=AMD%20Case%20Study&body=Hi%20Richard%2C%0A%0AI%27d%20like%20to%20hear%20more%20about%20your%20work%20at%20AMD.%0A%0A).

## Outside the Lab {#other}

### Take Our Kids to Work Day

I was invited along with my co-intern to introduce and speak to 100 grade 9 students at AMD's Take Our Kids to Work Day. We gave two talks on AMD and our experiences.

![Richard speaking into a microphone to a row of seated grade 9 students at AMD, with another intern beside him and a Radeon wall behind them](/images/projects/amd/take-our-kids-to-work-day.webp)

![IMG 1551](/images/projects/amd/img-1551.webp)

Take Our Kids to Work Day is a national program in Ontario, which I never got to participate in due to COVID. So this opportunity was super fulfilling.

### Apple picking

::custom amd-apple-picking

AMD was one of the best organization communities I've been a part of, and I'll never forget my experience.

## Takeaways {#amd-key-takeaways}

::custom amd-takeaway-tech-nerds

::custom amd-takeaway-context

::custom amd-takeaway-trust

::custom amd-takeaway-scale-up

::custom amd-takeaway-pms

::custom amd-takeaway-falling-words

Despite the large size of AMD, there was a lot of room for interns to make impact, which I really enjoyed.
