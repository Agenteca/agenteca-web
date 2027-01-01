import type { NamedTool } from './api.js';

/**
 * Where Agenteca puts each part of an extension; a part that is absent is not installed for this assistant.
 * An agent or a command whose place ends with SKILL.md becomes a skill there.
 */
export interface Places {
  skill: string;
  agent?: string;
  command?: string;
  rule?: string;
  hooks?: string;
  mcp?: string;
}

/** Read from the adapters of `@agenteca/core`: in the folder of a project, then for all the projects of a person. */
export const PLACES: Record<NamedTool, { project: Places; user: Places }> = {
  claude: {
    project: {
      skill: '.claude/skills/my-skill/SKILL.md',
      agent: '.claude/agents/my-agent.md',
      command: '.claude/commands/my-command.md',
      rule: '.claude/rules/my-rule.md',
      hooks: '.claude/settings.json',
      mcp: '.mcp.json',
    },
    user: {
      skill: '~/.claude/skills/my-skill/SKILL.md',
      agent: '~/.claude/agents/my-agent.md',
      command: '~/.claude/commands/my-command.md',
      rule: '~/.claude/rules/my-rule.md',
      hooks: '~/.claude/settings.json',
      mcp: '~/.claude.json',
    },
  },
  codex: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.codex/agents/my-agent.toml',
      command: '.agents/skills/my-command/SKILL.md',
      hooks: '.codex/hooks.json',
      mcp: '.codex/config.toml',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.codex/agents/my-agent.toml',
      command: '~/.agents/skills/my-command/SKILL.md',
      hooks: '~/.codex/hooks.json',
      mcp: '~/.codex/config.toml',
    },
  },
  copilot: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.github/agents/my-agent.agent.md',
      command: '.github/prompts/my-command.prompt.md',
      rule: '.github/instructions/my-rule.instructions.md',
      hooks: '.github/hooks/my-hook.json',
      mcp: '.mcp.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.copilot/agents/my-agent.agent.md',
      command: '~/.copilot/prompts/my-command.prompt.md',
      rule: '~/.copilot/instructions/my-rule.instructions.md',
      hooks: '~/.copilot/hooks/my-hook.json',
      mcp: '~/.copilot/mcp-config.json',
    },
  },
  cursor: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.cursor/agents/my-agent.md',
      command: '.cursor/commands/my-command.md',
      rule: '.cursor/rules/my-rule.mdc',
      hooks: '.cursor/hooks.json',
      mcp: '.cursor/mcp.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.cursor/agents/my-agent.md',
      hooks: '~/.cursor/hooks.json',
      mcp: '~/.cursor/mcp.json',
    },
  },
  opencode: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.opencode/agents/my-agent.md',
      command: '.opencode/commands/my-command.md',
      rule: '.opencode/instructions/my-rule.md',
      mcp: 'opencode.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.config/opencode/agents/my-agent.md',
      command: '~/.config/opencode/commands/my-command.md',
      rule: '~/.config/opencode/instructions/my-rule.md',
      mcp: '~/.config/opencode/opencode.json',
    },
  },
  antigravity: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.agents/agents/my-agent.md',
      command: '.agents/skills/my-command/SKILL.md',
      rule: '.agents/rules/my-rule.md',
      hooks: '.agents/hooks.json',
      mcp: '.agents/mcp_config.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.gemini/config/agents/my-agent.md',
      command: '~/.agents/skills/my-command/SKILL.md',
      rule: '~/.gemini/config/rules/my-rule.md',
      hooks: '~/.gemini/config/hooks.json',
      mcp: '~/.gemini/config/mcp_config.json',
    },
  },
  codebuddy: {
    project: {
      skill: '.codebuddy/skills/my-skill/SKILL.md',
      agent: '.codebuddy/agents/my-agent.md',
      command: '.codebuddy/commands/my-command.md',
      rule: '.codebuddy/rules/my-rule.md',
      hooks: '.codebuddy/settings.json',
      mcp: '.mcp.json',
    },
    user: {
      skill: '~/.codebuddy/skills/my-skill/SKILL.md',
      agent: '~/.codebuddy/agents/my-agent.md',
      command: '~/.codebuddy/commands/my-command.md',
      rule: '~/.codebuddy/rules/my-rule.md',
      hooks: '~/.codebuddy/settings.json',
      mcp: '~/.codebuddy/.mcp.json',
    },
  },
  deepseek: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.agents/skills/my-agent/SKILL.md',
      command: '.agents/skills/my-command/SKILL.md',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.agents/skills/my-agent/SKILL.md',
      command: '~/.agents/skills/my-command/SKILL.md',
    },
  },
  gemini: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.gemini/agents/my-agent.md',
      command: '.gemini/commands/my-command.toml',
      hooks: '.gemini/settings.json',
      mcp: '.gemini/settings.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.gemini/agents/my-agent.md',
      command: '~/.gemini/commands/my-command.toml',
      hooks: '~/.gemini/settings.json',
      mcp: '~/.gemini/settings.json',
    },
  },
  kimi: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.kimi-code/agents/my-agent.md',
      command: '.agents/skills/my-command/SKILL.md',
      mcp: '.kimi-code/mcp.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.kimi-code/agents/my-agent.md',
      command: '~/.agents/skills/my-command/SKILL.md',
      hooks: '~/.kimi-code/config.toml',
      mcp: '~/.kimi-code/mcp.json',
    },
  },
  mistral: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.vibe/agents/my-agent.toml',
      command: '.agents/skills/my-command/SKILL.md',
      hooks: '.vibe/hooks.toml',
      mcp: '.vibe/config.toml',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.vibe/agents/my-agent.toml',
      command: '~/.agents/skills/my-command/SKILL.md',
      hooks: '~/.vibe/hooks.toml',
      mcp: '~/.vibe/config.toml',
    },
  },
  qoder: {
    project: {
      skill: '.qoder/skills/my-skill/SKILL.md',
      agent: '.qoder/agents/my-agent.md',
      command: '.qoder/commands/my-command.md',
      rule: '.qoder/rules/my-rule.md',
      hooks: '.qoder/settings.json',
      mcp: '.mcp.json',
    },
    user: {
      skill: '~/.qoder/skills/my-skill/SKILL.md',
      agent: '~/.qoder/agents/my-agent.md',
      command: '~/.qoder/commands/my-command.md',
      rule: '~/.qoder/rules/my-rule.md',
      hooks: '~/.qoder/settings.json',
      mcp: '~/.qoder/settings.json',
    },
  },
  qwen: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.qwen/agents/my-agent.md',
      command: '.qwen/commands/my-command.md',
      hooks: '.qwen/settings.json',
      mcp: '.qwen/settings.json',
    },
    user: {
      skill: '~/.agents/skills/my-skill/SKILL.md',
      agent: '~/.qwen/agents/my-agent.md',
      command: '~/.qwen/commands/my-command.md',
      hooks: '~/.qwen/settings.json',
      mcp: '~/.qwen/settings.json',
    },
  },
  trae: {
    project: {
      skill: '.trae/skills/my-skill/SKILL.md',
      agent: '.trae/skills/my-agent/SKILL.md',
      command: '.trae/commands/my-command.md',
      rule: '.trae/rules/my-rule.md',
      hooks: '.trae/hooks.json',
      mcp: '.trae/mcp.json',
    },
    user: {
      skill: '~/.trae/skills/my-skill/SKILL.md',
      agent: '~/.trae/skills/my-agent/SKILL.md',
      command: '~/.trae/commands/my-command.md',
      rule: '~/.trae/user_rules/my-rule.md',
      hooks: '~/.trae/hooks.json',
    },
  },
  zcode: {
    project: {
      skill: '.agents/skills/my-skill/SKILL.md',
      agent: '.zcode/agents/my-agent.md',
      command: '.zcode/commands/my-command.md',
      hooks: '.zcode/config.json',
      mcp: '.zcode/config.json',
    },
    user: {
      skill: '~/.zcode/skills/my-skill/SKILL.md',
      agent: '~/.zcode/agents/my-agent.md',
      command: '~/.zcode/commands/my-command.md',
      hooks: '~/.zcode/cli/config.json',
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
      hooks: '~/.junie/config.json',
      mcp: '~/.junie/mcp/mcp.json',
    },
  },
};
