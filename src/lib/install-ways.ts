import { type ChatApp, type NamedTool, TOOLS, type Tool } from './api.js';
import { TOOL_LABELS } from './format.js';
import type { I18n } from './i18n.js';
import type { Platform } from './platform.js';

/**
 * The ways to install one extension, as numbered steps: one way for each assistant it works with,
 * then the app, a terminal, an editor and the MCP server.
 */

export interface InstallLink {
  href: string;
  label: string;
  primary?: boolean;
  /** What the page does with it: opens the desktop app, downloads it, or shows another way. */
  action?: 'open-app' | 'download-app' | 'way';
}
/** A drawing of the screen of another application: where to click there. Its words are those of that screen. */
export interface InstallPicture {
  caption: string;
  page: string;
  button: string;
  /** What to choose in the menu that the button opens. */
  choice?: string;
}
export interface InstallPart {
  text?: string;
  commands?: string[];
  links?: InstallLink[];
  picture?: InstallPicture;
  /** Said when the link to the app opened nothing. */
  missing?: string;
}
export interface InstallStep {
  title: string;
  /** Done once, for every extension. */
  once?: boolean;
  parts: InstallPart[];
}
export interface InstallWay {
  id: string;
  name: string;
  /** An assistant: shown with its colour, in the first list. */
  tool?: Tool;
  /** An application where a person adds the skill by hand: in the first list too, with the colour of its family. */
  chat?: NamedTool;
  /** Said under its name, when two of the same family are in the list: Claude and Claude Code. */
  hint?: string;
  sign?: string;
  /** Its Agenteca extension waits for the approval of the assistant's directory: the other ways come first. */
  also?: InstallLink[];
  steps: InstallStep[];
  /** Said under the steps. */
  note?: InstallPart;
  /** The page of the Agenteca plugin of this assistant, with the details. */
  more?: string;
}

export interface InstallTarget {
  name: string;
  repository: string;
  tools: readonly Tool[];
  installCommand: string;
  /** Not the latest version: installed from its exact revision, which the app and the editors do not offer. */
  ref?: string;
  appLink?: string;
  vscodeLink: string;
  /** The applications that take its skills as files, and the address of each file. */
  files?: Array<{ app: ChatApp; skills: Array<{ name: string; href: string }> }>;
  /** Of a private space: the person has to be signed in. What is typed to find it in an editor. */
  space?: {
    search: string;
    /** On the site of a company: its address. */
    server?: string;
    /** The person signs in with the Google or Microsoft account of their company, not with GitHub. */
    work?: boolean;
  };
}

const SITE = 'https://agenteca.org';
export const MCP_URL = `${SITE}/mcp`;
/** The hosted server in the connector directory of Claude (community connector, published on 26 December 2026). */
export const CLAUDE_CONNECTOR = 'https://claude.ai/directory/agenteca';
const CLI = 'npm install -g @agenteca/cli';
/** The MCP server that runs on the computer, and installs too. */
export const MCP_COMMAND = 'npx -y @agenteca/mcp';
/** The ways that go by the Agenteca view of an editor. */
const IN_A_VIEW: ReadonlySet<string> = new Set(['editor', 'cursor', 'junie']);
/** Signs in without having installed the command line. */
const LOGIN = 'npx -y @agenteca/cli login';

/**
 * Assistants whose directory is still looking at the Agenteca extension: the window gives what works
 * with them today and needs nobody's approval, the command line first, without a word of the extension.
 * Take one off this list the day its directory says yes.
 */
export const AWAITING: ReadonlySet<NamedTool> = new Set<NamedTool>(['claude', 'antigravity', 'zcode']);
const repo = (name: string) => `https://github.com/Agenteca/agenteca-${name}`;

/** Most used first; the others keep the order of the catalog. */
const FIRST: readonly NamedTool[] = ['claude', 'codex', 'copilot', 'cursor', 'gemini', 'opencode'];
export const WAYS_SHOWN = FIRST.length;

