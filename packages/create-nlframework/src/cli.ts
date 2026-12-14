#!/usr/bin/env node
import { helpText, nextSteps, parseArgs, scaffold, VERSION } from "./index.js";

try {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(helpText());
  } else if (options.version) {
    console.log(VERSION);
  } else {
    const result = scaffold({ target: options.target, template: options.template });
    console.log("");
    console.log("已创建 " + result.name + " → " + result.directory);
    console.log("模板：" + result.template + "（Vite）");
    console.log("");
    console.log("接下来：");
    for (const step of nextSteps(result.directory)) console.log("  " + step);
    console.log("");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
