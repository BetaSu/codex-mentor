export interface ResolveTurnIdInput {
  explicitTurnId: string | null;
  callId: string | null;
  activeTurnId: string | null;
  callIdTurnMap: ReadonlyMap<string, string>;
  historicalTurnId: string | null;
}

export function resolveTurnId(input: ResolveTurnIdInput) {
  if (input.explicitTurnId) {
    return input.explicitTurnId;
  }

  if (input.callId) {
    const localTurnId = input.callIdTurnMap.get(input.callId);

    if (localTurnId) {
      return localTurnId;
    }

    if (input.historicalTurnId) {
      return input.historicalTurnId;
    }
  }

  return input.activeTurnId;
}
