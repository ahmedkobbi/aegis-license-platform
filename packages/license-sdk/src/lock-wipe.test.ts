import { describe, it, expect } from 'vitest';
import { handleRemoteCommand, type RemoteCommand, type CommandAck } from '../src/lock-wipe.js';

describe('lock-wipe — scope enforcement + command handling', () => {
  it('executes LOCK and acks the server', async () => {
    let locked = false;
    let acked: CommandAck | null = null;
    const cmd: RemoteCommand = {
      command: 'LOCK',
      commandId: 'cmd_001',
      reason: 'payment_failed',
      issuedAt: new Date().toISOString(),
    };
    const ack = await handleRemoteCommand(cmd, {
      wipeLocalState: async () => { throw new Error('should not be called for LOCK'); },
      lockApp: async () => { locked = true; },
      unlockApp: async () => { throw new Error('should not be called for LOCK'); },
      forceHeartbeat: async () => {},
      ackCommand: async (a) => { acked = a; },
    });
    expect(locked).toBe(true);
    expect(ack.status).toBe('ACKNOWLEDGED');
    expect(acked?.commandId).toBe('cmd_001');
  });

  it('executes UNLOCK and acks the server', async () => {
    let unlocked = false;
    const cmd: RemoteCommand = {
      command: 'UNLOCK',
      commandId: 'cmd_002',
      reason: 'payment_recovered',
      issuedAt: new Date().toISOString(),
    };
    const ack = await handleRemoteCommand(cmd, {
      wipeLocalState: async () => {},
      lockApp: async () => {},
      unlockApp: async () => { unlocked = true; },
      forceHeartbeat: async () => {},
      ackCommand: async () => {},
    });
    expect(unlocked).toBe(true);
    expect(ack.status).toBe('ACKNOWLEDGED');
  });

  it('executes WIPE_LICENSE — only touching the licensed app own local state', async () => {
    const wiped = { certificate: false, tokens: false, config: false };
    const cmd: RemoteCommand = {
      command: 'WIPE_LICENSE',
      commandId: 'cmd_003',
      reason: 'tamper_confirmed',
      issuedAt: new Date().toISOString(),
    };
    const ack = await handleRemoteCommand(cmd, {
      wipeLocalState: async (targets) => {
        // The WipeTargets shape can ONLY ever express these three fields.
        // There is no userDocuments, no arbitraryPaths, no systemFiles.
        // This is the type-level scope guard from the master spec §16.
        wiped.certificate = targets.certificate;
        wiped.tokens = targets.tokens;
        wiped.config = targets.config;
      },
      lockApp: async () => {},
      unlockApp: async () => {},
      forceHeartbeat: async () => {},
      ackCommand: async () => {},
    });
    expect(wiped).toEqual({ certificate: true, tokens: true, config: true });
    expect(ack.status).toBe('ACKNOWLEDGED');
  });

  it('executes FORCE_HEARTBEAT', async () => {
    let heartbeated = false;
    const cmd: RemoteCommand = {
      command: 'FORCE_HEARTBEAT',
      commandId: 'cmd_004',
      reason: 'stale_heartbeat',
      issuedAt: new Date().toISOString(),
    };
    const ack = await handleRemoteCommand(cmd, {
      wipeLocalState: async () => {},
      lockApp: async () => {},
      unlockApp: async () => {},
      forceHeartbeat: async () => { heartbeated = true; },
      ackCommand: async () => {},
    });
    expect(heartbeated).toBe(true);
    expect(ack.status).toBe('ACKNOWLEDGED');
  });

  it('reports FAILED when the host throws', async () => {
    const cmd: RemoteCommand = {
      command: 'LOCK',
      commandId: 'cmd_005',
      reason: 'test',
      issuedAt: new Date().toISOString(),
    };
    const ack = await handleRemoteCommand(cmd, {
      wipeLocalState: async () => {},
      lockApp: async () => { throw new Error('host lock failed'); },
      unlockApp: async () => {},
      forceHeartbeat: async () => {},
      ackCommand: async () => {},
    });
    expect(ack.status).toBe('FAILED');
    expect(ack.error).toContain('host lock failed');
  });
});
