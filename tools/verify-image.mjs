import { gotoRetry, openPage, runScript, withServer } from "./e2e.mjs";

const id = (n) => n.toString(16).padStart(16, "0");
// 与 gallery 同样的内联 SVG，避免真浏览器测试依赖外部网络。
const IMG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='48'%3E%3Crect width='80' height='48' fill='%233b82f6'/%3E%3C/svg%3E";
const NEXT_IMG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='48'%3E%3Crect width='80' height='48' fill='%2310b981'/%3E%3C/svg%3E";
const IDS = { root: id(1), defaultImg: id(2), explicit: id(3), empty: id(4) };
const SRCSET = IMG + " 1x, " + IMG + " 2x";

function buildDoc() {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    data: {},
    root: {
      id: IDS.root,
      kind: "column",
      order: 0,
      layout: [
        { id: IDS.defaultImg, kind: "image", order: 10, settings: { src: IMG, alt: "默认图" } },
        {
          id: IDS.explicit,
          kind: "image",
          order: 20,
          settings: {
            src: IMG,
            alt: "主视觉",
            srcset: SRCSET,
            sizes: "(min-width: 800px) 800px, 100vw",
            loading: "eager",
            decoding: "sync",
            fetch_priority: "high",
            width: 320,
            height: 180,
          },
        },
        {
          id: IDS.empty,
          kind: "image",
          order: 30,
          settings: {
            src: IMG,
            alt: "空串图",
            srcset: "",
            sizes: "",
            loading: "",
            decoding: "",
            fetch_priority: "",
          },
        },
      ],
    },
  };
}

