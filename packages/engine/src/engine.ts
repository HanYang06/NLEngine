import type { El, Host } from "./host.js";
import { KIND_FIELDS, type SettingType } from "./generated/kinds.js";
import { defaultKinds, type Kind } from "./kinds.js";
import { Renderer } from "./render.js";
import {
  Store,
  collectPaths,
  getPath,
  getSegs,
  mergePatchInPlace,
  segsOf,
  setPath,
  setSegs,
  unsafeDataKey,
  unsafePathSegment,
  type Rec,
} from "./store.js";
import type { EventMessage, EventPayload, Id, Node, TreeDocument } from "./types.js";
import type { InboundMessage, OutboundMessage } from "./protocol.js";
import {
  isRecord,
  settingValueOk,
  validateNodeShallow,
  validateTree,
  type ValidationIssue,
} from "./validate.js";

/** 出错分类：外面可以按这个做重试/降级策略 */
export type FaultCode =
  | "kind"
  | "settings"
  | "collection"
  | "bind"
  | "move"
  | "page"
  | "tree"
  | "runtime"
  | "stale"
  | "path"
  | "protocol"
  | "event";

export interface EngineOptions {
  host: Host;
  /** 挂载点（宿主自己的根元素） */
  container: El;
  kinds?: Record<string, Kind>;
  /** id 出生器：默认 16 位十六进制随机；测试可注入计数器 */
  newId?: () => Id;
  onEvent?: (e: EventMessage) => void;
  /** 失败要响：校验/应用出问题时回调 */
  onFault?: (err: Error) => void;
  /** 换下来的页面最多留几个（超出就真销毁，回收内存），默认 5 */
  maxParked?: number;
  /** 树的最大深度，默认 1000。超过就报错，而不是递归爆栈 */
  maxDepth?: number;
}

interface PageFocus {
  nodeId: Id;
  element: El;
}

interface PageState {
  focus: PageFocus | null;
  scrolls: Array<[Id, { x: number; y: number }]>;
}

interface Bound {
  nodeId: Id;
  fieldSegs: string[];
  pathSegs: string[];
}

interface Instance {
  templateName: string;
  rootId: Id;
  bound: Bound[];
}

interface EventIdentity {
  collectionId: Id;
  itemKey: string;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function randomId(): Id {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** DOM 里不冒泡的 enter/leave 事件：dispatch 只调用目标节点自己的 handler，不沿祖先链。 */
const OWN_TARGET_ONLY_EVENTS = new Set(["mouseenter", "mouseleave", "pointerenter", "pointerleave"]);

function mergePreview(oldValue: unknown, patchValue: unknown): unknown {
  if (patchValue === undefined) return oldValue;
  if (patchValue === null) return undefined;
  if (isRecord(patchValue)) {
    const out: Record<string, unknown> = isRecord(oldValue) ? { ...oldValue } : {};
    for (const [key, value] of Object.entries(patchValue)) {
      const next = mergePreview(out[key], value);
      if (next === undefined) delete out[key];
      else out[key] = next;
    }
    return out;
  }
  return patchValue;
}

/** 预览数据补丁后某个路径的值；不改 this.data，也不克隆整个大对象。 */
function previewPath(data: unknown, patch: unknown, segs: string[]): unknown {
  let oldValue = data;
  let patchValue = patch;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i]!;
    if (isRecord(patchValue)) {
      if (!Object.hasOwn(patchValue, seg)) return getSegs(oldValue, segs.slice(i));
      oldValue = isRecord(oldValue) && Object.hasOwn(oldValue, seg) ? oldValue[seg] : undefined;
      patchValue = patchValue[seg];
    } else {
      return getSegs(patchValue, segs.slice(i));
    }
  }
  return mergePreview(oldValue, patchValue);
}

export class Engine {
  readonly store = new Store();
  private renderer: Renderer;
  private host: Host;
  private container: El;
  private newId: () => Id;
  private opts: EngineOptions;

  private kinds: Record<string, Kind>;
  private kindFields = new Map<string, Record<string, SettingType>>();
  private data: Record<string, unknown> = {};
  private pageIds = new Set<Id>();
  private activePage: Id | null = null;
  private collections = new Set<Id>();
  /** 换下来的页面：焦点在哪、几个滚动条停在哪 */
  private pageStates = new Map<Id, PageState>();
  private maxParked: number;
  private maxDepth: number;
  /** 数据路径 → 绑在它上面的节点（静态节点上的 bind） */
  private bindIndex = new Map<string, Set<Id>>();
  private boundNodes = new Map<Id, Bound[]>();
  private collState = new Map<Id, Map<string, Instance>>();
  /** 实例根 → 所属集合与条目 key；派发事件时沿祖先找最近的一条。 */
  private instanceMeta = new Map<Id, EventIdentity>();

  constructor(opts: EngineOptions) {
    this.opts = opts;
    this.host = opts.host;
    this.container = opts.container;
    this.newId = opts.newId ?? randomId;
    this.maxParked = opts.maxParked ?? 5;
    // 迭代建树之后，深度上限只是数据体检，不再是防爆栈的绳子
    this.maxDepth = opts.maxDepth ?? 10000;
    this.kinds = { ...defaultKinds, ...(opts.kinds ?? {}) };
    for (const [name, kind] of Object.entries(this.kinds)) {
      const fields = kind.fields ?? KIND_FIELDS[name as keyof typeof KIND_FIELDS];
      if (fields) this.kindFields.set(name, fields);
    }
    this.renderer = new Renderer(
      this.store,
      opts.host,
      this.kinds,
      (rec) => !this.isParked(rec.node.id),
      (message) => this.fault("runtime", message),
    );
  }

  // ---------- 写入前检查（只读，不修改 store / DOM） ----------

  private reportIssues(issues: ValidationIssue[]): void {
    for (const issue of issues) this.fault(issue.code, issue.message);
  }

