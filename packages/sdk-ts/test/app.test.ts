import { describe, expect, it } from "vitest";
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

describe("App / Router / Outlet", () => {
  it("初始只安装 shell，路由命中后才挂页面", async () => {
    const sdk = new Sdk();
    const app = createApp({ sdk, shell: ShellDef, routes: [HomePage, UserPage], fallback: NotFoundPage });
    expect(app.shell.outlet.children).toHaveLength(0);

    await app.go("app/home");
    expect(app.router.current?.page.name).toBe("app/home");
    expect(app.shell.outlet.children).toHaveLength(1);
    expect(app.shell.outlet.children[0]?.node.settings?.text).toBe("home");
  });

  it("切路由换页面，参数进入页面 props", async () => {
    const sdk = new Sdk();
    const app = createApp({ sdk, shell: ShellDef, routes: [HomePage, UserPage], fallback: NotFoundPage });
    await app.go("app/home");
    await app.goPath("/users/42");
    expect(app.router.current?.params).toEqual({ id: "42" });
    expect(app.shell.outlet.children).toHaveLength(1);
    expect(app.shell.outlet.children[0]?.node.settings?.text).toBe("user-42");
  });

  it("fallback 和 onChange", async () => {
    const sdk = new Sdk();
    const app = createApp({ sdk, shell: ShellDef, routes: [HomePage], fallback: NotFoundPage });
    const states: string[] = [];
    app.router.onChange((state) => states.push(state?.page.name ?? "none"));
    await app.goPath("/does-not-exist");
    expect(app.router.current?.page.name).toBe("app/404");
    expect(states).toEqual(["app/404"]);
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
  });

  it("definePage 必须有 component 或 load", () => {
    expect(() => definePage({ name: "app/empty" })).toThrow(/component/);
  });
});
