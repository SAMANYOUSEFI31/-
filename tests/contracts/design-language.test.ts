import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import ts from 'typescript';

const read = (file: string) => fs.readFileSync(file, 'utf8');
const bridge = new Set([
  'Button', 'ButtonLink', 'CardButton', 'RowButton', 'OptionButton',
  'Card', 'Badge', 'TextField', 'SelectField', 'TextArea',
  // ADR-039 roles: same category, same form; pages never restyle them.
  'SectionHeader', 'StatusMark', 'CheckTile', 'CheckTileGroup', 'HeroPanel', 'List', 'ListRow', 'DueCard',
  // الف۲: page header and dialog anatomy (one form for every list/detail/settings page and dialog).
  'PageHeader', 'InlineNotice', 'DialogHeader', 'DialogBody', 'DialogActions',
]);
const fields = new Set(['TextField', 'TextArea', 'SelectField']);
const skin = /(?:^|[\s:'"`])(?:radius-|rounded|bg-|surface-|shadow-|ring-|border(?:-|\s)|outline-|active:|disabled:|hover:|transition|animate-|motion-|focus-ring-|p[xy]?-\d|h-\d|min-h-|max-h-|text-(?:xs|sm|base|lg|xl|\dxl))/;

/** Look at JSX attributes (including conditional strings), not whole lines or nested labels. */
function inspect(source: string, file: string) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const problems: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(tree);
      const attrs = new Map(node.attributes.properties.filter(ts.isJsxAttribute)
        .map(attr => [attr.name.getText(tree), attr.initializer?.getText(tree) ?? '']));
      const cls = attrs.get('className') ?? '';
      const flag = (message: string) => {
        const line = tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1;
        problems.push(`${file}:${line} <${tag}> ${message}`);
      };
      if (bridge.has(tag)) {
        if (skin.test(cls) || (!['Card', 'Badge'].includes(tag) && /\b(?:font-(?:bold|semibold|normal)|gap-\d|px-|py-)/.test(cls))) {
          flag(`visual override: ${cls}`);
        }
        if (!fields.has(tag) && attrs.has('style')) flag('inline styles');
        if (tag === 'Button' && (attrs.has('size') || attrs.has('glow'))) flag('local sizing/elevation');
        if (tag === 'Button' && attrs.has('placement') && !file.endsWith('/NavbarStatusControls.tsx')) flag('hub-only placement');
      }
      if (/\bsurface-z1\b/.test(cls) && /\bradius-(?:container|overlay)\b/.test(cls)
        && /\bborder-standard\b/.test(cls) && !cls.includes('${')) flag('use Card');
      if (/\banimate-spin\b/.test(cls)) flag('use Spinner or Button loading');
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return problems;
}

describe('Product design language', () => {
  it('detects local styles even when conditional, without mistaking layout or children for overrides', () => {
    const sample = `<><Button className={on ? 'w-full shadow-raised' : 'w-full'} />
      <Card className="p-4" /><OptionButton className="hover:bg-selected" />
      <Button className="w-full sm:w-auto"><span className="text-sm" /></Button></>`;
    assert.equal(inspect(sample, 'sample.tsx').length, 3);
  });

  it('every screen uses DS-owned geometry and interaction states, including payment', () => {
    const files = fs.readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter(file => file.endsWith('.tsx') && !file.startsWith('design-system/'));
    assert.ok(files.includes('features/payment/PaymentModal.tsx'));
    assert.deepEqual(files.flatMap(file => inspect(read(`src/${file}`), file)), []);
  });

  it('the bridge supplies focus, loading without layout shift, disabled and error states', () => {
    const css = read('src/design-system/patterns.css');
    const button = read('src/design-system/components/Button.tsx');
    assert.match(button, /ds-action focus-ring-tactical/);
    assert.match(button, /disabled=\{disabled \|\| loading\}/);
    assert.match(button, /aria-busy=\{loading/);
    assert.match(css, /\.ds-action-busy\s*\{[^}]*position: absolute/);
    assert.match(css, /:has\(\.ds-action-busy\) \.ds-action-content \{ opacity: 0/);
    assert.match(css, /\.ds-floating-notice\s*\{[^}]*inset-block-end: var\(--dock-clearance\)/);
    assert.match(read('src/styles/tokens.css'), /\.field-contract\[aria-invalid='true'\] \{[^}]*box-shadow: inset/);
  });

  it('ADR-039 roles are reached only through the bridge, never by hand-written role classes', () => {
    const files = fs.readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter(file => file.endsWith('.tsx') && !file.startsWith('design-system/'));
    // Block classes belong to the bridge; element slots (ds-row-item__title, ds-due-card__actions) are content.
    const block = /\bds-(?:check-tile|check-tile-group|hero|due-card|notice|section-header|list|list-row|status-mark|page-header|dialog-header)(?![\w-])/;
    const offenders = files.filter(file => {
      const src = read(`src/${file}`);
      return [...src.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\}|\{'([^']*)'\})/g)]
        .some(m => block.test(m[1] ?? m[2] ?? m[3] ?? ''));
    });
    assert.deepEqual(offenders, []);
  });

  it('one hover rule: hover styles apply only to a fine pointer (no sticky hover after a tap)', () => {
    const css = ['src/design-system/patterns.css', 'src/styles/tokens.css'].map(read).join('\n');
    assert.doesNotMatch(css, /@media \(hover: hover\)\s*\{/);
    assert.match(read('src/index.css'), /@custom-variant hover \(@media \(hover: hover\) and \(pointer: fine\)/);
  });

  it('done is the same sign everywhere: StatusMark in tiles and rows, success color, no local shadow', () => {
    const css = read('src/design-system/patterns.css');
    assert.match(read('src/design-system/components/Roles.tsx'), /<StatusMark state=\{checked \? 'done' : 'open'\} \/>/);
    assert.match(read('src/features/goals/GoalsTodayBlock.tsx'), /<StatusMark state=/);
    assert.match(css, /\.ds-status-mark\[data-state='done'\] \{ color: var\(--icon-success\); \}/);
    const tile = css.slice(css.indexOf('.ds-check-tile {'), css.indexOf('.ds-hero'));
    assert.doesNotMatch(tile, /box-shadow:\s*var\(--shadow/);
  });
  it('amber is for «روز پیشرو» only: no amber button variant anywhere (ADR-039 colour discipline)', () => {
    assert.doesNotMatch(read('src/design-system/components/Button.tsx'), /'mastery'/);
    assert.doesNotMatch(read('src/styles/tokens.css'), /btn-contract-mastery/);
    const files = fs.readdirSync('src', { recursive: true }) as string[];
    for (const f of files.filter((x) => x.endsWith('.tsx'))) {
      assert.doesNotMatch(read(`src/${f}`), /variant="mastery"/, f);
    }
  });

  it('hub controls are one quiet form: no fill or border at rest, streak colour on icon and text only', () => {
    const css = read('src/design-system/patterns.css');
    const hub = css.slice(css.indexOf('.ds-hub-control {'), css.indexOf('.ds-hub-control > svg'));
    assert.match(hub, /background-color:\s*transparent/);
    assert.match(hub, /border:\s*0/);
    const status = read('src/shared/components/layout/navbar/NavbarStatusControls.tsx');
    assert.doesNotMatch(status, /bg-streak-subtle|border-subtle|surface-z1/);
    assert.match(read('src/shared/components/layout/Navbar.tsx'), /className=\{`ds-hub-control /);
  });

  it('check tile has one form (icon, name, mark on one row); the group picks columns, never the tile', () => {
    const css = read('src/design-system/patterns.css');
    assert.match(css, /\.ds-check-tile \{[^}]*grid-template-columns:\s*auto minmax\(0, 1fr\) auto/s);
    // The query container is the group; the grid inside it answers (a query never sees its own element).
    assert.match(css, /\.ds-check-tile-group \{ container-type: inline-size; \}/);
    assert.match(css, /\.ds-check-tile-grid \{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/s);
    assert.match(css, /@container \(inline-size >= 22rem\) \{\s*\.ds-check-tile-grid \{ grid-template-columns: repeat\(2/);
    assert.match(read('src/design-system/components/Roles.tsx'), /<div className="ds-check-tile-grid">\{children\}<\/div>/);
    const tile = css.slice(css.indexOf('.ds-check-tile {'), css.indexOf('.ds-check-tile[aria-pressed'));
    assert.doesNotMatch(tile, /grid-row:\s*2|text-overflow:\s*ellipsis|white-space:\s*nowrap/);
  });

  it('list, detail and settings pages open with PageHeader, not a hero card', () => {
    for (const file of [
      'src/features/goals/GoalsView.tsx',
      'src/features/goals/GoalDetailView.tsx',
      'src/features/profile/ProfileSettingsView.tsx',
      'src/features/dashboard/CycleDashboardView.tsx',
    ]) {
      const src = read(file);
      assert.match(src, /<PageHeader\b/, file);
      assert.doesNotMatch(src, /ds-section-icon/, file);
    }
  });
});
