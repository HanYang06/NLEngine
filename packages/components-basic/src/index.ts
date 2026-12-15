import { defineKind, type El, type Host, type Kind, type Node } from "@hanyang06/engine";
import { BASIC_KIND_FIELDS } from "./generated/kinds.js";

/**
 * 基础组件包：业务/样式组件（card / item / panel / split 与第二批组件）。
 * 应用通过 Engine({ kinds: basicKinds }) 注册；样式由 styles/basic.css 提供。
 */

const stringOf = (node: Node, key: string, fallback = ""): string => {
  const value = node.settings?.[key];
  return value === undefined || value === null ? fallback : String(value);
};

interface BasicOption {
  value: string;
  label: string;
}
function optionsOf(node: Node, key: string): BasicOption[] {
  const raw = node.settings?.[key];
  if (!Array.isArray(raw)) return [];
  const out: BasicOption[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.value === "string") {
      out.push({ value: rec.value, label: typeof rec.label === "string" ? rec.label : rec.value });
    }
  }
  return out;
}

function rowsOf(node: Node, key: string): string[][] {
  const raw = node.settings?.[key];
  if (!Array.isArray(raw)) return [];
  return raw.map((row) => (Array.isArray(row) ? row.map((cell) => String(cell)) : []));
}

const setFlag = (host: Host, el: El, prop: string, attr: string, on: boolean): void => {
  if (host.setProp) host.setProp(el, prop, on);
  else host.setAttr(el, attr, on ? "true" : null);
};

const card = defineKind({
  name: "card",
  tag: "article",
  baseClass: "nl-card",
  fields: BASIC_KIND_FIELDS["card"]!,
  create({ host }) {
    const el = host.create("article");
    const head = host.create("header");
    host.setClass(head, "nl-card__head");
    const title = host.create("div");
    host.setClass(title, "nl-card__title");
    const meta = host.create("div");
    host.setClass(meta, "nl-card__meta");
    const body = host.create("div");
    host.setClass(body, "nl-card__body");
    host.insert(head, title, null);
    host.insert(head, meta, null);
    host.insert(el, head, null);
    host.insert(el, body, null);
    return { el, container: body, parts: { title, meta, body } };
  },
  update({ host, node }, h) {
    host.setText(h.parts.title, String(node.settings?.title ?? ""));
    host.setText(h.parts.meta, String(node.settings?.meta ?? ""));
    const body = h.parts.body!;
    const value = String(node.settings?.text ?? "");
    // 正文单独放 span：settings.text 只写这里，body 还要接收 layout 子节点。
    // 正文为空时不挂 span，没有子节点的 body 仍是 :empty，可以继续隐藏。
    let text = h.parts.text;
    if (value === "") {
      if (text && host.first(body) === text) host.remove(body, text);
      return;
    }
    if (!text) {
      text = host.create("span");
      host.setClass(text, "nl-card__text");
      h.parts.text = text;
    }
    host.setText(text, value);
    if (host.first(body) !== text) host.insert(body, text, host.first(body));
  },
});

const item = defineKind({
  name: "item",
  tag: "div",
  baseClass: "nl-item",
  fields: BASIC_KIND_FIELDS["item"]!,
  create({ host }) {
    const el = host.create("div");
    const title = host.create("div");
    host.setClass(title, "nl-item__title");
    const meta = host.create("div");
    host.setClass(meta, "nl-item__meta");
    host.insert(el, title, null);
    host.insert(el, meta, null);
    return { el, container: el, parts: { title, meta } };
  },
  update({ host, node }, h) {
    host.setText(h.parts.title, String(node.settings?.title ?? ""));
    host.setText(h.parts.meta, String(node.settings?.meta ?? ""));
  },
});

const panel = defineKind({
  name: "panel",
  tag: "section",
  baseClass: "nl-panel",
  fields: BASIC_KIND_FIELDS["panel"]!,
});
const split = defineKind({
  name: "split",
  tag: "div",
  baseClass: "nl-split",
  fields: BASIC_KIND_FIELDS["split"]!,
});

interface TableState {
  headerRow: El | null;
  headerCells: El[];
  bodyRows: Array<{ row: El; cells: El[] }>;
}
const tableStates = new WeakMap<object, TableState>();

