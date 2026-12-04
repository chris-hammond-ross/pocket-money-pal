import {
  CHORE_LIBRARY,
  deviceClientOf,
  relayConnectRequestSchema,
  setupDraftSchema,
  setupRequestSchema,
  type SetupKioskInfo,
  type SetupResult,
  type SetupStatus,
} from '@pmp/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from '../db/client';
import { lanAddresses, requestOrigin } from '../net';
import { ConflictError } from '../repo/db';
import { setDeviceCookie } from '../auth/devices';
import { remoteLimit } from '../auth/limits';
import { deviceNameFrom } from '../repo/devices';
import {
  completeSetup,
  getDraft,
  getSetupToken,
  isSetupNeeded,
  isSetupToken,
  saveDraft,
} from '../repo/setup';
import { connectRelay } from './relay';

/** Header a phone sends the setup token in (it arrives in the kiosk QR code's URL). */
export const SETUP_TOKEN_HEADER = 'x-setup-token';

/**
 * Whether a request may run setup: from the family PC, or with the setup token (ADR 0005).
 * A remote request is never the PC (ADR 0021), so it always needs the token.
 */
export function canRunSetup(db: Db, req: FastifyRequest): boolean {
  const token = req.headers[SETUP_TOKEN_HEADER];
  return (
    requestOrigin(req) === 'pc' || isSetupToken(db, typeof token === 'string' ? token : undefined)
  );
}

export interface SetupRouteOptions {
  db: Db;
  now: () => number;
  publicUrl: string | null;
  /** Whether setup asks for a licence key (spec 010): the PC can connect, and isn't self-hosted. */
  licenceStep: () => boolean;
}

export async function setupRoutes(
  app: FastifyInstance,
  { db, now, publicUrl, licenceStep }: SetupRouteOptions,
): Promise<void> {
  /**
   * Refuses the request (and returns false) unless setup is still needed and the caller
   * is on the family PC or holds the setup token (ADR 0005).
   */
  const allowSetup = (req: FastifyRequest, reply: FastifyReply): boolean => {
    if (!isSetupNeeded(db)) {
      void reply.code(409).send({ error: 'setup-done' });
      return false;
    }
    if (canRunSetup(db, req)) return true;
    void reply.code(403).send({ error: 'setup-token' });
    return false;
  };

  app.get('/api/setup/status', async (req): Promise<SetupStatus> => ({
    needed: isSetupNeeded(db),
    onPc: requestOrigin(req) === 'pc',
    licenceStep: licenceStep(),
  }));

  // The kiosk's title screen: only the PC may see the token it puts in the QR code.
  app.get('/api/setup/kiosk', async (req, reply) => {
    if (requestOrigin(req) !== 'pc') return reply.code(403).send({ error: 'pc-only' });
    if (!isSetupNeeded(db)) return reply.code(409).send({ error: 'setup-done' });
    const info: SetupKioskInfo = {
      token: getSetupToken(db),
      hosts: lanAddresses(),
      publicUrl,
      secureUrl: app.relay.url(),
    };
    return info;
  });

  app.get('/api/setup/draft', remoteLimit('setup'), async (req, reply) => {
    if (!allowSetup(req, reply)) return reply;
    return { draft: getDraft(db) };
  });

  app.put('/api/setup/draft', remoteLimit('setup'), async (req, reply) => {
    const parsed = setupDraftSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues });
    if (!allowSetup(req, reply)) return reply;
    saveDraft(db, parsed.data, now());
    return reply.code(204).send();
  });

  /**
   * Setup's licence stage (spec 010): the relay's state, and connecting with a key before
   * anyone is paired. The setup token stands in for a paired phone, as for the rest of setup;
   * Setup → Remote access (`/api/relay`) takes over once setup is done.
   */
  app.get('/api/setup/relay', remoteLimit('setup'), async (req, reply) => {
    if (!allowSetup(req, reply)) return reply;
    return app.relay.info();
  });

  app.post('/api/setup/relay', remoteLimit('setup'), async (req, reply) => {
    const body = relayConnectRequestSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: body.error.issues });
    if (!allowSetup(req, reply)) return reply;
    const result = await connectRelay(app, { db, now, ...body.data, actorId: null });
    if (!result.ok) return reply.code(result.status).send({ error: result.error });
    return result.info;
  });

  app.post('/api/setup', remoteLimit('setup'), async (req, reply) => {
    const parsed = setupRequestSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues });
    if (!allowSetup(req, reply)) return reply;

    const request = parsed.data;
    const onPc = requestOrigin(req) === 'pc';
    let result;
    try {
      result = completeSetup(db, {
        request,
        now: now(),
        pairAs: onPc
          ? null
          : {
              deviceName: deviceNameFrom(req.headers['user-agent']),
              client: deviceClientOf(req.headers['user-agent']),
            },
      });
    } catch (err) {
      if (err instanceof ConflictError) return reply.code(409).send({ error: 'setup-done' });
      throw err;
    }

    if (result.deviceToken) setDeviceCookie(req, reply, result.deviceToken);
    app.hub.broadcast({ type: 'setup.completed' });
    if (result.deviceToken) app.hub.broadcast({ type: 'devices.changed' });
    app.hub.broadcast({ type: 'settings.updated' });
    app.hub.broadcast({ type: 'day.changed', date: result.day.date });

    const body: SetupResult = { parentId: result.parentId, paired: result.deviceToken !== null };
    return reply.code(201).send(body);
  });

  app.get('/api/chore-library', async () => CHORE_LIBRARY);
}
