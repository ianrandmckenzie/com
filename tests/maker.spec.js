import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

async function addSection(page, type) {
  await page.getByRole('button', { name: 'Add a section +' }).click();
  await page.locator(`#page-canvas [data-section-type="${type}"]`).click();
  const sectionId = await page.locator('#page-canvas [data-section-id]').last().getAttribute('data-section-id');
  return page.locator(`#page-canvas [data-section-id="${sectionId}"]`);
}

async function expectBentoRowsFilled(section) {
  const rowsFilled = await section.locator('[data-box-id]').evaluateAll(boxes => {
    const gridBounds = boxes[0].parentElement.getBoundingClientRect();
    const boxBounds = boxes.map(box => box.getBoundingClientRect());
    const samples = boxBounds.flatMap(bounds => [bounds.top + 1, bounds.bottom - 1]);
    for (const y of samples) {
      const row = boxBounds
        .filter(bounds => y >= bounds.top && y <= bounds.bottom)
        .sort((left, right) => left.left - right.left);
      if (!row.length) continue;
      let coveredTo = gridBounds.left;
      for (const bounds of row) {
        if (bounds.left - coveredTo > 18) return false;
        coveredTo = Math.max(coveredTo, bounds.right);
      }
      if (gridBounds.right - coveredTo > 18) return false;
    }
    return true;
  });
  expect(rowsFilled).toBe(true);
}

test('grid items can be added, moved, reordered, and exported', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker/page.html');

  await expect(page.locator('#editor-bar h1')).toHaveCount(0);
  await expect(page.locator('#site-header')).toBeVisible();
  await expect(page.locator('#site-footer')).toBeVisible();
  await expect(page.locator('#site-breadcrumbs')).toHaveCount(0);

  const gridSection = await addSection(page, 'grid');
  await expect(gridSection.locator('[data-box-id]')).toHaveCount(3);
  await expect(gridSection.locator('[data-box-id]').first().locator('[data-drag-handle]').first()).toHaveAttribute('draggable', 'true');
  await gridSection.locator('[data-box-id]').nth(0).click();
  await page.locator('[data-add-type="h1"]').click();
  const heading = gridSection.locator('[data-element-id]').filter({ has: page.locator('h1') });
  await heading.locator('h1').fill('A live page');

  await gridSection.getByRole('button', { name: 'Add grid item' }).click();
  await expect(gridSection.locator('[data-box-id]')).toHaveCount(4);
  const firstItemTop = await gridSection.locator('[data-box-id]').nth(0).evaluate(node => node.getBoundingClientRect().top);
  const fourthItemTop = await gridSection.locator('[data-box-id]').nth(3).evaluate(node => node.getBoundingClientRect().top);
  expect(fourthItemTop).toBeGreaterThan(firstItemTop);

  const firstBox = gridSection.locator('[data-box-id]').nth(0);
  const secondBox = gridSection.locator('[data-box-id]').nth(1);
  await heading.locator('[data-drag-handle]').dragTo(secondBox);
  await expect(firstBox.locator('[data-element-id]')).toHaveCount(0);
  await expect(secondBox.locator('h1')).toHaveText('A live page');

  const orderBefore = await gridSection.locator('[data-box-id]').evaluateAll(nodes => nodes.map(node => node.dataset.boxId));
  const sourceHandle = gridSection.locator(`[data-box-id="${orderBefore[0]}"] [data-drag-handle]`);
  const targetHandle = gridSection.locator(`[data-box-id="${orderBefore[2]}"] [data-drag-handle]`);
  await sourceHandle.dragTo(targetHandle);
  const orderAfter = await gridSection.locator('[data-box-id]').evaluateAll(nodes => nodes.map(node => node.dataset.boxId));
  expect(orderAfter).not.toEqual(orderBefore);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export page as JSON' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('a-live-page.json');
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(exported.page.sections[0]).toMatchObject({ type: 'grid', columns: 3 });
  expect(exported.page.sections[0].boxes).toHaveLength(4);
  expect(exported.page.sections[0].boxes.flatMap(box => box.elements)).toContainEqual(
    expect.objectContaining({ type: 'h1', text: 'A live page' }),
  );
});

