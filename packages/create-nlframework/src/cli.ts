#!/usr/bin/env node
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { runCli } from "./index.js";
import type { RunCliOptions } from "./index.js";

const isTTY = input.isTTY === true && output.isTTY === true;
const rl = isTTY ? createInterface({ input, output }) : null;
const options: RunCliOptions = { isTTY };
if (rl) options.ask = (question) => rl.question(question);
const code = await runCli(process.argv.slice(2), options);
rl?.close();
process.exitCode = code;
