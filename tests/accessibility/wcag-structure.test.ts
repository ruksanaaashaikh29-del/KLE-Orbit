import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

describe('AT-WCAG: Accessibility & Release 1 Scope Structural Checks', () => {
  it('defines HTML language attribute and responsive viewport in index.html', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    assert.match(html, /<html\s+lang="en"/i);
    assert.match(html, /name="viewport"/i);
    assert.match(html, /<title>KLE Connect<\/title>/i);
  });

  it('defines visible keyboard focus indicators and skip-link rules in src/index.css', () => {
    const css = fs.readFileSync('src/index.css', 'utf8');
    assert.match(css, /:focus-visible/);
    assert.match(css, /\.skip-link/);
  });

  it('includes skip link, main landmark, and accessible labels in AppShell, Header, and BackButton', () => {
    const shell = fs.readFileSync('src/app/AppShell.tsx', 'utf8');
    const header = fs.readFileSync('src/shared/ui/Header.tsx', 'utf8');
    const backBtn = fs.readFileSync('src/shared/ui/BackButton.tsx', 'utf8');

    assert.match(shell, /skip-link/);
    assert.match(shell, /<main/);
    assert.match(header, /aria-label="Main navigation"/);
    assert.match(header, /aria-expanded=\{mobileOpen\}/);
    assert.match(backBtn, /aria-label="Go back to the previous page"/);
  });

  it('keeps Release 1 UI free of event registration buttons or WhatsApp integrations', () => {
    const filesToCheck = [
      'src/pages/intro/IntroPage.tsx',
      'src/pages/home/HomePage.tsx',
      'src/pages/events/EventsPage.tsx',
      'src/pages/event-details/EventDetailsPage.tsx',
    ];
    for (const file of filesToCheck) {
      const content = fs.readFileSync(file, 'utf8');
      assert.equal(/Register now/i.test(content), false, `Found registration CTA in ${file}`);
      assert.equal(/registrationDeadline/i.test(content), false);
      assert.equal(/whatsapp/i.test(content), false, `Found WhatsApp reference in ${file}`);
    }
  });
});