test('elements move between grid and bento boxes, bento boxes reorder, and section deletion is confirmed in a modal', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker/page.html');

  const bentoSection = await addSection(page, 'bento');
  await page.locator('#selection-control').selectOption('5');
  await expect(bentoSection.locator('[data-box-id]')).toHaveCount(5);
  await bentoSection.locator('[data-box-id]').nth(0).click();
  await page.locator('[data-add-type="h2"]').click();
  const heading = page.locator('[data-element-id]').filter({ has: page.locator('h2') });
  await heading.locator('h2').fill('A movable element');

  const gridSection = await addSection(page, 'grid');
  await gridSection.locator('[data-box-id]').nth(2).click();
  const gridDestination = gridSection.locator('[data-box-id]').nth(2);
  await heading.locator('[data-drag-handle]').dragTo(gridDestination);
  await expect(gridDestination.locator('h2')).toHaveText('A movable element');

  const bentoDestination = bentoSection.locator('[data-box-id]').nth(4);
  const movedHeading = page.locator('[data-element-id]').filter({ has: page.locator('h2') });
  await movedHeading.locator('[data-drag-handle]').dragTo(bentoDestination);
  await expect(bentoDestination.locator('h2')).toHaveText('A movable element');

  const orderBefore = await bentoSection.locator('[data-box-id]').evaluateAll(nodes => nodes.map(node => node.dataset.boxId));
  await bentoSection.locator(`[data-box-id="${orderBefore[0]}"] [data-drag-handle]`)
    .dragTo(bentoSection.locator(`[data-box-id="${orderBefore[3]}"] [data-drag-handle]`));
  const orderAfter = await bentoSection.locator('[data-box-id]').evaluateAll(nodes => nodes.map(node => node.dataset.boxId));
  expect(orderAfter).not.toEqual(orderBefore);

  let browserDialogSeen = false;
  page.on('dialog', async dialog => {
    browserDialogSeen = true;
    await dialog.dismiss();
  });
  await page.locator('#delete-section').click();
  const confirmation = page.locator('#delete-section-dialog');
  await expect(confirmation).toBeVisible();
  await expect(confirmation).toContainText('permanently remove the section and all of its content');
  await page.locator('#cancel-delete-section').click();
  await expect(confirmation).toBeHidden();
  await expect(page.locator('#page-canvas [data-section-id]')).toHaveCount(2);

  await page.locator('#delete-section').click();
  await page.locator('#confirm-delete-section').click();
  await expect(page.locator('#page-canvas [data-section-id]')).toHaveCount(1);
  expect(browserDialogSeen).toBe(false);
});

test('bento layouts from three to seven boxes fill every occupied row', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker/page.html');

  const bentoSection = await addSection(page, 'bento');
  for (const count of [3, 4, 5, 6, 7]) {
    await page.locator('#selection-control').selectOption(String(count));
    await expect(bentoSection.locator('[data-box-id]')).toHaveCount(count);
    await expectBentoRowsFilled(bentoSection);
  }
});

test('modal is centered, one h1 is allowed, and section backgrounds come from the style guide', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker/page.html');

  await page.getByRole('button', { name: 'Add a section +' }).click();
  const buttons = page.locator('#page-canvas [data-section-type]');
  const first = await buttons.nth(0).boundingBox();
  const second = await buttons.nth(1).boundingBox();
  expect(second.x - (first.x + first.width)).toBeGreaterThanOrEqual(12);

  await buttons.nth(1).click();
  await page.locator('#page-canvas [data-box-id]').first().click();
  await page.locator('[data-add-type="h1"]').click();
  await expect(page.locator('[data-add-type="h1"]')).toBeDisabled();

  await page.locator('#page-canvas [data-box-id]').nth(1).click();
  await page.locator('[data-add-type="h2"]').click();
  await expect(page.locator('#selection-control option[value="h1"]')).toBeDisabled();

  await page.locator('#page-canvas [data-box-id]').nth(1).click({ position: { x: 4, y: 4 } });
  const section = page.locator('#page-canvas [data-section-id]').first();
  const styleGuide = JSON.parse(await readFile('src/maker/style-guide.json', 'utf8'));
  const options = await page.locator('#section-background option').evaluateAll(nodes => nodes.map(node => node.value));
  expect(options).toEqual(Object.keys(styleGuide.backgrounds));
  expect(options).toHaveLength(4);
  await page.locator('#section-background').selectOption('soft');
  await expect(section).toHaveClass(/bg-slate-100/);

  await page.locator('#delete-section').click();
  const box = await page.locator('#delete-section-dialog').boundingBox();
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(2);
  expect(Math.abs(box.y + box.height / 2 - 450)).toBeLessThan(2);
});

