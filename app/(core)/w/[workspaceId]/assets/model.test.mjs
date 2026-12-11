import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assetFileLimit, assetPath, downloadName, hasMediaHeader, literalAssetSearch, parseMime, readFilename } from './model.ts';

test('reject active or unknown MIME types and canonicalize media aliases', () => {
  assert.equal(parseMime('image/svg+xml'), undefined);
  assert.equal(parseMime('text/html'), undefined);
  assert.equal(parseMime('audio/x-wav'), 'audio/wav');
  assert.equal(parseMime('audio/x-m4a'), 'audio/mp4');
});

test('require matching file signatures for supported examples', () => {
  const png = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
  const webm = Uint8Array.of(26, 69, 223, 163);
  const riff = Buffer.from('RIFF    WEBP');
  assert.equal(hasMediaHeader('image/png', png), true);
  assert.equal(hasMediaHeader('video/webm', webm), true);
  assert.equal(hasMediaHeader('image/webp', riff), true);
  assert.equal(hasMediaHeader('audio/wav', riff), false);
  assert.equal(hasMediaHeader('image/png', Buffer.from('<html>')), false);
  assert.equal(hasMediaHeader('image/png', png.subarray(0, 7)), false);
});

test('strip browser-supplied paths, control characters and unsafe header delimiters', () => {
  assert.equal(readFilename('C:\\fakepath\\judul.mp4'), 'judul.mp4');
  assert.equal(readFilename('/abaikan/judul\u202e\u0000.mp4'), 'judul.mp4');
  assert.doesNotThrow(() => downloadName('a'.repeat(179) + '🚀'));
  assert.match(downloadName('judul\r\n"x";é.mp4'), /filename\*=UTF-8''judul%22x%22%3B%C3%A9\.mp4$/);
});

test('treat query as literal and preserve workspace storage prefix', () => {
  const regex = new RegExp(literalAssetSearch('Judul [1]+.png'), 'i');
  assert.equal(regex.test('judul [1]+.png'), true);
  assert.equal(regex.test('judul 1xxxpng'), false);
  assert.equal(assetPath('workspace-1', 'asset-2'), 'workspace-1/asset-2');
  assert.equal(assetFileLimit, 4_000_000);
});
