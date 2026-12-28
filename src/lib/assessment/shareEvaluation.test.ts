import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applyShareEvaluation } from './shareEvaluation.ts';
import type { AppData } from '../types.ts';

const data = (image: object = {}) =>
  ({
    evaluations: [
      {
        id: 'e1',
        patientId: 'p1',
        imageId: 'i1',
        woundId: 'w1',
        instructions: '',
        visibleToPatient: false,
        criteria: { imageId: 'i1', visibleToPatient: false },
      },
    ],
    images: [
      { id: 'i1', woundId: 'w1', status: 'active', ...image },
      { id: 'i2', woundId: 'w1', status: 'active' },
    ],
  }) as unknown as AppData;
const ctx = { by: 'bs1', now: '2026-12-26T08:00:00.000Z' };

test('bật: công bố lời dặn và đúng ảnh chính diện', () => {
  const d = applyShareEvaluation(data(), 'e1', { shared: true, instructions: ' Giữ khô. ' }, ctx);
  assert.equal(d.evaluations[0].visibleToPatient, true);
  assert.equal(d.evaluations[0].criteria!.visibleToPatient, true);
  assert.equal(d.evaluations[0].instructions, 'Giữ khô.');
  assert.equal(d.images[0].sharedWithPatientAt, ctx.now);
  assert.equal(d.images[1].sharedWithPatientAt, undefined);
});

test('tắt: thu lại cả hai, giữ chữ lời dặn', () => {
  const on = applyShareEvaluation(data(), 'e1', { shared: true, instructions: 'A' }, ctx);
  const off = applyShareEvaluation(on, 'e1', { shared: false, instructions: 'A' }, ctx);
  assert.equal(off.evaluations[0].visibleToPatient, false);
  assert.equal(off.evaluations[0].instructions, 'A');
  assert.equal(off.images[0].sharedWithPatientAt, undefined);
});

test('sửa lời dặn không bật lại ảnh đã ẩn; ảnh không sử dụng không được công bố', () => {
  const on = applyShareEvaluation(data(), 'e1', { shared: true, instructions: 'A' }, ctx);
  const hidden = { ...on, images: on.images.map((i) => ({ ...i, sharedWithPatientAt: undefined })) };
  assert.equal(
    applyShareEvaluation(hidden, 'e1', { shared: true, instructions: 'B' }, ctx).images[0].sharedWithPatientAt,
    undefined,
  );
  const excluded = applyShareEvaluation(data({ status: 'excluded' }), 'e1', { shared: true, instructions: 'A' }, ctx);
  assert.equal(excluded.images[0].sharedWithPatientAt, undefined);
});
