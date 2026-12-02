// New solo content for the thinking formats (Kevin, 2026-11-12): Spot the mistake, Who's due, Build the answer and Myth
// meter. Unlike conversions.ts, these are new items, not restatements, so each one is a DRAFT until Kevin (PharmD)
// signs it off: every item carries review { draft: true, author: 'claude' }, and every clinical fact it states is
// listed in `support` with its source URL and the exact supporting sentence, quoted from the page on 2026-11-12. The
// review sheet docs/review/new-content-20261112.md is written from this file by scripts/new-content-sheet.ts.
//
// Rules held here: facts come from CDC, ACIP, the Pink Book, FDA labels or a source the deck already cites, and prefer
// facts the game already teaches. No COVID-19 content outside The big picture. Patients are plain first names, shown
// with respect. Player-facing text uses no semicolons and no em dashes. Myth meter figures are real published survey
// results, quoted with their source, year and wording.
import type { Citation, Question } from '../../types';

export interface SupportQuote {
  /** What the item claims, in a few words. */
  claim: string;
  url: string;
  /** The exact sentence on that page that supports the claim. */
  quote: string;
}

export interface SoloAddition {
  /** The solo topic the item plays in. */
  topic: string;
  question: Question;
  support: readonly SupportQuote[];
}

const VERIFIED = '2026-11-12';
const cite = (id: string, publisher: string, shortDisplayLine: string, url: string): Citation => ({ id, publisher, shortDisplayLine, url, accessedDate: VERIFIED });
const REVIEW = { draft: true, author: 'claude' } as const;

const C = {
  fluKeyFacts: cite('cdc-flu-key-facts', 'CDC', 'CDC · Key facts about seasonal flu vaccine', 'https://www.cdc.gov/flu/vaccines/keyfacts.html'),
  fluMisconceptions: cite('cdc-flu-misconceptions', 'CDC', 'CDC · Misconceptions about seasonal flu and flu vaccines', 'https://www.cdc.gov/flu/prevention/misconceptions.html'),
  fluRecs: cite('cdc-flu-recs', 'CDC', 'CDC · Seasonal influenza vaccine recommendations', 'https://www.cdc.gov/flu/hcp/vax-summary/seasonal-influenza-vaccines.html'),
  fluEgg: cite('cdc-flu-egg-allergy', 'CDC', 'CDC · Flu vaccine and egg allergy', 'https://www.cdc.gov/flu/vaccines/egg-allergies.html'),
  fluCoadmin: cite('cdc-flu-coadministration', 'CDC', 'CDC · Getting flu and other vaccines at the same visit', 'https://www.cdc.gov/flu/vaccines/coadministration.html'),
  precautions: cite('cdc-contraindications-precautions', 'CDC', 'CDC · General best practices: contraindications and precautions', 'https://www.cdc.gov/vaccines/hcp/imz-best-practices/contraindications-precautions.html'),
  timing: cite('cdc-timing-spacing', 'CDC', 'CDC · General best practices: timing and spacing', 'https://www.cdc.gov/vaccines/hcp/imz-best-practices/timing-spacing-immunobiologics.html'),
  rsvAdults: cite('cdc-rsv-adults', 'CDC', 'CDC · RSV vaccine guidance for adults', 'https://www.cdc.gov/rsv/hcp/vaccine-clinical-guidance/adults.html'),
  shingrix: cite('cdc-shingrix-considerations', 'CDC', 'CDC · Shingles vaccine recommendations', 'https://www.cdc.gov/shingles/hcp/vaccine-considerations/index.html'),
  pneumo: cite('cdc-pneumococcal-recommendations', 'CDC', 'CDC · Pneumococcal vaccine recommendations', 'https://www.cdc.gov/pneumococcal/hcp/vaccine-recommendations/index.html'),
  adultNotes: cite('cdc-adult-schedule-notes', 'CDC', 'CDC · Adult immunization schedule notes', 'https://www.cdc.gov/vaccines/hcp/imz-schedules/adult-notes.html'),
  standards: cite('cdc-adult-standards', 'CDC', 'CDC · Standards for adult immunization practice', 'https://www.cdc.gov/vaccines-adults/hcp/imz-standards/index.html'),
  appcFlu2023: cite('appc-ask-flu-2023', 'Annenberg Public Policy Center', 'Annenberg Public Policy Center survey, January 2023', 'https://www.annenbergpublicpolicycenter.org/flu-vaccination-rate-holds-steady-but-misinformation-about-flu-and-covid-persists/'),
  kffMeasles2025: cite('kff-measles-poll-2025', 'KFF', 'KFF Health Information and Trust poll, April 2025', 'https://www.kff.org/other/poll-finding/kff-tracking-poll-on-health-information-and-trust-the-publics-views-on-measles-outbreaks-and-misinformation/'),
} as const;

