import { describe, expect, it } from "vitest";
import { Engine } from "../../engine/src/index.ts";
import { FakeHost, byId, type FakeEl } from "../../engine/test/fake-host.ts";
import { Sdk, createApp, defineComponent, definePage, type ShellHandle, type Ui } from "../src/index.ts";

const HomeDef = defineComponent({
  name: "app/home",
  create(ui: Ui) {
    return ui.text({ text: "home" });
  },
});

const UserDef = defineComponent({
  name: "app/user",
  create(ui: Ui, props: { id: string }) {
    return ui.text({ text: "user-" + props.id });
  },
});

const ShellDef = defineComponent<unknown, ShellHandle>({
  name: "app/shell",
  create(ui: Ui) {
    const root = ui.column({ class: "shell" });
    const nav = ui.row({ class: "nav" }).addTo(root);
    const outlet = ui.column({ class: "outlet" }).addTo(root);
    return Object.assign(root, { nav, outlet });
  },
});

const HomePage = definePage({ name: "app/home", path: "/", component: HomeDef });
const UserPage = definePage({ name: "app/user", path: "/users/:id", component: UserDef });
const NotFoundPage = definePage({ name: "app/404", component: HomeDef });

function setupEngine() {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const engine = new Engine({ host, container });
  const sdk = new Sdk();
  sdk.connect((m) => engine.receive(m as never));
  engine.onOutbound((m) => sdk.receive(m as never));
  return { host, container, engine, sdk };
}

