import { test, expect, type Page } from '@playwright/test';
import { createPythonProject, setUpGoogle } from './support/app';

/**
 * Text on coloured buttons (the active My projects switch, Run, Stop, the connected robot) uses
 * Tailwind's white. The theme drops Tailwind's default palette, so white must be defined again or
 * the text falls back to the dark text colour and is hard to read on the coloured background.
 */

test.use({ viewport: { width: 1280, height: 800 } });

const THEMES = ['light', 'dark'];

async function open(page: Page, theme: string) {
    await page.context().addInitScript((value) => {
        localStorage.setItem('i18nextLng', 'en');
        localStorage.setItem('Theme', JSON.stringify(value));
    }, theme);
    await page.goto('/');
}

for (const theme of THEMES) {
    test(`white text on the active My projects switch in ${theme}`, async ({ page, context }) => {
        await setUpGoogle(context);
        await open(page, theme);
        await createPythonProject(page, 'colours');
        const myProjects = page.locator('#storageMyProjects');
        await expect(myProjects).toHaveAttribute('aria-pressed', 'true');
        await expect(myProjects).toHaveCSS('color', 'rgb(255, 255, 255)');
    });
}
