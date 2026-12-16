import { test, expect, type Page } from '@playwright/test';
import { createPythonProject, setUpGoogle } from './support/app';

/**
 * Dialogs opened from the navbar sit inside it in the page. In the light theme the navbar redefines
 * some palette steps for its own dark-on-light text; the dialogs must not inherit them, or the
 * light folder box of the New File dialog turns dark grey.
 */

test.use({ viewport: { width: 1280, height: 800 } });

const FOLDER_BOX = {
    light: 'rgb(232, 232, 232)',
    dark: 'rgb(30, 30, 30)',
};

async function open(page: Page, theme: string) {
    await page.context().addInitScript((value) => {
        localStorage.setItem('i18nextLng', 'en');
        localStorage.setItem('Theme', JSON.stringify(value));
    }, theme);
    await page.goto('/');
}

for (const [theme, colour] of Object.entries(FOLDER_BOX)) {
    test(`New File dialog folder box in ${theme}`, async ({ page, context }) => {
        await setUpGoogle(context);
        await open(page, theme);
        await createPythonProject(page, 'dialogs');
        const navbar = page.getByRole('banner');
        await navbar.getByText('File', { exact: true }).filter({ visible: true }).click();
        await navbar.getByText('New File', { exact: true }).filter({ visible: true }).click();
        const folderBox = page.locator('dialog[open] .bg-mountain-mist-100').first();
        await expect(folderBox).toBeVisible();
        await expect(folderBox).toHaveCSS('background-color', colour);
    });
}
