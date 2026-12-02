// Solo format conversions (Kevin, 2026-11-12: "It needs to really feel like variety."). Solo plays these in place of
// the true-or-false items they come from. Each one asserts the same fact as its source, keeps the source's reveal,
// takeaway and citations, and has the same correct answer. No new medical claims and no numbers the source item does
// not already state (an estimate's answer bins are scaffolding, not claims). Hosted decks are untouched: the source
// items still live in their generated deck files, so deleting an entry here restores the original in solo.
//
// A pick-the-myth item combines statements its sources already establish. `derivedFrom` is the item that supplies the
// myth, and `absorbs` lists the items that supply the true statements. Solo leaves the absorbed items, and any twin of
// their concepts, out of the round, so no fact plays twice. Pharmacist review sheet:
// docs/review/format-conversions-20261112.md (scripts/format-conversions-sheet.ts writes it from this file).
import type { Question } from '../../types';

declare module '../../types' {
  interface Question {
    /** `deck:question` of the bank item a solo format conversion was made from (conversions.ts). */
    derivedFrom?: string;
    /** `deck:question` ids whose established truths a pick-the-myth conversion also states. */
    absorbs?: string[];
  }
}

type ConvertedFields =
  | { kind: 'myth-among-three'; statement: string; statements: [string, string, string]; mythIndex: 0 | 1 | 2 }
  | { kind: 'estimate'; statement: string; estimate: NonNullable<Question['estimate']>; format?: 'slide' }
  | { kind: 'which-patient'; statement: string; scenario: string; choices: string[]; bestIndex: number }
  | { kind: 'order'; statement: string; steps: string[] }
  | { kind: 'binary'; statement: string; answer: boolean; format?: 'swipe' }
  // A sort's items restate, in order, `derivedFrom` and then each `absorbs` item. With Fact and Fiction buckets an
  // item goes in Fact exactly when its source is true.
  | { kind: 'sort'; statement: string; sort: NonNullable<Question['sort']> }
  // A match's pairs restate facts its sources state: `derivedFrom`, then each `absorbs` item, in pair order.
  | { kind: 'match'; statement: string; pairs: NonNullable<Question['pairs']> };

export interface SoloConversion {
  /** The solo topic the conversion plays in. */
  topic: string;
  /** `deck:question` of the item this replaces: a true-or-false item, or a which-reply-is-better one in What to say. */
  derivedFrom: string;
  /** Pick-the-myth only: the items whose true statements it also carries, in `statements` order, myth excluded. */
  absorbs?: readonly string[];
  /** Items whose stated facts a step or option also draws on, without leaving the round (citations are merged). */
  alsoFrom?: readonly string[];
  fields: ConvertedFields;
}

/** Answer bins for an estimate, ascending. Bounds only sort the guesses, they claim nothing. */
const bins = (...ranges: [string, number, number][]) => ranges.map(([label, min, max]) => ({ label, min, max }));

