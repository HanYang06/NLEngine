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
    // main 是纵向滚动区，必须可键盘聚焦；带上 main landmark 给读屏导航。
    const main = ui.column({ class: "nl-page__main", a11y: { role: "main", tabIndex: 0 } }).addTo(body);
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

/** CSS Grid 容器：columns 直接是 grid-template-columns（接受 repeat / auto-fill / minmax）。 */
export const GridDef = defineComponent({
  name: "nl/grid",
  slots: [],
  create(ui: Ui) {
    return ui.grid({ class: "nl-layout-grid", columns: "repeat(auto-fill, minmax(200px, 1fr))" });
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
