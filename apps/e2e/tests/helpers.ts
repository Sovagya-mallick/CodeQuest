import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

/** A CSV fixture from packages/shared (the same files the unit tests use). */
export const fixture = (name: string) =>
  readFileSync(
    new URL(`../../../packages/shared/src/csv/fixtures/${name}`, import.meta.url),
    'utf8',
  );

let counter = 0;

/** Signs up a brand-new learner. */
export async function signUp(page: Page): Promise<void> {
  const email = `e2e.${Date.now()}.${process.pid}.${counter++}@example.com`;
  await page.goto('/signup');
  await page.getByLabel('Name').fill('Ada Tester');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('correct horse battery staple');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).not.toHaveURL(/\/signup/);
}

/** Runs onboarding and lands on the path's setup page. */
export async function onboard(page: Page, subject: string): Promise<void> {
  await page.goto('/onboarding');
  await page.getByLabel('Subject').fill(subject);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByText('Crack an interview', { exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByText('Beginner', { exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue' }).click(); // default daily time
  await page.getByRole('button', { name: 'Create my plan' }).click();
  await expect(page).toHaveURL(/\/paths\/[^/]+\/setup/);
}

/** Pastes a roadmap on the setup page and submits it. */
export async function pasteRoadmap(page: Page, csv: string): Promise<void> {
  await page.getByRole('button', { name: 'Paste the text' }).click();
  await page.getByLabel("The AI's answer").fill(csv);
  await page.getByRole('button', { name: 'Check my roadmap' }).click();
}
