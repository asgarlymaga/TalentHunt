import { expect, test } from '@playwright/test';

/**
 * Full employer journey from front.md, run against the in-browser mock API:
 * log in -> post a job (with card preview) -> review the job_1 pipeline -> open a CV -> mark interest.
 */
const DEMO = { email: 'recruiter@techcorp.io', password: 'Password123!' };

const NEW_JOB = {
  title: 'Staff Platform Engineer',
  pitch: 'Scale the matching engine behind a million daily swipes.',
  skills: ['Kubernetes', 'Go', 'PostgreSQL'],
  salaryMin: '130000',
  salaryMax: '165000',
  salaryLabel: '$130k – $165k',
  experience: 'Lead',
};

test('employer posts a job, previews it, and works the candidate pipeline', async ({ page, context }) => {
  // Fresh seed data: the mock DB lives in localStorage and the mock session in sessionStorage.
  await page.goto('/login');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload();

  // 1. Log in with the demo employer.
  await page.getByTestId('login-email').fill(DEMO.email);
  await page.getByTestId('login-password').fill(DEMO.password);
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/jobs$/);
  await expect(page.getByTestId('job-list')).toBeVisible();

  // 2. Navigate to /jobs/new.
  await page.goto('/jobs/new');
  await expect(page.getByRole('heading', { level: 1, name: 'Post a job' })).toBeVisible();

  // 3. Fill the form: title, pitch, 3 skills, salary range, experience level.
  const submit = page.getByTestId('job-submit');
  await page.getByTestId('job-title').fill(NEW_JOB.title);
  await page.getByTestId('job-pitch').fill(NEW_JOB.pitch);
  await expect(submit).toBeDisabled(); // no skills yet: the critical validation rule

  const skillInput = page.getByTestId('skill-input');
  for (const skill of NEW_JOB.skills) {
    await skillInput.fill(skill);
    await skillInput.press('Enter');
  }
  await expect(page.getByTestId('skill-chip')).toHaveText(NEW_JOB.skills.map((s) => new RegExp(s)));

  await page.getByTestId('job-salary-min').fill(NEW_JOB.salaryMin);
  await page.getByTestId('job-salary-max').fill(NEW_JOB.salaryMax);
  await page.getByTestId('job-experience').selectOption(NEW_JOB.experience);
  await expect(submit).toBeEnabled();

  // 4. Preview the candidate's card and check it shows the entered values in the mobile card style.
  await page.getByRole('button', { name: /Preview candidate.s card/ }).click();
  const preview = page.getByTestId('job-card-preview');
  await expect(preview).toBeVisible();
  await expect(preview.getByTestId('preview-title')).toHaveText(NEW_JOB.title);
  await expect(preview.getByTestId('preview-pitch')).toContainText(NEW_JOB.pitch);
  await expect(preview.getByTestId('preview-skill')).toHaveText(NEW_JOB.skills);
  await expect(preview.getByTestId('preview-salary')).toHaveText(NEW_JOB.salaryLabel);
  await expect(preview.getByTestId('preview-experience')).toHaveText(NEW_JOB.experience);
  // Mobile mockup style: white "ticket" card, Fraunces serif title, italic pitch.
  await expect(preview).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(preview.getByTestId('preview-title')).toHaveCSS('font-family', /Fraunces/);
  await expect(preview.getByTestId('preview-pitch')).toHaveCSS('font-style', 'italic');

  // 5. Submit: the job is created and the list shows it.
  await submit.click();
  await expect(page).toHaveURL(/\/jobs$/);
  await expect(page.getByTestId('toast').filter({ hasText: NEW_JOB.title })).toBeVisible();
  await expect(page.getByTestId('job-row').filter({ hasText: NEW_JOB.title })).toBeVisible();

  // 6. Navigate to the seeded job's candidate pipeline.
  await page.goto('/jobs/job_1/candidates');
  await expect(page.getByTestId('pipeline-board')).toBeVisible();

  // 7. Three columns, each populated with mock candidates.
  const rightSwiped = page.getByTestId('column-RightSwiped');
  const matched = page.getByTestId('column-Matched');
  const applied = page.getByTestId('column-Applied');
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(3);
  await expect(rightSwiped.getByRole('heading', { level: 2 })).toBeVisible();
  await expect(page.getByTestId('count-RightSwiped')).toHaveText('2');
  await expect(page.getByTestId('count-Matched')).toHaveText('1');
  await expect(page.getByTestId('count-Applied')).toHaveText('2');
  for (const column of [rightSwiped, matched, applied]) {
    await expect(column.locator('[data-testid^="candidate-card-"]').first()).toBeVisible();
  }

  // 8. Expand an Applied card; its CV link carries a Generated/Uploaded label and opens the PDF.
  const appliedCard = applied.getByTestId('candidate-card-cand_d42');
  await expect(appliedCard.getByTestId('cv-link')).toHaveCount(0); // only revealed by expanding
  await appliedCard.getByTestId('candidate-toggle').click();
  await expect(appliedCard.getByTestId('candidate-details')).toBeVisible();
  const cvLink = appliedCard.getByTestId('cv-link');
  await expect(cvLink).toBeVisible();
  await expect(cvLink.getByTestId('cv-source')).toHaveText('Generated');
  await expect(cvLink).toHaveAttribute('href', /\.pdf$/);
  await expect(cvLink).toHaveAttribute('target', '_blank');

  const href = await cvLink.getAttribute('href');
  const pdf = await page.request.get(href ?? '');
  expect(pdf.ok()).toBe(true);
  expect(pdf.headers()['content-type']).toContain('application/pdf');

  const [cvTab] = await Promise.all([context.waitForEvent('page'), cvLink.click()]);
  await expect.poll(() => cvTab.url()).toContain('/mock-cvs/generated-d42.pdf');
  await cvTab.close();

  // The other applicant uploaded their own CV.
  await expect(applied.getByTestId('candidate-card-cand_e18').getByTestId('cv-source-badge')).toHaveText('Uploaded');

  // 9. Mark a right-swiped candidate as interested: button state changes, toast confirms, card moves.
  const candidate = rightSwiped.getByTestId('candidate-card-cand_a3f');
  const interested = candidate.getByTestId('interested-button');
  await expect(interested).toHaveText('Interested');
  await expect(interested).toHaveAttribute('aria-pressed', 'false');
  await interested.click();

  await expect(page.getByTestId('toast').filter({ hasText: 'Marked Candidate #A3F as interested' })).toBeVisible();
  const movedButton = matched.getByTestId('candidate-card-cand_a3f').getByTestId('interested-button');
  await expect(movedButton).toHaveText('Interested ✓');
  await expect(movedButton).toHaveAttribute('aria-pressed', 'true');
  await expect(movedButton).toBeEnabled();
  await expect(page.getByTestId('count-RightSwiped')).toHaveText('1');
  await expect(page.getByTestId('count-Matched')).toHaveText('2');

  // The API call persisted: after a reload the candidate is still matched.
  await page.reload();
  await expect(
    page.getByTestId('column-Matched').getByTestId('candidate-card-cand_a3f').getByTestId('interested-button'),
  ).toHaveText('Interested ✓');
});
