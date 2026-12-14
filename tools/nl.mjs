#!/usr/bin/env node
import { KIND_NAMES } from "../packages/engine/dist/index.js";
import { basicKinds } from "../packages/components-basic/dist/index.js";
import { layoutPackage } from "../packages/sdk-ts/dist/index.js";

const command = process.argv[2] ?? "list";
const arg = process.argv[3] ?? "";

const sections = [
  { title: "核心 kinds", items: [...KIND_NAMES].map((name) => ({ name, slots: [] })) },
  { title: "基础 kinds", items: Object.keys(basicKinds).map((name) => ({ name, slots: [] })) },
  {
    title: "布局组件 (@nlframework/sdk)",
    items: layoutPackage.components.map((def) => ({ name: def.name, slots: [...(def.slots ?? [])] })),
  },
];

function printItem(item) {
  const slots = item.slots.length > 0 ? "  slots: " + item.slots.join(", ") : "";
  console.log("  " + item.name + slots);
}

if (command === "list") {
  for (const section of sections) {
    console.log(section.title);
    for (const item of section.items) printItem(item);
    console.log("");
  }
} else if (command === "find") {
  if (!arg) {
    console.error("用法: npm run nl -- find <query>");
    process.exit(2);
  }
  const query = arg.toLowerCase();
  const hits = sections.flatMap((section) =>
    section.items
      .filter((item) => item.name.toLowerCase().includes(query))
      .map((item) => ({ ...item, section: section.title })),
  );
  if (hits.length === 0) {
    console.log("没有找到：" + arg);
  } else {
    for (const hit of hits) console.log("[" + hit.section + "] " + hit.name);
  }
} else if (command === "tree") {
  console.log("nl/layout");
  for (const def of layoutPackage.components) {
    console.log("  " + def.name);
    for (const slot of def.slots ?? []) console.log("    ." + slot);
  }
} else {
  console.error("用法: npm run nl -- <list|find|tree>");
  process.exit(2);
}