await runScript("image", async ({ browser, check }) => {
  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1000, height: 800 });
    await gotoRetry(page, base + "/apps/foundation/");
    await page.waitForFunction(() => Boolean(window.__foundation));

    const ready = await page.evaluate(
      async (cfg) => {
        const { Engine, DomHost } = await import("/packages/engine/dist/index.js");
        const container = document.createElement("div");
        container.id = "image-regression-root";
        document.body.append(container);
        const host = new DomHost();
        const faults = [];
        const engine = new Engine({
          host,
          container,
          onFault: (e) => faults.push(e.name + ": " + e.message),
        });
        engine.install(cfg.doc);
        window.__imageRegression = { engine, host, container, faults, ids: cfg.ids };
        return { faults: [...faults], storeSize: engine.store.nodes.size };
      },
      { doc: buildDoc(), ids: IDS },
    );
    check("装载成功：无 fault", ready.faults.length === 0 && ready.storeSize === 4, ready.faults.join(" | "));

    const initial = await page.evaluate(() => {
      const { container, ids } = window.__imageRegression;
      const names = [
        "loading",
        "decoding",
        "fetchpriority",
        "srcset",
        "sizes",
        "width",
        "height",
        "src",
        "alt",
      ];
      const read = (nodeId) => {
        const el = container.querySelector('[data-nl-id="' + nodeId + '"]');
        const attrs = {};
        for (const n of names) attrs[n] = el.getAttribute(n);
        const rect = el.getBoundingClientRect();
        return {
          tag: el.tagName,
          attrs,
          props: {
            loading: el.loading,
            decoding: el.decoding,
            fetchPriority: el.fetchPriority,
            width: el.width,
            height: el.height,
          },
          rect: { w: rect.width, h: rect.height },
        };
      };
      return { defaultImg: read(ids.defaultImg), explicit: read(ids.explicit), empty: read(ids.empty) };
    });
    const def = initial.defaultImg;
    check(
      "默认图：未写 loading/decoding 时仍是 lazy/async，未写可选字段不落属性",
      def.tag === "IMG" &&
        def.attrs.loading === "lazy" &&
        def.attrs.decoding === "async" &&
        def.attrs.src === IMG &&
        def.attrs.srcset === null &&
        def.attrs.sizes === null &&
        def.attrs.fetchpriority === null &&
        def.attrs.width === null &&
        def.attrs.height === null &&
        def.props.loading === "lazy" &&
        def.props.decoding === "async",
      JSON.stringify(def),
    );
    const emp = initial.empty;
    check(
      "空串图：空串与缺省一致，loading/decoding 回落默认，其余清除",
      emp.attrs.loading === "lazy" &&
        emp.attrs.decoding === "async" &&
        emp.attrs.srcset === null &&
        emp.attrs.sizes === null &&
        emp.attrs.fetchpriority === null &&
        emp.props.loading === "lazy" &&
        emp.props.decoding === "async",
      JSON.stringify(emp),
    );
    const exp = initial.explicit;
    check(
      "显式图：eager/sync/high + srcset/sizes + 数值宽高落到 HTML 属性（浏览器 IDL 读到加载提示）",
      exp.attrs.loading === "eager" &&
        exp.attrs.decoding === "sync" &&
        exp.attrs.fetchpriority === "high" &&
        exp.attrs.srcset === SRCSET &&
        exp.attrs.sizes === "(min-width: 800px) 800px, 100vw" &&
        exp.attrs.width === "320" &&
        exp.attrs.height === "180" &&
        exp.props.loading === "eager" &&
        exp.props.decoding === "sync" &&
        exp.props.fetchPriority === "high" &&
        exp.rect.w > 0,
      exp.rect.h > 0,
      JSON.stringify(exp),
    );

    const patched = await page.evaluate(
      (cfg) => {
        const { engine, container, ids } = window.__imageRegression;
        const img = container.querySelector('[data-nl-id="' + ids.defaultImg + '"]');
        const records = [];
        const observer = new window.MutationObserver((mutations) => {
          for (const m of mutations) if (m.attributeName) records.push(m.attributeName);
        });
        observer.observe(img, { attributes: true });
        engine.patch(ids.defaultImg, {
          "settings.src": cfg.nextSrc,
          "settings.srcset": cfg.nextSrcset,
          "settings.sizes": "50vw",
          "settings.loading": "eager",
          "settings.decoding": "sync",
          "settings.fetch_priority": "high",
          "settings.width": 200,
          "settings.height": 100,
        });
        records.push(...observer.takeRecords().map((m) => m.attributeName));
        observer.disconnect();
        const after = container.querySelector('[data-nl-id="' + ids.defaultImg + '"]');
        return {
          order: records,
          sameEl: after === img,
          attrs: {
            loading: after.getAttribute("loading"),
            decoding: after.getAttribute("decoding"),
            fetchpriority: after.getAttribute("fetchpriority"),
            srcset: after.getAttribute("srcset"),
            sizes: after.getAttribute("sizes"),
            width: after.getAttribute("width"),
            height: after.getAttribute("height"),
            src: after.getAttribute("src"),
            alt: after.getAttribute("alt"),
          },
          props: {
            loading: after.loading,
            decoding: after.decoding,
            fetchPriority: after.fetchPriority,
            width: after.width,
            height: after.height,
          },
        };
      },
      { nextSrc: NEXT_IMG, nextSrcset: NEXT_IMG + " 2x" },
    );
    const p = patched.attrs;
    check(
      "patch 覆盖：即时加载提示、srcset/sizes、宽高与 src 都能更新，元素身份不变",
      patched.sameEl &&
        p.loading === "eager" &&
        p.decoding === "sync" &&
        p.fetchpriority === "high" &&
        p.srcset === NEXT_IMG + " 2x" &&
        p.sizes === "50vw" &&
        p.width === "200" &&
        p.height === "100" &&
        p.src === NEXT_IMG &&
        p.alt === "默认图" &&
        patched.props.loading === "eager" &&
        patched.props.decoding === "sync" &&
        patched.props.fetchPriority === "high",
      JSON.stringify(patched),
    );
    const requiredBeforeSrc = ["loading", "decoding", "fetchpriority", "srcset", "sizes", "width", "height"];
    const srcAt = patched.order.indexOf("src");
    const orderOk =
      srcAt >= 0 &&
      requiredBeforeSrc.every((name) => {
        const at = patched.order.indexOf(name);
        return at >= 0 && at < srcAt;
      });
    check(
      "patch 时加载与响应式属性全部先于 src 写入（MutationObserver 观察到的顺序）",
      orderOk,
      JSON.stringify(patched.order),
    );

    const cleared = await page.evaluate(
      (cfg) => {
        const { engine, container, ids } = window.__imageRegression;
        const img = container.querySelector('[data-nl-id="' + ids.defaultImg + '"]');
        engine.patch(
          ids.defaultImg,
          {
            "settings.loading": "",
            "settings.decoding": "",
            "settings.srcset": "",
            "settings.sizes": "",
            "settings.fetch_priority": "",
          },
          ["settings.width", "settings.height"],
        );
        const snapshot = () => ({
          loading: img.getAttribute("loading"),
          decoding: img.getAttribute("decoding"),
          fetchpriority: img.getAttribute("fetchpriority"),
          srcset: img.getAttribute("srcset"),
          sizes: img.getAttribute("sizes"),
          width: img.getAttribute("width"),
          height: img.getAttribute("height"),
          src: img.getAttribute("src"),
          alt: img.getAttribute("alt"),
          propLoading: img.loading,
          propDecoding: img.decoding,
        });
        const afterClear = snapshot();
        const sameEl = container.querySelector('[data-nl-id="' + ids.defaultImg + '"]') === img;
        engine.patch(ids.defaultImg, { "settings.loading": "eager", "settings.decoding": "sync" });
        engine.patch(ids.defaultImg, {}, ["settings.loading", "settings.decoding"]);
        const afterUnset = snapshot();
        return { afterClear, afterUnset, sameEl, expectedSrc: cfg.nextSrc };
      },
      { nextSrc: NEXT_IMG },
    );
    const c = cleared.afterClear;
    check(
      "patch 清除：loading/decoding 空串回落 lazy/async，srcset/sizes/fetchpriority/width/height 被移除",
      cleared.sameEl &&
        c.loading === "lazy" &&
        c.decoding === "async" &&
        c.propLoading === "lazy" &&
        c.propDecoding === "async" &&
        c.fetchpriority === null &&
        c.srcset === null &&
        c.sizes === null &&
        c.width === null &&
        c.height === null &&
        c.src === cleared.expectedSrc &&
        c.alt === "默认图",
      JSON.stringify(cleared),
    );
    check(
      "unset loading/decoding 同样回落 lazy/async",
      cleared.afterUnset.loading === "lazy" &&
        cleared.afterUnset.decoding === "async" &&
        cleared.afterUnset.propLoading === "lazy" &&
        cleared.afterUnset.propDecoding === "async",
      JSON.stringify(cleared.afterUnset),
    );

    const final = await page.evaluate(() => ({
      faults: [...window.__imageRegression.faults],
      counters: window.__imageRegression.engine.counters.faults,
    }));
    check(
      "全流程无 fault",
      final.faults.length === 0 && final.counters === 0,
      "faults=" + final.faults.join(" | ") + " counters=" + final.counters,
    );
    check("页面加载与交互无 console/page 错误", errors.length === 0, errors.join(" | "));
  });
});
