// The colours and the robot part of each kit, in the order they come off the frame. Shared by the pages and the 3D.
// part: the plastic. ground: the flood behind it. ink: text on the ground.
export const LOOKS = [
  { slug: 'prompt-patterns', part: 'head', word: 'Prompts', color: '#ffc21a', ground: '#2a22c9', ink: '#ffffff', piece: 'The head' },
  { slug: 'mcp-server-starter', part: 'core', word: 'MCP', color: '#ff4320', ground: '#ffb4d4', ink: '#14110f', piece: 'The body' },
  { slug: 'guard-hooks', part: 'hook', word: 'Hooks', color: '#2443ff', ground: '#ffcd1c', ink: '#14110f', piece: 'The left arm' },
  { slug: 'ops-skills', part: 'claw', word: 'Skills', color: '#00a35e', ground: '#ff6a3d', ink: '#14110f', piece: 'The right arm' },
  { slug: 'ci-runner', part: 'legs', word: 'CI', color: '#ff8ac4', ground: '#0a5a3a', ink: '#ffffff', piece: 'The legs' },
  { slug: 'agent-crew', part: 'pack', word: 'Crew', color: '#f2f1ec', ground: '#d81e1e', ink: '#ffffff', piece: 'The backpack' },
] as const;
export type PartName = (typeof LOOKS)[number]['part'];
