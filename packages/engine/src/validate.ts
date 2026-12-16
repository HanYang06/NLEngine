import type { SettingType } from "./generated/kinds.js";
import { EVENT_TYPES } from "@hanyang06/protocol";
import { unsafePathSegment } from "./store.js";

/** 一个纯校验结果；调用方决定是收集还是立即报 fault。 */
export interface ValidationIssue {
  code:
    "kind" | "settings" | "collection" | "bind" | "move" | "page" | "tree" | "path" | "protocol" | "event";
  message: string;
}

export function isOptions(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  const seen = new Set<string>();
  return value.every((item) => {
    if (item === null || typeof item !== "object" || Array.isArray(item)) return false;
    const rec = item as Record<string, unknown>;
    if (typeof rec.value !== "string" || (rec.label !== undefined && typeof rec.label !== "string"))
      return false;
    if (seen.has(rec.value)) return false;
    seen.add(rec.value);
    return true;
  });
}

export function settingValueOk(want: SettingType, value: unknown): boolean {
  if (want === "integer") return Number.isInteger(value);
  if (want === "options") return isOptions(value);
  if (want === "rows")
    return (
      Array.isArray(value) &&
      value.every((row) => Array.isArray(row) && row.every((cell) => typeof cell === "string"))
    );
  return typeof value === want;
}

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const isAbsent = (v: unknown): boolean => v === undefined || v === null;

const NODE_KEYS = new Set([
  "id",
  "kind",
  "title",
  "order",
  "layout",
  "slot",
  "settings",
  "bind",
  "on",
  "collection",
  "a11y",
  "class",
  "hidden",
  "dir",
]);

const SLOT_KEYS = new Set([
  "size",
  "minSize",
  "maxSize",
  "padding",
  "align",
  "flow",
  "gap",
  "margin",
  "aspectRatio",
  "overflow",
  "gridArea",
  "gridColumn",
  "gridRow",
  "justifySelf",
  "position",
  "top",
  "right",
  "bottom",
  "left",
  "zIndex",
  "grow",
  "shrink",
  "basis",
  "justify",
  "items",
  "scroll",
]);
const SIZE_KEYS = new Set(["width", "height"]);
const ALIGN_VALUES = ["start", "center", "stretch"];
const FLOW_VALUES = ["row", "column", "row-wrap", "column-wrap"];
const JUSTIFY_VALUES = ["start", "center", "end", "between", "around"];
const ITEMS_VALUES = ["start", "center", "end", "stretch", "baseline"];
const SCROLL_VALUES = ["x", "y", "both"];
const A11Y_KEYS = new Set([
  "role",
  "tabIndex",
  "label",
  "description",
  "labelledBy",
  "describedBy",
  "live",
  "level",
  "expanded",
  "controls",
  "current",
  "hasPopup",
  "invalid",
  "required",
  "errormessage",
]);
const A11Y_LIVE = ["polite", "assertive", "off"];
const A11Y_CURRENT = ["page", "step", "location", "date", "time", "true", "false"];
const A11Y_HAS_POPUP = ["menu", "listbox", "tree", "grid", "dialog"];
const BIND_KEYS = new Set(["source", "key", "select", "templates", "window"]);
const ACTION_KEYS = new Set(["action", "prevent", "stop"]);
const EVENT_TYPE_SET = new Set<string>(EVENT_TYPES);

function add(issues: ValidationIssue[], code: ValidationIssue["code"], message: string): void {
  issues.push({ code, message });
}

function lengthOk(v: unknown): boolean {
  return typeof v === "string" || (typeof v === "number" && Number.isFinite(v));
}

