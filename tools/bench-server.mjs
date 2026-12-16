import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { arch, cpus, platform, release, totalmem } from "node:os";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";

/**
 * 协议级（无浏览器）SSE + POST 并发基准。
 * 合成客户端用 Node 原生 fetch 读 EventSource 的 SSE 流、POST /messages 发引擎消息，
 * 每收到一问一答的 data 后按协议回 version ack。默认是固定 4 会话的小场景；
 * --save 在本机写入 bench/server-baseline.json，--check 在同机按实测容差比较。
 */

const BASELINE = "bench/server-baseline.json";
const SCENARIO = {
  name: "remote-sse-concurrency-v1",
  sessions: Number(process.env.NL_BENCH_SESSIONS ?? 4),
  eventsPerSession: Number(process.env.NL_BENCH_EVENTS ?? 20),
  warmupPerSession: Number(process.env.NL_BENCH_WARMUP ?? 3),
  event: "input event action.filter value='' -> sdk.data",
  slo: { p95Ms: Number(process.env.NL_BENCH_P95_MS ?? 250), errorRate: 0 },
  tolerance: {
    p95Factor: 3,
    p95AddMs: 5,
    throughputFactor: 0.4,
    perSessionRssFactor: 4,
    perSessionRssAddBytes: 8 * 1024 * 1024,
  },
};

const args = new Set(process.argv.slice(2));

class SseClient {
  constructor(base) {
    this.base = base;
    this.queue = [];
    this.waiters = [];
    this.cookie = "";
    this.controller = null;
    this.reader = null;
    this.version = 0;
    this.faults = 0;
    this.resyncs = 0;
  }

  async connect(timeout = 8000) {
    this.controller = new AbortController();
    const response = await fetch(this.base + "/events", { signal: this.controller.signal });
    if (!response.ok || !response.body) throw new Error("SSE GET 失败：" + response.status);
    this.cookie = (response.headers.get("set-cookie") ?? "").split(";")[0];
    if (!this.cookie) throw new Error("SSE 响应没有 session cookie");
    this.reader = response.body.getReader();
    this.reading = this.readLoop(this.reader);
    const install = await this.waitFor((m) => m.t === "install", timeout);
    this.doc = install.doc;
    await this.ackVersion(1);
    return this;
  }

  async readLoop(reader) {
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let cut;
        while ((cut = buffer.indexOf("\n\n")) >= 0) {
          const block = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          const lines = [];
          for (const line of block.split("\n")) {
            if (line.startsWith("data:")) lines.push(line.slice(5).trimStart());
          }
          if (lines.length === 0) continue;
          let message;
          try {
            message = JSON.parse(lines.join("\n"));
          } catch {
            continue;
          }
          if (message.t === "fault") this.faults++;
          if (message.t === "resync") this.resyncs++;
          this.deliver(message);
        }
      }
    } catch {
      // abort 是正常关闭；读流结束时下面的 waiter 会各自超时或由调用方处理。
    }
  }

  deliver(message) {
    const index = this.waiters.findIndex((waiter) => waiter.pred(message));
    if (index >= 0) {
      const [waiter] = this.waiters.splice(index, 1);
      clearTimeout(waiter.timer);
      waiter.resolve(message);
    } else this.queue.push(message);
  }

  waitFor(pred, timeout) {
    const index = this.queue.findIndex(pred);
    if (index >= 0) return Promise.resolve(this.queue.splice(index, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = {
        pred,
        resolve,
        timer: setTimeout(() => {
          const at = this.waiters.indexOf(waiter);
          if (at >= 0) this.waiters.splice(at, 1);
          reject(new Error("等待 SSE 消息超时"));
        }, timeout),
      };
      this.waiters.push(waiter);
    });
  }

  async post(message) {
    const response = await fetch(this.base + "/messages", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: this.cookie },
      body: JSON.stringify(message),
    });
    if (!response.ok) throw new Error("POST /messages 失败：" + response.status);
  }

  async ackVersion(version) {
    this.version = version;
    await this.post({ t: "version", v: version });
  }

  async sendEventData({ nodeId, type, action, value }) {
    const waiting = this.waitFor((m) => m.t === "data", 5000);
    const start = performance.now();
    await this.post({
      t: "event",
      nodeId,
      type,
      action,
      ...(value === undefined ? {} : { value }),
    });
    const data = await waiting;
    const latency = performance.now() - start;
    await this.ackVersion(this.version + 1);
    return { data, latency };
  }

  async roundtrip(nodeId) {
    const { latency } = await this.sendEventData({
      nodeId,
      type: "input",
      action: "action.filter",
      value: "",
    });
    return latency;
  }

  close() {
    this.controller?.abort();
  }
}

