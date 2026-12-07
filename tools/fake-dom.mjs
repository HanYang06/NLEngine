/** 假宿主：兄弟指针保证 first/next 是 O(1)，用来量引擎自己的开销。 */
export function makeHost() {
  const mk = () => ({
    tag: "",
    attrs: new Map(),
    text: "",
    parent: null,
    prev: null,
    next: null,
    first: null,
    last: null,
    vars: new Map(),
  });
  return {
    created: 0,
    create() {
      this.created++;
      return mk();
    },
    setText(el, t) {
      el.text = t;
    },
    setAttr(el, n, v) {
      if (v === null) el.attrs.delete(n);
      else el.attrs.set(n, v);
    },
    setClass(el, v) {
      el.className = v;
    },
    setVar(el, k, v) {
      if (v === null) el.vars.delete(k);
      else el.vars.set(k, v);
    },
    insert(p, c, before) {
      if (c.parent) this.remove(c.parent, c);
      c.parent = p;
      if (!before) {
        c.prev = p.last;
        c.next = null;
        if (p.last) p.last.next = c;
        else p.first = c;
        p.last = c;
      } else {
        c.next = before;
        c.prev = before.prev;
        if (before.prev) before.prev.next = c;
        else p.first = c;
        before.prev = c;
      }
    },
    remove(p, c) {
      if (c.prev) c.prev.next = c.next;
      else if (p.first === c) p.first = c.next;
      if (c.next) c.next.prev = c.prev;
      else if (p.last === c) p.last = c.prev;
      c.parent = c.prev = c.next = null;
    },
    first(el) {
      return el.first;
    },
    next(el) {
      return el.next;
    },
    clear(el) {
      el.first = el.last = null;
    },
    destroy() {},
  };
}

export function byId(root, id) {
  const hit = (el) => {
    if (el.attrs.get("data-nl-id") === id) return el;
    for (let c = el.first; c; c = c.next) {
      const r = hit(c);
      if (r) return r;
    }
    return null;
  };
  return hit(root);
}

export function texts(root) {
  const out = [];
  const walk = (el) => {
    if (el.text) out.push(el.text);
    for (let c = el.first; c; c = c.next) walk(c);
  };
  walk(root);
  return out;
}
