import type { ComponentDefinition } from "./component.js";

export interface ComponentPackage {
  readonly name: string;
  readonly components: readonly ComponentDefinition[];
}

/** npm 包的组件清单；name 是包名，components 是包内组件定义。 */
export function definePackage(init: {
  name: string;
  components: Record<string, ComponentDefinition>;
}): ComponentPackage {
  if (!init.name) throw new Error("组件包必须有 name");
  const components = Object.values(init.components);
  const seen = new Set<string>();
  for (const def of components) {
    if (!def.name) throw new Error("组件包里的组件必须有 name");
    if (seen.has(def.name)) throw new Error("组件包里组件名重复：" + def.name);
    seen.add(def.name);
  }
  return { name: init.name, components };
}