export function validateSlot(slot: unknown, label: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(slot)) {
    add(issues, "tree", "slot 必须是对象（" + label + "）");
    return issues;
  }
  for (const key of Object.keys(slot)) {
    if (!SLOT_KEYS.has(key)) add(issues, "tree", "slot 字段不在契约里：" + key + "（" + label + "）");
  }
  for (const key of ["size", "minSize", "maxSize"] as const) {
    const size = slot[key];
    if (isAbsent(size)) continue;
    if (!isRecord(size)) {
      add(issues, "tree", "slot." + key + " 必须是对象（" + label + "）");
      continue;
    }
    for (const [k, v] of Object.entries(size)) {
      if (!SIZE_KEYS.has(k)) add(issues, "tree", "slot." + key + "." + k + " 不在契约里（" + label + "）");
      else if (!lengthOk(v)) add(issues, "tree", "slot." + key + "." + k + " 应为长度（" + label + "）");
    }
  }
  for (const key of [
    "padding",
    "gap",
    "margin",
    "aspectRatio",
    "basis",
    "top",
    "right",
    "bottom",
    "left",
  ] as const) {
    if (!isAbsent(slot[key]) && !lengthOk(slot[key]))
      add(issues, "tree", "slot." + key + " 应为字符串或数字（" + label + "）");
  }
  for (const key of ["gridArea", "gridColumn", "gridRow"] as const) {
    if (!isAbsent(slot[key]) && typeof slot[key] !== "string")
      add(issues, "tree", "slot." + key + " 应为字符串（" + label + "）");
  }
  if (!isAbsent(slot.zIndex) && !Number.isInteger(slot.zIndex))
    add(issues, "tree", "slot.zIndex 应为整数（" + label + "）");
  for (const key of ["grow", "shrink"] as const) {
    const v = slot[key];
    if (!isAbsent(v) && !(typeof v === "number" && Number.isFinite(v) && v >= 0))
      add(issues, "tree", "slot." + key + " 应为非负数字（" + label + "）");
  }
  const enums: Array<[string, unknown, string[]]> = [
    ["align", slot.align, ALIGN_VALUES],
    ["flow", slot.flow, FLOW_VALUES],
    ["justify", slot.justify, JUSTIFY_VALUES],
    ["items", slot.items, ITEMS_VALUES],
    ["scroll", slot.scroll, SCROLL_VALUES],
    ["overflow", slot.overflow, ["visible", "hidden", "clip", "auto"]],
    ["justifySelf", slot.justifySelf, ["start", "center", "end", "stretch"]],
    ["position", slot.position, ["relative", "absolute", "fixed", "sticky"]],
  ];
  for (const [key, v, allowed] of enums) {
    if (!isAbsent(v) && (typeof v !== "string" || !allowed.includes(v)))
      add(issues, "tree", "slot." + key + " 不在允许的取值里（" + label + "）");
  }
  return issues;
}

export function validateA11y(a11y: unknown, label: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(a11y)) {
    add(issues, "tree", "a11y 必须是对象（" + label + "）");
    return issues;
  }
  for (const key of Object.keys(a11y)) {
    if (!A11Y_KEYS.has(key)) add(issues, "tree", "a11y 字段不在契约里：" + key + "（" + label + "）");
  }
  for (const key of [
    "role",
    "label",
    "description",
    "labelledBy",
    "describedBy",
    "controls",
    "errormessage",
  ] as const) {
    const v = a11y[key];
    if (!isAbsent(v) && (typeof v !== "string" || v.length === 0))
      add(issues, "tree", "a11y." + key + " 应为非空字符串（" + label + "）");
  }
  if (!isAbsent(a11y.tabIndex) && (typeof a11y.tabIndex !== "number" || !Number.isInteger(a11y.tabIndex)))
    add(issues, "tree", "a11y.tabIndex 应为整数（" + label + "）");
  if (!isAbsent(a11y.live) && !A11Y_LIVE.includes(a11y.live as string))
    add(issues, "tree", "a11y.live 只能是 polite / assertive / off（" + label + "）");
  if (
    !isAbsent(a11y.level) &&
    (typeof a11y.level !== "number" || !Number.isInteger(a11y.level) || a11y.level < 1 || a11y.level > 6)
  )
    add(issues, "tree", "a11y.level 只能是 1–6 的整数（" + label + "）");
  if (!isAbsent(a11y.expanded) && typeof a11y.expanded !== "boolean")
    add(issues, "tree", "a11y.expanded 应为布尔值（" + label + "）");
  if (!isAbsent(a11y.current) && !A11Y_CURRENT.includes(a11y.current as string))
    add(
      issues,
      "tree",
      "a11y.current 只能是 page / step / location / date / time / true / false（" + label + "）",
    );
  if (!isAbsent(a11y.hasPopup) && !A11Y_HAS_POPUP.includes(a11y.hasPopup as string))
    add(issues, "tree", "a11y.hasPopup 只能是 menu / listbox / tree / grid / dialog（" + label + "）");
  if (!isAbsent(a11y.invalid) && typeof a11y.invalid !== "boolean")
    add(issues, "tree", "a11y.invalid 应为布尔值（" + label + "）");
  if (!isAbsent(a11y.required) && typeof a11y.required !== "boolean")
    add(issues, "tree", "a11y.required 应为布尔值（" + label + "）");
  return issues;
}