const table = defineKind({
  name: "table",
  baseClass: "nl-table",
  fields: BASIC_KIND_FIELDS["table"]!,
  create({ host }) {
    const el = host.create("table");
    const caption = host.create("caption");
    host.setClass(caption, "nl-table__caption");
    const thead = host.create("thead");
    host.setClass(thead, "nl-table__head");
    const tbody = host.create("tbody");
    host.insert(el, caption, null);
    host.insert(el, thead, null);
    host.insert(el, tbody, null);
    tableStates.set(el as object, { headerRow: null, headerCells: [], bodyRows: [] });
    return { el, container: tbody, parts: { caption, thead, tbody } };
  },
  update({ host, node }, h) {
    const caption = stringOf(node, "caption");
    const captionEl = h.parts.caption!;
    host.setText(captionEl, caption);
    host.setAttr(captionEl, "hidden", caption ? null : "true");
    const columns = optionsOf(node, "columns");
    const rows = rowsOf(node, "rows");
    const state = tableStates.get(h.el as object);
    if (!state) return;
    const thead = h.parts.thead!;
    const tbody = h.parts.tbody!;

    if (columns.length === 0) {
      if (state.headerRow) {
        host.remove(thead, state.headerRow);
        state.headerRow = null;
        state.headerCells = [];
      }
    } else {
      if (!state.headerRow) {
        const row = host.create("tr");
        host.insert(thead, row, null);
        state.headerRow = row;
      }
      const headerRow = state.headerRow;
      const cells = state.headerCells;
      while (cells.length < columns.length) {
        const cell = host.create("th");
        host.setAttr(cell, "scope", "col");
        host.insert(headerRow, cell, null);
        cells.push(cell);
      }
      while (cells.length > columns.length) {
        host.remove(headerRow, cells.pop()!);
      }
      for (let i = 0; i < columns.length; i++) host.setText(cells[i]!, columns[i]!.label);
    }

    while (state.bodyRows.length > rows.length) {
      host.remove(tbody, state.bodyRows.pop()!.row);
    }
    for (let i = 0; i < rows.length; i++) {
      const values = rows[i]!;
      let entry = state.bodyRows[i];
      if (!entry) {
        const row = host.create("tr");
        host.insert(tbody, row, null);
        entry = { row, cells: [] };
        state.bodyRows.push(entry);
      }
      const count = Math.max(columns.length, values.length);
      while (entry.cells.length < count) {
        const cell = host.create("td");
        host.insert(entry.row, cell, null);
        entry.cells.push(cell);
      }
      while (entry.cells.length > count) host.remove(entry.row, entry.cells.pop()!);
      for (let j = 0; j < count; j++) host.setText(entry.cells[j]!, values[j] ?? "");
    }
  },
});

const date = defineKind({
  name: "date",
  baseClass: "nl-date",
  fields: BASIC_KIND_FIELDS["date"]!,
  create({ host }) {
    const el = host.create("label");
    const label = host.create("span");
    host.setClass(label, "nl-date__label");
    const input = host.create("input");
    host.setAttr(input, "type", "date");
    host.setClass(input, "nl-date__input");
    host.insert(el, label, null);
    host.insert(el, input, null);
    return { el, container: el, parts: { label, input, focusTarget: input } };
  },
  update({ host, node }, h) {
    const labelText = stringOf(node, "label");
    const label = h.parts.label!;
    host.setText(label, labelText);
    host.setAttr(label, "hidden", labelText ? null : "true");
    const input = h.parts.input!;
    host.setAttr(input, "name", stringOf(node, "name") || null);
    host.setAttr(input, "min", stringOf(node, "min") || null);
    host.setAttr(input, "max", stringOf(node, "max") || null);
    setFlag(host, input, "disabled", "disabled", Boolean(node.settings?.disabled));
    setFlag(host, input, "required", "required", Boolean(node.settings?.required));
    setFlag(host, input, "readOnly", "readonly", Boolean(node.settings?.readonly));
    const value = stringOf(node, "value");
    if (host.readValue?.(input) !== value) {
      if (host.setProp) host.setProp(input, "value", value);
      else host.setAttr(input, "value", value);
    }
  },
});

const popover = defineKind({
  name: "popover",
  baseClass: "nl-popover",
  fields: BASIC_KIND_FIELDS["popover"]!,
  create({ host }) {
    const el = host.create("details");
    const summary = host.create("summary");
    host.setClass(summary, "nl-popover__trigger");
    const label = host.create("span");
    host.setClass(label, "nl-popover__label");
    host.insert(summary, label, null);
    const panel = host.create("div");
    host.setClass(panel, "nl-popover__panel");
    host.insert(el, summary, null);
    host.insert(el, panel, null);
    return { el, container: panel, parts: { summary, label, panel } };
  },
  update({ host, node }, h) {
    host.setText(h.parts.label!, stringOf(node, "label", "更多"));
    const panelId = node.id + "-panel";
    host.setAttr(h.parts.panel!, "id", panelId);
    host.setAttr(h.parts.summary!, "aria-controls", panelId);
    // open 不写时保持 details 的原生非受控开合；写 boolean 才做受控切换。
    if (typeof node.settings?.open === "boolean") {
      const open = node.settings.open;
      host.setAttr(h.el, "open", open ? "true" : null);
      host.setAttr(h.parts.summary!, "aria-expanded", open ? "true" : "false");
    } else {
      host.setAttr(h.parts.summary!, "aria-expanded", null);
    }
  },
});