test('dragging rearranges live and an invalid drop restores the starting position', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker/page.html');

  const section = await addSection(page, 'grid');
  await section.locator('[data-box-id]').nth(0).click();
  await page.locator('[data-add-type="p"]').click();
  const handle = section.locator('[data-box-id]').nth(0).locator('[data-drag-handle]').last();
  const target = await section.locator('[data-box-id]').nth(2).boundingBox();
  const start = await handle.boundingBox();

  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + 40, { steps: 8 });
  await expect(section.locator('[data-box-id]').nth(2).locator('p')).toHaveCount(1);
  await page.mouse.move(640, 5, { steps: 8 });
  await expect(section.locator('[data-box-id]').nth(0).locator('p')).toHaveCount(1);
  await page.mouse.up();
  await expect(section.locator('[data-box-id]').nth(0).locator('p')).toHaveCount(1);
});

test('bento layouts with four or more boxes include a box spanning two rows', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker/page.html');

  const bentoSection = await addSection(page, 'bento');
  for (const count of [4, 5, 6, 7]) {
    await page.locator('#selection-control').selectOption(String(count));
    const heights = await bentoSection.locator('[data-box-id]').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
    expect(Math.max(...heights)).toBeGreaterThanOrEqual(Math.min(...heights) * 1.8);
    await expectBentoRowsFilled(bentoSection);
  }
});

test('text styling applies to the element or the highlighted text, links use a modal, and add buttons hide', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker/page.html');

  const section = await addSection(page, 'grid');
  await section.locator('[data-box-id]').first().click();
  await page.locator('[data-add-type="p"]').click();
  await expect(page.locator('#element-tools')).toBeHidden();
  await expect(page.locator('#section-background')).toBeHidden();
  await expect(page.locator('#text-controls')).toBeVisible();

  const paragraph = section.locator('p[data-rich]');
  await paragraph.fill('Hello brave new world');
  await page.locator('#text-color').selectOption('purple');
  await page.locator('#text-weight').selectOption('light');
  await expect(paragraph).toHaveClass(/text-purple-600/);
  await expect(paragraph).toHaveClass(/font-light/);
  await expect(paragraph).not.toHaveClass(/text-slate-600/);

  const styleGuide = JSON.parse(await readFile('src/maker/style-guide.json', 'utf8'));
  expect(await page.locator('#text-color option').count()).toBe(Object.keys(styleGuide.textStyles.colors).length);

  await paragraph.evaluate(node => {
    const range = document.createRange();
    range.setStart(node.firstChild, 6);
    range.setEnd(node.firstChild, 11);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.locator('[data-text-toggle="underline"]').click();
  await expect(paragraph.locator('span.underline')).toHaveText('brave');
  await expect(paragraph).not.toHaveClass(/underline/);

  await expect(page.locator('#link-button')).toHaveText('Link');
  await page.locator('#link-button').click();
  const dialog = page.locator('#link-dialog');
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(2);
  expect(Math.abs(box.y + box.height / 2 - 450)).toBeLessThan(2);
  await page.locator('#link-url').fill('javascript:alert(1)');
  await dialog.getByRole('button', { name: 'Save link' }).click();
  await expect(page.locator('#link-error')).toBeVisible();
  await page.locator('#link-url').fill('https://example.com');
  await dialog.getByRole('button', { name: 'Save link' }).click();
  await expect(paragraph.locator('a[href="https://example.com"]')).toHaveText('brave');
  await expect(page.locator('#link-button')).toHaveText('Edit link');

  await page.locator('#link-button').click();
  await expect(page.locator('#link-url')).toHaveValue('https://example.com');
  await page.locator('#remove-link').click();
  await expect(paragraph.locator('a')).toHaveCount(0);
});

async function readStoredHistory(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const id = new URL(window.location.href).searchParams.get('id');
    const open = indexedDB.open('maker-page-builder', 1);
    open.onsuccess = () => {
      const request = open.result.transaction('history').objectStore('history').get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    };
    open.onerror = () => reject(open.error);
  }));
}

