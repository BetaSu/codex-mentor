export type ChangeBatchFileDeltaMode = "bootstrap" | "append";

export interface ChangeBatchFileDelta {
  sourceFileKey: string;
  rawLogFileId: number;
  mode: ChangeBatchFileDeltaMode;
  startLineNumber: number;
  endLineNumber: number;
}

export interface ChangeBatch {
  databasePath: string;
  fileDeltas: ChangeBatchFileDelta[];
}
