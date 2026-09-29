import type { EntityType, SyncEventStatus } from "@/lib/db/types";
import { logAppInfo } from "@/lib/log/safe";
import { logSyncError, logSyncEvent } from "@/lib/sync/runs";

export class TestSyncLogger {
  constructor(
    private readonly tenantId: string,
    private readonly runId: string,
    private readonly entityType: EntityType
  ) {}

  step(phase: string, _detail?: Record<string, unknown>): void {
    logAppInfo("test_sync", {
      tenantId: this.tenantId,
      runId: this.runId,
      entityType: this.entityType,
      phase,
    });
  }

  async record(
    phase: string,
    status: SyncEventStatus,
    opts?: {
      message?: string;
      sourceId?: string;
      targetId?: string;
      entityType?: EntityType;
      direction?: string;
      detail?: Record<string, unknown>;
    }
  ): Promise<void> {
    this.step(phase);
    await logSyncEvent(
      this.runId,
      this.tenantId,
      opts?.entityType ?? this.entityType,
      opts?.direction ?? "mb_to_hs",
      status,
      opts?.message ?? phase,
      opts?.sourceId,
      opts?.targetId
    );
  }

  async fail(
    phase: string,
    error: unknown,
    externalId?: string,
    direction = "mb_to_hs"
  ): Promise<void> {
    const message = error instanceof Error ? error.message : "sync failed";
    this.step(phase);
    await logSyncEvent(
      this.runId,
      this.tenantId,
      this.entityType,
      direction,
      "failed",
      `[${phase}] ${message}`,
      externalId
    );
    await logSyncError(this.tenantId, `[${phase}] ${message}`, {
      syncRunId: this.runId,
      entityType: this.entityType,
      externalId,
      errorCode: "test_sync",
    });
  }
}
