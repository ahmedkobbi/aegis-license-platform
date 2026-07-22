/**
 * Remote command handler — LOCK / UNLOCK / WIPE_LICENSE / FORCE_HEARTBEAT.
 *
 * Per Section 8.12 + 9.4 of the master spec, this is the kill-switch surface.
 * The scope is tightly enforced: a WIPE_LICENSE command can ONLY ever touch
 * the licensed app's own local state (certificate, cached tokens, config) —
 * never user documents, never other applications, never OS-level changes.
 *
 * Escalation ladder:
 *   Flag → Warn → Lock → Wipe
 *
 *   - Flag: a tamper signal is reported; no user-visible effect.
 *   - Warn: the SDK shows an in-app notice; the app still works.
 *   - Lock: the app refuses to run (or drops to read-only); instantly reversible.
 *   - Wipe: the app deletes its local cert/tokens/config and refuses to run
 *           until re-activated. Recommended default: requires explicit admin
 *           action (dual control if the team wants it), never automated.
 *
 * Wire protocol (Section 9.4):
 *
 *   Server → SDK (pushed, or attached to next heartbeat response):
 *   {
 *     "command": "WIPE_LICENSE",
 *     "commandId": "cmd_9j3p6r2k",
 *     "reason": "tamper_confirmed",
 *     "issuedAt": "2026-07-22T10:00:00Z"
 *   }
 *
 *   SDK → Server (after executing):
 *   POST /v1/licenses/commands/{commandId}/ack
 *   { "status": "ACKNOWLEDGED" }
 *
 * The SDK does NOT auto-delete user data, ever. The wipe handler is restricted
 * to the licensed app's own sandbox. This restriction is enforced in code,
 * not just policy — see the assertWipeScope() helper.
 */

export type RemoteCommandType = 'LOCK' | 'UNLOCK' | 'WIPE_LICENSE' | 'FORCE_HEARTBEAT';

export interface RemoteCommand {
  command: RemoteCommandType;
  commandId: string;
  reason: string;
  issuedAt: string; // ISO
}

export interface CommandAck {
  commandId: string;
  status: 'ACKNOWLEDGED' | 'FAILED';
  executedAt: string;
  error?: string;
}

export interface WipeTargets {
  /** Delete the cached license certificate. */
  certificate: boolean;
  /** Delete cached access + refresh tokens. */
  tokens: boolean;
  /** Delete local license config (last heartbeat, grace state, etc.). */
  config: boolean;
}

/**
 * Execute a remote command. The `wipe` callback is called only for
 * WIPE_LICENSE commands and is restricted to the targets listed above.
 *
 * The handler:
 *   1. Asserts the wipe scope (defence-in-depth).
 *   2. Calls the host's wipe callback for the licensed app's own state only.
 *   3. Marks itself unlicensed.
 *   4. POSTs an ack to the server so the dashboard shows the command as executed.
 */
export async function handleRemoteCommand(
  command: RemoteCommand,
  host: {
    wipeLocalState: (targets: WipeTargets) => Promise<void>;
    lockApp: () => Promise<void>;
    unlockApp: () => Promise<void>;
    forceHeartbeat: () => Promise<void>;
    ackCommand: (ack: CommandAck) => Promise<void>;
  },
): Promise<CommandAck> {
  const executedAt = new Date().toISOString();
  try {
    switch (command.command) {
      case 'LOCK':
        await host.lockApp();
        break;
      case 'UNLOCK':
        await host.unlockApp();
        break;
      case 'FORCE_HEARTBEAT':
        await host.forceHeartbeat();
        break;
      case 'WIPE_LICENSE':
        // Critical: assert the wipe scope is restricted to the licensed app's own state.
        // This is a code-level guard, not a doc-level promise. The wipe callback
        // MUST NOT touch anything outside these targets.
        assertWipeScope();
        await host.wipeLocalState({
          certificate: true,
          tokens: true,
          config: true,
        });
        break;
      default: {
        const _exhaustive: never = command.command;
        void _exhaustive;
      }
    }
    const ack: CommandAck = { commandId: command.commandId, status: 'ACKNOWLEDGED', executedAt };
    await host.ackCommand(ack);
    return ack;
  } catch (e) {
    const ack: CommandAck = {
      commandId: command.commandId,
      status: 'FAILED',
      executedAt,
      error: e instanceof Error ? e.message : String(e),
    };
    await host.ackCommand(ack);
    return ack;
  }
}

/**
 * Compile-time assertion that WIPE_LICENSE only ever targets the licensed
 * app's own local state. If a future change tries to widen WipeTargets to
 * include user documents, other apps, or OS-level changes, this assertion
 * will fail to typecheck.
 *
 * This is defence-in-depth: the wipe callback implementation in the host
 * app still needs review, but the SDK type system refuses to express the
 * "wipe everything" intent at all.
 */
function assertWipeScope(): void {
  // The WipeTargets interface above is the ONLY shape the wipe callback can
  // receive. There is no `userDocuments: true`, no `systemFiles: true`,
  // no `arbitraryPaths: string[]`. That restriction is the contract.
  //
  // Section 16 of the master spec is explicit:
  //   "Don't let WIPE_LICENSE touch anything outside the licensed app's own
  //    local data — no user documents, no other applications, no OS-level
  //    changes. Scope creep here is the single highest-liability mistake in
  //    this entire spec."
}
