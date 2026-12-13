import { defineComponent } from "../component.js";
import type { Handle } from "../handle.js";
import { definePackage } from "../package.js";
import type { Ui } from "../ui.js";

type PageHandle = Handle & { header: Handle; main: Handle; aside: Handle; footer: Handle };
type SectionHandle = Handle & { header: Handle; content: Handle; actions: Handle };
type CardHandle = Handle & { header: Handle; body: Handle; actions: Handle };
type FormHandle = Handle & { fields: Handle; actions: Handle };

/** 页面壳：header / main / aside / footer。 */
export const PageDef = defineComponent<unknown, PageHandle>({
  name: "nl/page",
  slots: ["header", "main", "aside", "footer"],
  create(ui: Ui) {
    const root = ui.column({ class: "nl-page" });
    const header = ui.row({ class: "nl-page__header" }).addTo(root);
    const body = ui.row({ class: "nl-page__body" }).addTo(root);
    const main = ui.column({ class: "nl-page__main" }).addTo(body);
    const aside = ui.column({ class: "nl-page__aside" }).addTo(body);
    const footer = ui.row({ class: "nl-page__footer" }).addTo(root);
    return Object.assign(root, { header, main, aside, footer });
  },
});

/** 区块：header / content / actions。 */
export const SectionDef = defineComponent<unknown, SectionHandle>({
  name: "nl/section",
  slots: ["header", "content", "actions"],
  create(ui: Ui) {
    const root = ui.column({ class: "nl-section" });
    const header = ui.row({ class: "nl-section__header" }).addTo(root);
    const content = ui.column({ class: "nl-section__content" }).addTo(root);
    const actions = ui.row({ class: "nl-section__actions" }).addTo(root);
    return Object.assign(root, { header, content, actions });
  },
});

/** 卡片：header / body / actions；类名用 nl-layout-card，避免和基础组件包的业务卡片撞。 */
export const CardDef = defineComponent<unknown, CardHandle>({
  name: "nl/card",
  slots: ["header", "body", "actions"],
  create(ui: Ui) {
    const root = ui.column({ class: "nl-layout-card" });
    const header = ui.row({ class: "nl-layout-card__head" }).addTo(root);
    const body = ui.column({ class: "nl-layout-card__body" }).addTo(root);
    const actions = ui.row({ class: "nl-layout-card__actions" }).addTo(root);
    return Object.assign(root, { header, body, actions });
  },
});

/** 纵向堆叠：根节点本身就是容器，直接 add。 */
export const StackDef = defineComponent({
  name: "nl/stack",
  slots: [],
  create(ui: Ui) {
    return ui.column({ class: "nl-stack" });
  },
});

/** 横向自动换行：根节点本身就是容器。 */
export const GridDef = defineComponent({
  name: "nl/grid",
  slots: [],
  create(ui: Ui) {
    // 换行只由 slot.flow 决定（data-flow 负责），CSS 不再重复声明 flex-wrap
    return ui.row({ class: "nl-grid", slot: { flow: "row-wrap", gap: 8 } });
  },
});

/** 表单：fields / actions。 */
export const FormDef = defineComponent<unknown, FormHandle>({
  name: "nl/form",
  slots: ["fields", "actions"],
  create(ui: Ui) {
    const root = ui.column({ class: "nl-form" });
    const fields = ui.column({ class: "nl-form__fields" }).addTo(root);
    const actions = ui.row({ class: "nl-form__actions" }).addTo(root);
    return Object.assign(root, { fields, actions });
  },
});

export const layoutComponents = {
  Page: PageDef,
  Section: SectionDef,
  Card: CardDef,
  Stack: StackDef,
  Grid: GridDef,
  Form: FormDef,
};

export const layoutPackage = definePackage({
  name: "nl/layout",
  components: layoutComponents,
});