test('changes are stored as up to 50 revisions in IndexedDB and can be undone and redone', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker/page.html');

  await expect(page.locator('#undo-button')).toBeDisabled();
  await addSection(page, 'grid');
  await expect(page.locator('#undo-button')).toBeEnabled();
  await expect(page.locator('#redo-button')).toBeDisabled();

  await page.locator('#undo-button').click();
  await expect(page.locator('#page-canvas [data-section-id]')).toHaveCount(0);
  await expect(page.locator('#redo-button')).toBeEnabled();
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(page.locator('#page-canvas [data-section-id]')).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('#page-canvas [data-section-id]')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+Shift+z');

  await page.locator('#page-canvas [data-box-id]').first().click();
  await page.locator('[data-add-type="p"]').click();
  await page.locator('p[data-rich]').fill('Saved text');
  await expect.poll(async () => (await readStoredHistory(page)).entries.at(-1).sections[0]?.boxes[0].elements[0]?.runs?.[0]?.text).toBe('Saved text');

  await page.reload();
  await expect(page.locator('p[data-rich]')).toHaveText('Saved text');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('p[data-rich]')).toHaveText('Start writing here.');

  await page.keyboard.press('ControlOrMeta+Alt+p');
  await expect(page.locator('#preview-toggle')).toHaveText('Edit');
  await expect(page.locator('#undo-button')).toHaveAttribute('data-tooltip', /Undo \((⌘Z|Ctrl\+Z)\)/);
  await expect(page.locator('#preview-toggle')).toHaveAttribute('data-tooltip', /Toggle preview/);
  await page.keyboard.press('ControlOrMeta+Alt+p');
  await expect(page.locator('#preview-toggle')).toHaveText('Preview');

  const gridSection = page.locator('#page-canvas [data-section-id]').first();
  for (let count = 0; count < 55; count += 1) {
    await gridSection.getByRole('button', { name: 'Add grid item' }).click();
  }
  await expect.poll(async () => (await readStoredHistory(page)).entries.length).toBe(50);
});

test('the maker entry point lists saved pages with export, edit, and delete', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker');
  await expect(page.locator('#pages-empty')).toBeVisible();

  await page.getByRole('link', { name: /Build a page/ }).click();
  await addSection(page, 'grid');
  await page.locator('#page-canvas [data-box-id]').first().click();
  await page.locator('[data-add-type="h1"]').click();
  await page.locator('h1[data-rich]').fill('Listed page');
  await expect.poll(async () => (await readStoredHistory(page))?.title).toBe('Listed page');

  await page.goto('/maker');
  const row = page.locator('#pages-body tr');
  await expect(row).toHaveCount(1);
  await expect(row.locator('td').first()).toHaveText('Listed page');

  const downloadPromise = page.waitForEvent('download');
  await row.getByRole('button', { name: 'Export Listed page' }).click();
  expect((await downloadPromise).suggestedFilename()).toBe('listed-page.json');

  await row.getByRole('link', { name: 'Edit Listed page' }).click();
  await expect(page.locator('h1[data-rich]')).toHaveText('Listed page');

  await page.goto('/maker');
  await page.getByRole('button', { name: 'Delete Listed page' }).click();
  const dialog = page.locator('#delete-page-dialog');
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(2);
  await page.locator('#confirm-delete-page').click();
  await expect(page.locator('#pages-empty')).toBeVisible();
});

test('feeds on the entry point start post pages with a header, one h1, and tagged exports', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker');
  await expect(page.locator('#feeds-list li')).toHaveText([/Articles/, /Case studies/, /Labs/]);

  await page.getByRole('link', { name: 'New post in Articles' }).click();
  const header = page.locator('#page-canvas [data-post-header="articles"]');
  await expect(header).toBeVisible();
  await expect(page.locator('[data-add-type="h1"]')).toBeDisabled();

  await header.locator('[data-meta-field="title"]').fill('A feed post');
  await header.locator('[data-meta-field="summary"]').fill('Short summary');
  await header.locator('[data-meta-field="category"]').fill('Notes');
  await page.waitForURL(/[?&]id=/);
  await expect.poll(async () => (await readStoredHistory(page)).entries.at(-1).meta?.category).toBe('Notes');
  expect((await readStoredHistory(page)).feed).toBe('articles');
  await addSection(page, 'grid');

  await page.locator('#page-canvas [data-box-id]').first().click();
  await expect(page.locator('#page-canvas h1')).toHaveCount(1);

  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('#page-canvas [data-section-id]')).toHaveCount(0);
  await expect(header.locator('[data-meta-field="title"]')).toHaveText('A feed post');

  await page.goto('/maker');
  const row = page.locator('#pages-body tr');
  await expect(row.locator('td').first()).toContainText('A feed post');
  await expect(row.locator('td').first()).toContainText('Articles');

  const downloadPromise = page.waitForEvent('download');
  await row.locator('[data-action="export"]').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('a-feed-post.json');
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(exported.page).toMatchObject({ target: 'feed', path: '/articles/a-feed-post', feed: { id: 'articles' }, post: { title: 'A feed post', summary: 'Short summary', category: 'Notes' } });

  // The static HTML export only exists in dev mode, which is what Playwright serves.
  const htmlDownload = page.waitForEvent('download');
  await row.locator('[data-action="export-html"]').click();
  const htmlFile = await htmlDownload;
  expect(htmlFile.suggestedFilename()).toBe('a-feed-post.html');
  const html = await readFile(await htmlFile.path(), 'utf8');
  expect(html).toContain('<h1 class=');
  expect(html).toContain('A feed post');
  expect(html).not.toContain('contenteditable');
  expect(html).toContain('<script type="module" src="/main.js"></script>');

  await row.getByRole('link', { name: /Edit/ }).click();
  await expect(page.locator('[data-post-header] [data-meta-field="summary"]')).toHaveText('Short summary');
});

