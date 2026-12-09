import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

describe('Adaptive shell navigation (BA-24 PR2)', () => {
  const navbar = fs.readFileSync(
    path.join(root, 'src/shared/components/layout/Navbar.tsx'),
    'utf8'
  );
  const mobileNav = fs.readFileSync(
    path.join(root, 'src/shared/components/layout/navbar/NavbarMobileNav.tsx'),
    'utf8'
  );
  const rail = fs.readFileSync(
    path.join(root, 'src/shared/components/layout/navbar/NavbarNavRail.tsx'),
    'utf8'
  );
  const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const appTabShell = fs.readFileSync(path.join(root, 'src/app/AppTabShell.tsx'), 'utf8');
  const appShell = `${app}\n${appTabShell}`;
  const primitives = fs.readFileSync(
    path.join(root, 'src/shared/components/layout/layoutPrimitives.css'),
    'utf8'
  );

  it('gates bottom capsule on compact and rail on medium/expanded', () => {
    assert.match(navbar, /prefersBottomNavigation/);
    assert.match(navbar, /prefersNavigationRail/);
    assert.match(navbar, /showBottomNav &&/);
    assert.match(navbar, /showNavRail &&/);
    assert.match(mobileNav, /bushido-bottom-nav/);
    assert.doesNotMatch(mobileNav, /lg:hidden/);
    assert.match(rail, /aria-label="ناوبری اصلی"/);
    assert.match(rail, /bushido-nav-rail/);
  });

  it('removes horizontal desktop header tab strip', () => {
    assert.doesNotMatch(navbar, /desktopNavGroup/);
    assert.doesNotMatch(navbar, /hidden lg:flex/);
  });

  it('App exposes size-class and rail offset on main landmark', () => {
    assert.match(app, /useWindowSizeClass/);
    assert.match(app, /data-size-class=\{sizeClass\}/);
    assert.match(app, /compactChrome=\{compactChrome\}/);
    assert.match(appShell, /layout-main-offset-rail/);
    assert.match(app, /dataset\.sizeClass/);
    assert.match(primitives, /\.layout-main-offset-rail/);
    assert.match(primitives, /\.bushido-nav-rail/);
  });
});
