import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseStatus, readProjectForm } from './model.ts';

test('accept project lifecycle states only', () => {
  assert.equal(parseStatus('archived'), 'archived');
  assert.equal(parseStatus('owner'), undefined);
  assert.equal(parseStatus(null), undefined);
});

test('trim fields, reject empty names and enforce database limits', () => {
  const form = new FormData();
  assert.equal(readProjectForm(form), null);
  form.set('name', '  Video produk  ');
  form.set('description', '  Brief  ');
  assert.deepEqual(readProjectForm(form), { name: 'Video produk', description: 'Brief' });
  form.set('description', 'a'.repeat(2001));
  assert.equal(readProjectForm(form), null);
  form.set('description', '');
  form.set('name', 'a'.repeat(121));
  assert.equal(readProjectForm(form), null);
});
