import type { PageHead, RouteHeadValue, RouteState, Router } from "./app.js";

/** document 用到的最小形状；SDK 不自己读取全局 document。 */
export type DocumentHeadTarget = Pick<Document, "title" | "head" | "createElement">;

export interface DocumentHeadBinding {
  /** 停止监听路由变化；当前已写入的标题 / meta 不会回滚。 */
  stop(): void;
}

function resolveHead(value: RouteHeadValue | undefined, params: Record<string, string>): string | undefined {
  return typeof value === "function" ? value(params) : value;
}

/**
 * 把路由声明里的 head 应用到传入的 document（可选、DOM 侧）。
 * 绑定时的标题、description / canonical 等当作基线：某个页面没有声明对应字段时恢复到基线。
 * 只通过传入的 target 操作文档，SDK 不读全局 document。
 */
export function bindDocumentHead(router: Router, target: DocumentHeadTarget): DocumentHeadBinding {
  const head = target.head;
  const findMeta = (name: string): HTMLMetaElement | null => {
    for (const el of Array.from(head.querySelectorAll<HTMLMetaElement>("meta[name]"))) {
      if (el.getAttribute("name") === name) return el;
    }
    return null;
  };

  const baselineTitle = target.title;
  const baselineMeta = new Map<string, string | undefined>();
  for (const el of Array.from(head.querySelectorAll<HTMLMetaElement>("meta[name]"))) {
    const name = el.getAttribute("name");
    if (name !== null && !baselineMeta.has(name)) {
      baselineMeta.set(name, el.getAttribute("content") ?? undefined);
    }
  }
  const baselineCanonical =
    head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.getAttribute("href") ?? undefined;
  const managedMeta = new Set<string>();

  const setMeta = (name: string, value: string | undefined): void => {
    const next = value === undefined ? baselineMeta.get(name) : value;
    let el = findMeta(name);
    if (next === undefined) {
      el?.remove();
      return;
    }
    if (!el) {
      el = target.createElement("meta");
      el.setAttribute("name", name);
      head.appendChild(el);
    }
    el.setAttribute("content", next);
  };

  const setCanonical = (value: string | undefined): void => {
    const next = value === undefined ? baselineCanonical : value;
    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (next === undefined) {
      link?.remove();
      return;
    }
    if (!link) {
      link = target.createElement("link");
      link.setAttribute("rel", "canonical");
      head.appendChild(link);
    }
    link.setAttribute("href", next);
  };

  const apply = (state: RouteState | null): void => {
    if (!state) return;
    const pageHead: PageHead = state.page.head ?? {};
    const params = state.params;
    const title = resolveHead(pageHead.title, params);
    target.title = title === undefined ? baselineTitle : title;

    const metaValues: Record<string, string> = {};
    for (const [name, spec] of Object.entries(pageHead.meta ?? {})) {
      if (name === "description" && pageHead.description !== undefined) continue;
      const value = resolveHead(spec, params);
      if (value !== undefined) metaValues[name] = value;
    }
    if (pageHead.description !== undefined) {
      const value = resolveHead(pageHead.description, params);
      if (value !== undefined) metaValues.description = value;
    }
    for (const name of [...managedMeta]) {
      if (!(name in metaValues)) setMeta(name, undefined);
    }
    for (const [name, value] of Object.entries(metaValues)) {
      managedMeta.add(name);
      setMeta(name, value);
    }
    setCanonical(resolveHead(pageHead.canonical, params));
  };

  const off = router.onChange(apply);
  if (router.current) apply(router.current);
  return {
    stop(): void {
      off();
    },
  };
}