/** The app does not exist for the Mac: there, the extension of VS Code takes its place, which needs no Node.js either. */
export function installWays(
  target: InstallTarget,
  { t }: Pick<I18n, 't'>,
  platform: Platform = 'other',
): InstallWay[] {
  const mac = platform === 'mac';
  const { name, ref, space } = target;
  const search = space?.search ?? name;
  const spec = ref ? `${target.repository}#${ref}` : name;
  const command = ref ? `ahub add ${target.repository}#${ref}` : target.installCommand;
  const inTerminal = t('In a terminal:');
  const once = (label: string, parts: InstallPart[]): InstallStep => ({
    title: t('Add Agenteca to {0}', [label]),
    once: true,
    parts,
  });
  const needs = (): InstallPart => ({
    text: t('It needs Node.js 22 or later, and Git.'),
    ...(ref
      ? {}
      : {
          links: [
            mac
              ? { href: '#install-editor', label: t('No Node.js? Use VS Code'), action: 'way' }
              : { href: '#install-app', label: t('No Node.js? Use the app'), action: 'way' },
          ],
        }),
  });
  const approve = (label: string): InstallStep => ({
    title: t('Give your agreement'),
    parts: [{ text: t('{0} shows you what will change. Say yes, and it is ready.', [label]) }],
  });
  const ask = (hub: string): InstallStep => ({
    title: t('Ask for the extension'),
    parts: [{ commands: [`${hub} install ${spec}`] }],
  });
  /** Without a plugin that installs from the conversation: the command line writes for this tool. */
  const withAhub = (tool?: Tool): InstallStep[] => [
    {
      title: t('Install ahub, the command line of Agenteca'),
      once: true,
      parts: [{ text: inTerminal, commands: [CLI] }, needs()],
    },
    {
      title: t('Ask for the extension'),
      parts: [
        {
          text: t('In the folder of your project:'),
          commands: [`${command}${tool ? ` --tool ${tool}` : ''}`],
        },
        { text: t('Add {0} at the end to have it in all your projects.', ['-g']) },
      ],
    },
    approve('ahub'),
  ];
  /** In a window of the editor, searched by name. */
  const inEditor = (label: string, how: string): InstallStep[] => [
    once(label, [{ text: how }]),
    {
      title: t('Look for the extension'),
      parts: [{ text: t('Open the Agenteca view and search for {0}.', [search]) }],
    },
    approve('Agenteca'),
  ];

  const assistants: Record<NamedTool, () => { steps: InstallStep[]; more?: string }> = {
    claude: () => ({
      steps: [
        once('Claude Code', [
          { text: inTerminal, commands: [CLI] },
          {
            text: t('Then in the conversation, one after the other:'),
            commands: [
              '/plugin marketplace add agenteca/agenteca-claude-code',
              '/plugin install agenteca@agenteca',
            ],
          },
          needs(),
        ]),
        ask('/agenteca:hub'),
        approve('Claude Code'),
      ],
    }),
    codex: () => ({
      steps: [
        once('Codex', [
          {
            text: inTerminal,
            commands: [
              'codex plugin marketplace add agenteca/agenteca-codex',
              'codex plugin add agenteca@agenteca',
            ],
          },
          needs(),
        ]),
        ask('$agenteca:hub'),
        approve('Codex'),
      ],
    }),
    copilot: () => ({
      steps: [
        once('GitHub Copilot CLI', [
          {
            text: inTerminal,
            commands: [
              'copilot plugin marketplace add agenteca/agenteca-copilot',
              'copilot plugin install agenteca@agenteca',
            ],
          },
          needs(),
        ]),
        ask('/agenteca:hub'),
        approve('Copilot'),
      ],
    }),
    cursor: () => ({
      steps: ref
        ? withAhub('cursor')
        : inEditor('Cursor', t('In Cursor, open Extensions, search for Agenteca and install it.')),
    }),
    gemini: () => ({
      steps: [
        once('Gemini CLI', [
          { text: inTerminal, commands: [`gemini extensions install ${repo('gemini')}`] },
          needs(),
        ]),
        ask('/hub'),
        approve('Gemini CLI'),
      ],
      more: `${repo('gemini')}#install`,
    }),
    opencode: () => ({ steps: withAhub('opencode'), more: `${repo('opencode')}#install` }),
    antigravity: () => ({
      steps: [
        once('Antigravity', [
          { text: inTerminal, commands: [`agy plugin install ${repo('antigravity')}`] },
          needs(),
        ]),
        ask('/hub'),
        approve('Antigravity'),
      ],
      more: `${repo('antigravity')}#install`,
    }),
    codebuddy: () => ({
      steps: [
        once('CodeBuddy Code', [
          {
            text: inTerminal,
            commands: [
              'codebuddy plugin marketplace add Agenteca/agenteca-codebuddy',
              'codebuddy plugin install agenteca@agenteca',
            ],
          },
          needs(),
        ]),
        ask('/hub'),
        approve('CodeBuddy Code'),
      ],
      more: `${repo('codebuddy')}#install`,
    }),
    deepseek: () => ({ steps: withAhub('deepseek') }),
    junie: () => ({
      steps: ref
        ? withAhub('junie')
        : inEditor(
            t('your JetBrains IDE'),
            t('In the IDE, open Settings, Plugins, Marketplace, search for Agenteca and install it.'),
          ),
    }),
    kimi: () => ({
      steps: [
        once('Kimi Code', [
          {
            text: t('In the conversation, one after the other:'),
            commands: [`/plugins install ${repo('kimi')}`, '/reload'],
          },
          needs(),
        ]),
        ask('/agenteca:hub'),
        approve('Kimi Code'),
      ],
      more: `${repo('kimi')}#install`,
    }),
    mistral: () => ({
      steps: [
        once('Mistral Vibe', [
          {
            text: inTerminal,
            commands: [`git clone ${repo('mistral')}.git ~/.vibe/plugins/agenteca`],
          },
          { text: t('Then in the conversation:'), commands: ['/reload-plugins'] },
          needs(),
        ]),
        ask('/agenteca:hub'),
        approve('Mistral Vibe'),
      ],
      more: `${repo('mistral')}#install`,
    }),
    qoder: () => ({
      steps: [
        once('Qoder', [
          {
            text: inTerminal,
            commands: [
              `git clone ${repo('qoder')}.git`,
              'qoder plugins install ./agenteca-qoder --scope user',
            ],
          },
          needs(),
        ]),
        ask('/hub'),
        approve('Qoder'),
      ],
      more: `${repo('qoder')}#install`,
    }),
    qwen: () => ({
      steps: [
        once('Qwen Code', [
          { text: inTerminal, commands: [`qwen extensions install ${repo('qwen')}`] },
          needs(),
        ]),
        ask('/hub'),
        approve('Qwen Code'),
      ],
      more: `${repo('qwen')}#install`,
    }),
    trae: () => ({ steps: withAhub('trae'), more: `${repo('trae')}#install` }),
    zcode: () => ({
      steps: [
        once('ZCode', [
          {
            text: t('In ZCode: Plugin Marketplace, Add, Add plugin marketplace, then enter this name.'),
            commands: ['Agenteca/agenteca-zcode'],
          },
          needs(),
        ]),
        ask('/hub'),
        approve('ZCode'),
      ],
      more: `${repo('zcode')}#install`,
    }),
  };

  /** What to do until then: the app writes for these assistants too, and the MCP server works in them. */
  const instead: InstallLink[] = [
    mac
      ? { href: '#install-editor', label: t('With VS Code'), action: 'way' }
      : { href: '#install-app', label: t('With the Agenteca app'), action: 'way' },
    { href: '#install-mcp', label: t('With the MCP server'), action: 'way' },
  ];

  const order = [...FIRST, ...TOOLS.filter((tool) => !FIRST.includes(tool))];
  const ways: InstallWay[] = (target.files ?? []).map((file) => chatWay(file, t));
  for (const tool of order.filter((o) => target.tools.includes(o)))
    ways.push({
      id: tool,
      name: TOOL_LABELS[tool],
      tool,
      ...(target.files?.some((f) => CHAT_APPS[f.app].family === tool)
        ? { hint: tool === 'claude' ? t('to write code') : t('in a terminal') }
        : {}),
      ...(AWAITING.has(tool)
        ? // Another version: neither the app nor the server is asked for it by name.
          { steps: withAhub(tool), ...(ref ? {} : { also: instead }) }
        : assistants[tool]()),
    });

  // No extension of Agenteca, no name in the catalog: the command line writes in the folder they share.
  if (target.tools.includes('agent-skills'))
    ways.push({
      id: 'other',
      // The names say it better than « another assistant »; the app shows the same.
      name: 'Windsurf, Kiro, Zed…',
      sign: '+',
      steps: withAhub('agent-skills'),
      note: {
        text: t(
          'For Windsurf, Kiro, Zed, Cline, Goose, Roo Code, Kilo Code, Warp, and any other assistant that reads the folder .agents/skills. It gets the skills, the agents and the commands. Online services (MCP servers) and automations are not added: each assistant has its own settings for them.',
        ),
      },
    });
  if (!ref && !mac)
    ways.push({
      id: 'app',
      name: t('The Agenteca app'),
      sign: '▣',
      steps: [
        {
          title: t('Install the app'),
          once: true,
          parts: [
            {
              text: t('For Windows and Linux. Nothing to type, and Node.js is not needed.'),
              links: [
                {
                  // The page of the download keeps the extension, to open it from there.
                  href: space?.server
                    ? `${SITE}/download`
                    : `/download${target.appLink && !space ? `?then=${encodeURIComponent(name)}` : ''}`,
                  label: t('Download the app'),
                  primary: true,
                  action: 'download-app',
                },
              ],
            },
          ],
        },
        {
          title: t('Open the extension in it'),
          parts: target.appLink
            ? [
                {
                  text: t('Come back here once the app is installed.'),
                  links: [
                    { href: target.appLink, label: t('Open in the app'), primary: true, action: 'open-app' },
                  ],
                  missing: space
                    ? t('Nothing opened, or the app does not find it? Download its latest version.')
                    : t(
                        'Nothing opened? The app is not installed yet, or is older than version 0.4.2: download it.',
                      ),
                },
              ]
            : [{ text: t('Search for {0} in the app.', [search]) }],
        },
        approve(t('The app')),
      ],
    });
  ways.push({ id: 'terminal', name: t('A terminal'), sign: '>_', steps: withAhub() });
  if (!ref)
    ways.push({
      id: 'editor',
      name: 'VS Code, JetBrains',
      sign: '{ }',
      steps: [
        {
          title: t('Add Agenteca to {0}', [t('your editor')]),
          once: true,
          parts: [
            {
              links: [
                {
                  href: 'https://marketplace.visualstudio.com/items?itemName=agenteca.agenteca',
                  label: 'Visual Studio Marketplace',
                },
                { href: 'https://open-vsx.org/extension/agenteca/agenteca', label: 'Open VSX' },
                {
                  href: 'https://plugins.jetbrains.com/plugin/36194-agenteca',
                  label: 'JetBrains Marketplace',
                },
              ],
            },
          ],
        },
        {
          title: t('Open the extension in it'),
          parts: [
            { links: [{ href: target.vscodeLink, label: t('Open in VS Code'), primary: true }] },
            { text: t('In a JetBrains IDE, open the Agenteca view and search for {0}.', [search]) },
          ],
        },
        approve('Agenteca'),
      ],
    });
  ways.push({
    id: 'mcp',
    name: t('An MCP server'),
    sign: '⇄',
    steps: [
      {
        title: t('Add the Agenteca server to your assistant'),
        once: true,
        parts: [
          { text: t('Claude Code, in a terminal:'), commands: [`claude mcp add agenteca -- ${MCP_COMMAND}`] },
          { text: t('Codex, in a terminal:'), commands: [`codex mcp add agenteca -- ${MCP_COMMAND}`] },
          { text: t('Another assistant: add this command to its MCP servers.'), commands: [MCP_COMMAND] },
          needs(),
        ],
      },
      {
        title: t('Ask for the extension'),
        parts: [
          {
            text: t('In the conversation:'),
            commands: [t('Install {0} with Agenteca', [ref || space ? spec : `${name}@agenteca`])],
          },
        ],
      },
      approve(t('Your assistant')),
    ],
    // The hosted server only knows the public catalog.
    ...(space
      ? {}
      : {
          note: {
            text: t(
              'Claude on the web, and ChatGPT for companies, take this address instead. They search the catalog and show the packs in the conversation, but cannot install on your computer.',
            ),
            commands: [MCP_URL],
            links: [
              { href: CLAUDE_CONNECTOR, label: t('Agenteca in the Claude connector directory') },
              { href: '/mcp', label: t('How to connect it') },
            ],
          },
        }),
  });
  if (space?.server)
    for (const way of ways) way.steps.splice(way.id === 'app' ? 2 : 1, 0, companyStep(way, space.server, t));
  else if (space)
    for (const way of ways) way.steps.splice(1, 0, space.work ? workStep(way, t) : signInStep(way, t));
  return ways;
}

