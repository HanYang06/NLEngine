import { buildStaticTree, StaticTreeBuildError } from "../../packages/nlframework/dist/build.js";

try {
  buildStaticTree((sdk) => sdk.app({ layout: [sdk.text({ text: "坏了", order: -1 })] }));
  console.error("预期坏树失败，但它通过了校验");
  process.exit(2);
} catch (error) {
  if (!(error instanceof StaticTreeBuildError)) throw error;
  console.error(error.message);
  process.exit(1);
}
