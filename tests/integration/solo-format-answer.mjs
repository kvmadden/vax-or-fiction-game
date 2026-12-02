// Answers a solo format question (#88 swipe, sort, match, slide and #93 spot the mistake, who's due, build the answer,
// myth meter) by tap, the way a player would, so the integration sweeps can play a whole round now that a round deals
// these formats beside the plain fact or fiction kinds.

export const SOLO_FORMATS = ['swipe', 'sort', 'match', 'slide', 'spot', 'due', 'craft', 'meter'];

/** The format the question on screen plays as, or null for a plain kind. */
export async function currentFormat(page) {
  return page.locator('[data-role="phone-dock"]').first().getAttribute('data-format', { timeout: 2_000 }).catch(() => null);
}

/**
 * Answers the format question on screen.
 * `miss` picks a wrong answer where a tap can choose one, so both verdicts show across a round.
 * `check(where)` runs once a multi-tap format is filled, before it is submitted.
 * `tap(locator)` is the click to use, so a test that paces its taps keeps its pacing.
 * `beforeSubmit()` runs just before the one tap that answers, so a test can measure that tap on its own.
 */
export async function answerFormat(page, format, { miss = false, check = async () => {}, tap = (locator) => locator.click(), beforeSubmit = async () => {}, where = format } = {}) {
  if (format === 'swipe') {
    await beforeSubmit();
    await tap(page.locator(`[data-action="vote-${miss ? 'false' : 'true'}"]`).filter({ visible: true }).first());
  } else if (format === 'slide' || format === 'meter') {
    await page.locator('[data-role="slide-input"]').focus();
    await page.keyboard.press(miss ? 'Home' : 'ArrowRight');
    await beforeSubmit();
    await tap(page.locator('[data-action="submit-slide"]'));
  } else if (format === 'spot') {
    await tap(page.locator('[data-role="spot-line"]').nth(miss ? 0 : 1));
    await check(`${where}-picked`);
    await beforeSubmit();
    await tap(page.locator('[data-action="submit-spot"]'));
  } else if (format === 'due') {
    const cards = page.locator('[data-role="due-card"]');
    const count = await cards.count();
    for (let index = 0; index < count; index += 1) await tap(cards.nth(index));
    await check(`${where}-picked`);
    await beforeSubmit();
    await tap(page.locator('[data-action="submit-due"]'));
  } else if (format === 'craft') {
    await tap(page.locator('[data-role="craft-reply"]').nth(miss ? 0 : 1));
    await check(`${where}-picked`);
    await beforeSubmit();
    await tap(page.locator('[data-action="submit-craft"]'));
  } else if (format === 'sort') {
    const pile = page.locator('[data-role="sort-chip"][data-where="pile"]');
    for (let bucket = 0; await pile.count(); bucket = 1 - bucket) {
      await tap(pile.first());
      await tap(page.locator(`[data-role="sort-bucket"][data-bucket="${bucket}"]`));
    }
    await check(`${where}-filled`);
    await beforeSubmit();
    await tap(page.locator('[data-action="submit-sort"]'));
  } else if (format === 'match') {
    const count = await page.locator('[data-role="match-left"]').count();
    for (let index = 0; index < count; index += 1) {
      await tap(page.locator(`[data-role="match-left"][data-index="${index}"]`));
      await tap(page.locator(`[data-role="match-right"][data-index="${miss ? count - 1 - index : index}"]`));
    }
    await check(`${where}-filled`);
    await beforeSubmit();
    await tap(page.locator('[data-action="submit-match"]'));
  } else throw new Error(`no way to answer a ${format} question`);
}