/** Where each of these applications keeps its skills. */
const CHAT_APPS: Record<ChatApp, { family: NamedTool; href: string }> = {
  'claude-app': { family: 'claude', href: 'https://claude.ai/customize/skills/yours' },
  'gemini-app': { family: 'gemini', href: 'https://gemini.google.com/customize/skills' },
};

/** The file of one skill, for one of these applications. */
export const skillFile = (id: number, version: string, skill: string, app: ChatApp): string =>
  `/api/v1/packages/${id}/versions/${encodeURIComponent(version)}/skills/${skill}.${app === 'claude-app' ? 'skill' : 'zip'}?app=${app}`;

/** No program can write in these applications: the person downloads the skill, then adds it. Without a skill, the steps alone. */
export function chatWay(file: NonNullable<InstallTarget['files']>[number], t: I18n['t']): InstallWay {
  const { family, href } = CHAT_APPS[file.app];
  const claude = file.app === 'claude-app';
  const several = file.skills.length > 1;
  return {
    id: file.app,
    name: claude ? 'Claude' : 'Gemini',
    hint: t('the site or the app'),
    chat: family,
    steps: [
      {
        title: several ? t('Download the files') : t('Download the file'),
        parts: [
          {
            links: file.skills.map((s) => ({
              href: s.href,
              label: `${s.name}${claude ? '.skill' : '.zip'}`,
              primary: !several,
            })),
            text: claude
              ? t(
                  'Is the Claude app on your computer? Open the file: Claude shows it and offers to add it. Otherwise, go to the next step.',
                )
              : // Safari unpacks a ZIP file by itself, which makes it useless here.
                t('Do not open it: it is added as it is.'),
          },
        ],
      },
      {
        title: claude ? t('Add it to Claude') : t('Add it to Gemini'),
        parts: [
          {
            text: claude
              ? t(
                  'Open your skills with this button, in Claude on the web. Click “Add” or “+”, then choose to upload a skill or a plugin, and give it the file. In the app on your computer, it is under “Explore” or “Customize”.',
                )
              : t(
                  'Open your skills with this button, in Gemini on the web. At the top, click “Create”, then “Upload”, and choose the file. Click “Upload”, then “Create” at the top.',
                ),
            links: [
              { href, label: claude ? t('Open your skills in Claude') : t('Open your skills in Gemini') },
            ],
            picture: claude
              ? { caption: t('Where to click in Claude'), page: t('Your plugins'), button: t('Add') }
              : {
                  caption: t('Where to click in Gemini'),
                  page: t('Skills'),
                  button: t('Create'),
                  choice: t('Upload'),
                },
          },
          ...(several ? [{ text: t('Do the same with each file.') }] : []),
        ],
      },
      {
        title: t('Ask in your own words'),
        parts: [
          { text: t('Open a new conversation and ask for what you need: the skill is used when it fits.') },
        ],
      },
    ],
    note: {
      text: claude
        ? t(
            'It works with a free account. If Claude cannot create files, turn that on in its settings, under “Capabilities”. A new version is not added by itself: come back here.',
          )
        : t(
            'Google asks you to be 18 or over. It is done on the web: the phone app cannot add a file. A new version is not added by itself: come back here.',
          ),
    },
  };
}