test('imports ask before replacing a matching draft and keep its history', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker/page.html');
  await addSection(page, 'grid');
  await page.locator('#page-canvas [data-box-id]').first().click();
  await page.locator('[data-add-type="h1"]').click();
  await page.locator('h1[data-rich]').fill('Round trip');
  await page.waitForURL(/[?&]id=/);
  await expect.poll(async () => (await readStoredHistory(page))?.title).toBe('Round trip');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#export-json').click();
  const exported = await readFile(await (await downloadPromise).path());

  await page.goto('/maker');
  await page.locator('#import-input').setInputFiles({ name: 'round-trip.json', mimeType: 'application/json', buffer: exported });
  const replaceDialog = page.locator('#import-replace-dialog');
  await expect(replaceDialog).toBeVisible();
  await replaceDialog.getByRole('button', { name: 'Import as copy' }).click();
  await expect(page.locator('h1[data-rich]')).toHaveText('Round trip');

  await page.goto('/maker');
  await expect(page.locator('#pages-body tr')).toHaveCount(2);

  await page.locator('#import-input').setInputFiles({ name: 'round-trip.json', mimeType: 'application/json', buffer: exported });
  await expect(replaceDialog).toBeVisible();
  await replaceDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('#pages-body tr')).toHaveCount(2);

  await page.locator('#import-input').setInputFiles({ name: 'round-trip.json', mimeType: 'application/json', buffer: exported });
  await replaceDialog.getByRole('button', { name: 'Replace draft' }).click();
  await expect(page.locator('h1[data-rich]')).toHaveText('Round trip');
  await expect.poll(async () => (await readStoredHistory(page)).entries.length).toBeGreaterThan(1);
});

test('imports repair unsafe or invalid content and report what changed', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/maker');

  await page.locator('#import-input').setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('nope') });
  await expect(page.locator('#import-notice-dialog')).toContainText('not valid JSON');
  await page.locator('#import-notice-close').click();

  const unsafe = {
    schemaVersion: 1,
    page: {
      title: 'Unsafe',
      feed: { id: 'does-not-exist' },
      sections: [
        { type: 'nope', boxes: [] },
        {
          type: 'grid',
          columns: 99,
          background: 'neon',
          boxes: [{
            elements: [
              { type: 'h1', text: 'First' },
              { type: 'h1', text: 'Second' },
              { type: 'script', text: 'x' },
              { type: 'p', runs: [{ text: 'Link', href: 'javascript:alert(1)' }] },
              { type: 'image', src: 'javascript:alert(1)', alt: 'a', caption: 'c' },
            ],
          }],
        },
      ],
    },
  };
  await page.locator('#import-input').setInputFiles({ name: 'unsafe.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(unsafe)) });
  const notice = page.locator('#import-notice-dialog');
  await expect(notice).toContainText('Imported with changes');
  await expect(notice).toContainText('Unknown feed');
  await expect(notice).toContainText('extra h1');
  await expect(notice).toContainText('unsafe');
  await notice.getByRole('button', { name: 'Open draft' }).click();

  await expect(page.locator('#page-canvas h1')).toHaveCount(1);
  await expect(page.locator('#page-canvas h2[data-rich]')).toHaveText('Second');
  await expect(page.locator('#page-canvas a[href^="javascript"]')).toHaveCount(0);
  await expect(page.locator('#page-canvas img')).toHaveCount(0);
  await expect(page.locator('#page-canvas [data-section-id]')).toHaveCount(1);
});