const Q = {
  twoWeeks: { claim: 'Protection builds about two weeks after a flu shot', url: C.fluKeyFacts.url!, quote: 'It takes about two weeks after vaccination for antibodies to develop in the body and provide protection against influenza virus infection.' },
  soreArm: { claim: 'Soreness is the most common side effect and lasts 1 to 2 days', url: C.fluMisconceptions.url!, quote: 'The most common side effects from flu shots are soreness, redness, tenderness or swelling where the shot was given. Low-grade fever, headache and muscle aches also may occur. If these reactions occur, they usually begin soon after vaccination and last 1-2 days.' },
  noFlu: { claim: 'Flu shots cannot cause flu', url: C.fluMisconceptions.url!, quote: 'Flu vaccines cannot cause flu illness. Flu vaccines given with a needle (i.e., flu shots) are made with either inactivated (killed) viruses, or with only a single protein from an influenza virus.' },
  fluChanges: { claim: 'Flu viruses change, so the vaccine is reviewed each year', url: C.fluMisconceptions.url!, quote: 'Additionally, flu viruses are constantly changing, so the vaccine composition is reviewed each year and updated as needed.' },
  everySeason: { claim: 'Everyone 6 months and older, every season', url: C.fluKeyFacts.url!, quote: 'For the best protection, everyone 6 months and older should get vaccinated annually.' },
  oneDose: { claim: 'People 9 and older get one flu dose per season', url: C.fluRecs.url!, quote: 'Persons ages ≥9 years should receive 1 dose of the current season trivalent influenza vaccine annually.' },
  egg: { claim: 'Egg allergy of any severity needs no extra step', url: C.fluRecs.url!, quote: 'Egg allergy alone necessitates no additional safety measures for influenza vaccination beyond those recommended for any recipient of any vaccine, regardless of severity of previous reaction to egg.' },
  mildIllness: { claim: 'Mild illness is not a reason to wait', url: C.precautions.url!, quote: 'The safety and efficacy of vaccinating persons who have mild illnesses have been documented. Vaccination should be deferred for persons with a moderate or severe acute illness.' },
  olderFlu: { claim: 'At 65 and up, high-dose, recombinant or adjuvanted flu vaccine is preferred (also taught by game item vax-or-fiction:q30)', url: C.fluRecs.url!, quote: 'Adults aged ≥65 years should preferentially receive any one of the following higher dose or adjuvanted influenza vaccines: high-dose inactivated influenza vaccine (HD-IIV3), recombinant influenza vaccine (RIV3), or adjuvanted inactivated influenza vaccine (aIIV3).' },
  sameVisit: { claim: 'Flu and RSV vaccines can be given at one visit', url: C.fluCoadmin.url!, quote: 'Flu, COVID-19, and RSV vaccines may be given at the same visit.' },
  sameArm: { claim: 'Same arm is fine at least an inch apart', url: C.fluCoadmin.url!, quote: 'Adults and older children can get them in the same arm at least an inch apart, or they can get them in different arms.' },
  rsvOnce: { claim: 'RSV vaccine is one dose, not yearly', url: C.rsvAdults.url!, quote: 'The RSV vaccine is not currently an annual vaccine. People who have already received one dose have completed their vaccination and should not receive another dose at this time.' },
  rsvWho: { claim: 'RSV vaccine for all 75 and older, and 50 to 74 at increased risk', url: C.rsvAdults.url!, quote: 'CDC recommends a single dose of respiratory syncytial virus (RSV) vaccine for all adults ages 75 and older and adults ages 50–74 at increased risk of severe RSV illness.' },
  pcvRoutine: { claim: 'PCV for all adults 50 and older with no conjugate dose or an unknown history', url: C.pneumo.url!, quote: 'Administer PCV15, PCV20, or PCV21 for all adults 50 years or older Who have never received any pneumococcal conjugate vaccine Whose previous vaccination history is unknown' },
  pcvComplete: { claim: 'PCV20 or PCV21 alone completes the series', url: C.pneumo.url!, quote: "If PCV20 or PCV21 is used, a dose of PPSV23 isn't indicated. Regardless of which vaccine is used (PCV20 or PCV21), the patient's pneumococcal vaccinations are complete." },
  pcv15: { claim: 'PCV15 is followed by PPSV23 a year later', url: C.pneumo.url!, quote: 'If PCV15 is used, administer a dose of PPSV23 A one year later.' },
  simultaneous: { claim: 'Every vaccine a person is due for can be given at one visit, at different sites', url: C.timing.url!, quote: 'Simultaneous administration of vaccines is defined as administering more than one vaccine on the same clinic day, at different anatomic sites, and not combined in the same syringe.' },
  shingrixWho: { claim: 'Two Shingrix doses, 2 to 6 months apart, for immunocompetent adults 50 and older, with or without past shingles', url: C.shingrix.url!, quote: 'CDC recommends 2 doses of Shingrix separated by 2–6 months for immunocompetent adults aged 50 years and older: Whether or not they report a prior episode of herpes zoster.' },
  shingrixAfter: { claim: 'No wait after shingles, but not during an acute episode', url: C.shingrix.url!, quote: 'There is no specific amount of time you need to wait before administering Shingrix to patients who have had herpes zoster. However, you should not give Shingrix to patients who are experiencing an acute episode of herpes zoster.' },
  shingrixYoung: { claim: 'Under 50, Shingrix is for people who are or will be immunocompromised', url: C.shingrix.url!, quote: 'CDC recommends 2 doses of RZV to prevent shingles in adults aged ≥19 years who are or will be immunodeficient or immunosuppressed because of disease or therapy.' },
  shingrixDose2: { claim: 'Dose two 2 to 6 months after dose one', url: C.shingrix.url!, quote: 'The second dose of RZV should typically be given 2–6 months after the first.' },
  td10: { claim: 'Td or Tdap every 10 years', url: C.adultNotes.url!, quote: 'Completed primary series and received at least 1 dose Tdap at age 10 years or older: Td or Tdap every 10 years thereafter.' },
  tdapPregnancy: { claim: 'Tdap in each pregnancy, weeks 27 to 36', url: C.adultNotes.url!, quote: 'Pregnancy: 1 dose Tdap during each pregnancy, preferably in early part of gestational weeks 27–36.' },
  cleanWound: { claim: 'Clean minor wound: booster only if more than 10 years', url: C.adultNotes.url!, quote: 'For clean and minor wounds, administer Tdap or Td if more than 10 years since last dose of tetanus–toxoid–containing vaccine' },
  recommend: { claim: 'A clear recommendation is the strongest predictor of vaccination', url: C.standards.url!, quote: "A health care professional's recommendation is the strongest predictor of whether a patient gets vaccinated." },
  share: { claim: 'Share tailored reasons and address questions and concerns', url: C.standards.url!, quote: 'Share tailored reasons why vaccination is right for the patient. ... Address patient questions and concerns.' },
  offerNow: { claim: 'Recommend and offer at the same visit', url: C.standards.url!, quote: 'Recommend and offer vaccines at the same visit. Research shows that when patients receive a vaccine recommendation and are offered the vaccine at the same time, they are more likely to be vaccinated.' },
} satisfies Record<string, SupportQuote>;