const FORMAT_CONVERSIONS: readonly SoloConversion[] = [
  // Flu
  {
    topic: 'flu',
    derivedFrom: 'vax-or-fiction:q2',
    fields: {
      kind: 'estimate',
      format: 'slide',
      statement: 'In the week after a confirmed flu infection, about how many times higher can heart-attack risk be?',
      estimate: { value: 6, unit: 'times', tolerance: 0, ranges: bins(['1–2 times', 1, 2], ['2–4 times', 2, 4], ['4–8 times', 4, 8], ['8–16 times', 8, 16]) },
    },
  },
  {
    topic: 'flu',
    derivedFrom: 'vax-or-fiction:q35',
    fields: {
      kind: 'binary',
      format: 'swipe',
      statement: 'A mild cold, even with a low fever, does not by itself require delaying an inactivated flu shot.',
      answer: true,
    },
  },
  {
    topic: 'flu',
    derivedFrom: 'influenza:q8',
    absorbs: ['influenza:q1', 'influenza:q5'],
    fields: {
      kind: 'myth-among-three',
      statement: 'Which of these about flu vaccination is the myth?',
      statements: [
        'CDC recommends a flu vaccine every year for everyone 6 months and older.',
        'Antivirals started after symptoms begin replace the yearly flu vaccine.',
        'For most people, September or October is the ideal time for a flu shot.',
      ],
      mythIndex: 1,
    },
  },
  {
    topic: 'flu',
    derivedFrom: 'vax-or-fiction:q18',
    fields: {
      kind: 'which-patient',
      statement: 'Any extra step for this flu shot?',
      scenario: 'An adult who once had a severe reaction to eggs wants a flu shot.',
      choices: ['No extra step. Use any age- and health-appropriate flu vaccine.', 'Add an extra safety step because of the egg allergy.'],
      bestIndex: 0,
    },
  },
  // RSV
  {
    topic: 'rsv',
    derivedFrom: 'rsv:q2',
    absorbs: ['flagship-r2:q13', 'rsv:q7'],
    fields: {
      kind: 'myth-among-three',
      statement: 'Which of these about RSV is the myth?',
      statements: [
        'Heart failure can raise an adult’s risk for severe RSV, even without lung disease.',
        'Arexvy and Abrysvo use a lab-made RSV protein, not live virus.',
        'Like flu vaccine, RSV vaccine is repeated before every season.',
      ],
      mythIndex: 2,
    },
  },
  {
    topic: 'rsv',
    derivedFrom: 'season-2:q5',
    fields: {
      kind: 'estimate',
      format: 'slide',
      statement: 'Maternal RSV vaccination at 32 through 36 weeks cuts severe RSV in infants by about how much?',
      estimate: { value: 80, unit: '%', tolerance: 0, ranges: bins(['Under 25%', 0, 25], ['25–50%', 25, 50], ['50–75%', 50, 75], ['Over 75%', 75, 100]) },
    },
  },
  {
    topic: 'rsv',
    derivedFrom: 'rsv:q8',
    fields: {
      kind: 'which-patient',
      statement: 'Both vaccines at this visit?',
      scenario: 'An adult due for an RSV vaccine and a flu shot is at the counter.',
      choices: ['Give both at this visit.', 'Give one now. Together they interfere.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'rsv',
    derivedFrom: 'rsv:q6',
    fields: {
      kind: 'which-patient',
      statement: 'Does this adult need another RSV dose?',
      scenario: 'An adult got an RSV vaccine while sick with a fever.',
      choices: ['No. One dose completes vaccination for now.', 'Yes. Because of the fever, give a second dose later.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'rsv',
    derivedFrom: 'rsv:q3',
    fields: {
      kind: 'estimate',
      statement: 'Adults with chronic heart or lung disease qualify for RSV vaccine starting at what age?',
      estimate: { value: 50, unit: 'and older', tolerance: 0, ranges: bins(['19–39', 19, 39.5], ['40–49', 39.5, 49.5], ['50–59', 49.5, 59.5], ['60 and older', 59.5, 90]) },
    },
  },
  // Shingles
  {
    topic: 'shingles',
    derivedFrom: 'vax-or-fiction:q11',
    fields: {
      kind: 'binary',
      format: 'swipe',
      statement: 'A late second Shingrix dose means the series must be restarted.',
      answer: false,
    },
  },
  {
    topic: 'shingles',
    derivedFrom: 'shingles:q8',
    fields: {
      kind: 'which-patient',
      statement: 'How should this Shingrix dose go in?',
      scenario: 'An eligible adult is ready for a Shingrix dose.',
      choices: ['Into the muscle, preferably the deltoid.', 'Under the skin, in the upper outer triceps.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'shingles',
    derivedFrom: 'shingles:q7',
    fields: {
      kind: 'which-patient',
      statement: 'Give Shingrix dose two as planned?',
      scenario: 'After dose one, an adult had a sore arm, fatigue and muscle aches that went away within 2 to 3 days.',
      choices: ['Yes. Those reactions are expected and pass.', 'No. Cancel dose two because of the reaction.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'shingles',
    derivedFrom: 'shingles:q6',
    absorbs: ['flagship-r2:q17', 'vax-or-fiction:q6'],
    fields: {
      kind: 'myth-among-three',
      statement: 'Which of these about shingles is the myth?',
      statements: [
        'Shingrix contains live virus that can cause a shingles rash.',
        'Shingles involving the eye can cause permanent vision loss.',
        'Shingles pain can continue for years after the rash disappears.',
      ],
      mythIndex: 0,
    },
  },
  {
    topic: 'shingles',
    derivedFrom: 'season-2:q12',
    fields: {
      kind: 'which-patient',
      statement: 'Shingrix for this patient?',
      scenario: 'An adult 50 or older got Zostavax in the past and asks about Shingrix.',
      choices: ['Recommend the two-dose Shingrix series.', 'No Shingrix needed after Zostavax.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'shingles',
    derivedFrom: 'shingles:q5',
    fields: {
      kind: 'estimate',
      statement: 'Shingrix is recommended for adults who are or will be immunocompromised starting at what age?',
      estimate: { value: 19, unit: 'and older', tolerance: 0, ranges: bins(['Under 18', 9, 17.5], ['18–29', 17.5, 29.5], ['30–49', 29.5, 49.5], ['50 and older', 49.5, 90]) },
    },
  },
  // Pneumococcal
  {
    topic: 'pneumococcal',
    derivedFrom: 'season-2:q4',
    fields: {
      kind: 'estimate',
      format: 'slide',
      statement: 'Compared with other adults, about how many times higher is the rate of invasive pneumococcal disease in adults with diabetes?',
      estimate: { value: 3, unit: 'times', tolerance: 0, ranges: bins(['1–1.5 times', 1, 1.5], ['1.5–2.5 times', 1.5, 2.5], ['2.5–4 times', 2.5, 4], ['4–10 times', 4, 10]) },
    },
  },
  {
    topic: 'pneumococcal',
    derivedFrom: 'pneumococcal:q6',
    fields: {
      kind: 'which-patient',
      statement: 'What does this adult need?',
      scenario: 'An adult 50 or older whose only pneumococcal vaccine was PCV13, given more than a year ago.',
      choices: ['A dose of PCV20 or PCV21.', 'No more pneumococcal vaccines.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'pneumococcal',
    derivedFrom: 'pneumococcal:q8',
    absorbs: ['pneumococcal:q3', 'vax-or-fiction:q1'],
    fields: {
      kind: 'myth-among-three',
      statement: 'Which of these about pneumococcal disease and vaccines is the myth?',
      statements: [
        'Prevnar 20 and Capvaxive are single doses with no routine PPSV23 follow-up.',
        'Pneumococcal disease can also cause bloodstream infection and meningitis.',
        'Conjugate vaccines contain live bacteria that can cause pneumonia.',
      ],
      mythIndex: 2,
    },
  },
  {
    topic: 'pneumococcal',
    derivedFrom: 'pneumococcal:q4',
    fields: {
      kind: 'which-patient',
      statement: 'Pneumococcal vaccine now?',
      scenario: 'An adult aged 19 through 49 with asthma asks about pneumococcal vaccine.',
      choices: ['Vaccinate now.', 'Wait until age 50.'],
      bestIndex: 0,
    },
  },
  // HPV
  {
    topic: 'hpv',
    derivedFrom: 'season-2:q9',
    fields: {
      kind: 'estimate',
      format: 'slide',
      statement: 'About what share of cervical cancers come from HPV types Gardasil 9 does not cover?',
      estimate: { value: 15, unit: '%', tolerance: 0, ranges: bins(['Under 10%', 0, 10], ['10–25%', 10, 25], ['25–50%', 25, 50], ['Over 50%', 50, 100]) },
    },
  },
  {
    topic: 'hpv',
    derivedFrom: 'vax-or-fiction:q4',
    fields: {
      kind: 'estimate',
      statement: 'CDC estimates about 11,100 cervical cancers in women each year. About how many HPV throat cancers in men?',
      estimate: { value: 13600, tolerance: 0, ranges: bins(['Under 5,000', 0, 5000], ['5,000–11,000', 5000, 11000], ['11,000–20,000', 11000, 20000], ['Over 20,000', 20000, 60000]) },
    },
  },
  {
    topic: 'hpv',
    derivedFrom: 'hpv:q8',
    fields: {
      kind: 'which-patient',
      statement: 'Pregnant partway through the series. What now?',
      scenario: 'A patient learns she is pregnant after starting the HPV vaccine series.',
      choices: ['Pause the series and resume after delivery.', 'Keep giving doses on the usual schedule.', 'Recommend ending the pregnancy.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'hpv',
    derivedFrom: 'hpv:q5',
    fields: {
      kind: 'which-patient',
      statement: 'Still offer HPV vaccine?',
      scenario: 'An eligible adult who never got HPV vaccine had an abnormal Pap smear in the past.',
      choices: ['Yes. It still protects against types not yet acquired.', 'No. Past exposure removes the benefit.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'hpv',
    derivedFrom: 'hpv:q2',
    absorbs: ['hpv:q3', 'hpv:q7'],
    fields: {
      kind: 'myth-among-three',
      statement: 'Which of these about HPV vaccine is the myth?',
      statements: [
        'Starting before the 15th birthday means two doses, 6 to 12 months apart.',
        'Vaccinated people still need routine cervical cancer screening.',
        'Routine HPV vaccination is only for girls, since boys don’t get HPV cancers.',
      ],
      mythIndex: 2,
    },
  },
  // Hepatitis B
  {
    topic: 'hepatitis-b',
    derivedFrom: 'flagship-r2:q1',
    fields: {
      kind: 'estimate',
      format: 'slide',
      statement: 'About what share of people living with hepatitis B do not know they have it?',
      estimate: { value: 50, unit: '%', tolerance: 0, ranges: bins(['Under 20%', 0, 20], ['20–40%', 20, 40], ['40–60%', 40, 60], ['60–80%', 60, 80], ['Over 80%', 80, 100]) },
    },
  },
  {
    topic: 'hepatitis-b',
    derivedFrom: 'flagship-r2:q9',
    fields: {
      kind: 'estimate',
      statement: 'Hepatitis B can stay infectious on a surface for at least how many days?',
      estimate: { value: 7, unit: 'days', tolerance: 0, ranges: bins(['Under a day', 0, 1], ['1–3 days', 1, 3], ['3–6 days', 3, 6], ['About a week or more', 6, 30]) },
    },
  },
  {
    topic: 'hepatitis-b',
    derivedFrom: 'hepatitis-b:q2',
    fields: {
      kind: 'which-patient',
      statement: 'Hepatitis B vaccine for this patient?',
      scenario: 'An adult 60 or older with no hepatitis B risk factors asks for the vaccine.',
      choices: ['Vaccinate. Wanting protection is enough.', 'Decline. They need a risk factor first.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'hepatitis-b',
    derivedFrom: 'vax-or-fiction:q12',
    fields: {
      kind: 'binary',
      format: 'swipe',
      statement: 'Adults should wait for hepatitis B blood-test results before starting vaccination.',
      answer: false,
    },
  },
  {
    topic: 'hepatitis-b',
    derivedFrom: 'hepatitis-b:q6',
    fields: {
      kind: 'which-patient',
      statement: 'The next hepatitis B dose is overdue. What now?',
      scenario: 'An adult is back for their next hepatitis B dose, well past its scheduled date.',
      choices: ['Give the next dose. Do not restart.', 'Restart the series from dose one.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'hepatitis-b',
    derivedFrom: 'hepatitis-b:q8',
    absorbs: ['hepatitis-b:q7', 'hepatitis-b:q5'],
    fields: {
      kind: 'myth-among-three',
      statement: 'Which of these about hepatitis B is the myth?',
      statements: [
        'Hepatitis B vaccine also protects against hepatitis D.',
        'People who test positive for hepatitis B surface antigen need yearly vaccine boosters.',
        'CDC recommends one-time hepatitis B screening with a triple panel for all adults 18 and older.',
      ],
      mythIndex: 1,
    },
  },
  // Tetanus and whooping cough
  {
    topic: 'tetanus',
    derivedFrom: 'tdap:q2',
    fields: {
      kind: 'estimate',
      format: 'slide',
      statement: 'Adults need a tetanus and diphtheria booster every how many years?',
      estimate: { value: 10, unit: 'years', tolerance: 0, ranges: bins(['Under 3 years', 0, 3], ['3–7 years', 3, 7], ['7–12 years', 7, 12], ['Over 12 years', 12, 30]) },
    },
  },
  {
    topic: 'tetanus',
    derivedFrom: 'season-2:q16',
    fields: {
      kind: 'which-patient',
      statement: 'Booster for this clean cut?',
      scenario: 'A clean minor cut. The last tetanus booster was two years ago.',
      choices: ['No booster needed today.', 'Give a booster today.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'tetanus',
    derivedFrom: 'tdap:q8',
    fields: {
      kind: 'which-patient',
      statement: 'What’s the plan for future tetanus doses?',
      scenario: 'An adult had an Arthus-type reaction after their last tetanus-containing dose.',
      choices: ['Wait at least 10 years after that dose, even for a wound.', 'Never give a tetanus vaccine again.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'tetanus',
    derivedFrom: 'tdap:q6',
    absorbs: ['tdap:q7', 'tdap:q4'],
    fields: {
      kind: 'myth-among-three',
      statement: 'Which of these about tetanus and Tdap is the myth?',
      statements: [
        'Tdap can be used wherever a Td booster or tetanus wound dose is indicated.',
        'Vaccinating household contacts protects infants better than vaccinating in pregnancy.',
        'Tetanus does not spread between people, so each person needs their own vaccination.',
      ],
      mythIndex: 1,
    },
  },
  {
    topic: 'tetanus',
    derivedFrom: 'tdap:q3',
    fields: {
      kind: 'estimate',
      statement: 'For a contaminated or dirty wound, a tetanus booster is indicated once at least how many years have passed since the last dose?',
      estimate: { value: 5, unit: 'years', tolerance: 0, ranges: bins(['1–2 years', 0.5, 2.5], ['3–4 years', 2.5, 4.5], ['5–7 years', 4.5, 7.5], ['8 years or more', 7.5, 20]) },
    },
  },
  // At the counter
  {
    topic: 'at-the-counter',
    derivedFrom: 'flagship-r2:q8',
    fields: {
      kind: 'estimate',
      statement: 'Two injectable vaccines can go in the same arm at one visit. At least how far apart should the sites be?',
      estimate: { value: 1, unit: 'inch', tolerance: 0, ranges: bins(['Under half an inch', 0, 0.5], ['About an inch', 0.5, 1.5], ['2 to 3 inches', 1.5, 3], ['More than 3 inches', 3, 6]) },
    },
  },
  {
    topic: 'at-the-counter',
    derivedFrom: 'vax-or-fiction:q36',
    fields: {
      kind: 'which-patient',
      statement: 'Which liquid reconstitutes this vaccine?',
      scenario: 'The vaccine’s supplied diluent and a bottle of stock sterile water both look clear.',
      choices: ['The diluent supplied for that vaccine.', 'Either one, since both look clear.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'at-the-counter',
    derivedFrom: 'co-administration:q8',
    fields: {
      kind: 'which-patient',
      statement: 'A patient hesitates about several shots. What now?',
      scenario: 'A patient is unsure about getting multiple injections today.',
      choices: ['Answer their questions. If they still decline, document it.', 'Insist on all doses, or turn them away.'],
      bestIndex: 0,
    },
  },
  {
    topic: 'at-the-counter',
    derivedFrom: 'vax-or-fiction:q17',
    fields: {
      kind: 'estimate',
      format: 'slide',
      statement: 'Two different live injectable or intranasal vaccines not given the same day must be at least how many weeks apart?',
      estimate: { value: 4, unit: 'weeks', tolerance: 0, ranges: bins(['Under 2 weeks', 0, 2], ['2–3 weeks', 2, 3], ['3–6 weeks', 3, 6], ['Over 6 weeks', 6, 12]) },
    },
  },
  {
    topic: 'at-the-counter',
    derivedFrom: 'co-administration:q5',
    fields: {
      kind: 'estimate',
      statement: 'A strong provider recommendation makes a patient about how many times more likely to get vaccinated?',
      estimate: { value: 4, unit: 'to 5 times', tolerance: 0, ranges: bins(['About the same', 0.9, 1.5], ['About 2 times', 1.5, 3], ['4 to 5 times', 3, 6], ['10 times or more', 6, 20]) },
    },
  },
  {
    topic: 'at-the-counter',
    derivedFrom: 'co-administration:q2',
    fields: {
      kind: 'which-patient',
      statement: 'Several vaccines at once. What’s true?',
      scenario: 'A patient worries that getting several vaccines at one visit will overload their immune system.',
      choices: ['Same-day vaccines work about as well as separate visits.', 'Several at once overloads the immune system.'],
      bestIndex: 0,
    },
  },
  // What to say.
  {
    topic: 'what-to-say',
    derivedFrom: 'art-of-the-offer:q1',
    fields: {
      kind: 'estimate',
      statement: 'A strong provider recommendation makes a patient about how many times more likely to get vaccinated?',
      estimate: { value: 4, unit: 'to 5 times', tolerance: 0, ranges: bins(['About the same', 0.9, 1.5], ['About 2 times', 1.5, 3], ['4 to 5 times', 3, 6], ['10 times or more', 6, 20]) },
    },
  },
  {
    topic: 'what-to-say',
    derivedFrom: 'art-of-the-offer:q14',
    fields: {
      kind: 'estimate',
      statement: 'A pregnant patient asks for Abrysvo. From what week of pregnancy is it recommended?',
      estimate: { value: 32, unit: 'weeks', tolerance: 0, ranges: bins(['Under 20 weeks', 0, 19.5], ['20–29 weeks', 19.5, 29.5], ['30–36 weeks', 29.5, 36.5], ['37 weeks or later', 36.5, 42]) },
    },
  },
  {
    topic: 'what-to-say',
    derivedFrom: 'art-of-the-offer:q20',
    fields: {
      kind: 'estimate',
      statement: 'A patient starting HPV vaccine asks if two doses will do. From what age does the series take three doses?',
      estimate: { value: 15, unit: 'and older', tolerance: 0, ranges: bins(['9–11', 8.5, 11.5], ['12–14', 11.5, 14.5], ['15–16', 14.5, 16.5], ['17–26', 16.5, 26.5]) },
    },
  },
  {
    topic: 'what-to-say',
    derivedFrom: 'art-of-the-offer:q18',
    fields: {
      kind: 'estimate',
      statement: 'A patient asks how many shots finish the adult hepatitis B series with Heplisav-B. How many?',
      estimate: { value: 2, unit: 'shots', tolerance: 0, ranges: bins(['1 shot', 0.5, 1.5], ['2 shots', 1.5, 2.5], ['3 shots', 2.5, 3.5], ['4 or more', 3.5, 6]) },
    },
  },
  {
    topic: 'what-to-say',
    derivedFrom: 'art-of-the-offer:q7',
    fields: {
      kind: 'binary',
      statement: 'A patient who once got hives and facial swelling from eggs can still get any routine flu shot.',
      answer: true,
    },
  },
  {
    topic: 'what-to-say',
    derivedFrom: 'art-of-the-offer:q13',
    fields: {
      kind: 'binary',
      format: 'swipe',
      statement: 'A pregnant patient who had Tdap 18 months ago, in an earlier pregnancy, is already covered for this baby.',
      answer: false,
    },
  },
  {
    topic: 'what-to-say',
    derivedFrom: 'art-of-the-offer:q4',
    fields: {
      kind: 'binary',
      statement: 'A patient getting a first Shingrix dose has to wait four weeks before a Tdap booster.',
      answer: false,
    },
  },
  {
    topic: 'what-to-say',
    derivedFrom: 'art-of-the-offer:q19',
    absorbs: ['vax-or-fiction:q16', 'art-of-the-offer:q8'],
    fields: {
      kind: 'myth-among-three',
      statement: 'Which of these lines about Shingrix is the myth?',
      statements: [
        'Having had shingles doesn’t protect you going forward, but the vaccine still helps.',
        'One dose gives you all the protection you need, so you can skip dose two.',
        'Shingles risk rises after 50 as immunity to the virus declines, even if you are fit.',
      ],
      mythIndex: 1,
    },
  },
  {
    topic: 'what-to-say',
    derivedFrom: 'art-of-the-offer:q5',
    absorbs: ['art-of-the-offer:q10', 'art-of-the-offer:q12'],
    fields: {
      kind: 'myth-among-three',
      statement: 'Which of these lines to a patient is the myth?',
      statements: [
        'Getting vaccinated in pregnancy passes protective antibodies to your baby.',
        'Side effects like a low fever usually pass within a few days. The shot can’t give you flu.',
        'RSV and pneumococcal vaccines are never given together because of side effects.',
      ],
      mythIndex: 2,
    },
  },
  // The big picture. Its other true-or-false items are COVID-19 questions, which this pass leaves alone.
  {
    topic: 'big-picture',
    derivedFrom: 'season-2:q7',
    fields: {
      kind: 'estimate',
      format: 'slide',
      statement: 'In what year was smallpox declared eradicated?',
      estimate: { value: 1980, tolerance: 0, ranges: bins(['Before 1950', 1900, 1950], ['1950s or 1960s', 1950, 1970], ['1970s or 1980s', 1970, 1990], ['1990s or 2000s', 1990, 2010]) },
    },
  },
  {
    topic: 'big-picture',
    derivedFrom: 'flagship:q17',
    alsoFrom: ['season-2:q7'],
    fields: {
      kind: 'order',
      statement: 'Put these in order, earliest first.',
      steps: ['Edward Jenner demonstrates smallpox vaccination.', 'Germ theory is firmly established.', 'Smallpox is declared eradicated.'],
    },
  },
];

// Interactive formats (Kevin, 2026-11-12: "I want a fun variety of question types that are fun to interact with.").
// A swipe plays a true-or-false item word for word as a card, a slide plays an estimate above on a slider (format), and
// a sort or a match restates facts its sources already state, in their own words where they fit on a chip.
export const SOLO_INTERACTIVE_CONVERSIONS: readonly SoloConversion[] = [
  // Swipe it: the original statement and answer, unchanged.
  {
    topic: 'rsv',
    derivedFrom: 'vax-or-fiction:q5',
    fields: {
      kind: 'binary',
      format: 'swipe',
      statement: 'Older adults hospitalized with RSV rarely need intensive care.',
      answer: false,
    },
  },
  {
    topic: 'pneumococcal',
    derivedFrom: 'pneumococcal:q7',
    fields: {
      kind: 'binary',
      format: 'swipe',
      statement: 'When PCV15 is administered to an indicated adult, it should be followed by a dose of PPSV23 at least one year later in immunocompetent adults.',
      answer: true,
    },
  },
  {
    topic: 'hpv',
    derivedFrom: 'vax-or-fiction:q23',
    fields: {
      kind: 'binary',
      format: 'swipe',
      statement: 'A 35-year-old not adequately vaccinated for HPV may decide to get HPV vaccine after clinician discussion.',
      answer: true,
    },
  },
  {
    topic: 'tetanus',
    derivedFrom: 'tdap:q5',
    fields: {
      kind: 'binary',
      format: 'swipe',
      statement: 'Adult pertussis infection characteristically presents with the loud, high-pitched inspiratory whoop.',
      answer: false,
    },
  },
  {
    topic: 'at-the-counter',
    derivedFrom: 'co-administration:q7',
    fields: {
      kind: 'binary',
      format: 'swipe',
      statement: 'The injection site for each vaccine given should be documented in the patient’s medical record.',
      answer: true,
    },
  },
  {
    topic: 'big-picture',
    derivedFrom: 'flagship-r2:q20',
    fields: {
      kind: 'binary',
      format: 'swipe',
      statement: 'Different vaccine recommendations can help prevent infections, some cancers, and cardiac complications.',
      answer: true,
    },
  },
  // The big picture may carry COVID-19 content (Kevin, 2026-11-12: "You can include covid in the big picture."). Only
  // there. This swipe plays its COVID-19 item word for word, so the topic meets the third cap with four formats.
  {
    topic: 'big-picture',
    derivedFrom: 'season-2:q1',
    fields: {
      kind: 'binary',
      format: 'swipe',
      statement: 'COVID-19 can raise stroke risk in the months after infection.',
      answer: true,
    },
  },
  // Sort it: Fact and Fiction buckets. Item one restates derivedFrom, the rest restate each absorbed item in order.
  {
    topic: 'flu',
    derivedFrom: 'season-2:q2',
    absorbs: ['season-2:q11', 'influenza:q2', 'influenza:q4'],
    fields: {
      kind: 'sort',
      statement: 'Sort each one about flu shots: fact or fiction?',
      sort: {
        buckets: ['Fact', 'Fiction'],
        items: [
          { text: 'Fever or aches after a flu shot mean a mild flu case', bucket: 1 },
          { text: 'A yearly flu shot lowers heart events in heart patients', bucket: 0 },
          { text: 'Adults 65 and older have preferred flu vaccines', bucket: 0 },
          { text: 'Flu shots can’t cause flu', bucket: 0 },
        ],
      },
    },
  },
  {
    topic: 'shingles',
    derivedFrom: 'vax-or-fiction:q3',
    absorbs: ['shingles:q1', 'season-2:q3', 'shingles:q3'],
    fields: {
      kind: 'sort',
      statement: 'Sort each one about shingles: fact or fiction?',
      sort: {
        buckets: ['Fact', 'Fiction'],
        items: [
          { text: 'After shingles, Shingrix is no longer recommended', bucket: 1 },
          { text: 'Shingrix is routine for immunocompetent adults 50+', bucket: 0 },
          { text: 'Stroke risk rises in the month after shingles', bucket: 0 },
          { text: 'Shingrix is two doses, 2 to 6 months apart', bucket: 0 },
        ],
      },
    },
  },
  // Match it: each pair restates one source's fact, derivedFrom first, then each absorbed item.
  {
    topic: 'tetanus',
    derivedFrom: 'season-2:q20',
    fields: {
      kind: 'match',
      statement: 'Match each adult vaccine with what it can help prevent.',
      pairs: [
        { left: 'HPV vaccine', right: 'Throat cancers' },
        { left: 'Flu vaccine', right: 'Flu-related heart attacks' },
        { left: 'Tdap in pregnancy', right: 'Whooping cough in babies' },
      ],
    },
  },
];

/** Conversions by the `deck:question` they replace. */
/** Every solo conversion: the format-variety pass, then the interactive formats. */
export const SOLO_CONVERSIONS: readonly SoloConversion[] = [...FORMAT_CONVERSIONS, ...SOLO_INTERACTIVE_CONVERSIONS];

export const SOLO_CONVERSIONS_BY_SOURCE: ReadonlyMap<string, SoloConversion> = new Map(SOLO_CONVERSIONS.map((entry) => [entry.derivedFrom, entry]));

/**
 * The question solo deals for a converted source: the source's id, deck, reveal, takeaway and their emphasis, with the
 * new format's fields in place of the true-or-false ones, and the citations of every item it draws on. Fields that
 * belonged to the old stem (its answer, its stem emphasis, tap-after reasons) stay behind with the source.
 */
export function convertedQuestion(source: Question, conversion: SoloConversion, drawnOn: readonly Question[] = []): Question {
  const {
    answer: _answer, emphasis: _emphasis, reasons: _reasons, mythQuote: _mythQuote, statements: _statements, mythIndex: _mythIndex,
    estimate: _estimate, steps: _steps, choices: _choices, bestIndex: _bestIndex, scenario: _scenario, scenarioVoice: _voice, reply: _reply,
    sort: _sort, pairs: _pairs, format: _format,
    ...kept
  } = source as Question & { mythQuote?: string };
  const citations = [...(source.citations ?? [])];
  for (const other of drawnOn) {
    for (const citation of other.citations ?? []) if (!citations.some((entry) => entry.id === citation.id)) citations.push(citation);
  }
  return {
    ...kept,
    ...conversion.fields,
    derivedFrom: conversion.derivedFrom,
    ...(conversion.absorbs ? { absorbs: [...conversion.absorbs] } : {}),
    citations,
  } as Question;
}
