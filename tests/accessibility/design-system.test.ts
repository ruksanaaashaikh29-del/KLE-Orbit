import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

describe('AT-DS: Stage 2 Design System, Contrast, Logo & Accessibility Checks', () => {
  it('defines the exact approved Stage 2 colour palette and Poppins font in CSS', () => {
    const css = fs.readFileSync('src/index.css', 'utf8');
    const requiredTokens = [
      '#102A56',
      '#F97316',
      '#EFF6FF',
      '#FFFFFF',
      '#1E293B',
      '#F1F5F9',
    ];
    for (const hex of requiredTokens) {
      assert.equal(css.includes(hex), true, `Missing required palette token ${hex}`);
    }
    assert.match(css, /Poppins/);
    assert.match(css, /prefers-reduced-motion/);
  });

  it('uses navy text on orange accent buttons for WCAG AA contrast compliance', () => {
    const button = fs.readFileSync('src/shared/ui/Button.tsx', 'utf8');
    assert.match(button, /accent:\s*'bg-kle-orange text-kle-navy/);
    assert.match(button, /aria-busy=/);
  });

  it('does not redraw or invent a fake KLE logo in BrandMark', () => {
    const brandMark = fs.readFileSync('src/shared/ui/BrandMark.tsx', 'utf8');
    assert.equal(brandMark.includes('<svg'), false, 'BrandMark must not draw a replacement SVG logo');
    assert.equal(brandMark.includes('GraduationCap'), false, 'BrandMark must not substitute an icon logo');
    assert.match(brandMark, /officialLogoUrl/);
  });

  it('implements keyboard trapping, Escape close, and focus restoration in Dialog', () => {
    const dialog = fs.readFileSync('src/shared/ui/Dialog.tsx', 'utf8');
    assert.match(dialog, /role="dialog"/);
    assert.match(dialog, /aria-modal="true"/);
    assert.match(dialog, /event\.key === 'Escape'/);
    assert.match(dialog, /event\.key === 'Tab'/);
    assert.match(dialog, /previousFocusRef\.current\?\.focus\(\)/);
  });

  it('provides accessible labels, aria-invalid, and aria-describedby across reusable FormControls', () => {
    const forms = fs.readFileSync('src/shared/ui/FormControls.tsx', 'utf8');
    assert.match(forms, /htmlFor=/);
    assert.match(forms, /aria-invalid=/);
    assert.match(forms, /aria-describedby=/);
    assert.match(forms, /role="alert"/);
  });

  it('exports Loading, Empty, Success, Error, and AlertBanner states', () => {
    const stateViews = fs.readFileSync('src/shared/ui/StateViews.tsx', 'utf8');
    assert.match(stateViews, /export function LoadingState/);
    assert.match(stateViews, /export function EmptyState/);
    assert.match(stateViews, /export function SuccessState/);
    assert.match(stateViews, /export function ErrorState/);
    assert.match(stateViews, /export function AlertBanner/);
  });

  it('removes thick left accent borders (border-l-4) from all login pages', () => {
    const login = fs.readFileSync('src/pages/auth/LoginPage.tsx', 'utf8');
    const studentLogin = fs.readFileSync('src/pages/auth/StudentLoginPage.tsx', 'utf8');
    const professorLogin = fs.readFileSync('src/pages/auth/ProfessorLoginPage.tsx', 'utf8');
    assert.equal(login.includes('border-l-4'), false);
    assert.equal(studentLogin.includes('border-l-4'), false);
    assert.equal(professorLogin.includes('border-l-4'), false);
    assert.match(studentLogin, /AlertBanner/);
    assert.match(professorLogin, /AlertBanner/);
  });
});