const drawerOpen = new WeakMap<object, boolean>();
const drawer = defineKind({
  name: "drawer",
  baseClass: "nl-drawer",
  fields: BASIC_KIND_FIELDS["drawer"]!,
  create({ host }) {
    const el = host.create("div");
    host.setAttr(el, "tabindex", "-1");
    const panel = host.create("div");
    host.setClass(panel, "nl-drawer__panel");
    const title = host.create("h2");
    host.setClass(title, "nl-drawer__title");
    const body = host.create("div");
    host.setClass(body, "nl-drawer__body");
    host.insert(panel, title, null);
    host.insert(panel, body, null);
    host.insert(el, panel, null);
    return { el, container: body, parts: { panel, title, body } };
  },
  update({ host, node }, h) {
    if (!node.a11y?.role) host.setAttr(h.el, "role", "dialog");
    host.setAttr(h.el, "aria-modal", "true");
    const title = stringOf(node, "title");
    const titleEl = h.parts.title!;
    const titleId = node.id + "-drawer-title";
    host.setAttr(titleEl, "id", titleId);
    host.setText(titleEl, title);
    host.setAttr(titleEl, "hidden", title ? null : "true");
    if (!node.a11y?.label && !node.a11y?.labelledBy) {
      host.setAttr(h.el, "aria-labelledby", title ? titleId : null);
    }
    host.setAttr(h.el, "data-side", stringOf(node, "side", "end") || "end");
    const open = Boolean(node.settings?.open);
    const was = drawerOpen.get(h.el as object) ?? false;
    const connected = host.isConnected?.(h.el) ?? true;
    if (open && !was && connected) {
      host.enterModal?.(h.el);
      drawerOpen.set(h.el as object, true);
    } else if (!open && was) {
      host.exitModal?.(h.el);
      drawerOpen.set(h.el as object, false);
    }
  },
  mounted(ctx, h) {
    if (!ctx.node.settings?.open || drawerOpen.get(h.el as object)) return;
    ctx.host.enterModal?.(h.el);
    drawerOpen.set(h.el as object, true);
  },
  destroy(ctx, h) {
    if (!drawerOpen.get(h.el as object)) return;
    drawerOpen.set(h.el as object, false);
    ctx.host.exitModal?.(h.el);
  },
});

const toast = defineKind({
  name: "toast",
  baseClass: "nl-toast",
  fields: BASIC_KIND_FIELDS["toast"]!,
  create({ host }) {
    const el = host.create("div");
    const text = host.create("span");
    host.setClass(text, "nl-toast__text");
    host.insert(el, text, null);
    return { el, container: el, parts: { text } };
  },
  update({ host, node }, h) {
    host.setText(h.parts.text!, stringOf(node, "text"));
    const tone = stringOf(node, "tone", "info") || "info";
    host.setAttr(h.el, "data-tone", tone);
    const urgent = tone === "error";
    if (!node.a11y?.role) host.setAttr(h.el, "role", urgent ? "alert" : "status");
    if (!node.a11y?.live) host.setAttr(h.el, "aria-live", urgent ? "assertive" : "polite");
    host.setAttr(h.el, "aria-atomic", "true");
  },
});

const skeletonLines = new WeakMap<object, El[]>();
const skeleton = defineKind({
  name: "skeleton",
  baseClass: "nl-skeleton",
  fields: BASIC_KIND_FIELDS["skeleton"]!,
  create({ host }) {
    const el = host.create("div");
    const bars = host.create("span");
    host.setClass(bars, "nl-skeleton__bars");
    host.insert(el, bars, null);
    skeletonLines.set(el as object, []);
    return { el, container: el, parts: { bars } };
  },
  update({ host, node }, h) {
    host.setAttr(h.el, "data-variant", stringOf(node, "variant", "text") || "text");
    const raw = node.settings?.lines;
    const count =
      typeof raw === "number" && Number.isFinite(raw) ? Math.min(50, Math.max(1, Math.trunc(raw))) : 1;
    const bars = h.parts.bars!;
    const lines = skeletonLines.get(h.el as object) ?? [];
    while (lines.length < count) {
      const line = host.create("span");
      host.setClass(line, "nl-skeleton__line");
      host.insert(bars, line, null);
      lines.push(line);
    }
    while (lines.length > count) host.remove(bars, lines.pop()!);
    skeletonLines.set(h.el as object, lines);
    const decorative = !node.a11y?.role && !node.a11y?.label && !node.a11y?.labelledBy;
    host.setAttr(h.el, "aria-hidden", decorative ? "true" : null);
  },
});

export const basicKinds: Record<string, Kind> = {
  card,
  date,
  drawer,
  item,
  panel,
  popover,
  skeleton,
  split,
  table,
  toast,
};