export const SOLO_ADDITIONS: readonly SoloAddition[] = [
  // Spot the mistake
  {
    topic: 'flu',
    question: {
      id: 'spot-flu-protection', kind: 'spot', review: REVIEW,
      statement: 'One pharmacist line is wrong. Which one?',
      spot: {
        lines: [
          { who: 'patient', text: 'I’m 70. Is there a special flu shot for me?' },
          { who: 'pharmacist', text: 'Yes. At 65 and up, a high-dose, recombinant or adjuvanted shot is preferred.' },
          { who: 'patient', text: 'My arm got sore last time. Is that normal?' },
          { who: 'pharmacist', text: 'Yes. A sore arm is common and usually lasts a day or two.' },
          { who: 'patient', text: 'So I’m protected as soon as I leave?' },
          { who: 'pharmacist', text: 'Yes, protection starts the moment you get it.' },
        ],
        mistakeIndex: 5,
        correction: 'Not yet. It takes about two weeks after the shot for protection to build.',
      },
      reveal: 'Antibodies take about two weeks to develop after a flu shot, so getting it before flu spreads is best. The other two lines are right.',
      takeaway: 'Protection builds over about two weeks.',
      citations: [C.fluKeyFacts, C.fluMisconceptions, C.fluRecs],
    },
    support: [Q.twoWeeks, Q.olderFlu, Q.soreArm],
  },
  {
    topic: 'at-the-counter',
    question: {
      id: 'spot-counter-rsv-flu', kind: 'spot', review: REVIEW,
      statement: 'One pharmacist line is wrong. Which one?',
      spot: {
        lines: [
          { who: 'patient', text: 'I’m 76. Can I get my flu shot and RSV vaccine today?' },
          { who: 'pharmacist', text: 'Better to space them out. Come back in four weeks for RSV.' },
          { who: 'patient', text: 'Can both go in this arm?' },
          { who: 'pharmacist', text: 'Sure, as long as the shots are at least an inch apart.' },
          { who: 'patient', text: 'Will I need RSV again next year?' },
          { who: 'pharmacist', text: 'No. RSV vaccine isn’t yearly. One dose is all CDC recommends for now.' },
        ],
        mistakeIndex: 1,
        correction: 'Yes. Flu and RSV vaccines can be given at the same visit.',
      },
      reveal: 'CDC says flu and RSV vaccines may be given at the same visit, in the same arm at least an inch apart. A second visit is a missed chance.',
      takeaway: 'Same visit, same arm, an inch apart.',
      citations: [C.fluCoadmin, C.rsvAdults],
    },
    support: [Q.sameVisit, Q.sameArm, Q.rsvOnce, Q.rsvWho],
  },
  {
    topic: 'what-to-say',
    question: {
      id: 'spot-say-pneumo', kind: 'spot', review: REVIEW,
      statement: 'One pharmacist line is wrong. Which one?',
      spot: {
        lines: [
          { who: 'patient', text: 'I’m 58. My doctor says I need a pneumonia shot. I don’t know if I had one.' },
          { who: 'pharmacist', text: 'No record is fine. At 50 and up, we can give one today.' },
          { who: 'patient', text: 'Will I need another one next year?' },
          { who: 'pharmacist', text: 'Yes. Every pneumococcal shot needs a second one a year later.' },
          { who: 'patient', text: 'Can I get my flu shot today too?' },
          { who: 'pharmacist', text: 'Yes. We can give both today, in different spots.' },
        ],
        mistakeIndex: 3,
        correction: 'Not with PCV20 or PCV21. One dose completes it. Only PCV15 is followed by PPSV23.',
      },
      reveal: 'With PCV20 or PCV21, the adult series is complete in one dose. PCV15 is the one followed by PPSV23 a year later.',
      takeaway: 'PCV20 or PCV21: one and done.',
      citations: [C.pneumo, C.timing],
    },
    support: [Q.pcvRoutine, Q.pcvComplete, Q.pcv15, Q.simultaneous],
  },
  // Who's due
  {
    topic: 'flu',
    question: {
      id: 'due-flu', kind: 'due', review: REVIEW,
      statement: 'Who’s due for a flu shot today?',
      due: {
        vaccine: 'a flu shot',
        patients: [
          { name: 'Mae', detail: '81. Got a flu shot last season.', due: true, reason: 'Flu vaccine is every season, so last season’s shot doesn’t count.' },
          { name: 'Omar', detail: '45. Severe egg allergy.', due: true, reason: 'Egg allergy of any severity needs no extra step.' },
          { name: 'Jen', detail: '33. Got this season’s flu shot in September.', due: false, reason: 'Adults need one flu dose per season, and she has it.' },
          { name: 'Luis', detail: '60. Mild cold today, nothing else.', due: true, reason: 'A mild illness is not a reason to wait.' },
        ],
      },
      reveal: 'Everyone 6 months and older needs a flu vaccine every season. Egg allergy and a mild cold don’t change that. One dose a season covers adults.',
      takeaway: 'Every season. Egg allergy and a mild cold are no barrier.',
      citations: [C.fluKeyFacts, C.fluRecs, C.precautions],
    },
    support: [Q.everySeason, Q.egg, Q.oneDose, Q.mildIllness],
  },
  {
    topic: 'shingles',
    question: {
      id: 'due-shingles', kind: 'due', review: REVIEW,
      statement: 'Who’s due for a Shingrix dose today?',
      due: {
        vaccine: 'Shingrix',
        patients: [
          { name: 'Lee', detail: '52. Healthy. No shingles vaccine yet.', due: true, reason: 'Two Shingrix doses are routine at 50 and up.' },
          { name: 'Maria', detail: '64. Had shingles two years ago, now healed.', due: true, reason: 'Past shingles doesn’t change it. Vaccinate once it has healed.' },
          { name: 'Tom', detail: '40. Healthy immune system.', due: false, reason: 'Under 50, Shingrix is for people with a weakened immune system.' },
          { name: 'Pat', detail: '58. First Shingrix dose three months ago.', due: true, reason: 'Dose two goes 2 to 6 months after dose one.' },
        ],
      },
      reveal: 'CDC recommends two Shingrix doses, 2 to 6 months apart, for adults 50 and older with a healthy immune system, whether or not they’ve had shingles.',
      takeaway: 'Fifty and up, two doses, past shingles or not.',
      citations: [C.shingrix],
    },
    support: [Q.shingrixWho, Q.shingrixAfter, Q.shingrixYoung, Q.shingrixDose2],
  },
  {
    topic: 'tetanus',
    question: {
      id: 'due-tetanus', kind: 'due', review: REVIEW,
      statement: 'Who’s due for Td or Tdap today?',
      due: {
        vaccine: 'Td or Tdap',
        patients: [
          { name: 'Bea', detail: '45. Last tetanus shot 12 years ago. No wound.', due: true, reason: 'Td or Tdap is every 10 years, and it has been 12.' },
          { name: 'Priya', detail: '31. 28 weeks pregnant. Had Tdap in her last pregnancy.', due: true, reason: 'Tdap goes in each pregnancy, ideally weeks 27 to 36.' },
          { name: 'Carl', detail: '60. Tetanus booster three years ago.', due: false, reason: 'Boosters come every 10 years. Three years is covered.' },
          { name: 'Nia', detail: '38. Clean minor cut. Last booster two years ago.', due: false, reason: 'A clean minor cut needs a booster only after 10 years.' },
        ],
      },
      reveal: 'Adults get Td or Tdap every 10 years, Tdap in every pregnancy, and for a clean minor cut, a booster only if it has been more than 10 years.',
      takeaway: 'Every 10 years, and every pregnancy.',
      citations: [C.adultNotes],
    },
    support: [Q.td10, Q.tdapPregnancy, Q.cleanWound],
  },
  // Build the answer
  {
    topic: 'what-to-say',
    question: {
      id: 'craft-say-flu-from-shot', kind: 'craft', review: REVIEW,
      statement: 'Which reply works best?',
      craft: {
        patientLine: 'I got the flu from the shot last year.',
        responses: [
          { text: 'That’s not possible. It was probably just a cold.', why: 'Dismisses what they felt. Arguing makes people dig in.' },
          { text: 'Flu shots use inactivated virus or a single protein, so infection can’t occur.', why: 'True, but it lectures and never offers the shot.' },
          { text: 'That sounds rough. The shot can’t give you flu, but a sore arm or low fever can happen. Want it today?', why: 'Takes the worry seriously, names the side effects in plain words, then offers.' },
        ],
        bestIndex: 2,
      },
      reveal: 'Flu shots can’t cause flu, but a sore arm, low-grade fever or aches can follow for a day or two. CDC’s standards: address concerns, then recommend and offer.',
      takeaway: 'Hear the worry, correct it simply, then offer.',
      citations: [C.fluMisconceptions, C.standards],
    },
    support: [Q.noFlu, Q.soreArm, Q.share, Q.offerNow],
  },
  {
    topic: 'flu',
    question: {
      id: 'craft-flu-never-sick', kind: 'craft', review: REVIEW,
      statement: 'Which reply works best?',
      craft: {
        patientLine: 'I never get the flu, so I skip the shot.',
        responses: [
          { text: 'You might be right. Everyone’s different, so it’s up to you.', why: 'Agrees with the myth and makes no recommendation.' },
          { text: 'Glad you’ve stayed well. Flu viruses change, so CDC recommends a shot every season. Want it today?', why: 'Affirms them, gives one clear reason, recommends and offers now.' },
          { text: 'Not getting sick yet doesn’t mean much. That’s just luck.', why: 'Talks down to them. People who feel judged stop listening.' },
        ],
        bestIndex: 1,
      },
      reveal: 'Flu viruses keep changing, which is why CDC recommends a flu vaccine every season for everyone 6 months and older. A clear recommendation is the strongest nudge to vaccinate.',
      takeaway: 'Affirm, give one reason, recommend, offer.',
      citations: [C.fluMisconceptions, C.fluKeyFacts, C.standards],
    },
    support: [Q.fluChanges, Q.everySeason, Q.recommend, Q.offerNow],
  },
  {
    topic: 'at-the-counter',
    question: {
      id: 'craft-counter-pneumo', kind: 'craft', review: REVIEW,
      statement: 'Which reply works best?',
      craft: {
        patientLine: 'I’m 52 and healthy. I don’t need a pneumonia shot.',
        responses: [
          { text: 'CDC now recommends it for everyone 50 and up, healthy or not. One PCV20 or PCV21 dose does it. Today?', why: 'Answers the worry, recommends clearly, keeps it simple and offers now.' },
          { text: 'Totally your call. Let me know if you ever change your mind.', why: 'No recommendation at all, and a recommendation is the strongest nudge.' },
          { text: 'It’s a conjugate vaccine. Capsular polysaccharides are linked to a carrier protein.', why: 'Accurate but jargon. It never says why a healthy 52-year-old needs it.' },
        ],
        bestIndex: 0,
      },
      reveal: 'Pneumococcal conjugate vaccine is routine for all adults 50 and older, and with PCV20 or PCV21 one dose completes it. Recommend it, then offer it at the same visit.',
      takeaway: 'Fifty and up, healthy or not. Recommend, then offer.',
      citations: [C.pneumo, C.standards],
    },
    support: [Q.pcvRoutine, Q.pcvComplete, Q.recommend, Q.offerNow],
  },
  // Myth meter: real survey numbers only, each with its source, year and exact wording.
  {
    topic: 'big-picture',
    question: {
      id: 'meter-flu-shot-flu', kind: 'estimate', format: 'meter', review: REVIEW,
      statement: 'What share of US adults think you can get the flu from the flu shot?',
      estimate: { value: 29, unit: '%', tolerance: 0, ranges: [
        { label: '0–20%', min: 0, max: 20 }, { label: '20–40%', min: 20, max: 40 }, { label: '40–60%', min: 40, max: 60 },
        { label: '60–80%', min: 60, max: 80 }, { label: '80–100%', min: 80, max: 100 },
      ] },
      reveal: 'In an Annenberg survey of 1,657 US adults in January 2023, 29% said you can get the flu from the flu shot, and 16% were not sure. CDC says flu vaccines cannot cause flu illness.',
      takeaway: 'About 3 in 10 adults believe it. It is a myth.',
      citations: [C.appcFlu2023, C.fluMisconceptions],
    },
    support: [
      { claim: '29% think you can get the flu from the flu shot (APPC ASK survey, January 10 to 16, 2023, 1,657 US adults, by SSRS)', url: C.appcFlu2023.url!, quote: 'Get flu from the shot? 46% do not know you cannot get the flu from the flu shot, including 29% who think you can get the flu from the shot and 16% who are not sure.' },
      { claim: 'Survey method and dates', url: C.appcFlu2023.url!, quote: 'The nationally representative panel of 1,657 U.S. adults surveyed by SSRS for the Annenberg Public Policy Center (APPC) of the University of Pennsylvania from January 10-16, 2023, was the tenth wave of an Annenberg Science Knowledge (ASK) survey' },
      Q.noFlu,
    ],
  },
  {
    topic: 'big-picture',
    question: {
      id: 'meter-measles-vaccine-danger', kind: 'estimate', format: 'meter', review: REVIEW,
      statement: 'What share of US adults think the measles vaccine is more dangerous than measles?',
      estimate: { value: 19, unit: '%', tolerance: 0, ranges: [
        { label: '0–20%', min: 0, max: 20 }, { label: '20–40%', min: 20, max: 40 }, { label: '40–60%', min: 40, max: 60 },
        { label: '60–80%', min: 60, max: 80 }, { label: '80–100%', min: 80, max: 100 },
      ] },
      reveal: 'In a KFF poll of 1,380 US adults in April 2025, 19% said it is definitely or probably true that getting the measles vaccine is more dangerous than getting measles. KFF calls it a false claim.',
      takeaway: 'About 1 in 5 adults lean toward this false claim.',
      citations: [C.kffMeasles2025],
    },
    support: [
      { claim: '19% of adults endorse the claim that MMR vaccines are more dangerous than measles infection (KFF, April 8 to 15, 2025, 1,380 US adults)', url: C.kffMeasles2025.url!, quote: 'Fewer, but still notable shares (19% of adults, 27% of parents), endorse the claim that MMR vaccines are more dangerous than measles infections.' },
      { claim: 'The claim as KFF worded it, and KFF calls it false', url: C.kffMeasles2025.url!, quote: 'When it comes to false claims that the MMR vaccines have been proven to cause autism, that vitamin A can prevent measles infections, or that getting the measles vaccine is more dangerous than becoming infected with measles' },
    ],
  },
];

/** Additions by topic, in authored order. */
export function additionsFor(topicId: string): readonly SoloAddition[] {
  return SOLO_ADDITIONS.filter((entry) => entry.topic === topicId);
}
