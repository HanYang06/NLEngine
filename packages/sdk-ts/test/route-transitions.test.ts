import { describe, expect, it } from "vitest";
import {
  Sdk,
  bindRouteTransitions,
  createApp,
  defineComponent,
  definePage,
  type RouteTransitionTarget,
  type ShellHandle,
  type Ui,
} from "../src/index.ts";

const HomeDef = defineComponent({
  name: "trans/home",
  create(ui: Ui) {
    return ui.text({ text: "home" });
  },
});

const UserDef = defineComponent({
  name: "trans/user",
  create(ui: Ui, props: { id: string }) {
    return ui.text({ text: "user-" + props.id });
  },
});

const ShellDef = defineComponent<unknown, ShellHandle>({
  name: "trans/shell",
  create(ui: Ui) {
    const root = ui.column({ class: "shell" });
    const outlet = ui.column({ class: "outlet" }).addTo(root);
    return Object.assign(root, { outlet });
  },
});

const HomePage = definePage({
  name: "trans/home",
  path: "/",
  component: HomeDef,
  head: { title: "首页 · Site" },
});
const UserPage = definePage({
  name: "trans/user",
  path: "/users/:id",
  component: UserDef,
  head: { title: (params) => "用户 " + params.id + " · Site" },
});
const PlainPage = definePage({ name: "trans/plain", path: "/plain", component: HomeDef });

function isHeading(el: FakeElement): boolean {
  return /^h[1-6]$/.test(el.tagName.toLowerCase()) || el.attrs.get("role") === "heading";
}

class FakeElement {
  readonly attrs = new Map<string, string>();
  readonly children: FakeElement[] = [];
  parent: FakeElement | null = null;
  textContent = "";
  readonly style: Record<string, string> = {};
  constructor(
    readonly tagName: string,
    private readonly owner: FakeDocument,
  ) {}
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  hasAttribute(name: string): boolean {
    return this.attrs.has(name);
  }
  appendChild(child: FakeElement): FakeElement {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  remove(): void {
    if (!this.parent) return;
    const index = this.parent.children.indexOf(this);
    if (index >= 0) this.parent.children.splice(index, 1);
    this.parent = null;
  }
  focus(): void {
    this.owner.activeElement = this;
  }
  matches(selector: string): boolean {
    return selector.includes("h1") && isHeading(this);
  }
  querySelector(selector: string): FakeElement | null {
    for (const child of this.children) {
      if (child.matches(selector)) return child;
      const nested = child.querySelector(selector);
      if (nested) return nested;
    }
    return null;
  }
}

class FakeDocument {
  readonly body = new FakeElement("body", this);
  readonly documentElement = new FakeElement("html", this);
  activeElement: FakeElement | null = this.body;
  createElement(tag: string): FakeElement {
    return new FakeElement(tag, this);
  }
  querySelector(selector: string): FakeElement | null {
    const match = /^\[data-nl-id="(.+)"\]$/.exec(selector);
    if (!match) return null;
    const id = match[1]!;
    const find = (parent: FakeElement): FakeElement | null => {
      for (const child of parent.children) {
        if (child.attrs.get("data-nl-id") === id) return child;
        const nested = find(child);
        if (nested) return nested;
      }
      return null;
    };
    return find(this.body);
  }
  addPage(id: string, heading?: string): FakeElement {
    const root = this.createElement("div");
    root.setAttribute("data-nl-id", id);
    if (heading !== undefined) {
      const h = this.createElement("h1");
      h.textContent = heading;
      root.appendChild(h);
    }
    this.body.appendChild(root);
    return root;
  }
  liveRegion(): FakeElement | null {
    const find = (parent: FakeElement): FakeElement | null => {
      for (const child of parent.children) {
        if (child.hasAttribute("data-nl-route-announcer")) return child;
        const nested = find(child);
        if (nested) return nested;
      }
      return null;
    };
    return find(this.body);
  }
}

class FakeWindow {
  scrollY = 0;
  constructor(readonly document: FakeDocument) {}
  scrollTo(_x: number, y: number): void {
    this.scrollY = y;
  }
  asTarget(): RouteTransitionTarget {
    return this as unknown as RouteTransitionTarget;
  }
}

describe("bindRouteTransitions", () => {
  it("初始导航不抢焦点/不滚动/不播报；后续切页才回顶、聚焦标题并 aria-live 播报", async () => {
    const doc = new FakeDocument();
    const win = new FakeWindow(doc);
    const app = createApp({ sdk: new Sdk(), shell: ShellDef, routes: [HomePage, UserPage] });
    bindRouteTransitions(app.router, win.asTarget());
    win.scrollY = 300;
    await app.go("trans/home");
    expect(win.scrollY).toBe(300);
    expect(doc.activeElement).toBe(doc.body);
    const live = doc.liveRegion()!;
    expect(live.getAttribute("aria-live")).toBe("polite");
    expect(live.textContent).toBe("");

    const homeRoot = doc.addPage(app.router.current!.handle.id, "首页");
    const homeHeading = homeRoot.children[0]!;
    await app.go("trans/user", { id: "42" });
    const userRoot = doc.addPage(app.router.current!.handle.id, "用户 42");
    const userHeading = userRoot.children[0]!;
    expect(live.textContent).toBe("用户 42 · Site");
    await app.go("trans/home");
    expect(doc.activeElement).toBe(homeHeading);
    expect(live.textContent).toBe("首页 · Site");

    win.scrollY = 500;
    doc.activeElement = doc.body;
    await app.go("trans/user", { id: "42" });
    expect(win.scrollY).toBe(0);
    expect(doc.activeElement).toBe(userHeading);
    expect(userHeading.getAttribute("tabindex")).toBe("-1");
    expect(live.textContent).toBe("用户 42 · Site");
    expect(live.getAttribute("aria-atomic")).toBe("true");
  });

  it("没有标题时焦点落页面根；选项可关闭；stop 后不再生效并移除播报区", async () => {
    const doc = new FakeDocument();
    const win = new FakeWindow(doc);
    const app = createApp({
      sdk: new Sdk(),
      shell: ShellDef,
      routes: [HomePage, PlainPage],
      initial: HomePage,
    });
    await app.go("trans/plain");
    const plainId = app.router.current!.handle.id;
    await app.go("trans/home");
    const plainRoot = doc.addPage(plainId);
    const binding = bindRouteTransitions(app.router, win.asTarget(), { scroll: false, announce: false });
    win.scrollY = 321;
    await app.go("trans/plain");
    expect(doc.activeElement).toBe(plainRoot);
    expect(plainRoot.getAttribute("tabindex")).toBe("-1");
    expect(win.scrollY).toBe(321);
    expect(doc.liveRegion()).toBeNull();

    binding.stop();
    win.scrollY = 50;
    doc.activeElement = doc.body;
    await app.go("trans/home");
    expect(win.scrollY).toBe(50);
    expect(doc.activeElement).toBe(doc.body);
  });
});