function findInput(node) {
  if (node?.kind === "input") return node.id;
  for (const child of node?.layout ?? []) {
    const found = findInput(child);
    if (found) return found;
  }
  return null;
}

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--expose-gc", "apps/remote-sse/server.mjs"], {
      cwd: process.cwd(),
      env: { ...process.env, PORT: "0", NL_BENCH_STATS: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error("基准服务启动超时" + (err ? "：" + err : "")));
    }, 8000);
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => (err += chunk));
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      out += chunk;
      const match = /READY (http:\/\/127\.0\.0\.1:(\d+)\S*)/.exec(out);
      if (!match || settled) return;
      settled = true;
      clearTimeout(timer);
      const base = match[1].replace(/\/$/, "");
      resolve({
        base,
        port: Number(match[2]),
        child,
        stop: () =>
          new Promise((done) => {
            if (child.exitCode !== null) return done();
            const wait = setTimeout(done, 3000);
            child.once("exit", () => {
              clearTimeout(wait);
              done();
            });
            child.kill();
          }),
      });
    });
    child.on("exit", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error("基准服务提前退出 " + code + (err ? "：" + err : "")));
    });
  });
}

async function stats(base, gc = false) {
  const response = await fetch(base + "/debug/stats" + (gc ? "?gc=1" : ""));
  if (!response.ok) throw new Error("stats 失败：" + response.status);
  return response.json();
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

function machineInfo() {
  const cpuList = cpus();
  return {
    node: process.version,
    platform: platform(),
    release: release(),
    arch: arch(),
    cpu: cpuList[0]?.model ?? "unknown",
    cpuCount: cpuList.length,
    totalMemGB: Math.round((totalmem() / 1024 ** 3) * 10) / 10,
  };
}

function commitInfo() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

async function saveThroughChild(file, extraArgs) {
  const stdout = execFileSync(process.execPath, [process.argv[1], ...extraArgs, "--json-only"], {
    encoding: "utf8",
    cwd: process.cwd(),
    env: process.env,
    maxBuffer: 16 * 1024 * 1024,
  });
  const parsed = JSON.parse(stdout);
  const { format } = await import("prettier");
  writeFileSync(file, await format(JSON.stringify(parsed), { parser: "json" }));
  console.log("wrote " + file);
}

async function run(overrides = {}) {
  const scenario = { ...SCENARIO, ...overrides };
  const sessions = scenario.sessions;
  const eventsPerSession = scenario.eventsPerSession;
  const warmupPerSession = scenario.warmupPerSession;
  const server = await startServer();
  let clients = [];
  try {
    const before = await stats(server.base, true);
    clients = await Promise.all(Array.from({ length: sessions }, () => new SseClient(server.base).connect()));
    const afterConnect = await stats(server.base, true);
    const inputIds = clients.map((client) => findInput(client.doc.root));
    if (inputIds.some((id) => !id)) throw new Error("install 树里没有 input 节点");
    for (let i = 0; i < warmupPerSession; i++) {
      await Promise.all(clients.map((client, index) => client.roundtrip(inputIds[index])));
    }
    const latencies = [];
    let errors = 0;
    const cpuBefore = process.cpuUsage();
    const loopDelay = monitorEventLoopDelay({ resolution: 10 });
    loopDelay.enable();
    const started = performance.now();
    await Promise.all(
      clients.map(async (client, index) => {
        try {
          for (let i = 0; i < eventsPerSession; i++) latencies.push(await client.roundtrip(inputIds[index]));
        } catch {
          errors++;
        }
      }),
    );
    const elapsedMs = performance.now() - started;
    loopDelay.disable();
    const cpuClient = process.cpuUsage(cpuBefore);
    const afterRun = await stats(server.base, true);
    for (const client of clients) client.close();
    let afterClose = afterRun;
    for (let i = 0; i < 40; i++) {
      await new Promise((done) => setTimeout(done, 50));
      afterClose = await stats(server.base, true);
      if (afterClose.sessions === 0) break;
    }
    const sorted = [...latencies].sort((a, b) => a - b);
    const rssPerSession = Math.max(0, Math.round((afterConnect.rss - before.rss) / sessions));
    const result = {
      scenario,
      capturedAt: new Date().toISOString(),
      commit: commitInfo(),
      machine: { ...machineInfo(), key: "" },
      summary: {
        sessions: sessions,
        events: latencies.length,
        errors,
        resyncs: clients.reduce((n, c) => n + c.resyncs, 0),
        faults: clients.reduce((n, c) => n + c.faults, 0),
        elapsedMs: Math.round(elapsedMs * 100) / 100,
        throughputEventsPerSec: Math.round((latencies.length / (elapsedMs / 1000)) * 10) / 10,
        p50Ms: Math.round(percentile(sorted, 50) * 100) / 100,
        p95Ms: Math.round(percentile(sorted, 95) * 100) / 100,
        p99Ms: Math.round(percentile(sorted, 99) * 100) / 100,
        maxMs: Math.round(Math.max(0, ...latencies) * 100) / 100,
        eventLoopDelayMs: {
          p50Ms: Math.round((loopDelay.percentile(50) / 1e6) * 100) / 100,
          p99Ms: Math.round((loopDelay.percentile(99) / 1e6) * 100) / 100,
          maxMs: Math.round((loopDelay.max / 1e6) * 100) / 100,
        },
        cpuMs: {
          clientUser: Math.round((cpuClient.user / 1000) * 100) / 100,
          clientSystem: Math.round((cpuClient.system / 1000) * 100) / 100,
          serverUser: Math.round(((afterRun.cpu.user - before.cpu.user) / 1000) * 100) / 100,
          serverSystem: Math.round(((afterRun.cpu.system - before.cpu.system) / 1000) * 100) / 100,
        },
        sessionsAfterClose: afterClose.sessions,
        memory: {
          rssBefore: before.rss,
          rssAfterConnect: afterConnect.rss,
          rssAfterRun: afterRun.rss,
          rssAfterClose: afterClose.rss,
          heapUsedAfterConnect: afterConnect.heapUsed,
          heapUsedAfterRun: afterRun.heapUsed,
          heapUsedAfterClose: afterClose.heapUsed,
          rssPerSessionBytes: rssPerSession,
          releasedRssBytes: Math.max(0, afterRun.rss - afterClose.rss),
          releasedHeapBytes: Math.max(0, afterRun.heapUsed - afterClose.heapUsed),
        },
        meetsSlo: errors === 0 && percentile(sorted, 95) <= scenario.slo.p95Ms,
      },
    };
    result.machine.key = [
      result.machine.platform,
      result.machine.arch,
      result.machine.release,
      result.machine.cpu,
      result.machine.cpuCount,
      result.machine.totalMemGB,
    ].join("|");
    return result;
  } finally {
    for (const client of clients) client.close();
    await server.stop();
  }
}

function printSummary(result) {
  const s = result.summary;
  console.log(
    "场景：" +
      result.scenario.name +
      " · " +
      s.sessions +
      " 会话 × " +
      result.scenario.eventsPerSession +
      " 事件 · SSE + POST",
  );
  console.log("环境：" + JSON.stringify(result.machine));
  console.log("延迟 p50/p95/p99/max ms：" + [s.p50Ms, s.p95Ms, s.p99Ms, s.maxMs].join(" / "));
  console.log(
    "吞吐：" +
      s.throughputEventsPerSec +
      " event/s · 耗时 " +
      s.elapsedMs +
      " ms · errors=" +
      s.errors +
      " · faults=" +
      s.faults +
      " · resyncs=" +
      s.resyncs,
  );
  console.log(
    "内存：每会话 RSS≈" +
      s.memory.rssPerSessionBytes +
      " B · 断连后 sessions=" +
      s.sessionsAfterClose +
      " · releasedRss=" +
      s.memory.releasedRssBytes +
      " B",
  );
  console.log(
    "事件循环延迟 p50/p99/max ms：" +
      [s.eventLoopDelayMs.p50Ms, s.eventLoopDelayMs.p99Ms, s.eventLoopDelayMs.maxMs].join(" / "),
  );
  console.log(
    "CPU ms：client user/system " +
      s.cpuMs.clientUser +
      "/" +
      s.cpuMs.clientSystem +
      " · server user/system " +
      s.cpuMs.serverUser +
      "/" +
      s.cpuMs.serverSystem,
  );
  console.log("SLO：p95≤" + result.scenario.slo.p95Ms + "ms 且 errors=0 → " + s.meetsSlo);
}

async function runSweep() {
  const quiet = args.has("--json-only");
  const raw = process.env.NL_BENCH_LEVELS ?? "1,2,4,8,16";
  const levels = [
    ...new Set(
      raw
        .split(",")
        .map((part) => Number(part.trim()))
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  ].sort((a, b) => a - b);
  if (levels.length === 0) throw new Error("NL_BENCH_LEVELS 没有正整数级别");
  const results = [];
  let maxConcurrency = 0;
  let firstFailing = null;
  let machine = null;
  for (const sessions of levels) {
    let result;
    try {
      result = await run({ sessions });
    } catch (error) {
      firstFailing = sessions;
      const message = error instanceof Error ? error.message : String(error);
      results.push({ sessions, error: message });
      if (!quiet) console.log("level " + sessions + ": FAILED（" + message + "）");
      break;
    }
    machine = result.machine;
    results.push({ sessions, summary: result.summary });
    const s = result.summary;
    if (!quiet)
      console.log(
        "level " +
          sessions +
          ": p50=" +
          s.p50Ms +
          "ms p95=" +
          s.p95Ms +
          "ms p99=" +
          s.p99Ms +
          "ms throughput=" +
          s.throughputEventsPerSec +
          "/s errors=" +
          s.errors +
          " sessionsAfterClose=" +
          s.sessionsAfterClose +
          " meetsSlo=" +
          s.meetsSlo,
      );
    if (s.meetsSlo) maxConcurrency = sessions;
    else {
      firstFailing = sessions;
      break;
    }
  }
  const capacity = {
    scenario: { ...SCENARIO, levels },
    capturedAt: new Date().toISOString(),
    commit: commitInfo(),
    machine,
    results,
    maxConcurrency,
    firstFailing,
    constrained: firstFailing !== null,
    failureReason: firstFailing !== null ? (results.at(-1)?.error ?? "SLO 未满足") : null,
    note:
      firstFailing !== null
        ? "maxConcurrency 是首个不满足 SLO 的级别之前、满足 SLO 的最高测试级别。"
        : "所有测试级别都满足 SLO：maxConcurrency 只是本次扫描的下限，不是上限；可提高 NL_BENCH_LEVELS 继续扫描。",
  };
  if (!quiet)
    console.log(
      "最大并发（SLO p95≤" +
        SCENARIO.slo.p95Ms +
        "ms & errors=0）：" +
        maxConcurrency +
        (capacity.constrained
          ? "（首个失败级别 " + firstFailing + "）"
          : "（仅本次扫描下限，未找到失败级别）"),
    );
  if (args.has("--json") || quiet) console.log(JSON.stringify(capacity));
  return capacity;
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

function findNode(node, pred) {
  if (!node) return null;
  if (pred(node)) return node;
  for (const child of node.layout ?? []) {
    const found = findNode(child, pred);
    if (found) return found;
  }
  return null;
}

function nodeIds(client) {
  const input = findNode(client.doc.root, (node) => node.kind === "input");
  const add = findNode(client.doc.root, (node) => node.on?.click === "action.add");
  const clear = findNode(client.doc.root, (node) => node.on?.click === "action.clear");
  if (!input || !add || !clear) throw new Error("install 树缺少 input/add/clear 节点");
  return { input: input.id, add: add.id, clear: clear.id };
}

function feed(data) {
  const feedValue = data?.patch?.ideas?.feed;
  if (!Array.isArray(feedValue)) throw new Error("data 没有 ideas.feed 数组");
  return feedValue;
}

async function waitForSessions(base, expected, timeoutMs = 4000) {
  const until = performance.now() + timeoutMs;
  let last;
  while (performance.now() < until) {
    last = await stats(base, true);
    if (last.sessions === expected) return last;
    await pause(30);
  }
  throw new Error("sessions 等待超时：期望 " + expected + "，最后 " + JSON.stringify(last?.sessions));
}

async function runSessionsCheck() {
  const server = await startServer();
  let clients = [];
  try {
    const [a, b, c] = await Promise.all([
      new SseClient(server.base).connect(),
      new SseClient(server.base).connect(),
      new SseClient(server.base).connect(),
    ]);
    clients = [a, b, c];
    const ids = [a, b, c].map(nodeIds);

    await pause(80);
    assert.equal(
      [a, b, c].reduce((n, client) => n + client.queue.filter((m) => m.t === "data").length, 0),
      0,
    );
    console.log("PASS 三个独立 SSE 会话都收到 install 且未串入 data");

    const added = await a.sendEventData({
      nodeId: ids[0].add,
      type: "click",
      action: "action.add",
    });
    assert.equal(feed(added.data).length, 6);
    assert.match(feed(added.data)[0].title, /^新的一条 #\d+$/);
    await pause(100);
    assert.equal(b.queue.filter((m) => m.t === "data").length, 0);
    assert.equal(c.queue.filter((m) => m.t === "data").length, 0);
    console.log("PASS 会话 A 加一条只影响 A，B/C 未收到 data");

    const bFiltered = await b.sendEventData({
      nodeId: ids[1].input,
      type: "input",
      action: "action.filter",
      value: "",
    });
    assert.equal(feed(bFiltered.data).length, 5);
    const cleared = await a.sendEventData({
      nodeId: ids[0].clear,
      type: "click",
      action: "action.clear",
    });
    assert.equal(feed(cleared.data).length, 0);
    const bStill = await b.sendEventData({
      nodeId: ids[1].input,
      type: "input",
      action: "action.filter",
      value: "",
    });
    assert.equal(feed(bStill.data).length, 5);
    console.log("PASS A 清空后 B 仍是自己的 5 条数据（会话隔离）");

    const oldCookie = a.cookie;
    a.close();
    clients = clients.filter((client) => client !== a);
    await waitForSessions(server.base, 2);
    const oldPost = await fetch(server.base + "/messages", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: oldCookie },
      body: "{}",
    });
    assert.equal(oldPost.status, 410);
    const cAfterDisconnect = await c.sendEventData({
      nodeId: ids[2].input,
      type: "input",
      action: "action.filter",
      value: "",
    });
    assert.equal(feed(cAfterDisconnect.data).length, 5);
    console.log("PASS 关闭 A 后 sessions 减一、旧 cookie POST=410、C 仍可继续事件/data");

    const d = await new SseClient(server.base).connect();
    clients.push(d);
    const dFiltered = await d.sendEventData({
      nodeId: nodeIds(d).input,
      type: "input",
      action: "action.filter",
      value: "",
    });
    assert.equal(feed(dFiltered.data).length, 5);
    console.log("PASS 重连的新 SSE 会话拿到新的 install 并可继续事件/data");

    const reinstall = b.waitFor((m) => m.t === "install", 4000);
    await b.post({ t: "resync", expect: 0 });
    const installedAgain = await reinstall;
    assert.ok(installedAgain.doc?.root);
    b.version = 0;
    await b.ackVersion(1);
    const bAfterResync = await b.sendEventData({
      nodeId: ids[1].input,
      type: "input",
      action: "action.filter",
      value: "",
    });
    assert.equal(feed(bAfterResync.data).length, 5);
    console.log("PASS 会话 B 发 resync 后收到 reinstall 的 install，并继续事件/data");

    for (const client of clients) client.close();
    clients = [];
    const closed = await waitForSessions(server.base, 0);
    assert.equal(closed.sessions, 0);
    console.log("PASS 所有合成客户端断开后 sessions 归零");

    console.log("\nSSE 多会话隔离 / 断连 / 重连 / resync 专项 ALL PASS");
  } finally {
    for (const client of clients) client.close();
    await server.stop();
  }
}

if (args.has("--sessions-check")) {
  await runSessionsCheck();
  process.exit(0);
}

if (args.has("--save")) {
  await saveThroughChild(BASELINE, []);
  process.exit(0);
}
if (args.has("--save-capacity")) {
  await saveThroughChild("bench/capacity-baseline.json", ["--sweep"]);
  process.exit(0);
}

if (args.has("--sweep")) {
  await runSweep();
  process.exit(0);
}

function ciQuickFailures(result) {
  const failures = [];
  if (result.summary.errors !== 0) failures.push("errors=" + result.summary.errors);
  if (result.summary.sessionsAfterClose !== 0)
    failures.push("断连后 sessions=" + result.summary.sessionsAfterClose);
  if (result.summary.p95Ms > result.scenario.slo.p95Ms)
    failures.push("p95 " + result.summary.p95Ms + "ms > SLO " + result.scenario.slo.p95Ms + "ms");
  const minThroughput = Number(process.env.NL_BENCH_MIN_THROUGHPUT ?? 100);
  if (result.summary.throughputEventsPerSec < minThroughput)
    failures.push("throughput " + result.summary.throughputEventsPerSec + "/s < " + minThroughput + "/s");
  return failures;
}

const result = await run();
const quietJson = args.has("--json-only");
if (!quietJson) printSummary(result);
let ciChecked = false;
if (!quietJson && args.has("--ci-check") && !args.has("--save")) {
  ciChecked = true;
  let failures = ciQuickFailures(result);
  if (failures.length > 0) {
    console.log("CI 性能首次超限（" + failures.join("；") + "），复跑确认…");
    const second = await run();
    printSummary(second);
    failures = ciQuickFailures(second);
  }
  if (failures.length > 0) {
    console.error("CI 服务端性能守卫 FAIL：" + failures.join("；"));
    process.exit(1);
  }
  console.log("CI 服务端性能守卫 PASS（p95 SLO + 吞吐下限 + errors/断连 sessions）");
}
if (!quietJson && args.has("--check") && !ciChecked) {
  const { readFileSync, existsSync } = await import("node:fs");
  if (!existsSync(BASELINE)) {
    console.error("缺少服务端性能基线：" + BASELINE);
    process.exit(1);
  }
  const baseline = JSON.parse(readFileSync(BASELINE, "utf8"));
  if (baseline.machine.key !== result.machine.key) {
    console.log("SKIP timing compare：机器指纹不同。请在本机重新 --save，不比较异机绝对数字。");
    process.exit(0);
  }
  const tolerance = baseline.scenario.tolerance;
  const failures = [];
  if (result.summary.errors !== 0) failures.push("errors=" + result.summary.errors);
  if (result.summary.sessionsAfterClose !== 0)
    failures.push("断连后 sessions=" + result.summary.sessionsAfterClose);
  if (result.summary.p95Ms > baseline.summary.p95Ms * tolerance.p95Factor + tolerance.p95AddMs)
    failures.push(
      "p95 " +
        result.summary.p95Ms +
        "ms > " +
        (baseline.summary.p95Ms * tolerance.p95Factor + tolerance.p95AddMs) +
        "ms",
    );
  if (
    result.summary.throughputEventsPerSec <
    baseline.summary.throughputEventsPerSec * tolerance.throughputFactor
  )
    failures.push(
      "throughput " +
        result.summary.throughputEventsPerSec +
        "/s < " +
        baseline.summary.throughputEventsPerSec * tolerance.throughputFactor +
        "/s",
    );
  if (
    result.summary.memory.rssPerSessionBytes >
    baseline.summary.memory.rssPerSessionBytes * tolerance.perSessionRssFactor +
      tolerance.perSessionRssAddBytes
  )
    failures.push("rssPerSession " + result.summary.memory.rssPerSessionBytes + "B 超容差");
  if (failures.length > 0) {
    console.error("服务端基准回归 FAIL：" + failures.join("；"));
    process.exit(1);
  }
  console.log("服务端基准对比 PASS（同机容差）");
}
if (args.has("--json") || quietJson) console.log(JSON.stringify(result));
if (!ciChecked && result.summary.errors !== 0) process.exit(1);
