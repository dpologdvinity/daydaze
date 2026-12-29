// Render tests for the UI kit (Button, Chip, Count, Card, Panel, Sheet) and the
// inline icon set: each component renders its markup contract (classes, data
// attributes, accessible names) so the kit stays covered without a browser.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";

type Server = typeof import("react-dom/server");
type ReactMod = typeof import("react");
type Rtl = typeof import("@testing-library/react");
type Kit = typeof import("./index.ts");
type Icons = typeof import("../icons.tsx");

describe("ui kit", () => {
  let restoreDom: () => void;
  let server: Server;
  let react: ReactMod;
  let rtl: Rtl;
  let kit: Kit;
  let icons: Icons;
  let Card: typeof import("./Card.tsx").Card;

  before(async () => {
    restoreDom = installDom();
    server = await import("react-dom/server");
    react = await import("react");
    rtl = await import("@testing-library/react");
    kit = await import("./index.ts");
    icons = await import("../icons.tsx");
    Card = (await import("./Card.tsx")).Card;
  });
  after(() => restoreDom());

  const html = (el: ReturnType<ReactMod["createElement"]>) =>
    server.renderToStaticMarkup(el);

  test("every icon renders an aria-hidden svg", () => {
    for (const [name, Icon] of Object.entries(icons)) {
      const out = html(react.createElement(Icon));
      assert.match(out, /^<svg /, name);
      assert.match(out, /aria-hidden="true"/, name);
    }
    assert.match(
      html(react.createElement(icons.MapIcon, { size: 30 })),
      /width="30"/,
    );
  });

  test("Chip carries its tone and optional dot", () => {
    const plain = html(react.createElement(kit.Chip, null, "hi"));
    assert.match(plain, /class="ui-chip"/);
    assert.match(plain, /data-tone="neutral"/);
    assert.doesNotMatch(plain, /data-dot/);
    const dotted = html(
      react.createElement(
        kit.Chip,
        { tone: "coin", dot: true, className: "x" },
        "5",
      ),
    );
    assert.match(dotted, /data-tone="coin"/);
    assert.match(dotted, /data-dot="true"/);
    assert.match(dotted, /ui-chip x/);
  });

  test("Count caps large numbers", () => {
    assert.match(html(react.createElement(kit.Count, { value: 3 })), />3</);
    assert.match(
      html(react.createElement(kit.Count, { value: 250 })),
      />99\+</,
    );
  });

  test("Button defaults to secondary and cuts long labels", () => {
    const short = html(react.createElement(kit.Button, null, "Go"));
    assert.match(short, /type="button"/);
    assert.match(short, /data-variant="secondary"/);
    const long = "A very long button label that overflows";
    const cut = html(
      react.createElement(kit.Button, { variant: "primary" }, long),
    );
    assert.match(cut, new RegExp(`aria-label="${long}"`));
    assert.match(cut, new RegExp(`title="${long}"`));
    assert.doesNotMatch(cut, new RegExp(`>${long}<`));
    const named = html(
      react.createElement(
        kit.Button,
        { variant: "icon", "aria-label": "Close" },
        "x",
      ),
    );
    assert.match(named, /data-variant="icon"/);
  });

  test("Panel titles itself, closes and shows a footer; Card adds its class", () => {
    let closed = 0;
    const view = rtl.render(
      react.createElement(
        kit.Panel,
        {
          title: "Wardrobe",
          onClose: () => closed++,
          closeLabel: "Close wardrobe",
          footer: "foot",
        },
        "body",
      ),
    );
    const section = view.container.querySelector("section");
    assert.ok(section?.getAttribute("aria-labelledby"));
    assert.equal(view.getByRole("heading").textContent, "Wardrobe");
    rtl.fireEvent.click(view.getByRole("button", { name: "Close wardrobe" }));
    assert.equal(closed, 1);
    assert.match(view.container.innerHTML, /ui-panel-foot/);
    view.unmount();
    const card = html(react.createElement(Card, { title: "Saved" }, "ok"));
    assert.match(card, /ui-card/);
    assert.doesNotMatch(card, /ui-panel-foot/);
    const labelled = html(
      react.createElement(kit.Panel, { title: "T", "aria-label": "Named" }),
    );
    assert.doesNotMatch(labelled, /aria-labelledby/);
    rtl.cleanup();
  });

  test("Sheet docks to the bottom on phones and follows resizes", () => {
    const win = window;
    const media = {
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    };
    Reflect.set(win, "matchMedia", () => media);
    Reflect.set(win, "innerWidth", 1280);
    const view = rtl.render(react.createElement(kit.Sheet, { title: "Sheet" }));
    const dock = () =>
      view.container.querySelector("section")?.getAttribute("data-dock");
    assert.equal(dock(), "center");
    rtl.act(() => {
      Reflect.set(win, "innerWidth", 400);
      win.dispatchEvent(new win.Event("resize"));
    });
    assert.equal(dock(), "bottom");
    view.unmount();
    rtl.cleanup();
  });
});
