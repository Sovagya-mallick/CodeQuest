import { expect, test } from '@playwright/test';
import { fixture, onboard, pasteRoadmap, signUp } from './helpers.js';

/** Correct answers for the first lesson of valid.csv ("What is an array"). */
const FIRST_LESSON = { mcq: 'O(1)', trueFalse: 'False' };

test('a new learner builds a path from a CSV and finishes their first lesson', async ({ page }) => {
  await signUp(page);
  await onboard(page, 'Data structures');

  // The prompt is ready to copy.
  await expect(page.getByRole('button', { name: 'Copy prompt' })).toBeVisible();

  await pasteRoadmap(page, fixture('valid.csv'));
  await expect(page.getByRole('button', { name: 'Build my path' })).toBeVisible();
  await page.getByRole('button', { name: 'Build my path' }).click();
  await page.getByRole('link', { name: 'Go to my path' }).click();
  await expect(page).toHaveURL(/\/learn\/[^/]+$/);

  // The first lesson is unlocked; open it from the map.
  await page.getByRole('button', { name: /^What is an array, unlocked/ }).click();
  await page.getByRole('button', { name: 'Start lesson' }).click();
  await expect(page).toHaveURL(/\/lesson\//);

  // Notes first, then the two questions in a shuffled order.
  for (let i = 0; i < 6; i++) {
    if (await page.getByRole('heading', { name: 'Lesson complete' }).isVisible()) break;
    const gotIt = page.getByRole('button', { name: 'Got it' });
    const mcq = page.getByRole('radiogroup', { name: 'Answers' });
    const trueFalse = page.getByRole('radiogroup', { name: 'True or false' });
    await expect(
      gotIt
        .or(mcq)
        .or(trueFalse)
        .or(page.getByRole('heading', { name: 'Lesson complete' })),
    ).toBeVisible();
    if (await gotIt.isVisible()) {
      await gotIt.click();
      // This lesson has a single note: wait for the next card before looking again.
      await expect(gotIt).toBeHidden();
      continue;
    }
    if (await mcq.isVisible()) await mcq.getByRole('radio', { name: FIRST_LESSON.mcq }).click();
    else if (await trueFalse.isVisible())
      await trueFalse.getByRole('radio', { name: FIRST_LESSON.trueFalse }).click();
    else break;
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByText('Correct!')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
  }

  await expect(page.getByRole('heading', { name: 'Lesson complete' })).toBeVisible();
  await expect(page.getByText('⚡ +20 XP', { exact: true })).toBeVisible();
  await expect(page.getByText('Day 1 of a new streak!')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Back on the map: the lesson is done and the top bar shows the streak.
  await expect(page.getByRole('button', { name: /^What is an array, completed/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Streak 1 days\. 20 of 20 XP today/ })).toBeVisible();
});

test('a broken CSV lists the problems and offers a fix-it prompt', async ({ page }) => {
  await signUp(page);
  await onboard(page, 'Spanish verbs');
  await pasteRoadmap(page, fixture('errors.csv'));
  await expect(page.getByText('Fix-it prompt')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy fix-it prompt' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload the corrected file' })).toBeVisible();
});

test('the landing page, manifest and offline page are served', async ({ page, request }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Learn anything, one quest at a time.' }),
  ).toBeVisible();
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ name: 'CodeQuest', display: 'standalone', start_url: '/learn' });
  await page.goto('/offline');
  await expect(page.getByRole('heading', { name: 'You’re offline' })).toBeVisible();
});
