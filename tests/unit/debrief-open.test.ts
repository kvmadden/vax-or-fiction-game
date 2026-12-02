import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { useDebriefOpen } from '../../src/debrief/debrief-open';

const reset = () => useDebriefOpen.setState(useDebriefOpen.getInitialState(), true);

beforeEach(reset);
afterEach(reset);

test('the facilitator debrief starts closed', () => {
  assert.equal(useDebriefOpen.getState().open, false);
  assert.equal(typeof useDebriefOpen.getState().setOpen, 'function');
});

test('the facilitator can open the debrief', () => {
  useDebriefOpen.getState().setOpen(true);
  assert.equal(useDebriefOpen.getState().open, true);
});

test('the facilitator can close an open debrief', () => {
  useDebriefOpen.getState().setOpen(true);
  useDebriefOpen.getState().setOpen(false);
  assert.equal(useDebriefOpen.getState().open, false);
});

test('subscribers see debrief changes and can unsubscribe', () => {
  const changes: boolean[] = [];
  const unsubscribe = useDebriefOpen.subscribe((state) => changes.push(state.open));
  try {
    useDebriefOpen.getState().setOpen(true);
    useDebriefOpen.getState().setOpen(false);
    assert.deepEqual(changes, [true, false]);
  } finally {
    unsubscribe();
  }
  useDebriefOpen.getState().setOpen(true);
  assert.deepEqual(changes, [true, false], 'unsubscribed listeners receive no further changes');
});