/**
 * The same on the site of a company, which nothing on the computer knows yet. The link to the app carries
 * its address: there, it comes after.
 */
function companyStep(way: InstallWay, server: string, t: I18n['t']): InstallStep {
  const ahub = way.steps[0]?.parts.some((p) => p.commands?.includes(CLI)) ? 'ahub' : 'npx -y @agenteca/cli';
  const how: InstallPart =
    way.id === 'app'
      ? {
          text: t(
            'The first time, the app shows the address of a site and sends nothing yet. Check that it is this one, then choose “Sign in”:',
          ),
          commands: [server],
        }
      : IN_A_VIEW.has(way.id)
        ? {
            text: t(
              'In the Agenteca view, choose “Sign in”. Under “Site of your company”, enter this address:',
            ),
            commands: [server],
          }
        : { text: t('In a terminal:'), commands: [`${ahub} login ${server}`] };
  return {
    title: t('Connect your computer to this site'),
    once: true,
    parts: [
      how,
      {
        text: t('A code appears: enter it here.'),
        links: [{ href: '/activate', label: t('Sign in a computer') }],
      },
    ],
  };
}

/** Once, for someone whose account is the one of their company: `ahub` would offer GitHub first. */
function workStep(way: InstallWay, t: I18n['t']): InstallStep {
  const typed = way.steps[0]?.parts.some((p) => p.commands?.includes(CLI)) ? 'ahub login' : LOGIN;
  const how: InstallPart =
    way.id === 'app'
      ? { text: t('In the app, open Settings and choose “Sign in”, then “Sign in with my work account”.') }
      : IN_A_VIEW.has(way.id)
        ? { text: t('In the Agenteca view, choose “Sign in”, then “Sign in with my work account”.') }
        : { text: t('In a terminal:'), commands: [`${typed} --work`] };
  return {
    title: t('Sign in to your space'),
    once: true,
    parts: [
      how,
      {
        text: t('A code appears: enter it here.'),
        links: [{ href: '/activate', label: t('Sign in a computer') }],
      },
    ],
  };
}

/** Once, before installing from a private space: it has to know who asks. */
function signInStep(way: InstallWay, t: I18n['t']): InstallStep {
  const typed = way.steps[0]?.parts.some((p) => p.commands?.includes(CLI)) ? 'ahub login' : LOGIN;
  const parts: InstallPart[] =
    way.id === 'app'
      ? [
          {
            text: t('In the app, open Settings and choose “Sign in”, with the account you use on this site.'),
          },
        ]
      : IN_A_VIEW.has(way.id)
        ? [{ text: t('In the Agenteca view, choose “Sign in”, with the account you use on this site.') }]
        : [{ text: t('In a terminal, with the account you use on this site:'), commands: [typed] }];
  return { title: t('Sign in to your space'), once: true, parts };
}
