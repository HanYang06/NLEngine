import { describe, expect, it } from "vitest";
import {
  Sdk,
  bindDocumentHead,
  createApp,
  defineComponent,
  definePage,
  type DocumentHeadTarget,
  type ShellHandle,
  type Ui,
} from "../src/index.ts";

const HomeDef = defineComponent({
  name: "head/home",
  create(ui: Ui) {
    return ui.text({ text: "home" });
  },
});

const UserDef = defineComponent({
  name: "head/user",
  create(ui: Ui, props: { id: string }) {
    return ui.text({ text: "user-" + props.id });
  },
});

const ShellDef = defineComponent<unknown, ShellHandle>({
  name: "head/shell",
  create(ui: Ui) {
    const root = ui.column({ class: "shell" });
    const outlet = ui.column({ class: "outlet" }).addTo(root);
    return Object.assign(root, { outlet });
  },
});

const HomePage = definePage({
  name: "head/home",
  path: "/",
  component: HomeDef,
  head: {
    title: "Home · Site",
    description: "Home desc",
    canonical: "https://site.test/",
    meta: { "og:title": "Home OG" },
  },
});
const UserPage = definePage({
  name: "head/user",
  path: "/users/:id",
  component: UserDef,
  head: {
    title: (params) => "User " + params.id + " · Site",
    description: (params) => "Detail for " + params.id,
    canonical: (params) => "https://site.test/users/" + params.id,
    meta: { robots: "noindex", "og:title": "User OG" },
  },
});
const PlainPage = definePage({ name: "head/plain", path: "/plain", component: HomeDef });
const NotFoundPage = definePage({
  name: "head/404",
  component: HomeDef,
  head: { title: "404 · Site", description: "Not found", meta: { robots: "noindex" } },
});

class FakeElement {
  readonly attrs = new Map<string, string>();
  owner: FakeHead | null = null;
  constructor(readonly tagName: string) {}
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  remove(): void {
    this.owner?.detach(this);
  }
}

class FakeHead {
  readonly children: FakeElement[] = [];
  detach(el: FakeElement): void {
    const index = this.children.indexOf(el);
    if (index >= 0) this.children.splice(index, 1);
    el.owner = null;
  }
  appendChild(el: FakeElement): void {
    el.owner = this;
    this.children.push(el);
  }
  querySelectorAll(selector: string): FakeElement[] {
    if (selector !== "meta[name]") throw new Error("unexpected selector " + selector);
    return this.children.filter((el) => el.tagName === "meta" && el.attrs.has("name"));
  }
  querySelector(selector: string): FakeElement | null {
    if (selector === 'link[rel="canonical"]') {
      return this.children.find((el) => el.tagName === "link" && el.attrs.get("rel") === "canonical") ?? null;
    }
    return null;
  }
}

class FakeDocument {
  readonly head = new FakeHead();
  title = "Base title";
  createElement(tag: string): FakeElement {
    return new FakeElement(tag);
  }
  addMeta(name: string, content: string): void {
    const el = new FakeElement("meta");
    el.setAttribute("name", name);
    el.setAttribute("content", content);
    this.head.appendChild(el);
  }
  setCanonical(href: string): void {
    const el = new FakeElement("link");
    el.setAttribute("rel", "canonical");
    el.setAttribute("href", href);
    this.head.appendChild(el);
  }
  meta(name: string): string | null {
    return (
      this.head.children
        .find((el) => el.tagName === "meta" && el.attrs.get("name") === name)
        ?.attrs.get("content") ?? null
    );
  }
  metaCount(name: string): number {
    return this.head.children.filter((el) => el.attrs.get("name") === name).length;
  }
  canonical(): string | null {
    return this.head.children.find((el) => el.attrs.get("rel") === "canonical")?.attrs.get("href") ?? null;
  }
  asTarget(): DocumentHeadTarget {
    return this as unknown as DocumentHeadTarget;
  }
}

function setup() {
  const doc = new FakeDocument();
  doc.addMeta("description", "Base desc");
  doc.setCanonical("https://site.test/base");
  return doc;
}

describe("bindDocumentHead", () => {
  it("当前路由立即同步 title / description / canonical / meta，参数函数用 params", async () => {
    const doc = setup();
    const app = createApp({
      sdk: new Sdk(),
      shell: ShellDef,
      routes: [HomePage, UserPage, PlainPage],
      initial: HomePage,
    });
    bindDocumentHead(app.router, doc.asTarget());
    expect(doc.title).toBe("Home · Site");
    expect(doc.meta("description")).toBe("Home desc");
    expect(doc.canonical()).toBe("https://site.test/");
    expect(doc.meta("og:title")).toBe("Home OG");

    await app.go("head/user", { id: "42" });
    expect(doc.title).toBe("User 42 · Site");
    expect(doc.meta("description")).toBe("Detail for 42");
    expect(doc.metaCount("description")).toBe(1);
    expect(doc.canonical()).toBe("https://site.test/users/42");
    expect(doc.meta("robots")).toBe("noindex");
    expect(doc.meta("og:title")).toBe("User OG");

    await app.go("head/plain");
    expect(doc.title).toBe("Base title");
    expect(doc.meta("description")).toBe("Base desc");
    expect(doc.canonical()).toBe("https://site.test/base");
    expect(doc.meta("og:title")).toBeNull();
    expect(doc.meta("robots")).toBeNull();
  });

  it("goPath 未匹配进入 fallback 时，fallback 的 head 也生效", async () => {
    const doc = setup();
    const app = createApp({
      sdk: new Sdk(),
      shell: ShellDef,
      routes: [HomePage],
      fallback: NotFoundPage,
    });
    bindDocumentHead(app.router, doc.asTarget());
    await app.go("head/home");
    expect(doc.title).toBe("Home · Site");
    const result = await app.goPath("/missing");
    expect(result).toMatchObject({ matched: false, usedFallback: true });
    expect(doc.title).toBe("404 · Site");
    expect(doc.meta("description")).toBe("Not found");
    expect(doc.meta("robots")).toBe("noindex");
    expect(doc.canonical()).toBe("https://site.test/base");
  });

  it("stop 之后不再跟随路由；未传 document 时全局 document 不存在也能工作", async () => {
    const doc = setup();
    const app = createApp({
      sdk: new Sdk(),
      shell: ShellDef,
      routes: [HomePage, UserPage],
      initial: HomePage,
    });
    const binding = bindDocumentHead(app.router, doc.asTarget());
    binding.stop();
    await app.go("head/user", { id: "7" });
    expect(doc.title).toBe("Home · Site");
    expect(doc.meta("description")).toBe("Home desc");
    expect(typeof document).toBe("undefined");
  });
});
