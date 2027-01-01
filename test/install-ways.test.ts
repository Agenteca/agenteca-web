import { describe, expect, it } from 'vitest';
import { ALL_TOOLS, TOOLS } from '../src/lib/api.js';
import { createI18n } from '../src/lib/i18n.js';
import { AWAITING, installWays, type InstallTarget } from '../src/lib/install-ways.js';

const target: InstallTarget = {
  name: 'pdf',
  repository: 'anthropics/skills/skills/pdf',
  tools: TOOLS,
  installCommand: 'ahub add anthropics/skills/skills/pdf',
  appLink: 'agenteca://open?package=pdf%40agenteca',
  vscodeLink: 'vscode://agenteca.agenteca/open?package=pdf',
};
const ways = (over: Partial<InstallTarget> = {}) => installWays({ ...target, ...over }, createI18n('en'));
const commands = (list: ReturnType<typeof ways>, id: string) =>
  list.find((w) => w.id === id)!.steps.flatMap((s) => s.parts.flatMap((p) => p.commands ?? []));

describe('ways to install an extension', () => {
  it('gives steps for every tool of the catalog, the assistants first', () => {
    const list = ways();
    expect(list.filter((w) => w.tool).map((w) => w.tool)).toEqual(expect.arrayContaining([...TOOLS]));
    expect(list.slice(-4).map((w) => w.id)).toEqual(['app', 'terminal', 'editor', 'mcp']);
    for (const way of list.filter((w) => w.id !== 'mcp')) {
      expect(way.steps, way.id).toHaveLength(3);
      expect(
        way.steps.map((s) => Boolean(s.once)),
        way.id,
      ).toEqual([true, false, false]);
    }
  });

  it('puts first the applications that take the skill as a file, when the catalog offers it', () => {
    const files = (names: string[]): InstallTarget['files'] =>
      (['claude-app', 'gemini-app'] as const).map((app) => ({
        app,
        skills: names.map((name) => ({ name, href: `/${name}.zip?app=${app}` })),
      }));
    expect(ways().some((w) => w.chat)).toBe(false);
    expect(ways({ files: [] }).some((w) => w.chat)).toBe(false);
    const list = ways({ files: files(['pdf']) });
    expect(list.slice(0, 3).map((w) => w.id)).toEqual(['claude-app', 'gemini-app', 'claude']);
    for (const way of list.filter((w) => w.chat)) {
      expect(way.tool).toBeUndefined();
      expect(way.steps).toHaveLength(3);
      // For people who open no terminal.
      expect(JSON.stringify(way)).not.toMatch(/commands|terminal|ahub|Node\.js/i);
      expect(way.steps[0]!.title).toBe('Download the file');
      expect(way.steps[0]!.parts[0]!.links).toEqual([
        {
          href: `/pdf.zip?app=${way.id}`,
          label: way.id === 'claude-app' ? 'pdf.skill' : 'pdf.zip',
          primary: true,
        },
      ]);
      // Only the Claude app opens its file by itself.
      expect(/Open the file: Claude/.test(way.steps[0]!.parts[0]!.text ?? '')).toBe(way.id === 'claude-app');
      // The address of the page opens it (`scripts/install.ts`).
      expect(/^#install(?:-([a-z]+(?:-app)?))?$/.exec(`#install-${way.id}`)?.[1]).toBe(way.id);
    }
    // Claude and Claude Code, Gemini and Gemini CLI: two words say which is which.
    const hints = (l: typeof list) => l.filter((w) => w.hint).map((w) => `${w.name}: ${w.hint}`);
    expect(hints(list)).toEqual([
      'Claude: the site or the app',
      'Gemini: the site or the app',
      'Claude Code: to write code',
      'Gemini CLI: in a terminal',
    ]);
    expect(hints(ways())).toEqual([]);
    // The link goes straight to the page of the skills, and the drawing shows where to click there.
    const add = list.filter((w) => w.chat).map((w) => w.steps[1]!.parts[0]!);
    expect(add.map((p) => [p.links?.[0]?.href, p.picture?.button, p.picture?.choice])).toEqual([
      ['https://claude.ai/customize/skills/yours', 'Add', undefined],
      ['https://gemini.google.com/customize/skills', 'Create', 'Upload'],
    ]);
    const two = ways({ files: files(['a', 'b']) })[0]!;
    expect(two.steps[0]!.title).toBe('Download the files');
    expect(two.steps[0]!.parts[0]!.links!.map((l) => l.label)).toEqual(['a.skill', 'b.skill']);
    expect(JSON.stringify(two)).toContain('Do the same with each file.');
  });

  it('gives what works today where the extension waits for an approval, without a word of it', () => {
    const list = ways();
    const others = list.filter((w) => w.also);
    expect(others.map((w) => w.id).sort()).toEqual([...AWAITING].sort());
    for (const way of others) {
      expect(way.also!.map((l) => l.href)).toEqual(['#install-app', '#install-mcp']);
      expect(commands(list, way.id)).toEqual([
        'npm install -g @agenteca/cli',
        `ahub add anthropics/skills/skills/pdf --tool ${way.id}`,
      ]);
      expect(JSON.stringify(way)).not.toMatch(/github\.com|marketplace|plugin/i);
    }
    expect(list.find((w) => w.id === 'cursor')!.also).toBeUndefined();
    expect(ways({ ref: 'v1.0.0', appLink: undefined }).some((w) => w.also)).toBe(false);
    expect(commands(ways({ ref: 'v1.0.0', appLink: undefined }), 'claude').at(-1)).toMatch(
      /v1\.0\.0 --tool claude$/,
    );
  });

  it('installs through the MCP server of the computer', () => {
    expect(commands(ways(), 'mcp')).toEqual([
      'claude mcp add agenteca -- npx -y @agenteca/mcp',
      'codex mcp add agenteca -- npx -y @agenteca/mcp',
      'npx -y @agenteca/mcp',
      'Install pdf@agenteca with Agenteca',
    ]);
    // Without installing: the hosted address, and the listing in Claude's connector directory.
    const note = ways().find((w) => w.id === 'mcp')!.note!;
    expect(note.commands).toEqual(['https://agenteca.org/mcp']);
    expect(note.links).toEqual([
      { href: 'https://claude.ai/directory/agenteca', label: 'Agenteca in the Claude connector directory' },
      { href: '/mcp', label: 'How to connect it' },
    ]);
  });

  it('names the command of each assistant, and the tool where the command line writes for it', () => {
    const list = ways();
    expect(commands(list, 'claude')).toContain('ahub add anthropics/skills/skills/pdf --tool claude');
    expect(commands(list, 'codex')).toContain('codex plugin add agenteca@agenteca');
    expect(commands(list, 'codex')).toContain('$agenteca:hub install pdf');
    expect(commands(list, 'gemini')).toContain('/hub install pdf');
    expect(commands(list, 'deepseek')).toContain('ahub add anthropics/skills/skills/pdf --tool deepseek');
    expect(commands(list, 'claude')[0]).toBe('npm install -g @agenteca/cli');
  });

  it('signs in to a private space with the account that the person has', () => {
    const step = (work: boolean, id: string) =>
      ways({ space: { search: 'pdf', work } })
        .find((w) => w.id === id)!
        .steps.find((s) => s.title === 'Sign in to your space')!;
    expect(step(false, 'claude').parts).toHaveLength(1);
    expect(step(false, 'claude').parts[0]!.commands).toEqual(['ahub login']);
    // `ahub` would offer GitHub first to someone who signs in with Google or Microsoft.
    expect(step(true, 'claude').parts[0]!.commands).toEqual(['ahub login --work']);
    expect(step(true, 'mcp').parts[0]!.commands).toEqual(['npx -y @agenteca/cli login --work']);
    for (const id of ['app', 'editor', 'cursor', 'claude']) {
      const { parts } = step(true, id);
      expect(parts.at(-1)!.links![0]!.href, id).toBe('/activate');
      if (id !== 'claude') expect(parts[0]!.text, id).toContain('Sign in with my work account');
    }
  });

  it('shows only the assistants the extension works with', () => {
    expect(
      ways({ tools: ['codex'] })
        .filter((w) => w.tool)
        .map((w) => w.id),
    ).toEqual(['codex']);
    expect(ways({ tools: [] }).map((w) => w.id)).toEqual(['app', 'terminal', 'editor', 'mcp']);
  });

  it('gives every other assistant the folder they share, with what it does not get', () => {
    const list = ways({ tools: ALL_TOOLS });
    expect(list.slice(-5).map((w) => w.id)).toEqual(['other', 'app', 'terminal', 'editor', 'mcp']);
    const other = list.find((w) => w.id === 'other')!;
    expect(other.tool).toBeUndefined();
    expect(commands(list, 'other')).toEqual([
      'npm install -g @agenteca/cli',
      'ahub add anthropics/skills/skills/pdf --tool agent-skills',
    ]);
    expect(other.note!.text).toContain('Windsurf, Kiro, Zed');
    expect(other.note!.text).toContain('MCP servers');
    // An extension that gives nothing but an online service has nothing for them.
    expect(ways({ tools: ['claude'] }).some((w) => w.id === 'other')).toBe(false);
  });

  it('installs another version from its exact revision, without the app nor the editors', () => {
    const list = ways({ ref: 'v1.0.0', appLink: undefined });
    expect(list.slice(-2).map((w) => w.id)).toEqual(['terminal', 'mcp']);
    expect(commands(list, 'claude')).toContain('ahub add anthropics/skills/skills/pdf#v1.0.0 --tool claude');
    expect(commands(list, 'cursor')).toContain('ahub add anthropics/skills/skills/pdf#v1.0.0 --tool cursor');
    expect(JSON.stringify(list)).not.toContain('#install-app');
  });

  it('signs in once before installing from a private space, in every way', () => {
    const list = ways({
      name: 'quote@acme-1234',
      installCommand: 'ahub add quote@acme-1234',
      appLink: 'agenteca://open?package=quote%40acme-1234',
      space: { search: 'quote' },
    });
    expect(list.map((w) => w.id)).toEqual(ways().map((w) => w.id));
    for (const way of list) {
      expect(way.steps[1], way.id).toMatchObject({ title: 'Sign in to your space', once: true });
      expect(way.steps, way.id).toHaveLength(4);
      // The hosted server only knows the public catalog.
      expect(way.note, way.id).toBeUndefined();
    }
    const signIn = (id: string) => list.find((w) => w.id === id)!.steps[1]!.parts[0]!;
    // Where the command line is not installed, it is not taken for granted.
    for (const id of ['claude', 'opencode', 'terminal']) expect(signIn(id).commands).toEqual(['ahub login']);
    for (const id of ['codex', 'gemini', 'mcp'])
      expect(signIn(id).commands).toEqual(['npx -y @agenteca/cli login']);
    expect(signIn('app').text).toContain('open Settings');
    for (const id of ['editor', 'cursor', 'junie']) expect(signIn(id).text).toContain('Agenteca view');
    expect(commands(list, 'terminal')).toContain('ahub add quote@acme-1234');
    expect(commands(list, 'claude')).toContain('ahub add quote@acme-1234 --tool claude');
    expect(commands(list, 'mcp')).toContain('Install quote@acme-1234 with Agenteca');
    expect(JSON.stringify(list.find((w) => w.id === 'cursor'))).toContain('search for quote.');
  });
});