  private installIssues(doc: unknown): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    if (!isRecord(doc)) {
      issues.push({ code: "protocol", message: "install 的 doc 必须是对象" });
      return issues;
    }
    const root = doc.root;
    if (!isRecord(root)) {
      issues.push({ code: "tree", message: "install 失败：root 必须是节点对象" });
      return issues;
    }
    issues.push(...validateTree(root, (kind) => this.kindFields.get(kind)));
    const ids = new Set<string>();
    const stack: Array<{ node: unknown; depth: number }> = [{ node: root, depth: 0 }];
    while (stack.length > 0) {
      const { node, depth } = stack.pop()!;
      if (!isRecord(node)) continue;
      if (typeof node.id === "string") {
        if (ids.has(node.id)) issues.push({ code: "tree", message: "重复的节点 id：" + node.id });
        else ids.add(node.id);
      }
      if (depth > this.maxDepth) {
        issues.push({
          code: "tree",
          message: "树太深了（超过 " + this.maxDepth + " 层），节点 " + String(node.id) + " 下面的不再展开",
        });
        continue;
      }
      if (Array.isArray(node.layout)) {
        for (let i = node.layout.length - 1; i >= 0; i--)
          stack.push({ node: node.layout[i], depth: depth + 1 });
      }
    }
    if (doc.data !== undefined && !isRecord(doc.data)) {
      issues.push({ code: "tree", message: "data 必须是对象" });
    }
    const pages = doc.pages;
    if (pages !== undefined && !Array.isArray(pages)) {
      issues.push({ code: "page", message: "pages 必须是数组" });
    } else if (Array.isArray(pages)) {
      const pageIds = new Set<string>();
      for (const page of pages) {
        if (!isRecord(page) || typeof page.id !== "string") {
          issues.push({ code: "page", message: "页面必须有字符串 id" });
          continue;
        }
        if (pageIds.has(page.id)) issues.push({ code: "page", message: "重复的页面 id：" + page.id });
        pageIds.add(page.id);
        if (!ids.has(page.id)) issues.push({ code: "page", message: "页面不在树里：" + page.id });
      }
      if (typeof doc.active === "string" && doc.active && !pageIds.has(doc.active)) {
        issues.push({ code: "page", message: "active 不在 pages 里：" + doc.active });
      }
    } else if (typeof doc.active === "string" && doc.active) {
      issues.push({ code: "page", message: "active 不在 pages 里：" + doc.active });
    } else if (doc.active !== undefined && doc.active !== null && typeof doc.active !== "string") {
      issues.push({ code: "page", message: "active 必须是字符串" });
    }
    if (isRecord(doc.data)) {
      for (const node of this.collectionNodesIn(root))
        issues.push(...this.collectionDataIssues(node, doc.data));
    }
    issues.push(...this.referenceTreeIssues(root, ids));
    return issues;
  }

  private replaceIssues(at: Id, next: unknown): ValidationIssue[] {
    const rec = this.store.get(at);
    if (!rec) return [{ code: "tree", message: "replace 失败：找不到节点 " + at }];
    if (!isRecord(next)) return [{ code: "tree", message: "replace 失败：node 必须是节点对象" }];
    if (next.id !== at) return [{ code: "tree", message: "replace 失败：with.id 必须等于 " + at }];
    if (this.collectionOwnerOf(at)) {
      return [
        { code: "collection", message: "replace 失败：集合生成的实例只能由数据更新（节点 " + at + "）" },
      ];
    }
    const issues = validateTree(next, (kind) => this.kindFields.get(kind));
    if (issues.length > 0) return issues;
    const seen = new Set<string>([at]);
    const frames: Array<{ node: Record<string, unknown>; exists: boolean }> = [{ node: next, exists: true }];
    while (frames.length > 0) {
      const cur = frames.pop()!;
      if (!Array.isArray(cur.node.layout)) continue;
      for (const rawChild of cur.node.layout) {
        if (!isRecord(rawChild) || typeof rawChild.id !== "string") continue;
        const cid = rawChild.id;
        if (seen.has(cid)) {
          issues.push({ code: "tree", message: "replace 失败：子树里 id 重复：" + cid });
          continue;
        }
        seen.add(cid);
        const existing = this.store.get(cid);
        if (existing) {
          if (!cur.exists) {
            issues.push({ code: "tree", message: "replace 失败：新子树不能引用已有节点 " + cid });
            continue;
          }
          if (existing.parent !== cur.node.id) {
            issues.push({ code: "tree", message: "replace 失败：不能借用其他位置的节点 " + cid });
            continue;
          }
          frames.push({ node: rawChild, exists: true });
        } else {
          frames.push({ node: rawChild, exists: false });
        }
      }
    }
    if (issues.length === 0) {
      for (const node of this.collectionNodesIn(next))
        issues.push(...this.collectionDataIssues(node, this.data));
      const known = new Set(this.store.nodes.keys());
      for (const nid of this.subtreeIds(next)) known.add(nid);
      issues.push(...this.referenceTreeIssues(next, known));
    }
    return issues;
  }

  private insertIssues(parent: Id, node: unknown, before?: Id): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const parentRec = this.store.get(parent);
    if (!parentRec) return [{ code: "tree", message: "insert 失败：找不到父节点 " + parent }];
    if (this.collectionOwnerOf(parent)) {
      return [{ code: "collection", message: "insert 失败：不能修改集合生成的子树（节点 " + parent + "）" }];
    }
    if (parentRec.node.collection) {
      return [{ code: "collection", message: "insert 失败：集合节点不能手动插入子节点（" + parent + "）" }];
    }
    if (!isRecord(node)) return [{ code: "tree", message: "insert 失败：node 必须是节点对象" }];
    if (before !== undefined) {
      const beforeRec = this.store.get(before);
      if (!beforeRec || beforeRec.parent !== parent) {
        return [{ code: "tree", message: "insert 失败：before 不是父节点的孩子 " + before }];
      }
    }
    issues.push(...validateTree(node, (kind) => this.kindFields.get(kind)));
    if (issues.length > 0) return issues;
    const seen = new Set<string>();
    const stack: unknown[] = [node];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!isRecord(cur) || typeof cur.id !== "string") continue;
      if (seen.has(cur.id) || this.store.get(cur.id)) {
        issues.push({ code: "tree", message: "insert 失败：节点已存在 " + cur.id });
        continue;
      }
      seen.add(cur.id);
      if (Array.isArray(cur.layout)) for (const child of cur.layout) stack.push(child);
    }
    if (issues.length === 0) {
      for (const collNode of this.collectionNodesIn(node))
        issues.push(...this.collectionDataIssues(collNode, this.data));
      const known = new Set(this.store.nodes.keys());
      for (const nid of this.subtreeIds(node)) known.add(nid);
      issues.push(...this.referenceTreeIssues(node, known));
    }
    return issues;
  }

  private removeIssues(at: Id): ValidationIssue[] {
    if (!this.store.get(at)) return [{ code: "tree", message: "remove 失败：找不到节点 " + at }];
    if (this.collectionOwnerOf(at)) {
      return [
        { code: "collection", message: "remove 失败：集合生成的实例只能由数据更新（节点 " + at + "）" },
      ];
    }
    return [];
  }

  private moveIssues(at: Id, parent: Id, order?: number, before?: Id): ValidationIssue[] {
    const rec = this.store.get(at);
    const next = this.store.get(parent);
    if (!rec) return [{ code: "move", message: "move 失败：找不到节点 " + at }];
    if (!next) return [{ code: "move", message: "move 失败：找不到新的父亲 " + parent }];
    if (this.collectionOwnerOf(at) || this.collectionOwnerOf(parent)) {
      return [{ code: "collection", message: "move 失败：不能手动移动集合生成的子树" }];
    }
    if (next.node.collection)
      return [{ code: "collection", message: "move 失败：不能把节点挪进集合节点 " + parent }];
    if (this.isUnder(parent, at)) return [{ code: "move", message: "move 失败：不能把节点挪进自己的子树" }];
    if (order !== undefined && !(Number.isInteger(order) && order >= 0)) {
      return [{ code: "move", message: "move 失败：order 必须是非负整数" }];
    }
    if (before !== undefined && before !== at) {
      const beforeRec = this.store.get(before);
      if (!beforeRec || beforeRec.parent !== parent) {
        return [{ code: "move", message: "move 失败：before 不是目标父亲的孩子 " + before }];
      }
    }
    return [];
  }

  /** 树里的集合节点（含模板里的嵌套集合）；用于装载/替换前的数据检查。 */
  private collectionNodesIn(root: unknown): Node[] {
    const out: Node[] = [];
    const seen = new WeakSet<object>();
    const stack: unknown[] = [root];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!isRecord(cur) || seen.has(cur)) continue;
      seen.add(cur);
      if (cur.collection && typeof cur.kind === "string" && typeof cur.id === "string")
        out.push(cur as unknown as Node);
      if (Array.isArray(cur.layout)) for (const child of cur.layout) stack.push(child);
      const coll = cur.collection;
      if (isRecord(coll) && isRecord(coll.templates))
        for (const tpl of Object.values(coll.templates)) stack.push(tpl);
    }
    return out;
  }

  /** 只看 collection 的数据形状、key 与模板选择；实例化和 DOM 仍由 expand 负责。 */
  private collectionDataIssues(node: Node, data: Record<string, unknown>): ValidationIssue[] {
    const coll = node.collection;
    if (!coll) return [];
    return this.collectionRawIssues(node, getPath(data, coll.source));
  }

  private collectionRawIssues(node: Node, raw: unknown, mapKeys?: Set<string>): ValidationIssue[] {
    const coll = node.collection;
    if (!coll) return [];
    const issues: ValidationIssue[] = [];
    const source = coll.source;
    const label = "（节点 " + node.id + "）";
    const names = Object.keys(coll.templates);
    const only = names.length === 1 ? names[0]! : null;
    const seen = new Set<string>();
    const checkTemplate = (item: Record<string, unknown>): void => {
      const wanted = coll.select ? String(item[coll.select] ?? "") : (only ?? "template");
      if (!coll.templates[wanted] && !only) {
        issues.push({ code: "collection", message: "集合模板不存在：" + source + " -> " + wanted + label });
      }
    };
    const checkKey = (item: Record<string, unknown>, index: number): void => {
      const rawKey = item[coll.key];
      if ((typeof rawKey !== "string" && typeof rawKey !== "number") || String(rawKey).length === 0) {
        issues.push({
          code: "collection",
          message: "集合 key 缺失：" + source + "[" + index + "] 的 " + coll.key + label,
        });
        return;
      }
      const key = String(rawKey);
      if (seen.has(key)) {
        issues.push({ code: "collection", message: "集合 key 重复：" + source + " -> " + key + label });
        return;
      }
      seen.add(key);
    };
    if (!coll.window && mapKeys && isRecord(raw)) {
      for (const key of mapKeys) {
        if (!Object.hasOwn(raw, key)) continue;
        checkTemplate(isRecord(raw[key]) ? (raw[key] as Record<string, unknown>) : {});
      }
      return issues;
    }
    if (coll.window) {
      if (Array.isArray(raw)) {
        issues.push({
          code: "collection",
          message: "窗口化集合的 source 必须是 { total, offset, items }，不能是数组：" + source + label,
        });
      } else if (
        raw !== null &&
        raw !== undefined &&
        typeof raw === "object" &&
        !Array.isArray(raw) &&
        !Array.isArray((raw as { items?: unknown }).items)
      ) {
        issues.push({
          code: "collection",
          message:
            "窗口化集合不支持 map 形态：source 应该是 { total, offset, items }，现在是对象但没有 items 数组：" +
            source +
            label,
        });
      }
      const items = isRecord(raw) && Array.isArray(raw.items) ? (raw.items as unknown[]) : [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!isRecord(item)) {
          issues.push({
            code: "collection",
            message: "集合 item 必须是对象：" + source + "[" + i + "]" + label,
          });
          continue;
        }
        checkKey(item, i);
        checkTemplate(item);
      }
    } else if (Array.isArray(raw)) {
      for (let i = 0; i < raw.length; i++) {
        const item = raw[i];
        if (!isRecord(item)) {
          issues.push({
            code: "collection",
            message: "集合 item 必须是对象：" + source + "[" + i + "]" + label,
          });
          continue;
        }
        checkKey(item, i);
        checkTemplate(item);
      }
    } else if (raw !== null && raw !== undefined && typeof raw === "object") {
      for (const item of Object.values(raw as Record<string, unknown>)) {
        checkTemplate(isRecord(item) ? item : {});
      }
    }
    return issues;
  }

  /** a11y 的 labelledBy / describedBy / controls / errormessage 与 tab.controls 的 IDREF 必须是现存节点 id（空格分隔）。 */
  private referenceNodeIssues(node: unknown, known: Set<string>): ValidationIssue[] {
    if (!isRecord(node)) return [];
    const issues: ValidationIssue[] = [];
    const check = (value: unknown, what: string): void => {
      if (typeof value !== "string" || value.length === 0) return;
      const refs = value.split(/\s+/).filter(Boolean);
      if (refs.length === 0) return;
      for (const ref of refs) {
        if (!known.has(ref)) {
          issues.push({
            code: "tree",
            message: what + " 引用的节点不存在：" + ref + "（节点 " + String(node.id) + "）",
          });
        }
      }
    };
    if (isRecord(node.a11y)) {
      check(node.a11y.labelledBy, "a11y.labelledBy");
      check(node.a11y.describedBy, "a11y.describedBy");
      check(node.a11y.controls, "a11y.controls");
      check(node.a11y.errormessage, "a11y.errormessage");
    }
    if (node.kind === "tab" && isRecord(node.settings)) check(node.settings.controls, "tab.controls");
    return issues;
  }

  private referenceTreeIssues(root: unknown, known: Set<string>): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const seen = new WeakSet<object>();
    const stack: unknown[] = [root];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!isRecord(cur) || seen.has(cur)) continue;
      seen.add(cur);
      issues.push(...this.referenceNodeIssues(cur, known));
      if (Array.isArray(cur.layout)) for (const child of cur.layout) stack.push(child);
    }
    return issues;
  }

  private subtreeIds(root: unknown): string[] {
    const ids: string[] = [];
    const stack: unknown[] = [root];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!isRecord(cur)) continue;
      if (typeof cur.id === "string") ids.push(cur.id);
      if (Array.isArray(cur.layout)) for (const child of cur.layout) stack.push(child);
    }
    return ids;
  }

  private dataIssues(patch: Record<string, unknown>): ValidationIssue[] {
    const bad = unsafeDataKey(patch);
    if (bad) return [{ code: "path", message: "data 路径不安全：" + bad }];
    const changed = collectPaths(patch);
    const affectedBindings: string[] = [];
    for (const p of changed) {
      for (const dataPath of this.bindIndex.keys()) {
        if (dataPath === p || dataPath.startsWith(p + ".") || p.startsWith(dataPath + ".")) {
          if (!affectedBindings.includes(dataPath)) affectedBindings.push(dataPath);
        }
      }
    }
    const affectedCollections: Id[] = [];
    for (const id of this.collections) {
      const rec = this.store.get(id);
      const coll = rec?.node.collection;
      if (!coll) continue;
      if (changed.some((p) => p === coll.source || p.startsWith(coll.source + "."))) {
        if (!affectedCollections.includes(id)) affectedCollections.push(id);
      }
    }
    if (affectedBindings.length === 0 && affectedCollections.length === 0) return [];
    const issues: ValidationIssue[] = [];
    for (const id of affectedCollections) {
      const rec = this.store.get(id);
      const coll = rec?.node.collection;
      if (!rec || !coll) continue;
      const sourceSegs = segsOf(coll.source);
      const replacedWhole = changed.some((p) => p === coll.source);
      const oldRaw = getPath(this.data, coll.source);
      // map 形态的单条更新只验证受影响 key，不能为了校验去浅拷五万条 map。
      if (!coll.window && !replacedWhole && isRecord(oldRaw)) {
        const keys = new Set<string>();
        for (const p of changed) {
          if (p.startsWith(coll.source + ".")) keys.add(p.slice(coll.source.length + 1).split(".")[0]!);
        }
        for (const key of keys) {
          const item = previewPath(this.data, patch, [...sourceSegs, key]);
          if (item === undefined || item === null) continue;
          const single: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
          Object.defineProperty(single, key, {
            value: item,
            enumerable: true,
            configurable: true,
            writable: true,
          });
          issues.push(...this.collectionRawIssues(rec.node, single, new Set([key])));
        }
        continue;
      }
      issues.push(...this.collectionRawIssues(rec.node, previewPath(this.data, patch, sourceSegs)));
    }
    const reported = new Set<string>();
    for (const dataPath of affectedBindings) {
      const ids = this.bindIndex.get(dataPath);
      if (!ids) continue;
      for (const id of ids) {
        const rec = this.store.get(id);
        const pairs = this.boundNodes.get(id);
        if (!rec || !pairs) continue;
        for (const pair of pairs) {
          const next = previewPath(this.data, patch, pair.pathSegs);
          if (
            !this.boundValueOk(rec.node.kind, pair.fieldSegs, next) &&
            !reported.has(id + ":" + pair.fieldSegs.join("."))
          ) {
            reported.add(id + ":" + pair.fieldSegs.join("."));
            issues.push({
              code: "settings",
              message:
                "绑定值类型不对：" + rec.node.kind + "." + pair.fieldSegs.join(".") + "（节点 " + id + "）",
            });
          }
        }
      }
    }
    return issues;
  }

  private focusIssues(at: Id): ValidationIssue[] {
    const rec = this.store.get(at);
    if (!rec) return [{ code: "tree", message: "focus 失败：找不到节点 " + at }];
    if (!rec.handle) return [{ code: "tree", message: "focus 失败：节点尚未挂载 " + at }];
    return [];
  }

  private scrollToIssues(at: Id, x: number, y: number): ValidationIssue[] {
    const rec = this.store.get(at);
    if (!rec) return [{ code: "tree", message: "scrollTo 失败：找不到节点 " + at }];
    if (!rec.handle) return [{ code: "tree", message: "scrollTo 失败：节点尚未挂载 " + at }];
    if (!Number.isFinite(x) || !Number.isFinite(y))
      return [{ code: "tree", message: "scrollTo 需要有限数字 x / y" }];
    return [];
  }

  private patchPreparation(
    rec: Rec,
    set: Record<string, unknown>,
    unset: string[] = [],
  ): { issues: ValidationIssue[]; candidate?: Record<string, unknown> } {
    const issues: ValidationIssue[] = [];
    const paths = [...Object.keys(set), ...unset];
    for (const path of paths) {
      const bad = unsafePathSegment(path);
      if (bad)
        return { issues: [{ code: "path", message: "patch 路径不安全：" + path + "（" + bad + "）" }] };
    }
    const patchable = new Set(["settings", "slot", "a11y", "class", "title", "hidden", "dir", "on"]);
    for (const path of paths) {
      const parts = path.split(".");
      if (!patchable.has(parts[0]!)) {
        issues.push({
          code: "tree",
          message: "patch 不能修改节点结构字段：" + path + "（节点 " + rec.node.id + "）",
        });
      } else if (parts[0] === "settings" && parts.length !== 2) {
        issues.push({
          code: "settings",
          message: "patch 只能直接写 settings 的顶层字段：" + path + "（节点 " + rec.node.id + "）",
        });
      }
    }
    if (issues.length > 0) return { issues };
    let candidate: Record<string, unknown>;
    try {
      candidate = JSON.parse(JSON.stringify(rec.node)) as Record<string, unknown>;
      for (const [path, value] of Object.entries(set)) setPath(candidate, path, value);
      for (const path of unset) setPath(candidate, path, null);
    } catch (error) {
      issues.push({ code: "path", message: "patch 路径不安全：" + String(error) });
      return { issues };
    }
    issues.push(
      ...validateNodeShallow(candidate, "节点 " + rec.node.id, (kind) => this.kindFields.get(kind)),
    );
    if (issues.length === 0)
      issues.push(...this.referenceTreeIssues(candidate, new Set(this.store.nodes.keys())));
    return { issues, candidate };
  }

  private messageIssues(msg: unknown): ValidationIssue[] {
    if (!isRecord(msg) || typeof msg.t !== "string") {
      return [{ code: "protocol", message: "消息必须是带 t 的对象" }];
    }
    const protocol = (message: string): ValidationIssue => ({ code: "protocol", message });
    switch (msg.t) {
      case "install":
        return this.installIssues(msg.doc);
      case "replace":
        if (typeof msg.at !== "string" || !isRecord(msg.node))
          return [protocol("replace 需要字符串 at 与节点 node")];
        return this.replaceIssues(msg.at, msg.node);
      case "insert":
        if (typeof msg.parent !== "string" || !isRecord(msg.node))
          return [protocol("insert 需要字符串 parent 与节点 node")];
        if (msg.before !== undefined && typeof msg.before !== "string")
          return [protocol("insert.before 必须是字符串")];
        return this.insertIssues(msg.parent, msg.node, msg.before);
      case "patch":
        if (typeof msg.at !== "string" || !isRecord(msg.set))
          return [protocol("patch 需要字符串 at 与对象 set")];
        if (
          msg.unset !== undefined &&
          (!Array.isArray(msg.unset) || !msg.unset.every((p) => typeof p === "string"))
        )
          return [protocol("patch.unset 必须是字符串数组")];
        {
          const rec = this.store.get(msg.at);
          if (!rec) return [{ code: "tree", message: "patch 失败：找不到节点 " + msg.at }];
          const prep = this.patchPreparation(rec, msg.set, (msg.unset as string[] | undefined) ?? []);
          return prep.issues;
        }
      case "remove":
        if (typeof msg.at !== "string") return [protocol("remove 需要字符串 at")];
        return this.removeIssues(msg.at);
      case "move":
        if (typeof msg.at !== "string" || typeof msg.parent !== "string")
          return [protocol("move 需要字符串 at 与 parent")];
        if (msg.order !== undefined && typeof msg.order !== "number")
          return [protocol("move.order 必须是数字")];
        if (msg.before !== undefined && typeof msg.before !== "string")
          return [protocol("move.before 必须是字符串")];
        return this.moveIssues(msg.at, msg.parent, msg.order as number | undefined, msg.before);
      case "data":
        if (!isRecord(msg.patch)) return [protocol("data 需要对象 patch")];
        return this.dataIssues(msg.patch);
      case "activate":
        if (typeof msg.page !== "string") return [protocol("activate 需要字符串 page")];
        if (!this.store.get(msg.page))
          return [{ code: "page", message: "activate 失败：找不到页面 " + msg.page }];
        return this.pageIds.has(msg.page)
          ? []
          : [{ code: "page", message: "activate 失败：页面未在 pages 声明 " + msg.page }];
      case "focus":
        if (typeof msg.at !== "string") return [protocol("focus 需要字符串 at")];
        return this.focusIssues(msg.at);
      case "scrollTo":
        if (typeof msg.at !== "string") return [protocol("scrollTo 需要字符串 at")];
        if (
          typeof msg.x !== "number" ||
          typeof msg.y !== "number" ||
          !Number.isFinite(msg.x) ||
          !Number.isFinite(msg.y)
        )
          return [protocol("scrollTo 需要有限数字 x / y")];
        return this.scrollToIssues(msg.at, msg.x, msg.y);
      default:
        return [protocol("未知的消息类型：" + msg.t)];
    }
  }

  // ---------- 装载 ----------

  install(doc: TreeDocument): void {
    const issues = this.installIssues(doc);
    if (issues.length > 0) return this.reportIssues(issues);
    this.teardownCurrent();
    this.store.clear();
    this.collState.clear();
    this.instanceMeta.clear();
    this.collections.clear();
    this.bindIndex.clear();
    this.boundNodes.clear();
    this.pageStates.clear();
    this.data = (doc.data ?? {}) as Record<string, unknown>;
    this.pageIds = new Set((doc.pages ?? []).map((p) => p.id));
    this.activePage = doc.active ? doc.active : null;

    this.build(doc.root, null);
    const rootRec = this.store.must(doc.root.id);

    this.host.clear(this.container);
    this.renderer.ensureTree(rootRec, (r) => this.isParked(r.node.id));
    this.host.insert(this.container, rootRec.handle!.el, null);
    rootRec.attached = true;
    this.attachTree(rootRec);
    this.expandAllUnder(doc.root.id);
    this.notifyMounted(rootRec);
  }

  /**
   * 分块装载：和 install 结果一样，但每挂 chunkSize 个节点就让出一次主线程。
   * 用于"一次性挂一个很大的树"会卡住页面的场景。
   * 集合的展开仍在最后同步做——大列表请用窗口化。
   */
  async installChunked(
    doc: TreeDocument,
    opts: { chunkSize?: number; schedule?: () => Promise<void> } = {},
  ): Promise<void> {
    const issues = this.installIssues(doc);
    if (issues.length > 0) return this.reportIssues(issues);
    const chunk = opts.chunkSize ?? 500;
    const yieldNow = opts.schedule ?? (() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    this.teardownCurrent();
    this.store.clear();
    this.collState.clear();
    this.instanceMeta.clear();
    this.collections.clear();
    this.bindIndex.clear();
    this.boundNodes.clear();
    this.pageStates.clear();
    this.data = (doc.data ?? {}) as Record<string, unknown>;
    this.pageIds = new Set((doc.pages ?? []).map((p) => p.id));
    this.activePage = doc.active ? doc.active : null;

    this.build(doc.root, null);
    const rootRec = this.store.must(doc.root.id);
    this.host.clear(this.container);

    const stack: Rec[] = [rootRec];
    let n = 0;
    while (stack.length > 0) {
      const rec = stack.pop()!;
      if (this.isParked(rec.node.id)) continue;
      this.renderer.ensureNode(rec);

      if (rec.parent === null) {
        this.host.insert(this.container, rec.handle!.el, null);
        rec.attached = true;
      } else {
        const parent = this.store.must(rec.parent);
        if (parent.handle && !rec.attached) {
          this.host.insert(parent.handle.container, rec.handle!.el, null);
          rec.attached = true;
        }
      }

      for (let i = rec.children.length - 1; i >= 0; i--) stack.push(this.store.must(rec.children[i]!));

      if (++n % chunk === 0) await yieldNow();
    }

    // 全部挂上去之后再统一排序（顺序对了就不用动 DOM）
    this.store.walk(rootRec.node.id, (rec) => {
      if (rec.handle) this.renderer.reconcile(rec);
    });
    this.expandAllUnder(doc.root.id);
    this.notifyMounted(rootRec);
  }

  private isParked(id: Id): boolean {
    return this.pageIds.has(id) && id !== this.activePage;
  }

  /**
   * 整树重装前先把旧树真正卸掉：组件的 destroy 钩子要靠这条路径，
   * 直接 store.clear() 会把组件自己申请的资源漏掉。
   * 这里的异常已经被 Renderer 隔离，不会挡住装载。
   */
  private teardownCurrent(): void {
    for (const rec of this.store.nodes.values()) {
      if (rec.parent === null && rec.handle) this.renderer.unmount(rec);
    }
    // 兜底：上一次装载中途失败时，可能有句柄挂在非根节点上
    for (const rec of this.store.nodes.values()) {
      if (rec.handle) this.renderer.unmount(rec);
    }
  }

  /** 没写 order 的节点，按它在 layout 里的位置当 10 / 20 / 30… */
  private normalizeOrder(node: Node, layoutIndex: number): number {
    return typeof node.order === "number" ? node.order : (layoutIndex + 1) * 10;
  }

  /** 校验节点字段与它的 collection 模板；返回是否没有新的契约问题。 */
  private validateNodeFields(node: Node): boolean {
    let ok = true;
    for (const issue of validateNodeShallow(node, "节点 " + node.id, (kind) => this.kindFields.get(kind))) {
      this.fault(issue.code, issue.message);
      ok = false;
    }
    const collection = (node as { collection?: unknown }).collection;
    if (collection !== null && typeof collection === "object" && !Array.isArray(collection)) {
      const templates = (collection as { templates?: unknown }).templates;
      if (templates !== null && typeof templates === "object" && !Array.isArray(templates)) {
        for (const template of Object.values(templates as Record<string, unknown>)) {
          for (const issue of validateTree(template, (kind) => this.kindFields.get(kind), true)) {
            this.fault(issue.code, issue.message);
            ok = false;
          }
        }
      }
    }
    return ok;
  }

  private boundValueOk(kind: string, fieldSegs: string[], value: unknown): boolean {
    const fields = this.kindFields.get(kind);
    if (!fields) return true;
    if (fieldSegs.length !== 1) return false;
    const want = fields[fieldSegs[0]!];
    if (!want) return false;
    return value === undefined || value === null || settingValueOk(want, value);
  }

  /** 建一个节点自己的记录：重复 id、超深、契约问题都在这里处理 */
  private admit(
    node: Node,
    parent: Id | null,
    depth: number,
    layoutIndex: number,
  ): { rec: Rec; fresh: boolean } {
    const order = this.normalizeOrder(node, layoutIndex);
    if (depth > this.maxDepth) {
      this.fault("tree", "树太深了（超过 " + this.maxDepth + " 层），节点 " + node.id + " 下面的不再展开");
      // 自己还是挂上去，只是不再往下走
      return { rec: this.store.add({ ...node, order, layout: [] }, parent, layoutIndex), fresh: false };
    }
    const dup = this.store.get(node.id);
    if (dup) {
      this.fault("tree", "重复的节点 id：" + node.id);
      return { rec: dup, fresh: false };
    }
    if (!this.kinds[node.kind]) this.fault("kind", "未知 kind：" + node.kind + "（节点 " + node.id + "）");
    this.validateNodeFields(node);

    const rec = this.store.add(
      {
        ...node,
        order,
        layout: node.layout ? [...node.layout] : [],
      },
      parent,
      layoutIndex,
    );
    this.registerBinds(rec);
    if (node.collection) {
      this.collections.add(node.id);
      return { rec, fresh: true };
    }
    return { rec, fresh: true };
  }

  /** 显式栈建树：深树不再依赖调用栈 */
  private build(node: Node, parent: Id | null, depth = 0, layoutIndex = 0): Rec {
    const root = this.admit(node, parent, depth, layoutIndex);
    const stack: Array<{ rec: Rec; depth: number }> = [];
    const pushChildren = (rec: Rec, d: number): void => {
      if (rec.node.collection) return;
      const children = rec.node.layout ?? [];
      const frames: Array<{ rec: Rec; depth: number }> = [];
      for (let i = 0; i < children.length; i++) {
        const admitted = this.admit(children[i]!, rec.node.id, d + 1, i);
        if (admitted.fresh) frames.push({ rec: admitted.rec, depth: d + 1 });
      }
      // 逆序压栈，弹出来就是 layout 顺序（深度优先）
      for (let i = frames.length - 1; i >= 0; i--) stack.push(frames[i]!);
    };
    if (root.fresh) pushChildren(root.rec, depth);
    while (stack.length > 0) {
      const frame = stack.pop()!;
      pushChildren(frame.rec, frame.depth);
    }
    return root.rec;
  }

  /** 登记节点上的静态 bind（模板实例的 bind 不在这条路上，见 cloneNode） */
  private registerBinds(rec: Rec): void {
    const bind = rec.node.bind;
    if (!bind || Object.keys(bind).length === 0) return;
    const pairs: Bound[] = [];
    const fields = this.kindFields.get(rec.node.kind);
    for (const [field, dataPath] of Object.entries(bind)) {
      const bad = unsafePathSegment(field) ?? unsafePathSegment(dataPath);
      if (bad || dataPath.startsWith("item.")) continue;
      if (fields && (field.includes(".") || !Object.hasOwn(fields, field))) continue;
      pairs.push({ nodeId: rec.node.id, fieldSegs: segsOf(field), pathSegs: segsOf(dataPath) });
      let set = this.bindIndex.get(dataPath);
      if (!set) {
        set = new Set();
        this.bindIndex.set(dataPath, set);
      }
      set.add(rec.node.id);
    }
    if (pairs.length === 0) return;
    this.boundNodes.set(rec.node.id, pairs);
    this.applyBinds(rec);
  }

  private unregisterBinds(id: Id): void {
    const pairs = this.boundNodes.get(id);
    if (!pairs) return;
    for (const { pathSegs } of pairs) {
      const dataPath = pathSegs.join(".");
      const set = this.bindIndex.get(dataPath);
      if (!set) continue;
      set.delete(id);
      if (set.size === 0) this.bindIndex.delete(dataPath);
    }
    this.boundNodes.delete(id);
  }

  /** 把数据写进节点的 settings */
  private applyBinds(rec: Rec): boolean {
    const pairs = this.boundNodes.get(rec.node.id);
    if (!pairs) return false;
    let changed = false;
    const settings = { ...(rec.node.settings ?? {}) };
    for (const { fieldSegs, pathSegs } of pairs) {
      const next = getSegs(this.data, pathSegs);
      if (sameValue(getSegs(settings, fieldSegs), next)) continue;
      if (!this.boundValueOk(rec.node.kind, fieldSegs, next)) {
        this.fault(
          "settings",
          "绑定值类型不对：" + rec.node.kind + "." + fieldSegs.join(".") + "（节点 " + rec.node.id + "）",
        );
        return false;
      }
      setSegs(settings, fieldSegs, next);
      changed = true;
    }
    if (!changed) return false;
    rec.node.settings = settings;
    this.renderer.patchNode(rec);
    return true;
  }

  /** 把某个节点下面还没建的子树补建出来（惰性挂载用） */
  private buildDeeper(rec: Rec): void {
    const children = rec.node.layout ?? [];
    for (let i = 0; i < children.length; i++) {
      const child = children[i]!;
      if (!this.store.get(child.id)) this.build(child, rec.node.id, this.depthOf(rec.node.id), i);
    }
  }

  /** 从某个节点开始，把已建好的句柄按顺序塞进 DOM（显式栈，后序 reconcile） */
  private attachTree(rec: Rec): void {
    type Frame = { rec: Rec; phase: 0 | 1 };
    const stack: Frame[] = [{ rec, phase: 0 }];
    while (stack.length > 0) {
      const frame = stack.pop()!;
      const cur = frame.rec;
      if (frame.phase === 0) {
        if (!cur.handle) continue;
        if (this.isParked(cur.node.id)) continue;
        if (cur.parent !== null) {
          const p = this.store.must(cur.parent);
          if (p.handle && !cur.attached) {
            this.host.insert(p.handle.container, cur.handle.el, null);
            cur.attached = true;
          }
        }
        stack.push({ rec: cur, phase: 1 });
        for (let i = cur.children.length - 1; i >= 0; i--) {
          const child = this.store.get(cur.children[i]!);
          if (child) stack.push({ rec: child, phase: 0 });
        }
        continue;
      }
      this.renderer.reconcile(cur);
    }
  }

  /** 通知已挂到 DOM 的节点触发幂等的 mounted 钩子（复合组件/模态初始焦点）。 */
  private notifyMounted(root: Rec): void {
    this.store.walk(root.node.id, (rec) => {
      if (rec.handle && rec.attached) this.renderer.mounted(rec);
    });
  }

  // ---------- 四种更新 ----------

  /** 局部树 / 单节点：让 at 这棵子树等价于 next，但 at 自己的身份和元素保留 */
  replace(at: Id, next: Node, layoutIndex?: number): void {
    const issues = this.replaceIssues(at, next);
    if (issues.length > 0) return this.reportIssues(issues);
    this.replaceChecked(at, next, layoutIndex);
    const rec = this.store.get(at);
    if (rec) this.notifyMounted(rec);
  }

  /** 已由 replace 的前置检查覆盖整棵子树；这里只做结构更新，可递归调用。 */
  private replaceChecked(at: Id, next: Node, layoutIndex?: number): void {
    const rec = this.store.get(at);
    if (!rec) return this.fault("tree", "replace 失败：找不到节点 " + at);
    const index = layoutIndex ?? rec.layoutIndex;
    rec.layoutIndex = index;

    // kind 一变，元素就得重造——不能拿 span 去当 button 用
    const kindChanged = rec.node.kind !== next.kind;
    if (kindChanged) this.renderer.unmount(rec);

    this.unregisterBinds(at);
    // collection 配置换了就从数据重新展开，旧的实例状态不能继续沿用。
    if (rec.node.collection) {
      this.collections.delete(at);
      this.collState.delete(at);
    }
    rec.node = {
      ...next,
      order: this.normalizeOrder(next, index),
      layout: next.layout ? [...next.layout] : [],
    };
    if (rec.node.collection) {
      this.collections.add(at);
      this.collState.delete(at);
    }
    this.registerBinds(rec);
    if (!kindChanged) this.renderer.patchNode(rec);

    const desired = next.layout ?? [];
    const before = rec.children.slice();
    const keep = new Set<Id>();

    for (let i = 0; i < desired.length; i++) {
      const child = desired[i]!;
      if (this.store.get(child.id)) {
        keep.add(child.id);
        this.replaceChecked(child.id, child, i);
      } else {
        const r = this.build(child, at, 0, i);
        keep.add(child.id);
        this.renderer.ensureTree(r);
        this.attachTree(r);
      }
    }
    for (const cid of before) if (!keep.has(cid)) this.removeSubtree(cid);

    this.store.sort(rec);
    if (kindChanged) {
      this.renderer.ensureTree(rec);
      this.attachTree(rec);
    }
    this.renderer.reconcile(rec);
    if (rec.node.collection) this.expand(rec);
  }

  /**
   * 在 parent 下插入一棵新子树；before 指定插在哪个兄弟前面。
   * 用于挂载后的 Handle.add / insertBefore。
   */
  insert(parent: Id, node: Node, before?: Id): void {
    const issues = this.insertIssues(parent, node, before);
    if (issues.length > 0) return this.reportIssues(issues);
    const parentRec = this.store.get(parent);
    if (!parentRec) return this.fault("tree", "insert 失败：找不到父节点 " + parent);
    if (parentRec.node.collection) {
      return this.fault("collection", "insert 失败：集合节点不能手动插入子节点（" + parent + "）");
    }
    if (this.store.get(node.id)) {
      return this.fault("tree", "insert 失败：节点已存在 " + node.id);
    }
    if (before !== undefined) {
      const beforeRec = this.store.get(before);
      if (!beforeRec || beforeRec.parent !== parent) {
        return this.fault("tree", "insert 失败：before 不是父节点的孩子 " + before);
      }
    }
    const index =
      before !== undefined ? Math.max(0, parentRec.children.indexOf(before)) : parentRec.children.length;
    const entry = before !== undefined ? 0 : this.nextOrder(parentRec);
    const rec = this.build({ ...node, order: entry }, parent, 0, index);
    this.renderer.ensureTree(rec);
    this.attachTree(rec);
    this.store.sort(parentRec);
    if (before !== undefined) {
      const rest = parentRec.children.filter((id) => id !== rec.node.id);
      const at = rest.indexOf(before);
      rest.splice(at < 0 ? rest.length : at, 0, rec.node.id);
      parentRec.children = rest;
      parentRec.children.forEach((id, index) => {
        this.store.must(id).node.order = (index + 1) * 10;
      });
    }
    this.renderer.reconcile(parentRec);
    this.expandAllUnder(rec.node.id);
    this.notifyMounted(rec);
  }

  /** 改节点自己：settings/class/a11y/slot 这些 */
  patch(at: Id, set: Record<string, unknown>, unset: string[] = []): void {
    const rec = this.store.get(at);
    if (!rec) return this.fault("tree", "patch 失败：找不到节点 " + at);
    const prep = this.patchPreparation(rec, set, unset);
    if (prep.issues.length > 0) return this.reportIssues(prep.issues);
    const target = rec.node as unknown as Record<string, unknown>;
    let changed = false;
    for (const [p, v] of Object.entries(set)) {
      if (sameValue(getPath(target, p), v)) continue;
      setPath(target, p, v);
      changed = true;
    }
    for (const p of unset) {
      if (getPath(target, p) === null) continue;
      setPath(target, p, null);
      changed = true;
    }
    if (changed) this.renderer.patchNode(rec);
  }

  remove(at: Id): void {
    const issues = this.removeIssues(at);
    if (issues.length > 0) return this.reportIssues(issues);
    this.removeSubtree(at);
  }

  /** 把节点挪到另一个父亲下面（浏览器是搬元素，不是重建） */
  move(at: Id, parent: Id, order?: number, before?: Id): void {
    const issues = this.moveIssues(at, parent, order, before);
    if (issues.length > 0) return this.reportIssues(issues);
    const rec = this.store.get(at);
    const next = this.store.get(parent);
    if (!rec) return this.fault("move", "move 失败：找不到节点 " + at);
    if (!next) return this.fault("move", "move 失败：找不到新的父亲 " + parent);
    if (this.isUnder(parent, at)) return this.fault("move", "move 失败：不能把节点挪进自己的子树");
    if (before !== undefined && before !== at) {
      const beforeRec = this.store.get(before);
      if (!beforeRec || beforeRec.parent !== parent) {
        return this.fault("move", "move 失败：before 不是目标父亲的孩子 " + before);
      }
    }

    const oldParent = rec.parent === null ? null : this.store.get(rec.parent);
    if (oldParent) oldParent.children = oldParent.children.filter((c) => c !== at);

    rec.parent = parent;
    rec.node.order = order ?? this.nextOrder(next);
    rec.layoutIndex = next.children.length;
    next.children.push(at);
    this.store.sort(next);
    if (before !== undefined && before !== at) {
      const rest = next.children.filter((id) => id !== at);
      const index = rest.indexOf(before);
      rest.splice(index < 0 ? rest.length : index, 0, at);
      next.children = rest;
      next.children.forEach((id, i) => {
        this.store.must(id).node.order = (i + 1) * 10;
      });
    }
    if (oldParent) this.store.sort(oldParent);

    this.renderer.ensureTree(rec);
    rec.attached = false; // 让它在新的父亲里重新落位
    this.attachTree(rec);
    if (oldParent) this.renderer.reconcile(oldParent);
    this.renderer.reconcile(next);
    this.notifyMounted(rec);
  }

  /** 集合生成的实例及后代只能由 collection 数据管理。 */
  private collectionOwnerOf(id: Id): Rec | null {
    let rec = this.store.get(id);
    while (rec && rec.parent !== null) {
      const parent = this.store.get(rec.parent);
      if (parent?.node.collection) return parent;
      rec = parent;
    }
    return null;
  }

  private isUnder(id: Id, ancestor: Id): boolean {
    let cur: Id | null = id;
    while (cur) {
      if (cur === ancestor) return true;
      cur = this.store.get(cur)?.parent ?? null;
    }
    return false;
  }

  private nextOrder(parent: Rec): number {
    let max = 0;
    for (const cid of parent.children) max = Math.max(max, this.store.must(cid).node.order ?? 0);
    return max + 10;
  }

  /** 数据更新：只发数据，引擎自己找到归属节点、重算那部分 */
  applyData(patch: Record<string, unknown>): void {
    const issues = this.dataIssues(patch);
    if (issues.length > 0) return this.reportIssues(issues);
    mergePatchInPlace(this.data, patch);
    const changed = collectPaths(patch);
    for (const id of this.collections) {
      const rec = this.store.get(id);
      if (!rec || !rec.handle) continue;
      const coll = rec.node.collection!;
      const source = coll.source;
      const affected = changed.filter((p) => p === source || p.startsWith(source + "."));
      if (affected.length === 0) continue;

      const raw = getPath(this.data, source);
      const isMap = !coll.window && raw !== null && typeof raw === "object" && !Array.isArray(raw);
      const replacedWhole = affected.some((p) => p === source);
      if (isMap && !replacedWhole) {
        const keys = new Set<string>();
        for (const p of affected) keys.add(p.slice(source.length + 1).split(".")[0]!);
        if (this.refreshKeys(rec, keys)) continue;
      }
      this.expand(rec);
    }
    for (const p of changed) {
      for (const [dataPath, ids] of this.bindIndex) {
        if (dataPath === p || dataPath.startsWith(p + ".") || p.startsWith(dataPath + ".")) {
          for (const id of ids) {
            const rec = this.store.get(id);
            if (rec) this.applyBinds(rec);
          }
        }
      }
    }
  }

  // ---------- 路由 ----------

  activate(pageId: Id): void {
    if (this.activePage === pageId) return;
    const page = this.store.get(pageId);
    if (!page) return this.fault("page", "activate 失败：找不到页面 " + pageId);
    if (!this.pageIds.has(pageId)) return this.fault("page", "activate 失败：页面未在 pages 声明 " + pageId);

    if (this.activePage) {
      const cur = this.store.get(this.activePage);
      if (cur) {
        this.pageStates.set(this.activePage, this.captureState(cur));
        this.renderer.detach(cur);
      }
    }
    this.activePage = pageId;

    this.buildDeeper(page);
    this.renderer.ensureTree(page);
    this.attachTree(page);
    if (page.parent !== null) {
      const p = this.store.must(page.parent);
      this.attachTree(p);
    }
    this.expandAllUnder(pageId);
    this.notifyMounted(page);

    const saved = this.pageStates.get(pageId);
    if (saved) this.restoreState(saved);

    // 收起来的页面不能无限留，超了就把最老的那个真销毁
    while (this.pageStates.size > this.maxParked) {
      const oldest = this.pageStates.keys().next().value as Id;
      const rec = this.store.get(oldest);
      if (rec && oldest !== pageId) this.renderer.unmount(rec);
      this.pageStates.delete(oldest);
    }
  }

  /** 应用层要求把焦点给某个节点（复合 kind 优先内部 focusTarget）。 */
  focus(at: Id): void {
    const issues = this.focusIssues(at);
    if (issues.length > 0) return this.reportIssues(issues);
    const h = this.store.get(at)!.handle!;
    this.host.focus?.(h.parts.focusTarget ?? h.el);
  }

  /** 应用层要求滚动某个节点。 */
  scrollTo(at: Id, x: number, y: number): void {
    const issues = this.scrollToIssues(at, x, y);
    if (issues.length > 0) return this.reportIssues(issues);
    const h = this.store.get(at)!.handle!;
    this.host.setScroll?.(h.el, x, y);
  }

  /**
   * 摘下来之前，把这一页的焦点和滚动位置记下来。
   * 只问声明了 slot.scroll 的节点——对每个元素都读一次 scrollTop 会强制布局。
   */
  private captureState(root: Rec): PageState {
    const active = this.host.activeElement?.() ?? null;
    let focus: PageFocus | null = null;
    const scrolls: Array<[Id, { x: number; y: number }]> = [];
    this.store.walk(root.node.id, (rec) => {
      if (!rec.handle) return;
      if (active && (rec.handle.el === active || this.host.contains?.(rec.handle.el, active) === true)) {
        focus = { nodeId: rec.node.id, element: active };
      }
      if (rec.node.slot?.scroll && this.host.scrollOf)
        scrolls.push([rec.node.id, this.host.scrollOf(rec.handle.el)]);
    });
    return { focus, scrolls };
  }

  private restoreState(state: PageState): void {
    for (const [id, pos] of state.scrolls) {
      const rec = this.store.get(id);
      if (rec?.handle) this.host.setScroll?.(rec.handle.el, pos.x, pos.y);
    }
    if (state.focus) {
      const rec = this.store.get(state.focus.nodeId);
      if (rec?.handle) {
        const element = state.focus.element;
        const connected = this.host.isConnected?.(element) ?? true;
        this.host.focus?.(connected ? element : (rec.handle.parts.focusTarget ?? rec.handle.el));
      }
    }
  }

  // ---------- 事件 ----------

  /** 最近一层拥有该节点的集合实例；不在任何实例里就是 undefined。 */
  private eventIdentity(nodeId: Id): EventIdentity | undefined {
    let rec = this.store.get(nodeId);
    while (rec) {
      const meta = this.instanceMeta.get(rec.node.id);
      if (meta) return meta;
      rec = rec.parent === null ? undefined : this.store.get(rec.parent);
    }
    return undefined;
  }

  /** 返回 true 表示应用要求 preventDefault（宿主据此阻止原始事件） */
  dispatch(nodeId: Id, type: string, value?: string, payload?: EventPayload): boolean {
    const targetId = nodeId;
    // 标签页的方向键漫游：只在 role=tab（或 tab kind）上生效，移动焦点后按一次点击交给应用激活
    if (
      type === "keydown" &&
      (value === "ArrowRight" || value === "ArrowLeft" || value === "Home" || value === "End") &&
      this.moveRovingTab(nodeId, value)
    ) {
      return false;
    }
    const identity = this.eventIdentity(targetId);
    let cur = this.store.get(nodeId);
    let prevented = false;
    const bubbles = !OWN_TARGET_ONLY_EVENTS.has(type);
    while (cur) {
      const raw = cur.node.on?.[type as keyof NonNullable<Node["on"]>];
      if (raw) {
        const spec = typeof raw === "string" ? { action: raw, prevent: undefined, stop: undefined } : raw;
        const handlerId = cur.node.id;
        const event: EventMessage = {
          nodeId: handlerId,
          targetId,
          ...(identity ? { collectionId: identity.collectionId, itemKey: identity.itemKey } : {}),
          type,
          action: spec.action,
          ...(value !== undefined ? { value } : {}),
          ...(spec.prevent !== undefined ? { prevent: spec.prevent } : {}),
          ...(payload !== undefined ? { payload } : {}),
        };
        this.opts.onEvent?.(event);
        this.emit({
          t: "event",
          ...event,
        });
        if (spec.prevent === true) prevented = true;
        if (spec.stop === true) break;
      }
      if (!bubbles) break;
      cur = cur.parent ? this.store.get(cur.parent) : undefined;
    }
    return prevented;
  }

  /** 兄弟里找 role=tab 的节点，按方向键移动焦点并触发它的 click（自动激活） */
  private moveRovingTab(nodeId: Id, key: string): boolean {
    const rec = this.store.get(nodeId);
    if (!rec) return false;
    const isTab = (id: Id): boolean => {
      const r = this.store.get(id);
      return Boolean(r && (r.node.kind === "tab" || r.node.a11y?.role === "tab"));
    };
    if (!isTab(nodeId) || rec.parent === null) return false;
    const parent = this.store.must(rec.parent);
    const tabs = parent.children.filter((id) => isTab(id));
    if (tabs.length < 2) return false;
    const index = tabs.indexOf(nodeId);
    if (index < 0) return false;
    const size = tabs.length;
    const next =
      key === "ArrowRight"
        ? (index + 1) % size
        : key === "ArrowLeft"
          ? (index - 1 + size) % size
          : key === "Home"
            ? 0
            : size - 1;
    const target = this.store.must(tabs[next]!);
    if (target.handle) this.host.focus?.(target.handle.el);
    this.dispatch(target.node.id, "click");
    return true;
  }

  /** 窗口大小变了：把所有滚动节点重新报一遍 */
  reportAllGeometry(): void {
    for (const rec of this.store.nodes.values()) {
      if (rec.handle && rec.node.slot?.scroll) this.reportGeometry(rec.node.id);
    }
  }

  private depthOf(id: Id): number {
    let n = 0;
    let cur: Id | null = id;
    while (cur) {
      n++;
      cur = this.store.get(cur)?.parent ?? null;
    }
    return n;
  }

  /** 把某个节点的滚动位置和尺寸报出去（滚动/尺寸变化时由宿主调） */
  reportGeometry(nodeId: Id): void {
    const rec = this.store.get(nodeId);
    if (!rec?.handle) return;
    const el = rec.handle.el;
    const scroll = this.host.scrollOf?.(el) ?? { x: 0, y: 0 };
    const size = this.host.size?.(el) ?? { width: 0, height: 0 };
    this.emit({ t: "geometry", nodeId, x: scroll.x, y: scroll.y, width: size.width, height: size.height });
  }

  /**
   * 视口尺寸变化：报给外面。服务端 SDK 看不到 window，响应式分叉只能靠这条。
   * 和 geometry 一样是旁路消息，不推进版本、不计入 messages。
   */
  reportViewport(v: { width: number; height: number; dpr?: number }): void {
    const width = Number(v.width);
    const height = Number(v.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
    const dpr = Number(v.dpr);
    this.emit({
      t: "viewport",
      width,
      height,
      dpr: Number.isFinite(dpr) && dpr > 0 ? dpr : 1,
      orientation: width > height ? "landscape" : "portrait",
    });
  }

  node(id: Id): Node | undefined {
    return this.store.get(id)?.node;
  }

  get currentPage(): Id | null {
    return this.activePage;
  }

  /** 最近一次更新实际动了多少个节点 */
  get stats(): { created: number; patched: number; removed: number } {
    return { ...this.renderer.counts };
  }

  // ---------- 协议 ----------

  /** 当前版本号：每收到并应用一条消息 +1 */
  version = 0;

  /**
   * 累计计数：不随 install 清零。
   * 回退率 = resyncs / messages；faults.byCode 能看出是哪一类错误在涨。
   */
  readonly counters: {
    messages: number;
    faults: number;
    resyncs: number;
    byCode: Partial<Record<FaultCode, number>>;
  } = { messages: 0, faults: 0, resyncs: 0, byCode: {} };

  private outbound: Array<(m: OutboundMessage) => void> = [];

  /** 订阅引擎发出去的消息（版本/事件/出错/要求重来） */
  onOutbound(cb: (m: OutboundMessage) => void): () => void {
    this.outbound.push(cb);
    return () => {
      this.outbound = this.outbound.filter((x) => x !== cb);
    };
  }

  private emit(m: OutboundMessage): void {
    for (const cb of this.outbound) cb(m);
  }

  /**
   * 收一条消息并应用。
   * 版本对不上就不应用——让外面按「我现在是第几版」重发（回退阶梯的第一级）。
   */
  receive(msg: InboundMessage): void {
    this.counters.messages++;
    const raw = msg as unknown as Record<string, unknown>;
    if (!isRecord(raw)) {
      this.fault("protocol", "消息必须是对象");
      return;
    }
    if (raw.base !== undefined && (typeof raw.base !== "number" || !Number.isFinite(raw.base))) {
      this.fault("protocol", "base 必须是有限数字");
      return;
    }
    if (typeof raw.base === "number" && raw.base !== this.version) {
      this.counters.resyncs++;
      this.emit({ t: "resync", expect: this.version });
      this.fault("stale", "版本对不上：消息基于 " + raw.base + "，引擎在 " + this.version);
      return;
    }
    const issues = this.messageIssues(raw);
    if (issues.length > 0) {
      if (typeof raw.base === "number") {
        this.counters.resyncs++;
        this.emit({ t: "resync", expect: this.version });
      }
      this.reportIssues(issues);
      return;
    }
    this.renderer.resetCounts();
    const before = this.version;
    // 单条消息里的意外异常（组件、宿主、内部不一致）不许冲出 receive：
    // 记 fault(runtime)，版本不推进——外面按 base 重发即可。
    try {
      switch (msg.t) {
        case "install":
          this.install(msg.doc);
          break;
        case "replace":
          this.replace(msg.at, msg.node);
          break;
        case "insert":
          this.insert(msg.parent, msg.node, msg.before);
          break;
        case "patch":
          this.patch(msg.at, msg.set, msg.unset ?? []);
          break;
        case "remove":
          this.remove(msg.at);
          break;
        case "move":
          this.move(msg.at, msg.parent, msg.order, msg.before);
          break;
        case "data":
          this.applyData(msg.patch);
          break;
        case "activate":
          this.activate(msg.page);
          break;
        case "focus":
          this.focus(msg.at);
          break;
        case "scrollTo":
          this.scrollTo(msg.at, msg.x, msg.y);
          break;
      }
    } catch (error) {
      this.fault(
        "runtime",
        "消息 " +
          msg.t +
          " 应用失败：" +
          (error instanceof Error ? error.message : String(error)) +
          "；版本仍是 " +
          before,
      );
      return;
    }
    this.version = msg.t === "install" ? 1 : before + 1;
    this.emit({ t: "version", v: this.version });
  }

  // ---------- 集合展开 ----------

  /** 展开这棵子树里所有集合（不要求已经有元素，新建实例用） */
  private expandNested(id: Id): void {
    this.store.walk(id, (rec) => {
      if (rec.node.collection) this.expand(rec);
    });
  }

  private expandAllUnder(id: Id): void {
    this.store.walk(id, (rec) => {
      if (rec.node.collection && rec.handle) this.expand(rec);
    });
  }

  private expand(collRec: Rec): void {
    const coll = collRec.node.collection!;
    const raw = getPath(this.data, coll.source);

    // 窗口化：source 是 { total, offset, items }，只展开 items 这一段
    let items: Record<string, unknown>[];
    if (coll.window) {
      // 数组 / map 形态喂给窗口化集合都是配错：明确报 fault，而不是静默渲染空白
      if (Array.isArray(raw)) {
        this.fault(
          "collection",
          "窗口化集合的 source 必须是 { total, offset, items }，不能是数组：" +
            coll.source +
            "（节点 " +
            collRec.node.id +
            "）",
        );
      } else if (
        raw !== null &&
        typeof raw === "object" &&
        !Array.isArray(raw) &&
        !Array.isArray((raw as { items?: unknown }).items)
      ) {
        this.fault(
          "collection",
          "窗口化集合不支持 map 形态：source 应该是 { total, offset, items }，现在是对象但没有 items 数组：" +
            coll.source +
            "（节点 " +
            collRec.node.id +
            "）",
        );
      }
      const w = raw as { total?: number; offset?: number; items?: Record<string, unknown>[] } | undefined;
      items = Array.isArray(w?.items) ? w!.items! : [];
      const itemHeight = coll.window.itemHeight;
      if (!(typeof itemHeight === "number" && Number.isFinite(itemHeight) && itemHeight > 0)) {
        this.fault(
          "collection",
          "窗口化的 itemHeight 必须是正数，现在是 " +
            String(itemHeight) +
            "：" +
            coll.source +
            "（节点 " +
            collRec.node.id +
            "）",
        );
      }
      this.applyWindow(collRec, w?.total ?? items.length, w?.offset ?? 0, items.length, itemHeight);
    } else {
      items = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
    }

    // source 可以是数组，也可以是"以 id 为键的对象"（map 形态）。
    // map 形态的好处：改一条数据只发一条，引擎只动那一个节点。
    const entries: Array<{ key: string; item: Record<string, unknown> }> = [];
    if (!coll.window && !Array.isArray(raw) && raw !== null && typeof raw === "object") {
      const map = raw as Record<string, Record<string, unknown>>;
      for (const key of Object.keys(map)) entries.push({ key, item: map[key] ?? {} });
    } else {
      const seen = new Set<string>();
      items.forEach((item, i) => {
        const rawKey = item?.[coll.key];
        if ((typeof rawKey !== "string" && typeof rawKey !== "number") || String(rawKey).length === 0) {
          this.fault("collection", "集合 key 缺失：" + coll.source + "[" + i + "] 的 " + coll.key);
          return;
        }
        const key = String(rawKey);
        if (seen.has(key)) {
          this.fault("collection", "集合 key 重复：" + coll.source + " -> " + key);
          return;
        }
        seen.add(key);
        entries.push({ key, item });
      });
    }

    const prev = this.collState.get(collRec.node.id) ?? new Map<string, Instance>();
    const next = new Map<string, Instance>();
    const created: Instance[] = [];
    const tplNames = Object.keys(coll.templates);
    const only = tplNames.length === 1 ? tplNames[0]! : null;

    for (const { key, item } of entries) {
      const wanted = coll.select ? String(item[coll.select] ?? "") : (only ?? "template");
      const tpl = coll.templates[wanted] ?? (only ? coll.templates[only] : undefined);
      if (!tpl) {
        this.fault("collection", "集合模板不存在：" + coll.source + " -> " + wanted);
        continue;
      }
      const tplName = coll.templates[wanted] ? wanted : only!;
      let inst = prev.get(key);
      if (!inst || inst.templateName !== tplName) {
        if (inst) this.removeSubtree(inst.rootId);
        inst = this.instantiate(collRec, tpl, tplName, item);
        this.instanceMeta.set(inst.rootId, { collectionId: collRec.node.id, itemKey: key });
        created.push(inst);
      } else {
        for (const b of inst.bound) {
          const rec = this.store.get(b.nodeId);
          if (!rec) continue;
          const next = getSegs(item, b.pathSegs);
          const settings = rec.node.settings ?? {};
          if (sameValue(getSegs(settings, b.fieldSegs), next)) continue;
          if (!this.boundValueOk(rec.node.kind, b.fieldSegs, next)) {
            this.fault(
              "settings",
              "集合绑定值类型不对：" +
                rec.node.kind +
                "." +
                b.fieldSegs.join(".") +
                "（节点 " +
                b.nodeId +
                "）",
            );
            continue;
          }
          rec.node.settings = { ...settings };
          setSegs(rec.node.settings as Record<string, unknown>, b.fieldSegs, next);
          this.renderer.patchNode(rec);
        }
      }
      next.set(key, inst);
    }

    for (const [key, inst] of prev) if (!next.has(key)) this.removeSubtree(inst.rootId);

    // 顺序：按数据里的位置
    let i = 0;
    for (const inst of next.values()) {
      const rec = this.store.get(inst.rootId);
      if (rec) {
        rec.node.order = (i + 1) * 10;
        rec.layoutIndex = i;
      }
      i++;
    }
    this.store.sort(collRec);

    for (const inst of created) {
      const rec = this.store.get(inst.rootId);
      if (!rec) continue;
      // 模板里可能还套着集合，先把它们展开，再一起挂上去
      this.expandNested(rec.node.id);
      this.renderer.ensureTree(rec);
      this.attachTree(rec);
      this.notifyMounted(rec);
    }
    this.renderer.reconcile(collRec);
    this.collState.set(collRec.node.id, next);
  }

  /**
   * map 形态的集合：只刷新受影响的那几条。
   * 返回 false 表示"搞不定"（比如新增了条目，顺序要重排），交给 expand 全量处理。
   */
  private refreshKeys(collRec: Rec, keys: Set<string>): boolean {
    const coll = collRec.node.collection!;
    const raw = getPath(this.data, coll.source) as Record<string, Record<string, unknown>> | undefined;
    const state = this.collState.get(collRec.node.id);
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || !state) return false;

    let structureChanged = false;
    for (const key of keys) {
      const item = raw[key];
      const inst = state.get(key);
      if (!item) {
        if (inst) {
          this.removeSubtree(inst.rootId);
          state.delete(key);
          structureChanged = true;
        }
        continue;
      }
      if (!inst) return false;
      for (const b of inst.bound) {
        const node = this.store.get(b.nodeId);
        if (!node) continue;
        const next = getSegs(item, b.pathSegs);
        const settings = node.node.settings ?? {};
        if (sameValue(getSegs(settings, b.fieldSegs), next)) continue;
        if (!this.boundValueOk(node.node.kind, b.fieldSegs, next)) {
          this.fault(
            "settings",
            "集合绑定值类型不对：" +
              node.node.kind +
              "." +
              b.fieldSegs.join(".") +
              "（节点 " +
              b.nodeId +
              "）",
          );
          continue;
        }
        node.node.settings = { ...settings };
        setSegs(node.node.settings as Record<string, unknown>, b.fieldSegs, next);
        this.renderer.patchNode(node);
      }
    }
    // 只是改了值就别 reconcile——reconcile 要过一遍所有孩子，五万条就是 17ms
    if (structureChanged) this.renderer.reconcile(collRec);
    return true;
  }

  /** 窗口化时用内边距撑出总高度，这样容器还是只有看得见的那些孩子 */
  private applyWindow(collRec: Rec, total: number, offset: number, shown: number, itemHeight: number): void {
    const el = collRec.handle?.el;
    if (!el) return;
    this.host.setAttr(el, "data-window", "true");
    // 度量值一律先夹到合法区间：坏数据宁可留白为 0，也不要写出 NaNpx
    const height = Number.isFinite(itemHeight) && itemHeight > 0 ? itemHeight : 0;
    const top = Math.max(0, Number.isFinite(offset) ? offset : 0);
    const count = Math.max(0, Number.isFinite(total) ? total : 0);
    const bottom = Math.max(0, count - top - shown);
    this.host.setVar(el, "--nl-pad-top", top * height + "px");
    this.host.setVar(el, "--nl-pad-bottom", bottom * height + "px");
  }

  private instantiate(collRec: Rec, tpl: Node, tplName: string, item: Record<string, unknown>): Instance {
    const bound: Bound[] = [];
    const cloned = this.cloneNode(tpl, item, bound);
    this.build(cloned, collRec.node.id);
    return { templateName: tplName, rootId: cloned.id, bound };
  }

  private cloneNode(tpl: Node, item: Record<string, unknown>, bound: Bound[]): Node {
    const id = this.newId();
    const node: Node = {
      ...tpl,
      id,
      layout: (tpl.layout ?? []).map((c) => this.cloneNode(c, item, bound)),
    };
    if (tpl.bind && Object.keys(tpl.bind).length > 0) {
      node.settings = { ...(tpl.settings ?? {}) };
      for (const [field, dataPath] of Object.entries(tpl.bind)) {
        const bad = unsafePathSegment(field) ?? unsafePathSegment(dataPath);
        if (bad) {
          this.fault("path", "模板 bind 路径不安全：" + tpl.id + "." + field + "（" + bad + "）");
          continue;
        }
        const pathSegs = dataPath.startsWith("item.") ? segsOf(dataPath.slice(5)) : segsOf(dataPath);
        setSegs(node.settings as Record<string, unknown>, segsOf(field), getSegs(item, pathSegs));
        bound.push({ nodeId: id, fieldSegs: segsOf(field), pathSegs });
      }
      delete node.bind;
    }
    return node;
  }

  private removeSubtree(id: Id): void {
    const rec = this.store.get(id);
    if (!rec) return;

    // 删掉的可能是正在显示的页面（或它的祖先）：状态要跟着清，不能留个悬空的页面 id
    if (this.activePage && this.isUnder(this.activePage, id)) this.activePage = null;

    this.renderer.unmount(rec);
    for (const gone of this.store.removeSubtree(id)) {
      this.collections.delete(gone);
      this.collState.delete(gone);
      this.instanceMeta.delete(gone);
      this.pageStates.delete(gone);
      this.unregisterBinds(gone);
    }
  }

  private fault(code: FaultCode, message: string): void {
    this.counters.faults++;
    this.counters.byCode[code] = (this.counters.byCode[code] ?? 0) + 1;
    const err = new Error(message);
    err.name = code;
    this.opts.onFault?.(err);
    this.emit({ t: "fault", code, message });
  }
}