export function validateOn(on: unknown, label: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(on)) {
    add(issues, "tree", "on 必须是对象（" + label + "）");
    return issues;
  }
  for (const [type, raw] of Object.entries(on)) {
    if (!EVENT_TYPE_SET.has(type)) add(issues, "event", "on 的事件名未知：" + type + "（" + label + "）");
    if (typeof raw === "string") {
      if (raw.length === 0) add(issues, "tree", "on." + type + " 的 action 不能为空（" + label + "）");
      continue;
    }
    if (!isRecord(raw)) {
      add(issues, "tree", "on." + type + " 必须是 action 字符串或对象（" + label + "）");
      continue;
    }
    for (const k of Object.keys(raw)) {
      if (!ACTION_KEYS.has(k)) add(issues, "tree", "on." + type + " 含未知字段：" + k + "（" + label + "）");
    }
    if (typeof raw.action !== "string" || raw.action.length === 0)
      add(issues, "tree", "on." + type + ".action 必须是非空字符串（" + label + "）");
    if (!isAbsent(raw.prevent) && typeof raw.prevent !== "boolean")
      add(issues, "tree", "on." + type + ".prevent 应为 boolean（" + label + "）");
    if (!isAbsent(raw.stop) && typeof raw.stop !== "boolean")
      add(issues, "tree", "on." + type + ".stop 应为 boolean（" + label + "）");
  }
  return issues;
}

function validateBind(
  bind: unknown,
  label: string,
  template: boolean,
  fields: Record<string, SettingType> | undefined,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(bind)) {
    add(issues, "tree", "bind 必须是对象（" + label + "）");
    return issues;
  }
  for (const [field, dataPath] of Object.entries(bind)) {
    if (typeof dataPath !== "string" || dataPath.length === 0) {
      add(issues, "bind", "bind 的数据路径必须是非空字符串：" + field + "（" + label + "）");
      continue;
    }
    const bad =
      unsafePathSegment(field) ??
      unsafePathSegment(template && dataPath.startsWith("item.") ? dataPath.slice(5) : dataPath);
    if (bad) {
      add(issues, "path", "bind 路径不安全：" + field + " → " + dataPath + "（" + bad + "，" + label + "）");
      continue;
    }
    if (!template && dataPath.startsWith("item.")) {
      add(issues, "bind", "静态节点不能用 item. 作用域：" + field + "（" + label + "）");
      continue;
    }
    if (fields && (field.includes(".") || !Object.hasOwn(fields, field))) {
      add(issues, "settings", "bind 字段不在契约里：" + field + "（" + label + "）");
    }
  }
  return issues;
}

export function validateCollection(value: unknown, label: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(value)) {
    add(issues, "collection", "collection 必须是对象（" + label + "）");
    return issues;
  }
  for (const key of Object.keys(value)) {
    if (!BIND_KEYS.has(key))
      add(issues, "collection", "collection 字段不在契约里：" + key + "（" + label + "）");
  }
  for (const key of ["source", "key"] as const) {
    if (typeof value[key] !== "string" || (value[key] as string).length === 0)
      add(issues, "collection", "collection." + key + " 必须是非空字符串（" + label + "）");
    else if (unsafePathSegment(value[key] as string))
      add(issues, "path", "collection." + key + " 含不安全的路径段（" + label + "）");
  }
  if (!isAbsent(value.select) && (typeof value.select !== "string" || value.select.length === 0))
    add(issues, "collection", "collection.select 必须是非空字符串（" + label + "）");
  if (!isRecord(value.templates) || Object.keys(value.templates).length === 0) {
    add(issues, "collection", "collection.templates 必须是非空对象（" + label + "）");
  } else {
    for (const [name, tpl] of Object.entries(value.templates)) {
      if (!isRecord(tpl))
        add(issues, "collection", "collection 模板必须是节点：" + name + "（" + label + "）");
    }
  }
  if (!isAbsent(value.window)) {
    const w = value.window;
    if (!isRecord(w)) add(issues, "collection", "collection.window 必须是对象（" + label + "）");
    else {
      for (const k of Object.keys(w))
        if (k !== "itemHeight")
          add(issues, "collection", "collection.window 含未知字段：" + k + "（" + label + "）");
      if (!(typeof w.itemHeight === "number" && Number.isFinite(w.itemHeight) && w.itemHeight > 0))
        add(issues, "collection", "窗口化的 itemHeight 必须是正数（" + label + "）");
    }
  }
  return issues;
}

