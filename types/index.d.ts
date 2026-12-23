/** The last rewrite, kept so one press can put the rough prompt back. */
export type Rewrite = { before: string; after: string }

declare module 'claude-code' {
  interface PluginState {
    'prompt-master': { isWorking: boolean; last: Rewrite | null }
  }
}
