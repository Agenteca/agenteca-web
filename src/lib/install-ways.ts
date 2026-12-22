import { TOOLS, type Tool } from './api.js';
import { TOOL_LABELS } from './format.js';
import type { I18n } from './i18n.js';

/**
 * The ways to install one extension, as numbered steps: one way for each assistant it works with,
 * then the app, a terminal, an editor and the assistants that only take an MCP server.
 */

export interface InstallLink {
  href: string;
  label: string;
  primary?: boolean;
  /** What the page does with it: opens the desktop app, downloads it, or shows another way. */
  action?: 'open-app' | 'download-app' | 'way';
}
export interface InstallPart {
  text?: string;
  commands?: string[];
  links?: InstallLink[];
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
  sign?: string;
  steps: InstallStep[];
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
}

export const MCP_URL = 'https://agenteca.org/mcp';
const CLI = 'npm install -g @agenteca/cli';
const repo = (name: string) => `https://github.com/Agenteca/agenteca-${name}`;

/** Most used first; the others keep the order of the catalog. */
const FIRST: readonly Tool[] = ['claude', 'codex', 'copilot', 'cursor', 'gemini', 'opencode'];
export const WAYS_SHOWN = FIRST.length;

export function installWays(target: InstallTarget, { t }: Pick<I18n, 't'>): InstallWay[] {
  const { name, ref } = target;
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
    ...(ref ? {} : { links: [{ href: '#install-app', label: t('No Node.js? Use the app'), action: 'way' }] }),
  });
  const approve = (label: string): InstallStep => ({
    title: t('Approve the list of files'),
    parts: [{ text: t('{0} shows you what will be written. Say yes, and it is ready.', [label]) }],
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
      parts: [{ text: t('Open the Agenteca view and search for {0}.', [name]) }],
    },
    approve('Agenteca'),
  ];

  const assistants: Record<Tool, () => { steps: InstallStep[]; more?: string }> = {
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
          { text: inTerminal, commands: ['codex plugin marketplace add agenteca/agenteca-codex'] },
          { text: t('Then type {0} in the conversation and install agenteca.', ['/plugins']) },
          needs(),
        ]),
        ask('$hub'),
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

  const order = [...FIRST, ...TOOLS.filter((tool) => !FIRST.includes(tool))];
  const ways: InstallWay[] = order
    .filter((tool) => target.tools.includes(tool))
    .map((tool) => ({ id: tool, name: TOOL_LABELS[tool], tool, ...assistants[tool]() }));

  if (!ref)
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
                { href: '/download', label: t('Download the app'), primary: true, action: 'download-app' },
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
                  missing: t(
                    'Nothing opened? The app is not installed yet, or is older than version 0.4.2: download it.',
                  ),
                },
              ]
            : [{ text: t('Search for {0} in the app.', [name]) }],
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
            { text: t('In a JetBrains IDE, open the Agenteca view and search for {0}.', [name]) },
          ],
        },
        approve('Agenteca'),
      ],
    });
  ways.push({
    id: 'mcp',
    name: t('ChatGPT and others'),
    sign: '…',
    steps: [
      {
        title: t('Connect your assistant to the catalog'),
        once: true,
        parts: [
          {
            text: t(
              'An assistant that takes an MCP server can search and read the catalog, with this address:',
            ),
            commands: [MCP_URL],
          },
        ],
      },
      {
        title: t('Install another way'),
        parts: [
          {
            text: t(
              'It cannot write the files on your computer by itself: to install, choose another way in the list.',
            ),
          },
        ],
      },
    ],
  });
  return ways;
}
