# 组件：引擎只带核心，业务自己带

## 为什么砍到 11 个

原来 `schema/tree/kinds.json` 里的 25 个 kind（audio / video / waveform / audio_capture / hotkey / rail / tile / result / suggestion …）**是从隔壁项目复制来的**，属于那个项目的界面，不是这个引擎该决定的东西。

引擎只应该带"把树摆出来"所必需的那一层。所以现在只留：

| 类别   | 组件                                        |
| ------ | ------------------------------------------- |
| 结构件 | `app` `column` `row` `panel` `list` `split` |
| 内容件 | `text` `button` `input` `card` `item`       |

其余的一律不预设。**业务组件由应用自己提供**：

```ts
new Engine({ host, container, kinds: { ...myAppKinds } });
```

样式也由应用自己带（`packages/engine/styles/base.css` 只管这 11 个）。

## 契约只有一个来源

```
schema/tree/kinds.json
        │  npm run gen
        ├──► packages/engine/src/generated/kinds.ts   kind 名单 + 字段类型 + 运行时校验表
        └──► packages/sdk-ts/src/generated/kinds.ts   同一份
```

节点的 settings 里出现契约外的字段，**引擎当场报错**，不是静默忽略。

## 加一个组件要动哪几处

1. `schema/tree/kinds.json` —— 声明字段和类型（核心组件才放这里）
2. 一个 `Kind`：`create()` 造元素、`update()` 写属性
3. 一段 CSS：只认 `data-kind` / `data-variant` / `data-*`，不认结构

业务组件走同一个接口，放在应用侧，不进引擎包。

## 兜住它的测试

- 「注册表与 kinds.json 一一对应」——少一个实现、多一个契约，`npm test` 立刻红
- 「每个 kind 都能造出元素并更新」——防止某个 kind 写了一半
- 「settings 里有契约外的字段就报错」

## 顺便把树格式也重置了

复制来的 schema 里有两样东西是**派生数据，不该进线格式**，已经删掉：

- `chain`（结构地址）——由父链推导，重新编码只会多一份会失同步的真相；换页/移动时还会整棵子树失效
- `ledger`（归属表）——由节点上的 `source` 派生

另外 `order` 变成可选：`layout` 数组的顺序就是权威顺序，`order` 只在"插到两个兄弟之间"时才需要。

`partial.mount.mode` 也从 `new | overlay` 改成 `append | replace`——原来的 overlay 和 dialog 的可见性语义重了。