describe("App / Router / Outlet", () => {
  it("初始只装 shell 与页面槽，路由命中后才建页面内容", async () => {
    const sdk = new Sdk();
    const app = createApp({ sdk, shell: ShellDef, routes: [HomePage, UserPage], fallback: NotFoundPage });

    // 三个页面槽常驻（home / user / 404），但都没有内容
    expect(app.shell.outlet.children).toHaveLength(3);
    for (const slot of app.shell.outlet.children) expect(slot.children).toHaveLength(0);

    await app.go("app/home");
    expect(app.router.current?.page.name).toBe("app/home");
    expect(app.router.current?.handle.node.settings?.text).toBe("home");
    expect(app.shell.outlet.children).toHaveLength(3);
  });

  it("切路由换页面，参数进入页面 props", async () => {
    const sdk = new Sdk();
    const app = createApp({ sdk, shell: ShellDef, routes: [HomePage, UserPage], fallback: NotFoundPage });
    await app.go("app/home");
    await app.goPath("/users/42");
    expect(app.router.current?.params).toEqual({ id: "42" });
    expect(app.router.current?.handle.node.settings?.text).toBe("user-42");
  });

  it("两个页面共用同一个组件定义，连续导航不崩", async () => {
    const SharedDef = defineComponent({
      name: "app/shared",
      create(ui: Ui) {
        return ui.text({ text: "shared" });
      },
    });
    const A = definePage({ name: "app/a", path: "/a", component: SharedDef });
    const B = definePage({ name: "app/b", path: "/b", component: SharedDef });

    const sdk = new Sdk();
    const app = createApp({ sdk, shell: ShellDef, routes: [A, B] });
    await app.go("app/a");
    await app.go("app/b");
    await app.go("app/a");
    expect(app.router.current?.page.name).toBe("app/a");
    expect(app.router.current?.handle.node.settings?.text).toBe("shared");
  });

  it("fallback 和 onChange：goPath 明确返回未匹配并标记用了 fallback", async () => {
    const sdk = new Sdk();
    const app = createApp({ sdk, shell: ShellDef, routes: [HomePage], fallback: NotFoundPage });
    const states: string[] = [];
    app.router.onChange((state) => states.push(state?.page.name ?? "none"));
    const result = await app.goPath("/does-not-exist");
    expect(result).toMatchObject({ matched: false, usedFallback: true });
    expect(result.state?.page.name).toBe("app/404");
    expect(result.handle).toBe(result.state?.handle);
    expect(app.router.current?.page.name).toBe("app/404");
    expect(states).toEqual(["app/404"]);
  });

  it("initial 路径在 createApp 返回时已同步得到首屏，ready 给出 matched 结果", async () => {
    const sdk = new Sdk();
    const app = createApp({
      sdk,
      shell: ShellDef,
      routes: [HomePage, UserPage],
      fallback: NotFoundPage,
      initial: "/users/42",
    });
    expect(app.router.current?.page.name).toBe("app/user");
    expect(app.router.current?.params).toEqual({ id: "42" });
    expect(app.router.current?.handle.node.settings?.text).toBe("user-42");
    expect(app.ready).toBeInstanceOf(Promise);
    const result = await app.ready!;
    expect(result).toMatchObject({ matched: true, usedFallback: false });
    expect(result.state).toBe(app.router.current);
    expect(result.handle).toBe(app.router.current?.handle);
  });

  it("initial 接受 PageDefinition；没有 initial 时 start() 默认去第一页", async () => {
    const direct = createApp({
      sdk: new Sdk(),
      shell: ShellDef,
      routes: [HomePage, UserPage],
      initial: HomePage,
    });
    expect(direct.router.current?.page.name).toBe("app/home");
    await direct.ready;

    const app = createApp({ sdk: new Sdk(), shell: ShellDef, routes: [HomePage, UserPage] });
    expect(app.router.current).toBeNull();
    expect(app.ready).toBeNull();
    const result = await app.start();
    expect(result).toMatchObject({ matched: true, usedFallback: false });
    expect(app.router.current?.page.name).toBe("app/home");
  });

  it("initial 指向懒加载页面时 ready 会等内容出现", async () => {
    const sdk = new Sdk();
    let loads = 0;
    const LazyLanding = definePage({
      name: "app/lazy",
      path: "/lazy",
      load: async () => {
        loads++;
        return HomeDef;
      },
    });
    const app = createApp({ sdk, shell: ShellDef, routes: [HomePage, LazyLanding], initial: "/lazy" });
    expect(app.router.current).toBeNull();
    const result = await app.ready!;
    expect(result.matched).toBe(true);
    expect(loads).toBe(1);
    expect(app.router.current?.page.name).toBe("app/lazy");
    expect(app.router.current?.handle.node.settings?.text).toBe("home");
  });

  it("resolve 只匹配不改当前页；goPath 命中返回 matched 结果与句柄", async () => {
    const app = createApp({ sdk: new Sdk(), shell: ShellDef, routes: [HomePage, UserPage] });
    expect(app.router.resolve("/users/42")).toEqual({ page: UserPage, params: { id: "42" } });
    expect(app.router.resolve("/missing")).toBeNull();
    expect(app.router.current).toBeNull();

    const result = await app.goPath("/users/42");
    expect(result).toMatchObject({ matched: true, usedFallback: false });
    expect(result.state).toBe(app.router.current);
    expect(result.handle).toBe(app.router.current?.handle);
    expect(app.router.current?.params).toEqual({ id: "42" });
  });

  it("goPath 未匹配且没有 fallback 时返回 notFound 结果并保持当前页", async () => {
    const app = createApp({ sdk: new Sdk(), shell: ShellDef, routes: [HomePage, UserPage] });
    await app.go("app/home");
    const current = app.router.current;
    const result = await app.goPath("/does-not-exist");
    expect(result).toEqual({ matched: false, usedFallback: false, state: null, handle: null });
    expect(app.router.current).toBe(current);
    expect(app.router.current?.page.name).toBe("app/home");
  });

  it("lazy load 只执行一次", async () => {
    let loads = 0;
    const LazyPage = definePage({
      name: "app/lazy",
      load: async () => {
        loads++;
        return HomeDef;
      },
    });
    const sdk = new Sdk();
    const app = createApp({ sdk, shell: ShellDef, routes: [LazyPage] });
    await app.go("app/lazy");
    await app.go("app/lazy");
    expect(loads).toBe(1);
    expect(app.shell.outlet.children).toHaveLength(1);
    expect(app.router.current?.handle.node.settings?.text).toBe("home");
  });

  it("definePage 必须有 component 或 load", () => {
    expect(() => definePage({ name: "app/empty" })).toThrow(/component/);
  });

  it("换页走引擎分页：页面登记、元素复用、焦点保持、不新建元素", async () => {
    const { host, container, engine, sdk } = setupEngine();
    const app = createApp({ sdk, shell: ShellDef, routes: [HomePage, UserPage] });

    await app.go("app/home");
    const content = app.router.current!.handle;
    const slotId = content.parent!.id;
    // 页面槽登记进 document.pages，引擎认它当前页
    expect(engine.node(slotId)).toBeDefined();
    expect(engine.currentPage).toBe(slotId);

    const el = byId(container, content.id)!;
    expect(el).toBeDefined();
    host.focused = el;

    await app.go("app/user");
    expect(engine.currentPage).not.toBe(slotId);

    await app.go("app/home");
    expect(engine.currentPage).toBe(slotId);
    // 换回来还是同一个元素，焦点也还回来，且没有新建任何元素
    expect(byId(container, content.id)).toBe(el);
    expect(host.focused).toBe(el);
    expect(engine.stats.created).toBe(0);
  });
});
