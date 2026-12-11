import { expect, test } from '@playwright/test';

const routesByAccent = {
  'blue-green': ['/', '/articles', '/articles/zero-trust-hipaa-saas-architecture', '/html/articles/zero-trust-hipaa-saas-architecture', '/privacy-policy', '/security-policy'],
  'off-clock': ['/off-the-clock', '/2d', '/3d', '/illustrations', '/comedy'],
  purple: ['/labs', '/labs/asemia', '/labs/crowd-control', '/labs/cube-textures', '/labs/locallistener', '/labs/locallooker', '/labs/spiral', '/labs/tools', '/labs/voxel', '/roadmap', '/cc_simulator', '/voxel_json', '/html/labs'],
  blue: ['/case-studies', '/case-studies/failureunit', '/case-studies/jane-sites', '/case-studies/seo-case-study', '/html/case-studies'],
  green: ['/consulting'],
};

const navClasses = {
  'blue-green': 'site-logo-gradient',
  'off-clock': ['bg-gradient-to-r', 'from-blue-500', 'via-green-500', 'to-purple-500'],
  purple: ['text-purple-700', 'dark:text-purple-200'],
  blue: ['text-blue-800', 'dark:text-blue-200'],
  green: ['text-green-800', 'dark:text-green-300'],
};

const footerCtaClasses = {
  'blue-green': ['from-blue-600', 'to-green-600'],
  'off-clock': ['from-blue-600', 'via-green-600', 'to-purple-600'],
  purple: ['text-purple-700', 'dark:text-purple-200'],
  blue: ['text-blue-800', 'dark:text-blue-200'],
  green: ['text-green-800', 'dark:text-green-300'],
};

const footerLogos = {
  'blue-green': '/logos/flair.svg',
  purple: '/logos/labs_light.svg',
  blue: '/logos/case_studies_light.svg',
  green: '/logos/client_work_light.svg',
};

async function expectClasses(locator, classes) {
  const values = Array.isArray(classes) ? classes : [classes];
  for (const value of values) await expect(locator).toHaveClass(new RegExp(`\\b${value.replaceAll('-', '\\-')}\\b`));
}

test.describe('section colors in shared chrome', () => {
  for (const [accent, routes] of Object.entries(routesByAccent)) {
    for (const route of routes) {
      test(`${route} uses the ${accent} accent`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'light' });
        await page.goto(route);

        await expectClasses(page.locator('[data-nav-name]'), navClasses[accent]);

        const footerAccent = page.locator('[data-footer-accent]').first();
        await expect(footerAccent).toHaveAttribute('data-footer-accent', accent);

        const logo = page.locator('[data-footer-logo]');
        if (accent === 'off-clock') {
          await expect(logo.locator('span')).toHaveClass(/via-green-500/);
          await expect(logo.locator('span')).toHaveCSS('mask-image', /black_on_light\.svg/);
        } else {
          await expect(logo.locator('img:visible')).toHaveAttribute('src', footerLogos[accent]);
        }

        await expectClasses(page.locator('[data-footer-cta]'), footerCtaClasses[accent]);
      });
    }
  }
});
