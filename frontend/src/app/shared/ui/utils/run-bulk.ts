export interface BulkFailure {
  readonly id: string;
  readonly error: unknown;
}

export interface BulkResult {
  readonly ok: readonly string[];
  readonly failed: readonly BulkFailure[];
}

/**
 * Executa `action` para cada id, em série, sem lançar exceção.
 * Ids repetidos são ignorados. Uma falha não interrompe as seguintes.
 */
export async function runBulk(
  ids: readonly string[],
  action: (id: string) => Promise<unknown>,
): Promise<BulkResult> {
  const ok: string[] = [];
  const failed: BulkFailure[] = [];

  for (const id of new Set(ids)) {
    try {
      await action(id);
      ok.push(id);
    } catch (error) {
      failed.push({ id, error });
    }
  }

  return { ok, failed };
}
