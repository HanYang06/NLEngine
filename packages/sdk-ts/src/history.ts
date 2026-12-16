import type { RouteResult, RouteState, Router } from "./app.js";

export type HistoryMode = "hash" | "path";

/** `window` 的 location / history / 事件最小形状；SDK 不自己读取全局对象。 */
export type HistoryTarget = Pick<Window, "location" | "history" | "addEventListener" | "removeEventListener">;

export interface HistoryOptions {
  /** 默认 hash；path 模式需要服务端把未知路径回退到入口 HTML。 */
  mode?: HistoryMode;
  /** path 模式的部署前缀（例如 "/app"）；hash 模式不用。 */
  base?: string;
  /** popstate / hashchange 触发的导航失败时调用；首次 ready 的错误仍由调用方 catch。 */
  onError?: (error: unknown) => void;
}

export interface HistoryBinding {
  /** 首次按当前 URL 导航的结果。 */
  readonly ready: Promise<RouteResult>;
  /** 停止监听 popstate / hashchange 与路由变化；不回滚已经写进浏览器的 URL。 */
  stop(): void;
}

function pathForState(state: RouteState): string | null {
  const pattern = state.page.path;
  if (!pattern) return null;
  return pattern
    .split("/")
    .map((part) => {
      if (!part.startsWith(":")) return part;
      const value = state.params[part.slice(1)];
      return encodeURIComponent(value ?? "");
    })
    .join("/");
}

function normalizeBase(base: string): string {
  if (!base) return "";
  let out = base.startsWith("/") ? base : "/" + base;
  while (out.length > 1 && out.endsWith("/")) out = out.slice(0, -1);
  return out === "/" ? "" : out;
}

/**
 * 把 Router 接到浏览器 history（可选）。默认 hash，也支持 path + base。
 * 绑定后立即按当前 URL 的 path 导航一次（`ready`），并监听 popstate / hashchange。
 * 程序化 go / goPath 成功切换时写入 URL；由 URL 触发的切换不会再写一条历史。
 */
export function bindRouterHistory(
  router: Router,
  target: HistoryTarget,
  options: HistoryOptions = {},
): HistoryBinding {
  const mode: HistoryMode = options.mode ?? "hash";
  const base = mode === "path" ? normalizeBase(options.base ?? "") : "";
  const readPath = (): string => {
    if (mode === "hash") {
      const raw = target.location.hash.startsWith("#") ? target.location.hash.slice(1) : target.location.hash;
      return raw === "" ? "/" : raw.startsWith("/") ? raw : "/" + raw;
    }
    const pathname = target.location.pathname;
    if (base && (pathname === base || pathname.startsWith(base + "/"))) {
      return pathname.slice(base.length) || "/";
    }
    return pathname || "/";
  };
  const urlFor = (path: string): string => {
    if (mode === "hash") return "#" + path;
    return base + (path.startsWith("/") ? path : "/" + path);
  };

  let stopped = false;
  let lastLocatedPath: string | null = null;

  const onRoute = (state: RouteState | null): void => {
    if (stopped || !state) return;
    const path = pathForState(state);
    if (path === null) return;
    lastLocatedPath = path;
    // URL 已经是这个 path（popstate / hashchange 触发的导航）就不再写一条历史。
    if (readPath() === path) return;
    target.history.pushState(null, "", urlFor(path));
  };
  const offChange = router.onChange(onRoute);

  const reportError = (error: unknown): void => {
    if (options.onError) options.onError(error);
    else console.error(error);
  };
  const navigateFromLocation = (): void => {
    if (stopped) return;
    const path = readPath();
    if (path === lastLocatedPath) return;
    lastLocatedPath = path;
    void router.goPath(path).catch(reportError);
  };

  const events: string[] = mode === "hash" ? ["popstate", "hashchange"] : ["popstate"];
  for (const type of events) target.addEventListener(type, navigateFromLocation);

  const initialPath = readPath();
  lastLocatedPath = initialPath;
  const ready = router.goPath(initialPath);

  return {
    ready,
    stop(): void {
      if (stopped) return;
      stopped = true;
      for (const type of events) target.removeEventListener(type, navigateFromLocation);
      offChange();
    },
  };
}
