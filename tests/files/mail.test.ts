import { hasRemoteImages, mailDocument, readMail, rtfToHtml } from '../../src/files/mail';

const eml = [
  'From: Jana Novak <jana@example.com>',
  'To: Sam <sam@example.com>',
  'Cc: Office <office@example.com>',
  'Subject: Price request 12160140',
  'Date: Mon, 14 Dec 2026 10:00:00 +0100',
  'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary="b1"',
  '',
  '--b1',
  'Content-Type: text/html; charset=utf-8',
  '',
  '<p>Hello <img src="cid:logo1"> <img src="https://track.example/pixel.gif"></p>',
  '--b1',
  'Content-Type: image/png; name="logo.png"',
  'Content-ID: <logo1>',
  'Content-Disposition: inline; filename="logo.png"',
  'Content-Transfer-Encoding: base64',
  '',
  'iVBORw0KGgo=',
  '--b1',
  'Content-Type: application/pdf; name="offer.pdf"',
  'Content-Disposition: attachment; filename="offer.pdf"',
  'Content-Transfer-Encoding: base64',
  '',
  'JVBERi0xLjQK',
  '--b1--',
  '',
].join('\r\n');

test('an .eml reads as subject, people, date, body and attachments; inline pictures become data', async () => {
  const m = await readMail('mail.eml', new TextEncoder().encode(eml).buffer);
  expect(m.subject).toBe('Price request 12160140');
  expect(m.from).toBe('Jana Novak <jana@example.com>');
  expect(m.to).toEqual(['Sam <sam@example.com>']);
  expect(m.cc).toEqual(['Office <office@example.com>']);
  expect(m.date?.toISOString()).toBe('2026-12-14T09:00:00.000Z');
  expect(m.html).toContain('src="data:image/png;base64,');
  expect(m.attachments.map((a) => a.name)).toEqual(['offer.pdf']);
  expect(hasRemoteImages(m.html)).toBe(true);
});

test('the message frame blocks scripts and internet pictures until they are allowed', () => {
  const off = mailDocument('<p>x</p>', '', false);
  expect(off).toContain('img-src data:;');
  expect(off).toContain("default-src 'none'");
  expect(mailDocument('<p>x</p>', '', true)).toContain('img-src data: https:;');
  expect(mailDocument('', 'a < b', false)).toContain('a &lt; b');
});

test("Outlook's RTF-wrapped HTML is unwrapped", () => {
  const rtf =
    "{\\rtf1\\ansi\\ansicpg1252\\fromhtml1 {\\*\\htmltag19 <html>}{\\*\\htmltag50 <p>}\\htmlrtf {\\htmlrtf0 Ahoj \\'e9\\htmlrtf }\\htmlrtf0 {\\*\\htmltag58 </p>}}";
  expect(rtfToHtml(rtf)).toBe('<html><p>Ahoj é</p>');
  expect(rtfToHtml('{\\rtf1 plain}')).toBeNull();
});
