import { test, expect, type Page } from '@playwright/test';

const viewports = [
  { name: 'mobile', width: 375, height: 667 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 }
];

async function checkOverlaps(page: Page) {
  return await page.evaluate(() => {
    const overlaps: string[] = [];
    const elements = Array.from(document.querySelectorAll('h1, h2, h3, h4, p, span, a'))
      .filter(el => {
        const style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length > 0;
      });

    for (let i = 0; i < elements.length; i++) {
      for (let j = i + 1; j < elements.length; j++) {
        const rect1 = elements[i].getBoundingClientRect();
        const rect2 = elements[j].getBoundingClientRect();

        // Check if elements are descendants of each other (they naturally overlap)
        if (elements[i].contains(elements[j]) || elements[j].contains(elements[i])) continue;

        const isOverlapping = !(
          rect1.right < rect2.left ||
          rect1.left > rect2.right ||
          rect1.bottom < rect2.top ||
          rect1.top > rect2.bottom
        );

        if (isOverlapping) {
          overlaps.push(`Overlap detected: "${elements[i].textContent?.trim().substring(0, 20)}..." and "${elements[j].textContent?.trim().substring(0, 20)}..."`);
        }
      }
    }
    return overlaps;
  });
}

test.describe('Vojtěch Brůna Web - UI Overlap Tests', () => {
  for (const viewport of viewports) {
    test(`Checking for overlaps on ${viewport.name} (${viewport.width}x${viewport.height})`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      // In a real scenario, we'd go to the dev or build URL. 
      // For this test, we assume the server is running on localhost:4321
      await page.goto('http://localhost:4321');
      await page.waitForLoadState('networkidle');

      const overlaps = await checkOverlaps(page);
      
      if (overlaps.length > 0) {
        console.log(`[${viewport.name}] Found ${overlaps.length} overlaps:`, overlaps);
      }
      
      expect(overlaps).toHaveLength(0);
    });
  }
});
