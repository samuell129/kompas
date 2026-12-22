// Puts dist/ live (the gh-pages branch). The site keeps the files of the last versions, so an app that is
// still open can load the rest of its own; older files go, or the site would grow past GitHub's 1 GB.
const fs = require('fs');
const path = require('path');

const KEEP = 10;
const LIST = 'versions.json'; // on the site: the files of each kept version, newest first

/** Every file under `dir` as a/b.js, without git's own. */
function filesIn(dir) {
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).replace(/\\/g, '/'))
    .filter((f) => f !== '.git' && !f.startsWith('.git/'));
}

/** `site` already holds the new build (`build`: its files). Removes what no kept version has. */
function prune(site, build) {
  const list = path.join(site, LIST);
  const all = filesIn(site).filter((f) => f !== LIST);
  const before = fs.existsSync(list) ? JSON.parse(fs.readFileSync(list, 'utf8')) : [all];
  const versions = [build, ...before].slice(0, KEEP);
  const kept = new Set(versions.flat());
  const old = all.filter((f) => !kept.has(f));
  for (const f of old) fs.rmSync(path.join(site, f));
  fs.writeFileSync(list, JSON.stringify(versions));
  return old.length;
}

function publish(dist, options = {}) {
  const build = filesIn(dist);
  if (!build.includes('index.html')) throw new Error(`No build in ${dist}`);
  // The callback, because the promise of gh-pages resolves even when it failed.
  return new Promise((resolve, reject) =>
    require('gh-pages').publish(
      dist,
      {
        dotfiles: true,
        add: true, // gh-pages itself removes nothing
        beforeAdd: (git) => console.log(`Old files removed from the site: ${prune(git.cwd, build)}`),
        ...options,
      },
      (e) => (e ? reject(e) : resolve()),
    ),
  );
}

module.exports = { filesIn, prune, publish, KEEP };

if (require.main === module) {
  publish(path.join(__dirname, '..', 'dist')).then(
    () => console.log('Published'),
    (e) => {
      console.error(e);
      process.exitCode = 1;
    },
  );
}
