import { describe, expect, it } from "vitest";
import { ThemeController, defineTheme, type ThemeDefinition } from "../src/index.ts";

/**
 * theme 的 DOM 分支（link 交换 / 预加载 / 竞态）用一个小假 document 驱动：
 * 什么时候加载完成、什么时候失败，都由测试说了算。
 */

class FakeLink {
  id = "";
  rel = "";
  as = "";
  href = "";
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  parent: FakeHead | null = null;
  readonly attrs = new Map<string, string>();

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  remove(): void {
    this.parent?.remove(this);
  }
}

class FakeHead {
  readonly children: FakeLink[] = [];

  appendChild(link: FakeLink): FakeLink {
    link.parent = this;
    this.children.push(link);
    return link;
  }
  remove(link: FakeLink): void {
    const index = this.children.indexOf(link);
    if (index >= 0) this.children.splice(index, 1);
    link.parent = null;
  }
}

class FakeDocument {
  readonly baseURI = "http://nl.test/app/";
  readonly head = new FakeHead();
  readonly attributes = new Map<string, string>();
  readonly documentElement = {
    setAttribute: (name: string, value: string): void => {
      this.attributes.set(name, value);
    },
  };
  readonly storage = new Map<string, string>();
  readonly defaultView = {
    localStorage: {
      getItem: (key: string): string | null => this.storage.get(key) ?? null,
      setItem: (key: string, value: string): void => {
        this.storage.set(key, value);
      },
    },
  };

  createElement(): FakeLink {
    return new FakeLink();
  }
  getElementById(id: string): FakeLink | null {
    return this.head.children.find((link) => link.id === id) ?? null;
  }
}

const themes: ThemeDefinition[] = [
  defineTheme({ name: "dark", label: "深色", href: "/theme/dark.css" }),
  defineTheme({ name: "light", label: "浅色", href: "/theme/light.css" }),
];

function setup(opts: { withExisting?: boolean; preload?: boolean } = {}) {
  const doc = new FakeDocument();
  if (opts.withExisting !== false) {
    const existing = doc.createElement();
    existing.id = "nl-theme";
    existing.rel = "stylesheet";
    existing.href = "http://nl.test/theme/dark.css";
    doc.head.appendChild(existing);
  }
  const controller = new ThemeController({
    themes,
    defaultTheme: "dark",
    document: doc as unknown as Document,
    ...(opts.preload === undefined ? {} : { preload: opts.preload }),
  });
  return { doc, controller };
}

const pendingLink = (doc: FakeDocument) => doc.getElementById("nl-theme-next");

describe("theme 的 DOM 分支", () => {
  it("切换：新 link 加载成功后替换旧的，只留一个生效 link", async () => {
    const { doc, controller } = setup();
    const switched = controller.set("light");
    const next = pendingLink(doc)!;
    expect(next.href).toBe("/theme/light.css");
    expect(doc.head.children).toHaveLength(2); // 旧 + 待切换

    next.onload?.();
    await switched;

    expect(controller.current).toBe("light");
    expect(doc.head.children).toHaveLength(1);
    expect(doc.head.children[0]!.id).toBe("nl-theme");
    expect(doc.head.children[0]!.href).toBe("/theme/light.css");
    expect(doc.attributes.get("data-nl-theme")).toBe("light");
    expect(doc.storage.get("nlframework.theme")).toBe("light");
  });

  it("加载失败：保留旧主题，错误向上抛", async () => {
    const { doc, controller } = setup();
    const switched = controller.set("light");
    pendingLink(doc)!.onerror?.();

    await expect(switched).rejects.toThrow(/主题加载失败/);
    expect(controller.current).toBe("dark");
    expect(doc.head.children).toHaveLength(1);
    expect(doc.head.children[0]!.href).toBe("http://nl.test/theme/dark.css");
    expect(doc.attributes.get("data-nl-theme")).toBeUndefined();
  });

  it("竞态：切走之后旧请求才加载完，不许覆盖当前主题", async () => {
    const { doc, controller } = setup();
    const first = controller.set("light");
    const stale = pendingLink(doc)!;

    // 立刻切回 dark：existing 就是 dark，走的是「已经就是这个主题」的早退分支
    await controller.set("dark");
    expect(controller.current).toBe("dark");

    // 迟到的 light 加载完成：必须被丢弃，不能把界面换回 light
    stale.onload?.();
    await first;
    expect(controller.current).toBe("dark");
    expect(stale.parent).toBeNull();
    expect(doc.head.children).toHaveLength(1);
    expect(doc.head.children[0]!.href).toBe("http://nl.test/theme/dark.css");
    expect(doc.attributes.get("data-nl-theme")).toBe("dark");
  });

  it("preload：只预热非默认主题，且不改变当前主题", () => {
    const { doc, controller } = setup({ preload: true });
    const preloads = doc.head.children.filter((link) => link.rel === "preload");
    expect(preloads).toHaveLength(1);
    expect(preloads[0]!.getAttribute("data-nl-theme-preload")).toBe("light");
    expect(preloads[0]!.as).toBe("style");
    expect(controller.current).toBe("dark");
    expect(doc.head.children.filter((link) => link.id === "nl-theme")).toHaveLength(1);
  });
});
