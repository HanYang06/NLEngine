export interface ThemeDefinition {
  readonly name: string;
  readonly label: string;
  readonly href: string;
}

export function defineTheme(def: ThemeDefinition): ThemeDefinition {
  if (!def.name) throw new Error("主题必须有 name");
  if (!def.href) throw new Error("主题必须有 href");
  return def;
}

export interface ThemeControllerOptions {
  themes: readonly ThemeDefinition[];
  defaultTheme: string;
  storageKey?: string;
  document?: Document;
  root?: HTMLElement;
  /** 预热其它主题文件，但不同时应用。 */
  preload?: boolean;
}

function findTheme(themes: readonly ThemeDefinition[], name: string): ThemeDefinition | undefined {
  return themes.find((theme) => theme.name === name);
}

export class ThemeController {
  readonly themes: readonly ThemeDefinition[];
  current: string;

  private readonly defaultTheme: string;
  private readonly storageKey: string;
  private readonly doc: Document | null;
  private readonly rootEl: HTMLElement | null;
  private readonly listeners: Array<(name: string) => void> = [];
  private link: HTMLLinkElement | null = null;
  private generation = 0;

  constructor(opts: ThemeControllerOptions) {
    if (opts.themes.length === 0) throw new Error("至少需要一个主题");
    const names = new Set<string>();
    for (const theme of opts.themes) {
      if (names.has(theme.name)) throw new Error("主题名重复：" + theme.name);
      names.add(theme.name);
    }
    if (!findTheme(opts.themes, opts.defaultTheme)) throw new Error("默认主题不存在：" + opts.defaultTheme);
    this.themes = opts.themes;
    this.defaultTheme = opts.defaultTheme;
    this.storageKey = opts.storageKey ?? "nlframework.theme";
    this.doc = opts.document ?? (typeof document !== "undefined" ? document : null);
    this.rootEl = opts.root ?? this.doc?.documentElement ?? null;
    this.current = opts.defaultTheme;
    if (this.doc) this.link = this.doc.getElementById("nl-theme") as HTMLLinkElement | null;
    if (opts.preload && this.doc) this.preloadThemes();
  }

  onChange(cb: (name: string) => void): void {
    this.listeners.push(cb);
  }

  async start(): Promise<void> {
    const saved = this.readStorage();
    const name = saved && findTheme(this.themes, saved) ? saved : this.defaultTheme;
    await this.set(name);
  }

  async set(name: string): Promise<void> {
    const theme = findTheme(this.themes, name);
    if (!theme) throw new Error("没有这个主题：" + name);

    const doc = this.doc;
    if (!doc) {
      this.applyState(name);
      return;
    }

    const existing = this.link ?? (doc.getElementById("nl-theme") as HTMLLinkElement | null);
    if (existing && existing.href === new URL(theme.href, doc.baseURI).href) {
      // 已经就是这个主题：也要推进 generation，让还在路上的旧请求作废
      this.generation++;
      this.link = existing;
      this.applyState(name);
      return;
    }

    const generation = ++this.generation;
    const next = doc.createElement("link");
    next.id = "nl-theme-next";
    next.rel = "stylesheet";
    next.href = theme.href;
    const loaded = new Promise<void>((resolve, reject) => {
      next.onload = () => resolve();
      next.onerror = () => reject(new Error("主题加载失败：" + theme.href));
    });
    doc.head.appendChild(next);

    try {
      await loaded;
    } catch (error) {
      next.remove();
      if (generation === this.generation) throw error;
      return;
    }
    if (generation !== this.generation) {
      next.remove();
      return;
    }

    if (existing) existing.remove();
    next.id = "nl-theme";
    this.link = next;
    this.generation = generation;
    this.applyState(name);
  }

  destroy(): void {
    this.generation++;
    this.listeners.length = 0;
  }

  private applyState(name: string): void {
    this.current = name;
    this.rootEl?.setAttribute("data-nl-theme", name);
    this.writeStorage(name);
    for (const listener of this.listeners) listener(name);
  }

  private readStorage(): string | null {
    try {
      return this.doc?.defaultView?.localStorage.getItem(this.storageKey) ?? null;
    } catch {
      return null;
    }
  }

  private writeStorage(name: string): void {
    try {
      this.doc?.defaultView?.localStorage.setItem(this.storageKey, name);
    } catch {
      /* localStorage 不可用时只做内存切换 */
    }
  }

  private preloadThemes(): void {
    if (!this.doc) return;
    for (const theme of this.themes) {
      if (theme.name === this.defaultTheme) continue;
      const link = this.doc.createElement("link");
      link.rel = "preload";
      link.as = "style";
      link.href = theme.href;
      link.setAttribute("data-nl-theme-preload", theme.name);
      this.doc.head.appendChild(link);
    }
  }
}

export function createThemeController(opts: ThemeControllerOptions): ThemeController {
  return new ThemeController(opts);
}
