import { defineKind, type Kind } from "@hanyang06/engine";
import { BASIC_KIND_FIELDS } from "./generated/kinds.js";

/**
 * 基础组件包：从引擎核心移出的业务/样式组件。
 * 应用通过 Engine({ kinds: basicKinds }) 注册；样式由 styles/basic.css 提供。
 */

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

export const basicKinds: Record<string, Kind> = { card, item, panel, split };
