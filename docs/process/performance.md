# 服务端并发基准与性能守卫

> 状态：基础已落地（GitHub #43）。入口：`tools/check-perf.mjs`、`tools/bench-server.mjs`。Linux runner 专属固定时间基线尚未采集；CI 用 SLO 快速时间门禁，同机 `--check` 为手动基线比较。

## 确定性守卫（CI，`npm run check` 的一部分）

`npm run check:perf` 使用假宿主、Node、无浏览器，启动 3 个独立协议会话（`Sdk` ↔ `Engine`，同步直连），执行固定负载：

1. 安装 50 条 map 形态集合的静态树（安装、绑定、集合展开）；
2. `data` 只改一条绑定标题；
3. `patch` 只改一个 text 节点的 `settings.text`。

每一步记录并断言：`Engine.stats` 的 `created/patched/removed`、`Engine.version`、消息数、`JSON.stringify` 字节数、fault/resync 数以及 3 个会话的结果完全一致。此守卫不比较墙钟时间，因此不受机器负载影响；基线在 `bench/perf-baseline.json`。若有意改变引擎渲染工作量/协议编码，更新基线并审阅差异。

当前基线（`protocol-fakehost-v1`）：

- 每会话 install：version 1、created 53、messages 2、bytes 1753
- 单条 data：version 2、patched 1、created 0、bytes 1833
- 单节点 patch：version 3、patched 1、removed 0、bytes 1940
- 3 会话总计：messages 18、bytes 5820，faults/resyncs 0

## 服务端并发基准（Node 协议级，无浏览器）

```bash
npm run build
npm run bench:server                         # 输出摘要（JSON 可用 --json）
node tools/bench-server.mjs --save           # 在本机重写 bench/server-baseline.json
node tools/bench-server.mjs --check          # 同机按容差比较基线
node tools/bench-server.mjs --sessions-check # 多会话隔离/断连/重连/resync（npm run check 已包含）
```

场景 `remote-sse-concurrency-v1` 默认 **4 会话 × 每次 20 个事件**（warmup 3 次/会话）。它启动真实 `apps/remote-sse/server.mjs` 进程，合成客户端用 Node 原生 `fetch` 读 SSE 流、POST `/messages`，每个事件为 input filter 事件触发一次 `sdk.data`，收到 `data` 后按协议回 version ack。测的是“一对 HTTP POST + SSE data 往返”的端到端延迟与吞吐，不是浏览器布局或静态 CDN。

摘要字段：`p50Ms / p95Ms / p99Ms / maxMs`（单事件从 POST 发起到对应 SSE data 到达）、`throughputEventsPerSec`（测量窗口内事件/秒）、`eventLoopDelayMs.p50Ms/p99Ms/maxMs`（benchmark 客户端进程，10ms resolution 直方图）、`cpuMs.clientUser/clientSystem`（客户端 process.cpuUsage）与 `cpuMs.serverUser/serverSystem`（服务端 `/debug/stats` 的 process.cpuUsage 在 before→afterRun 的差值，含连接/warmup 阶段）、`errors/faults/resyncs`、`sessionsAfterClose`、`memory.rssBefore/rssAfterConnect/rssAfterRun/rssAfterClose`、`rssPerSessionBytes`、`releasedRssBytes`、`releasedHeapBytes`。机器信息（Node、OS、arch、CPU 型号与核数、总内存）和 git commit 一起入库。

`--sweep` 默认 1,2,4,8,16 级别（可用 `NL_BENCH_LEVELS` 覆盖），逐级启动新服务跑同一场景，若某级不满足 SLO 或启动/连接失败就停止；`maxConcurrency` 是成功级别中的最高者，`firstFailing`/`failureReason` 记录首个失败。本机 2026-12-16 实测 1→512 会话均满足 p95≤250ms（512 时 p95≈98.5ms、errors=0），1024 级别连接失败，因此记录 maxConcurrency=512、firstFailing=1024，容量基线在 `bench/capacity-baseline.json`。

`--ci-check` 是给共享 runner 的快速门禁：p95≤场景 SLO（默认 250ms）、吞吐≥100/s（可用 `NL_BENCH_MIN_THROUGHPUT`）、errors=0、断连 sessions=0；首次超限自动重跑一次再判定，CI `check` job 已执行 `npm run bench:server:ci`。它不是同机基线精确对比；`--check` 用 `bench/server-baseline.json` 的机器指纹与容差做手动回归。

`npm run check:sse-sessions`（`--sessions-check`，已纳入 `npm run check`）是 Node 协议级多会话专项：3 个独立 SSE 会话各自 install；A 加一条不影响 B/C、A 清空后 B 仍有自己的 5 条；关闭 A 后 sessions 减一且其旧 cookie POST=410、C 仍可事件/data；新 SSE 连接拿到新会话且可继续；B 发 `resync { expect: 0 }` 后收到 reinstall 的 install 并继续事件/data；全部断开后 sessions=0。它验证服务端的会话隔离与重连/resync 正确性，不替代真实浏览器接线回归 `verify:remote-sse`。

内存说明：示例场景下断连后 sessions 归零，但 Node/Windows 的 RSS 与 heap 不保证立即回落到连接前（GC/分配器保留），因此当前只把 sessions 归零作为硬条件，内存数字为观测值，不作泄漏断言。SLO 预设在场景 `slo.p95Ms`（默认 250ms）与 `errorRate=0`；`summary.meetsSlo` 表示本固定会话数是否满足，不代表已找到最大并发。最大并发扫描（`--sweep` → `bench/capacity-baseline.json`）与 CI 快速时间门禁（`--ci-check`，含首次超限复跑）已接入；**Linux runner 专属固定时间基线尚未采集**，CI 门禁使用 SLO 绝对阈值而不是基线精确对比。`--check` 只在机器指纹相同时比较（`p95Factor=3`、`throughputFactor=0.4`、`perSessionRssFactor=4` 等容差，机器不同提示重建基线，不放宽阈值）。CI 的确定性守卫不依赖墙钟时间。

## 边界与后续

- 不先做性能改造、不拍没有实测的阈值；改动协议编码/渲染工作量时先让确定性守卫的基线差异可见。
- 请求期 SSR 并发渲染不在本场景：当前没有请求期 SSR 服务；将来应在服务形态明确后单独建场景。
- 压测的 Node 协议客户端是合成负载，不等于真实浏览器/真实网络；真浏览器只需回归少量接线（见 `verify:remote-sse`）。
- 完整压测可手动/定时运行；每次记录日期、机器、commit、场景参数；换机器时重建该机器的基线，不把异机数字当回归。
