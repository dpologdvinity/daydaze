// Deliberately partly covered React fixture for the isolated TSX source-map
// regression. The child test renders only the main branch and never clicks.
import type { ReactNode } from "react";
import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { fixtureTitle } from "./tsx-coverage-plain.tsx";

type FixtureProps = {
  alternative: boolean;
  title: ReactNode;
};

function CoverageFixture({ alternative, title }: FixtureProps) {
  if (alternative) {
    return (
      <aside>
        <p>Unrendered alternative</p>
      </aside>
    );
  }
  return (
    <article>
      <header>
        <h2>{title}</h2>
      </header>
      <section>
        <button
          type="button"
          onClick={() => {
            const message = "Uncalled callback";
            throw new Error(message);
          }}
        >
          Open
        </button>
        <p>Content</p>
      </section>
      <footer>
        <span>Late rendered JSX</span>
      </footer>
    </article>
  );
}

void test("renders the main branch with the automatic JSX runtime", () => {
  const html = renderToStaticMarkup(
    <CoverageFixture alternative={false} title={fixtureTitle()} />,
  );
  assert.match(html, /<h2>Coverage<\/h2>/);
  assert.match(html, /<span>Late rendered JSX<\/span>/);
  assert.doesNotMatch(html, /Unrendered alternative/);
});
