// demo 用的一棵树。id 出生即定，这里手写死，实际由 SDK 生成。

export const N = {
  root: "1000000000000001",
  nav: "2000000000000001",
  btnHome: "2100000000000001",
  btnNotes: "2100000000000002",
  btnAdd: "2100000000000003",
  search: "4000000000000001",
  stage: "3000000000000001",
  pageHome: "3100000000000001",
  homeTitle: "3110000000000001",
  homeList: "3110000000000002",
  pageNotes: "3100000000000002",
  notesTitle: "3120000000000001",
  notesBody: "3120000000000002",
};

const listOf = (id, order) => ({
  id,
  kind: "list",
  order,
  class: "grow",
  collection: {
    source: "ideas.feed",
    key: "id",
    templates: {
      item: {
        id: "3110000000000003",
        kind: "card",
        order: 0,
        settings: { title: "", meta: "" },
        bind: { title: "item.title", meta: "item.meta" },
        on: { click: "action.open" },
      },
    },
  },
});

export function makeDoc(feed) {
  return {
    schema: "dendro.tree/1",
    version: 1,
    root: {
      id: N.root,
      kind: "app",
      order: 0,
      layout: [
        {
          id: N.nav,
          kind: "column",
          order: 10,
          class: "pad",
          slot: { size: { width: 220 }, gap: 4 },
          layout: [
            {
              id: N.btnHome,
              kind: "button",
              order: 10,
              class: "is-active",
              settings: { text: "首页" },
              on: { click: "action.home" },
            },
            {
              id: N.btnNotes,
              kind: "button",
              order: 20,
              settings: { text: "笔记" },
              on: { click: "action.notes" },
            },
            {
              id: N.btnAdd,
              kind: "button",
              order: 30,
              settings: { text: "+ 新增一条" },
              on: { click: "action.add" },
            },
          ],
        },
        {
          id: "2000000000000002",
          kind: "column",
          order: 20,
          class: "pad grow",
          slot: { gap: 12 },
          layout: [
            {
              id: N.search,
              kind: "input",
              order: 10,
              settings: { placeholder: "搜索…", value: "" },
              on: { input: "action.search" },
            },
            {
              id: N.stage,
              kind: "column",
              order: 20,
              class: "grow",
              layout: [
                {
                  id: N.pageHome,
                  kind: "column",
                  order: 10,
                  class: "grow",
                  slot: { gap: 10 },
                  layout: [
                    {
                      id: N.homeTitle,
                      kind: "text",
                      order: 10,
                      settings: { text: "最近的想法", kind: "title" },
                    },
                    listOf(N.homeList, 20),
                  ],
                },
                {
                  id: N.pageNotes,
                  kind: "column",
                  order: 20,
                  class: "grow",
                  slot: { gap: 10 },
                  layout: [
                    { id: N.notesTitle, kind: "text", order: 10, settings: { text: "笔记", kind: "title" } },
                    {
                      id: N.notesBody,
                      kind: "text",
                      order: 20,
                      settings: { text: "这里换了一棵树，上面的列表元素没有被销毁。", kind: "muted" },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    pages: [
      { id: N.pageHome, title: "首页", route: "/" },
      { id: N.pageNotes, title: "笔记", route: "/notes" },
    ],
    active: N.pageHome,
    data: { ideas: { feed, query: "" } },
  };
}
