import type { RouteState, Router } from "./app.js";

/** window 用到的最小形状；SDK 不自己读取全局 window / document。 */
export type RouteTransitionTarget = Pick<Window, "document" | "scrollTo">;

export interface RouteTransitionOptions {
  /** 切换后滚窗口到顶部，默认 true。 */
  scroll?: boolean;
  /** 切换后把焦点放到新页标题；没有标题则放到页面根，默认 true。 */
  focus?: boolean;
  /** 焦点候选选择器；默认 h1、role=heading 或 h2–h6。 */
  focusSelector?: string;
  /** aria-live 档位；false 关闭播报，默认 "polite"。 */
  announce?: false | "polite" | "assertive";
  /** 播报文本；默认取路由 head.title（可带 params），没有则用 page.name。 */
  announceText?: (state: RouteState) => string;
}

export interface RouteTransitionBinding {
  /** 停止监听并移除本适配器创建的播报区。 */
  stop(): void;
}

const DEFAULT_FOCUS_SELECTOR = 'h1, [role="heading"], h2, h3, h4, h5, h6';

function defaultAnnouncement(state: RouteState): string {
  const title = state.page.head?.title;
  const value = typeof title === "function" ? title(state.params) : title;
  return value ?? state.page.name;
}

/**
 * 可选的 DOM 侧路由切换体验：窗口回顶、新页焦点、读屏 aria-live 播报。
 * 初始出现的路由只记作起点，不抢焦点、不滚动也不播报；之后的切换才生效。
 */
export function bindRouteTransitions(
  router: Router,
  target: RouteTransitionTarget,
  options: RouteTransitionOptions = {},
): RouteTransitionBinding {
  const doc = target.document;
  const scroll = options.scroll ?? true;
  const focus = options.focus ?? true;
  const announce = options.announce ?? "polite";
  const focusSelector = options.focusSelector ?? DEFAULT_FOCUS_SELECTOR;

  let live: HTMLElement | null = null;
  if (announce !== false) {
    live = doc.createElement("div");
    live.setAttribute("data-nl-route-announcer", "");
    live.setAttribute("aria-live", announce);
    live.setAttribute("aria-atomic", "true");
    live.style.position = "absolute";
    live.style.width = "1px";
    live.style.height = "1px";
    live.style.margin = "-1px";
    live.style.padding = "0";
    live.style.overflow = "hidden";
    live.style.clip = "rect(0 0 0 0)";
    live.style.whiteSpace = "nowrap";
    live.style.border = "0";
    (doc.body ?? doc.documentElement).appendChild(live);
  }

  const focusPage = (state: RouteState): void => {
    const root = doc.querySelector<HTMLElement>('[data-nl-id="' + state.handle.id + '"]');
    if (!root) return;
    let candidate: HTMLElement | null = null;
    try {
      candidate = root.matches(focusSelector) ? root : root.querySelector<HTMLElement>(focusSelector);
    } catch {
      candidate = null;
    }
    const el = candidate ?? root;
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
  };

  const apply = (state: RouteState): void => {
    if (scroll) target.scrollTo(0, 0);
    if (focus) focusPage(state);
    if (live) live.textContent = options.announceText?.(state) ?? defaultAnnouncement(state);
  };

  let lastState: RouteState | null = router.current;
  const off = router.onChange((state) => {
    if (!state) return;
    const hasPrevious = lastState !== null;
    lastState = state;
    if (!hasPrevious) return;
    apply(state);
  });

  return {
    stop(): void {
      off();
      live?.remove();
      live = null;
    },
  };
}
