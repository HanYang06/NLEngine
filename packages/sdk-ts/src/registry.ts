import type { ComponentDefinition } from "./component.js";

export interface ComponentRegistryEntry {
  readonly name: string;
  readonly definition: ComponentDefinition;
  readonly slots: readonly string[];
  readonly path?: string;
  readonly preview?: unknown;
}

/** 组件清单：name -> 定义 / slots / 文件路径 / preview。 */
export class ComponentRegistry {
  private readonly entries = new Map<string, ComponentRegistryEntry>();

  add(def: ComponentDefinition, path?: string): ComponentRegistryEntry {
    if (this.entries.has(def.name)) throw new Error("组件名重复：" + def.name);
    const entry: ComponentRegistryEntry = {
      name: def.name,
      definition: def,
      slots: [...(def.slots ?? [])],
      path,
      preview: def.preview,
    };
    this.entries.set(def.name, entry);
    return entry;
  }

  get(name: string): ComponentRegistryEntry | undefined {
    return this.entries.get(name);
  }

  has(name: string): boolean {
    return this.entries.has(name);
  }

  list(): ComponentRegistryEntry[] {
    return [...this.entries.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  find(query: string): ComponentRegistryEntry[] {
    const q = query.toLowerCase();
    return this.list().filter((entry) => entry.name.toLowerCase().includes(q));
  }
}
