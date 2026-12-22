// The live site keeps the files of the last versions only (scripts/publish-web.js).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { filesIn, prune, KEEP } = require('../../scripts/publish-web');

let site;
beforeEach(() => (site = fs.mkdtempSync(path.join(os.tmpdir(), 'kompas-site-'))));
afterEach(() => fs.rmSync(site, { recursive: true, force: true }));

const put = (...names) =>
  names.forEach((n) => {
    fs.mkdirSync(path.dirname(path.join(site, n)), { recursive: true });
    fs.writeFileSync(path.join(site, n), n);
  });
/** What a deploy does: the new build is copied over the site, then the old files go. */
const deploy = (...build) => {
  put(...build);
  prune(site, build);
};

test('the first time everything already there counts as one old version, so nothing goes', () => {
  put('js/ancient.js', '.git/config');
  deploy('index.html', 'js/1.js');
  expect(filesIn(site).sort()).toEqual(['index.html', 'js/1.js', 'js/ancient.js', 'versions.json']);
});

test('a file goes once none of the kept versions has it; one still in use stays', () => {
  put('js/ancient.js', '.git/config');
  for (let i = 1; i <= KEEP + 1; i++) deploy('index.html', 'js/(tabs)/shared [x].js', `js/${i}.js`);
  const left = filesIn(site);
  expect(left).not.toContain('js/ancient.js');
  expect(left).not.toContain('js/1.js');
  expect(left).toEqual(expect.arrayContaining(['index.html', 'js/(tabs)/shared [x].js', 'js/2.js', `js/${KEEP + 1}.js`]));
  expect(fs.existsSync(path.join(site, '.git/config'))).toBe(true);
});

test('a broken list of versions stops the deploy instead of deleting', () => {
  put('js/old.js', 'versions.json');
  expect(() => prune(site, ['index.html'])).toThrow();
  expect(filesIn(site)).toContain('js/old.js');
});
