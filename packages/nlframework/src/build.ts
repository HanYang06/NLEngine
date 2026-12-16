/**
 * 静态 tree 构建入口（可选，DOM-free）。
 * 同一份 SDK builder 可在 Node、浏览器或构建脚本中执行；输出仍是现有的 TreeDocument。
 */
import { validateTreeDocument, type Kind, type TreeDocument, type ValidationIssue } from "@hanyang06/engine";
import { Sdk, type SdkNode } from "@hanyang06/sdk";

export interface StaticTreeBuildOptions {
  /** 额外的 kind 定义；与 EngineOptions.kinds 同语义，用于构建期校验。 */
  kinds?: Record<string, Kind>;
  maxDepth?: number;
  pages?: NonNullable<TreeDocument["pages"]>;
  active?: string;
  /** 可选的初始数据快照；默认不固化业务数据，只留结构。 */
  data?: Record<string, unknown>;
  /** 覆盖默认的顺序确定性 ID 生成器。 */
  newId?: () => string;
}

/** 构建期校验失败时抛出；issues 与 Engine 的 ValidationIssue 同形。 */
export class StaticTreeBuildError extends Error {
  readonly issues: readonly ValidationIssue[];
  constructor(issues: ValidationIssue[]) {
    super(
      "静态 tree 校验失败（" +
        issues.length +
        " 个问题）：\n" +
        issues.map((issue) => issue.code + "：" + issue.message).join("\n"),
    );
    this.name = "StaticTreeBuildError";
    this.issues = issues;
  }
}

function sequenceIds(): () => string {
  let n = 0;
  return () => (++n).toString(16).padStart(16, "0");
}

/**
 * 跑 builder 并产出可分发的静态 TreeDocument。
 * 默认 ID 为从 0000000000000001 开始的 16 位小写十六进制（同一 builder 顺序执行得到同一结果）。
 * 构建期只认结构、声明的 kind 与可选的 data 快照；动态数据与事件仍由运行时处理。
 */
export function buildStaticTree(
  build: (sdk: Sdk) => SdkNode,
  options: StaticTreeBuildOptions = {},
): TreeDocument {
  const sdk = new Sdk({ newId: options.newId ?? sequenceIds() });
  const root = build(sdk);
  const doc = sdk.document(root, {
    ...(options.pages ? { pages: options.pages } : {}),
    ...(options.active !== undefined ? { active: options.active } : {}),
    ...(options.data !== undefined ? { data: options.data } : {}),
  });
  const issues = validateTreeDocument(doc, {
    ...(options.kinds ? { kinds: options.kinds } : {}),
    ...(options.maxDepth !== undefined ? { maxDepth: options.maxDepth } : {}),
  });
  if (issues.length > 0) throw new StaticTreeBuildError(issues);
  return doc;
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value !== null && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) out[key] = sortValue(source[key]);
    return out;
  }
  return value;
}

/** 键序稳定的 JSON 序列化，便于缓存、diff 和构建产物比较。 */
export function serializeTreeDocument(doc: TreeDocument, options: { pretty?: boolean } = {}): string {
  const text = JSON.stringify(sortValue(doc), null, options.pretty ? 2 : undefined);
  return options.pretty ? text + "\n" : text;
}
