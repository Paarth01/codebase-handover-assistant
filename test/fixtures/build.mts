// Builds the deterministic fixture git repositories into .fixtures/ (06 sections 3.1 to 3.3; 07 CHA-08 v0).
// Runs as Vitest's global setup and directly: `node test/fixtures/build.mts` (Node 22.18+ strips the types).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const FIXTURES_DIR = join(process.cwd(), '.fixtures');

type Person = readonly [name: string, email: string];
const AVERY: Person = ['Avery Lane', 'avery@fixture.invalid'];
const ALANE: Person = ['A. Lane', 'alane@fixture.invalid']; // merged into Avery by .mailmap
const BLAKE: Person = ['Blake Moss', 'blake@fixture.invalid'];
const CASEY: Person = ['Casey Hart', 'casey@fixture.invalid'];
const ASHA_RAO: Person = ['Asha Rao', 'asha.rao@fixture.invalid'];
const ASHA_RAE: Person = ['Asha Rae', 'asha.rae@fixture.invalid']; // deliberately NOT merged
const BOT: Person = ['dependabot[bot]', 'dependabot@fixture.invalid'];
const ROBIN: Person = ['Robin Vale', 'robin@fixture.invalid'];

type Step = readonly [who: Person, action: 'add' | 'edit' | 'rename', path: string, to?: string];

// 06 section 3.2: the `history` commit plan. Commit n is dated 2026-01-01 + (n - 1) days at 09:00 UTC.
const HISTORY: Step[] = [
  [AVERY, 'add', 'README.md'],
  [AVERY, 'add', '.mailmap'],
  [AVERY, 'add', 'src/owner/OwnerManager.java'],
  [AVERY, 'edit', 'src/owner/OwnerManager.java'],
  [AVERY, 'rename', 'src/owner/OwnerManager.java', 'src/owner/OwnerService.java'],
  [ALANE, 'add', 'src/owner/OwnerMapper.java'],
  [CASEY, 'add', 'src/owner/OwnerValidator.java'],
  [AVERY, 'add', 'src/vet/VetSchedule.java'],
  [BOT, 'add', 'src/owner/OwnerDefaults.java'],
  [BLAKE, 'add', 'vendor/lib/thirdparty.js'],
  [ASHA_RAO, 'add', 'src/vet/VetRepository.java'],
  [BLAKE, 'edit', 'src/vet/VetSchedule.java'],
  [BLAKE, 'edit', 'src/vet/VetSchedule.java'],
  [CASEY, 'edit', 'src/owner/OwnerValidator.java'],
  [AVERY, 'edit', 'src/owner/OwnerService.java'],
  [ALANE, 'edit', 'src/owner/OwnerMapper.java'],
  [AVERY, 'edit', 'src/owner/OwnerMapper.java'],
  [ASHA_RAE, 'edit', 'src/vet/VetRepository.java'],
  [BLAKE, 'edit', 'src/owner/OwnerService.java'],
  [AVERY, 'edit', 'src/owner/OwnerValidator.java'],
  [BLAKE, 'edit', 'src/owner/OwnerValidator.java'],
  [AVERY, 'edit', 'src/owner/OwnerDefaults.java'],
  [BLAKE, 'edit', 'src/vet/VetSchedule.java'],
  [CASEY, 'edit', 'src/owner/OwnerMapper.java'],
  [BLAKE, 'edit', 'src/owner/OwnerDefaults.java'],
  [AVERY, 'edit', 'src/owner/OwnerValidator.java'],
  [BLAKE, 'edit', 'src/owner/OwnerValidator.java'],
  [BLAKE, 'edit', 'src/vet/VetSchedule.java'],
  [BLAKE, 'edit', 'src/vet/VetSchedule.java'],
  [CASEY, 'edit', 'README.md'],
];

// 06 section 3.3: `content` holds one Java file with 2 classes and 4 methods at known lines (findOwnerById on line 4).
const OWNER_CONTROLLER = `package org.fixture.owner;

public class OwnerController {
    public Owner findOwnerById(int id) {
        return null;
    }

    public int countOwners() {
        return 0;
    }
}

class Owner {
    public int id() {
        return 1;
    }

    public String name() {
        return "fixture";
    }
}
`;

function initialContent(path: string): string {
  if (path === 'README.md') return '# Fixture repository\n';
  if (path === '.mailmap') return 'Avery Lane <avery@fixture.invalid> A. Lane <alane@fixture.invalid>\n';
  if (path.endsWith('.js')) return 'module.exports = function thirdParty() {\n  return 1;\n};\n';
  const cls = path.slice(path.lastIndexOf('/') + 1, -'.java'.length);
  const pkg = path.split('/')[1] ?? 'fixture';
  return `package fixture.${pkg};\n\npublic class ${cls} {\n    public int id() {\n        return 0;\n    }\n\n    public String label() {\n        return "${cls}";\n    }\n}\n`;
}

/** Appends a numbered change line; inside the class body for Java so the file stays valid. */
function edited(text: string, n: number): string {
  const line = `// change ${n}`;
  return text.endsWith('}\n') ? `${text.slice(0, -2)}    ${line}\n}\n` : `${text}${line}\n`;
}

function makeRepo(dir: string, steps: Step[], files: Record<string, string> = {}): string {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const emptyConfig = join(FIXTURES_DIR, '.gitconfig-empty');
  writeFileSync(emptyConfig, '');
  // Isolate from the developer's git config so the SHAs are identical on every machine.
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: emptyConfig };
  const git = (args: string[], extra: Record<string, string> = {}) =>
    execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args],
      { cwd: dir, env: { ...env, ...extra }, encoding: 'utf8' });
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  git(['init', '-q']);
  steps.forEach(([[name, email], action, path, to], i) => {
    const n = i + 1;
    if (action === 'add') write(path, files[path] ?? initialContent(path));
    if (action === 'edit') write(path, edited(readFileSync(join(dir, path), 'utf8'), n));
    if (action === 'rename' && to) {
      git(['mv', '--', path, to]);
      const oldCls = path.slice(path.lastIndexOf('/') + 1, -'.java'.length);
      const newCls = to.slice(to.lastIndexOf('/') + 1, -'.java'.length);
      write(to, edited(readFileSync(join(dir, to), 'utf8').replaceAll(oldCls, newCls), n));
    }
    git(['add', '-A']);
    const date = new Date(Date.UTC(2026, 0, n, 9)).toISOString();
    git(['commit', '-q', '-m', `fixture commit ${n}: ${action} ${to ?? path}`], {
      GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email, GIT_COMMITTER_DATE: date,
    });
  });
  return git(['rev-parse', 'HEAD']).trim();
}

export function buildAll(): Record<string, string> {
  mkdirSync(FIXTURES_DIR, { recursive: true });
  return {
    history: makeRepo(join(FIXTURES_DIR, 'history'), HISTORY),
    content: makeRepo(join(FIXTURES_DIR, 'content'), [[ROBIN, 'add', 'src/main/java/org/fixture/owner/OwnerController.java']],
      { 'src/main/java/org/fixture/owner/OwnerController.java': OWNER_CONTROLLER }),
  };
}

/** Vitest global setup. */
export default function setup(): void {
  buildAll();
}

if (process.argv[1]?.endsWith('build.mts')) {
  process.stdout.write(`${JSON.stringify(buildAll())}\n`);
}
