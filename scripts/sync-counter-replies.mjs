#!/usr/bin/env node
// Snapshots the approved Counter intelligence replies a facilitator debrief may offer.
//
// Counter intelligence (kvmadden/counter-intelligence-sim) owns every practice reply: each staff line there cites a
// claim in its ledger, and that repo's build refuses an unsourced or unreviewed claim. Vax or Fiction never writes a
// reply of its own. This script reads the lines named in content/counter/reply-map.json from a committed ref of that
// repo and writes src/debrief/counter-replies.generated.ts, stamped with the commit it read, so the debrief can show
// the exact words without bundling the other game.
//
//   node scripts/sync-counter-replies.mjs [--repo <path>] [--ref <git ref>] [--check]
//
// --repo defaults to ../counter-intelligence-sim beside this repo's parent, or COUNTER_REPO.
// --ref defaults to origin/main, so uncommitted edits in that checkout never leak in.
// --check rebuilds in memory and exits 1 when the generated file differs.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const repo = path.resolve(flag('--repo') ?? process.env.COUNTER_REPO ?? path.join(root, '..', 'counter-intelligence-sim'));
const ref = flag('--ref') ?? 'origin/main';
const check = args.includes('--check');
const outFile = path.join(root, 'src/debrief/counter-replies.generated.ts');
const mapFile = path.join(root, 'content/counter/reply-map.json');

if (!existsSync(path.join(repo, '.git')) && !existsSync(path.join(repo, 'HEAD'))) {
  console.error(`sync-counter-replies: no git checkout of counter-intelligence-sim at ${repo}. Pass --repo.`);
  process.exit(2);
}

const git = (...gitArgs) => execFileSync('git', ['-C', repo, ...gitArgs], { encoding: 'utf8' }).trim();
const commit = git('rev-parse', `${ref}^{commit}`);
const scratch = mkdtempSync(path.join(os.tmpdir(), 'vof-counter-'));
try {
  const archive = execFileSync('git', ['-C', repo, 'archive', commit, 'src/counter/trees', 'src/counter/claims.js']);
  execFileSync('tar', ['-x', '-C', scratch], { input: archive });

  const { CLAIMS } = await import(pathToFileURL(path.join(scratch, 'src/counter/claims.js')).href);
  const { replies } = JSON.parse(readFileSync(mapFile, 'utf8'));
  const trees = new Map();
  const treeFor = async (patientId) => {
    if (!trees.has(patientId)) {
      const module = await import(pathToFileURL(path.join(scratch, `src/counter/trees/${patientId}.js`)).href);
      if (!module[patientId]) throw new Error(`counter tree ${patientId} has no export named ${patientId}`);
      trees.set(patientId, module[patientId]);
    }
    return trees.get(patientId);
  };

  // A line or reply can carry variants keyed on conversation flags. The debrief shows the variant a player would see
  // on the way into this choice: the first whose flags the choice itself requires, else the plain one.
  const pick = (value, flags) => {
    if (typeof value === 'string') return value;
    if (!Array.isArray(value)) throw new Error('unexpected line shape');
    const matched = value.find((variant) => Array.isArray(variant.when) && variant.when.every((flagName) => flags.has(flagName)));
    const plain = value.find((variant) => !variant.when);
    const chosen = matched ?? plain ?? value[0];
    return String(chosen.text);
  };

  const entries = {};
  for (const ref of [...new Set(Object.values(replies))].sort()) {
    const [patientId, choiceId] = String(ref).split(':');
    const tree = await treeFor(patientId);
    let found = null;
    for (const [nodeId, node] of Object.entries(tree.nodes)) {
      const choice = (node.choices ?? []).find((candidate) => candidate.id === choiceId);
      if (choice) { found = { nodeId, node, choice }; break; }
    }
    if (!found) throw new Error(`${ref} is not a choice in ${patientId}'s tree at ${commit}`);
    const { nodeId, node, choice } = found;
    if (choice.push) throw new Error(`${ref} is a push line, never a practice reply`);
    if (!Array.isArray(choice.claims) || choice.claims.length === 0) throw new Error(`${ref} cites no claim`);
    const flags = new Set((choice.requires ?? []).filter((name) => !name.startsWith('!')));
    const claims = choice.claims.map((claimId) => {
      const claim = CLAIMS[claimId];
      if (!claim) throw new Error(`${ref} cites ${claimId}, which the ledger at ${commit} does not hold`);
      if (!claim.reviewedBy || !claim.reviewedOn) throw new Error(`${claimId} carries no review stamp`);
      if (!/^https:\/\//.test(claim.source?.url ?? '')) throw new Error(`${claimId} has no https source`);
      return {
        id: claimId,
        text: claim.text,
        org: claim.source.org,
        title: claim.source.title,
        url: claim.source.url,
        accessed: claim.source.accessed,
        reviewedBy: claim.reviewedBy,
        reviewedOn: claim.reviewedOn,
      };
    });
    entries[ref] = {
      patientId,
      patientName: tree.patient,
      nodeId,
      choiceId,
      patientLine: pick(node.line, flags),
      staffLine: pick(choice.label, flags),
      patientReply: pick(choice.reply, flags),
      claims,
    };
  }

  const questionMap = Object.fromEntries(Object.entries(replies).sort(([a], [b]) => a.localeCompare(b)));
  const body = `// GENERATED by scripts/sync-counter-replies.mjs from kvmadden/counter-intelligence-sim at ${commit}.
// Do not hand-edit. Edit content/counter/reply-map.json and rerun the script. Every line below is that repo's own
// authored staff line, and every claim is its ledger entry with the review stamp it carries there.

export interface CounterClaim {
  id: string;
  text: string;
  org: string;
  title: string;
  url: string;
  accessed: string;
  reviewedBy: string;
  reviewedOn: string;
}

export interface CounterReply {
  patientId: string;
  patientName: string;
  nodeId: string;
  choiceId: string;
  /** What the patient says just before this reply. */
  patientLine: string;
  /** The staff line itself: the practice reply. */
  staffLine: string;
  /** How the patient answers it. */
  patientReply: string;
  claims: CounterClaim[];
}

export const COUNTER_SOURCE = Object.freeze({
  repo: 'kvmadden/counter-intelligence-sim',
  commit: ${JSON.stringify(commit)},
  playUrl: 'https://counter-intelligence.vercel.app',
  caseUrl: 'https://kvmadden.com/projects/counter-intelligence-sim/',
});

export const COUNTER_REPLIES: Readonly<Record<string, CounterReply>> = Object.freeze(${JSON.stringify(entries, null, 2)});

/** Room question (<deckId>:<questionId>) to the reply it practices. */
export const QUESTION_REPLY_MAP: Readonly<Record<string, string>> = Object.freeze(${JSON.stringify(questionMap, null, 2)});
`;

  if (check) {
    const current = existsSync(outFile) ? readFileSync(outFile, 'utf8') : '';
    if (current !== body) {
      console.error('sync-counter-replies: src/debrief/counter-replies.generated.ts is stale. Rerun the script.');
      process.exit(1);
    }
    console.log(`sync-counter-replies: up to date with ${commit} (${Object.keys(entries).length} replies, ${Object.keys(questionMap).length} questions)`);
  } else {
    writeFileSync(outFile, body);
    console.log(`sync-counter-replies: wrote ${Object.keys(entries).length} replies for ${Object.keys(questionMap).length} questions from ${commit}`);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
