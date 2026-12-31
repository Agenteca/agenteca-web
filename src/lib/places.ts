import type { Tool } from './api.js';

/** Where Agenteca puts each part of an extension; a part that is absent is not installed for this assistant. */
export interface Places {
  skill: string;
  agent?: string;
  command?: string;
  mcp?: string;
}

/** Read from the adapters of `@agenteca/core`: in the folder of a project, then for all the projects of a person. */
export const PLACES: Record<Tool, { project: Places; user: Places }> = {
  claude: {
    project: {
      skill: '.claude/skills/my-skill/SKILL.md',
      agent: '.claude/agents/my-agent.md',
      command: '.claude/commands/my-command.md',
      mcp: '.mcp.json',
    },
    user: {
      skill: '~/.claude/skills/my-skill/SKILL.md',
      agent: '~/.claude/agents/my-agent.md',
      command: '~/.claude/commands/my-command.md',
      mcp: '~/.claude.json',
    },
  },
  codex: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.codex/agents/my-agent.toml',
      mcp: '.codex/config.toml',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.codex/agents/my-agent.toml',
      mcp: '~/.codex/config.toml',
    },
  },
  copilot: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.github/agents/my-agent.agent.md',
      command: '.github/prompts/my-command.prompt.md',
      mcp: '.github/mcp.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.copilot/agents/my-agent.agent.md',
      command: '~/.copilot/prompts/my-command.prompt.md',
      mcp: '~/.copilot/mcp-config.json',
    },
  },
  cursor: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.cursor/agents/my-agent.md',
      command: '.cursor/commands/my-command.md',
      mcp: '.cursor/mcp.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.cursor/agents/my-agent.md',
      mcp: '~/.cursor/mcp.json',
    },
  },
  opencode: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.opencode/agents/my-agent.md',
      command: '.opencode/commands/my-command.md',
      mcp: 'opencode.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.config/opencode/agents/my-agent.md',
      command: '~/.config/opencode/commands/my-command.md',
      mcp: '~/.config/opencode/opencode.json',
    },
  },
  antigravity: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.agents/agents/my-agent.md',
      mcp: '.agents/mcp_config.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.gemini/config/agents/my-agent.md',
      mcp: '~/.gemini/config/mcp_config.json',
    },
  },
  codebuddy: {
    project: {
      skill: '.codebuddy/skills/my-skill/SKILL.md',
      agent: '.codebuddy/agents/my-agent.md',
      command: '.codebuddy/commands/my-command.md',
      mcp: '.mcp.json',
    },
    user: {
      skill: '~/.codebuddy/skills/my-skill/SKILL.md',
      agent: '~/.codebuddy/agents/my-agent.md',
      command: '~/.codebuddy/commands/my-command.md',
      mcp: '~/.codebuddy/.mcp.json',
    },
  },
  deepseek: {
    project: { skill: '.agents/skills/my-skill/SKILL.md' },
    user: { skill: '~/.agents/skills/my-skill/SKILL.md' },
  },
  gemini: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.gemini/agents/my-agent.md',
      command: '.gemini/commands/my-command.toml',
      mcp: '.gemini/settings.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.gemini/agents/my-agent.md',
      command: '~/.gemini/commands/my-command.toml',
      mcp: '~/.gemini/settings.json',
    },
  },
  kimi: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.kimi-code/agents/my-agent.md',
      mcp: '.kimi-code/mcp.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.kimi-code/agents/my-agent.md',
      mcp: '~/.kimi-code/mcp.json',
    },
  },
  mistral: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.vibe/agents/my-agent.toml',
      mcp: '.vibe/config.toml',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.vibe/agents/my-agent.toml',
      mcp: '~/.vibe/config.toml',
    },
  },
  qoder: {
    project: {
      skill: '.qoder/skills/my-skill/SKILL.md',
      agent: '.qoder/agents/my-agent.md',
      command: '.qoder/commands/my-command.md',
      mcp: '.mcp.json',
    },
    user: {
      skill: '~/.qoder/skills/my-skill/SKILL.md',
      agent: '~/.qoder/agents/my-agent.md',
      command: '~/.qoder/commands/my-command.md',
      mcp: '~/.qoder/settings.json',
    },
  },
  qwen: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.qwen/agents/my-agent.md',
      command: '.qwen/commands/my-command.md',
      mcp: '.qwen/settings.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.qwen/agents/my-agent.md',
      command: '~/.qwen/commands/my-command.md',
      mcp: '~/.qwen/settings.json',
    },
  },
  trae: {
    project: {
      skill: '.trae/skills/my-skill/SKILL.md',
      command: '.trae/commands/my-command.md',
      mcp: '.trae/mcp.json',
    },
    user: { skill: '~/.trae/skills/my-skill/SKILL.md', command: '~/.trae/commands/my-command.md' },
  },
  zcode: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.zcode/agents/my-agent.md',
      command: '.zcode/commands/my-command.md',
      mcp: '.zcode/config.json',
    },
    user: {
      skill: '~/.zcode/skills/my-skill/SKILL.md',
      agent: '~/.zcode/agents/my-agent.md',
      command: '~/.zcode/commands/my-command.md',
      mcp: '~/.zcode/cli/config.json',
    },
  },
  junie: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.junie/agents/my-agent.md',
      command: '.junie/commands/my-command.md',
      mcp: '.junie/mcp/mcp.json',
    },
    user: {
      skill: '~/.junie/skills/my-skill/SKILL.md',
      agent: '~/.junie/agents/my-agent.md',
      command: '~/.junie/commands/my-command.md',
      mcp: '~/.junie/mcp/mcp.json',
    },
  },
};