/** 校验单个节点的字段；layout 的递归由 validateTree 或引擎的 build 负责。 */
export function validateNodeShallow(
  node: unknown,
  label: string,
  fieldsFor: (kind: string) => Record<string, SettingType> | undefined,
  template = false,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(node)) {
    add(issues, "tree", "节点必须是对象（" + label + "）");
    return issues;
  }
  for (const key of Object.keys(node)) {
    if (!NODE_KEYS.has(key)) add(issues, "tree", "节点字段不在契约里：" + key + "（" + label + "）");
  }
  if (typeof node.id !== "string" || !/^[0-9a-f]{16}$/.test(node.id))
    add(issues, "tree", "节点 id 必须是 16 位小写十六进制（" + label + "）");
  const id = typeof node.id === "string" ? node.id : label;
  const kind = node.kind;
  if (typeof kind !== "string" || !/^[a-z][a-z0-9_]*$/.test(kind)) {
    add(issues, "tree", "节点 kind 不合法（节点 " + id + "）：kind 须匹配 ^[a-z][a-z0-9_]*$");
    return issues;
  }
  if (!isAbsent(node.title) && typeof node.title !== "string")
    add(issues, "tree", "title 必须是字符串（节点 " + id + "）");
  if (!isAbsent(node.hidden) && typeof node.hidden !== "boolean")
    add(issues, "tree", "hidden 必须是 boolean（节点 " + id + "）");
  if (!isAbsent(node.dir) && node.dir !== "ltr" && node.dir !== "rtl" && node.dir !== "auto")
    add(issues, "tree", "dir 只能是 ltr / rtl / auto（节点 " + id + "）");
  if (!isAbsent(node.order) && !(Number.isInteger(node.order) && (node.order as number) >= 0))
    add(issues, "tree", "order 必须是非负整数（节点 " + id + "）");
  if (!isAbsent(node.class)) {
    if (typeof node.class !== "string" || !/^(?:[a-z0-9_-]+(?: [a-z0-9_-]+)*)?$/.test(node.class))
      add(issues, "tree", "class 只能是空格分隔的小写类名（节点 " + id + "）");
  }
  if (!isAbsent(node.layout) && !Array.isArray(node.layout))
    add(issues, "tree", "layout 必须是数组（节点 " + id + "）");
  const fields = fieldsFor(kind);
  if (!isAbsent(node.settings)) {
    if (!isRecord(node.settings)) add(issues, "settings", "settings 必须是对象（节点 " + id + "）");
    else {
      for (const [key, value] of Object.entries(node.settings)) {
        if (isAbsent(value)) continue;
        const want = fields?.[key];
        if (!want) {
          if (fields)
            add(issues, "settings", "settings 字段不在契约里：" + kind + "." + key + "（节点 " + id + "）");
          continue;
        }
        if (!settingValueOk(want, value))
          add(
            issues,
            "settings",
            "settings 类型不对：" + kind + "." + key + " 应为 " + want + "（节点 " + id + "）",
          );
      }
    }
  }
  if (!isAbsent(node.slot)) issues.push(...validateSlot(node.slot, "节点 " + id));
  if (!isAbsent(node.a11y)) issues.push(...validateA11y(node.a11y, "节点 " + id));
  if (!isAbsent(node.on)) issues.push(...validateOn(node.on, "节点 " + id));
  if (!isAbsent(node.bind)) issues.push(...validateBind(node.bind, "节点 " + id, template, fields));
  if (!isAbsent(node.collection)) {
    issues.push(...validateCollection(node.collection, "节点 " + id));
    if (Array.isArray(node.layout) && node.layout.length > 0)
      add(issues, "collection", "collection 与 layout 不能同时存在（节点 " + id + "）");
  }
  return issues;
}

/** 校验一棵节点树（含 collection 模板），不修改它；模板 id 不参与全局唯一性检查。 */
export function validateTree(
  root: unknown,
  fieldsFor: (kind: string) => Record<string, SettingType> | undefined,
  templateRoot = false,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seen = new WeakSet<object>();
  const stack: Array<{ node: unknown; label: string; template: boolean }> = [
    { node: root, label: "root", template: templateRoot },
  ];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (isRecord(cur.node)) {
      if (seen.has(cur.node)) {
        add(issues, "tree", "节点对象出现循环引用（" + cur.label + "）");
        continue;
      }
      seen.add(cur.node);
    }
    issues.push(...validateNodeShallow(cur.node, cur.label, fieldsFor, cur.template));
    if (!isRecord(cur.node)) continue;
    const label = typeof cur.node.id === "string" ? "节点 " + cur.node.id : cur.label;
    if (Array.isArray(cur.node.layout)) {
      for (let i = cur.node.layout.length - 1; i >= 0; i--) {
        const child = cur.node.layout[i] as unknown;
        stack.push({ node: child, label: label + " 的子节点", template: cur.template });
      }
    }
    const coll = cur.node.collection;
    if (isRecord(coll) && isRecord(coll.templates)) {
      for (const [name, tpl] of Object.entries(coll.templates)) {
        stack.push({ node: tpl, label: label + " 的模板 " + name, template: true });
      }
    }
  }
  return issues;
}
