import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';

/**
 * Realtime gateway — WebSocket push for instant revocation + commands.
 *
 * Per master spec §6: "Realtime (optional): WebSockets (@nestjs/websockets,
 * Socket.IO) or SSE — for instant revocation push instead of waiting for
 * the next heartbeat."
 *
 * Per §9.2: "an admin revoking a license in the dashboard takes effect on
 * the license's next heartbeat by default; wire up the optional WebSocket/
 * SSE channel if you need an instant kill switch."
 *
 * Per §9.4: "Delivered instantly over the same WebSocket/SSE channel used
 * for revocation push."
 *
 * The SDK opens a Socket.IO connection on app launch and joins a room
 * keyed by licenseId. When an admin revokes/locks/wipes, the server
 * emits to that room — the SDK receives it instantly instead of waiting
 * for the next heartbeat.
 */

@WebSocketGateway({
  cors: { origin: process.env.CORS_ORIGINS?.split(',') ?? ['http://localhost:3000'] },
  namespace: '/realtime',
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket): void {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  /**
   * SDK calls this on connect to join a room for its license.
   * The room name is the licenseId — only that license's events
   * are pushed to this client.
   */
  @SubscribeMessage('subscribe')
  handleSubscribe(
    @MessageBody() data: { licenseId: string },
    @ConnectedSocket() client: Socket,
  ): { ok: true } {
    client.join(`license:${data.licenseId}`);
    this.logger.log(`Client ${client.id} subscribed to license:${data.licenseId}`);
    return { ok: true };
  }

  /**
   * Push a revocation event to all SDKs subscribed to this license.
   * Called by the LicensingService when a license is revoked.
   */
  pushRevocation(licenseId: string, reason: string): void {
    this.server.to(`license:${licenseId}`).emit('revocation', {
      type: 'license.revoked',
      licenseId,
      reason,
      timestamp: new Date().toISOString(),
    });
    this.logger.log(`Revocation pushed to license:${licenseId}`);
  }

  /**
   * Push a remote command (LOCK/UNLOCK/WIPE) to the SDK.
   * Called by the admin command endpoint.
   */
  pushCommand(licenseId: string, command: {
    command: 'LOCK' | 'UNLOCK' | 'WIPE_LICENSE' | 'FORCE_HEARTBEAT';
    commandId: string;
    reason: string;
    issuedAt: string;
  }): void {
    this.server.to(`license:${licenseId}`).emit('command', command);
    this.logger.log(`Command ${command.command} pushed to license:${licenseId}`);
  }

  /**
   * Push an entitlement change — the SDK can refresh its local cache
   * instantly instead of waiting for the next heartbeat.
   */
  pushEntitlementChange(licenseId: string, entitlements: Record<string, unknown>): void {
    this.server.to(`license:${licenseId}`).emit('entitlements', {
      type: 'entitlements.updated',
      licenseId,
      entitlements,
      timestamp: new Date().toISOString(),
    });
  }
}
