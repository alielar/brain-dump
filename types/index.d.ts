export type BrainDumpMode = 'go' | 'confirm'
export type BrainDumpLast = { words: number; structured: string; at: number; model: string; mode: BrainDumpMode }
declare module 'claude-code' {
  interface PluginState {
    'brain-dump': { isOn: boolean; last: BrainDumpLast | null; isHidden: boolean; mode: BrainDumpMode; minWords: number }
  }
}
