import { describe, expect, it } from "vitest";
import {
  Sdk,
  bindRouterHistory,
  createApp,
  defineComponent,
  definePage,
  type HistoryTarget,
  type ShellHandle,
  type Ui,
} from "../src/index.ts";

const HomeDef = defineComponent({
  name: "history/home",
  create(ui: Ui) {
    return ui.text({ text: "home" });
  },
});

const UserDef = defineComponent({
  name: "history/user",
  create(ui: Ui, props: { id: string }) {
    return ui.text({ text: "user-" + props.id });
  },
});

const ShellDef = defineComponent<unknown, ShellHandle>({
  name: "history/shell",
  create(ui: Ui) {
    const root = ui.column({ class: "shell" });
    const outlet = ui.column({ class: "outlet" }).addTo(root);
    return Object.assign(root, { outlet });
  },
});

const HomePage = definePage({ name: "home", path: "/", component: HomeDef });
const UserPage = definePage({ name: "user", path: "/users/:id", component: UserDef });
const NotFoundPage = definePage({ name: "404", component: HomeDef });

class FakeHistoryWindow {
  location = { pathname: "/", search: "", hash: "" };
  pushCalls = 0;
  private readonly listeners = new Map<string, Set<() => void>>();
  readonly history = {
    pushState: (_state: unknown, _unused: string, url?: string | URL | null) => {
      this.pushCalls++;
      this.setUrl(url);
    },
    replaceState: (_state: unknown, _unused: string, url?: string | URL | null) => {
      this.setUrl(url);
    },
  };

  constructor(url = "/") {
    this.setUrl(url);
  }

  private setUrl(url?: string | URL | null): void {
    if (url === undefined || url === null) return;
    const text = String(url);
    if (text.startsWith("#")) {
      this.location.hash = text;
      return;
    }
    const parsed = new URL(text, "http://history.test/");
    this.location.pathname = parsed.pathname;
    this.location.search = parsed.search;
    this.location.hash = parsed.hash;
  }

  addEventListener(type: string, listener: () => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  fire(type: string): void {
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener();
  }

  /** 模拟浏览器地址栏变化（例如用户点击 hash 链接或按前进后退）。 */
  visit(url: string, events: string[] = ["popstate"]): void {
    this.setUrl(url);
    for (const event of events) this.fire(event);
  }

  asTarget(): HistoryTarget {
    return this as unknown as HistoryTarget;
  }
}

function makeApp(fallback = false) {
  return createApp({
    sdk: new Sdk(),
    shell: ShellDef,
    routes: [HomePage, UserPage],
    ...(fallback ? { fallback: NotFoundPage } : {}),
  });
}

describe("bindRouterHistory", () => {
  it("hash 模式解析初始 URL，go 写 URL，Back/Forward 恢复页面", async () => {
    const win = new FakeHistoryWindow("#/users/42");
    const app = makeApp();
    const history = bindRouterHistory(app.router, win.asTarget(), { mode: "hash" });
    expect(app.router.current?.page.name).toBe("user");
    expect(app.router.current?.params).toEqual({ id: "42" });
    const initial = await history.ready;
    expect(initial).toMatchObject({ matched: true, usedFallback: false });
    expect(win.pushCalls).toBe(0);

    await app.go("home");
    expect(win.location.hash).toBe("#/");
    await app.go("user", { id: "7" });
    expect(win.location.hash).toBe("#/users/7");
    expect(win.pushCalls).toBe(2);

    win.visit("#/", ["hashchange", "popstate"]);
    expect(app.router.current?.page.name).toBe("home");
    expect(win.pushCalls).toBe(2);

    win.visit("#/users/7", ["hashchange", "popstate"]);
    expect(app.router.current?.page.name).toBe("user");
    expect(app.router.current?.params).toEqual({ id: "7" });
    expect(win.pushCalls).toBe(2);

    history.stop();
    win.visit("#/", ["hashchange", "popstate"]);
    expect(app.router.current?.page.name).toBe("user");
    expect(win.pushCalls).toBe(2);
  });

  it("hashchange 也能驱动外部链接变化，goPath 与 go 一样写 URL", async () => {
    const win = new FakeHistoryWindow();
    const app = makeApp();
    const history = bindRouterHistory(app.router, win.asTarget());
    await history.ready;
    expect(app.router.current?.page.name).toBe("home");

    win.visit("#/users/5", ["hashchange"]);
    expect(app.router.current?.page.name).toBe("user");
    expect(app.router.current?.params).toEqual({ id: "5" });

    await app.goPath("/");
    expect(win.location.hash).toBe("#/");
    await app.goPath("/users/6");
    expect(win.location.hash).toBe("#/users/6");
    expect(win.pushCalls).toBe(2);
  });

  it("path 模式支持 base，popstate 恢复参数，不写多余的 history", async () => {
    const win = new FakeHistoryWindow("/app/users/9");
    const app = makeApp();
    const history = bindRouterHistory(app.router, win.asTarget(), { mode: "path", base: "/app" });
    expect(app.router.current?.params).toEqual({ id: "9" });
    expect((await history.ready).matched).toBe(true);

    await app.go("home");
    expect(win.location.pathname).toBe("/app/");
    await app.go("user", { id: "5" });
    expect(win.location.pathname).toBe("/app/users/5");
    expect(win.pushCalls).toBe(2);

    win.visit("/app/users/9");
    expect(app.router.current?.page.name).toBe("user");
    expect(app.router.current?.params).toEqual({ id: "9" });
    expect(win.pushCalls).toBe(2);

    history.stop();
    win.visit("/app/");
    expect(app.router.current?.params).toEqual({ id: "9" });
  });

  it("初始 URL 未匹配时返回 matched false，有 fallback 时走 fallback", async () => {
    const win = new FakeHistoryWindow("#/missing");
    const app = makeApp(true);
    const history = bindRouterHistory(app.router, win.asTarget(), { mode: "hash" });
    const result = await history.ready;
    expect(result).toMatchObject({ matched: false, usedFallback: true });
    expect(app.router.current?.page.name).toBe("404");
    expect(win.pushCalls).toBe(0);
  });

  it("popstate 的导航错误交给 onError，监听不会伪造一条 pushState", async () => {
    const win = new FakeHistoryWindow("#/");
    const app = makeApp();
    let failed = false;
    const broken = definePage({
      name: "broken",
      path: "/broken",
      load: async () => {
        throw new Error("load failed");
      },
    });
    // 重新建一个路由含懒加载失败页面的 app，验证 event 导航的错误处理。
    const errorApp = createApp({ sdk: new Sdk(), shell: ShellDef, routes: [HomePage, broken] });
    const history = bindRouterHistory(errorApp.router, win.asTarget(), {
      mode: "hash",
      onError: () => {
        failed = true;
      },
    });
    await history.ready;
    win.visit("#/broken", ["hashchange"]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(failed).toBe(true);
    expect(win.pushCalls).toBe(0);
    history.stop();
    expect(app.router.current).toBeNull();
  });
});
