import { EventEmitter } from 'events';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthBridge } from '../../app/server/skychat/AuthBridge.js';
import { DatabaseHelper } from '../../app/server/skychat/DatabaseHelper.js';
import { HttpServer } from '../../app/server/skychat/HttpServer.js';
import { InviteController } from '../../app/server/skychat/InviteController.js';
import { User } from '../../app/server/skychat/User.js';
import { UserController } from '../../app/server/skychat/UserController.js';
import { settle, TestServer } from './harness.js';

beforeAll(async () => {
    await new TestServer().start();
});

afterEach(() => {
    vi.restoreAllMocks();
});

/** A socket waiting for its first message, the way AuthBridge gets it from the HTTP server */
class FakeSocket extends EventEmitter {
    readyState = 1;
    sent: { event: string; data: unknown }[] = [];
    send(raw: string) {
        this.sent.push(JSON.parse(raw));
    }
    close() {
        this.readyState = 3;
    }
}

function authBridge() {
    const http = new EventEmitter();
    const bridge = new AuthBridge(http as unknown as HttpServer);
    bridge.start();
    /** A new socket from `ip` sending its first message */
    const connect = async (ip: string, data: unknown) => {
        const socket = new FakeSocket();
        http.emit('connection-upgraded', { webSocket: socket, request: { headers: {}, socket: { remoteAddress: ip } } });
        socket.emit('message', Buffer.from(JSON.stringify(data)));
        await settle();
        return socket;
    };
    return { connect };
}

describe('register', () => {
    it('creates one account per IP and hour, and refuses the next before creating it', async () => {
        const register = vi.spyOn(UserController, 'register').mockResolvedValue(new User(999, 'new', null, '', 0, 0, 0));
        const { connect } = authBridge();

        await connect('10.9.0.1', { credentials: { register: true, username: 'first', password: 'pw' } });
        const second = await connect('10.9.0.1', { credentials: { register: true, username: 'second', password: 'pw' } });

        expect(register).toHaveBeenCalledTimes(1);
        expect(second.sent.at(-1)?.event).toBe('error');
    });

    it('does not count a refused attempt against the limit', async () => {
        const register = vi.spyOn(UserController, 'register').mockResolvedValue(new User(999, 'new', null, '', 0, 0, 0));
        const { connect } = authBridge();

        const typo = await connect('10.9.0.2', { credentials: { register: true, username: 'typo', password: '' } });
        await connect('10.9.0.2', { credentials: { register: true, username: 'fixed', password: 'pw' } });

        expect(typo.sent.at(-1)).toMatchObject({ event: 'error', data: 'Error: Choose a password' });
        expect(register).toHaveBeenCalledTimes(1);
    });

    it('checks the password before writing the account, so a bad one leaves no account behind', async () => {
        const query = vi.spyOn(DatabaseHelper.db, 'query');

        await expect(UserController.register('nopassword', '')).rejects.toThrow();

        expect(query).not.toHaveBeenCalled();
    });
});

describe('invite only', () => {
    afterEach(() => {
        delete process.env.INVITE_ONLY;
    });

    /** A fake invites table: `codes` are the unused invites */
    function invites(...codes: string[]) {
        const unused = new Set(codes);
        const real = DatabaseHelper.db.query.bind(DatabaseHelper.db);
        vi.spyOn(DatabaseHelper.db, 'query').mockImplementation((async (query: { text: string; values: unknown[] }) => {
            const code = query.values?.[0] as string;
            if (/^select 1 from invites/.test(query.text)) {
                return { rows: [], rowCount: unused.has(code) ? 1 : 0 };
            }
            if (/^update invites set used_at = NOW\(\)/.test(query.text)) {
                return { rows: [], rowCount: unused.delete(code) ? 1 : 0 };
            }
            if (/^update invites set used_at = null/.test(query.text)) {
                unused.add(code);
            }
            return real(query);
        }) as never);
        return unused;
    }

    it('refuses guests', async () => {
        process.env.INVITE_ONLY = 'true';
        const { connect } = authBridge();

        const guest = await connect('10.9.1.1', {});

        expect(guest.sent.at(-1)).toMatchObject({ event: 'error' });
        expect(guest.sent.some((message) => message.event === 'connection-accepted')).toBe(false);
    });

    it('refuses registering without a valid invite, and does not count it against the limit', async () => {
        process.env.INVITE_ONLY = 'true';
        invites('good');
        const register = vi.spyOn(UserController, 'register').mockResolvedValue(new User(999, 'new', null, '', 0, 0, 0));
        const { connect } = authBridge();

        const none = await connect('10.9.1.2', { credentials: { register: true, username: 'nobody', password: 'pw' } });
        const bad = await connect('10.9.1.2', { credentials: { register: true, username: 'nobody', password: 'pw', invite: 'bad' } });
        await connect('10.9.1.2', { credentials: { register: true, username: 'invited', password: 'pw', invite: 'good' } });

        expect(none.sent.at(-1)?.event).toBe('error');
        expect(bad.sent.at(-1)?.event).toBe('error');
        expect(register).toHaveBeenCalledTimes(1);
    });

    it('lets each invite register one account only', async () => {
        process.env.INVITE_ONLY = 'true';
        const unused = invites('once');
        const register = vi.spyOn(UserController, 'register').mockResolvedValue(new User(999, 'new', null, '', 0, 0, 0));

        await InviteController.redeem('once', () => UserController.register('first', 'pw'));
        await expect(InviteController.redeem('once', () => UserController.register('second', 'pw'))).rejects.toThrow();

        expect(register).toHaveBeenCalledTimes(1);
        expect(unused.size).toBe(0);
    });

    it('gives the invite back when the account cannot be created', async () => {
        process.env.INVITE_ONLY = 'true';
        const unused = invites('retry');

        await expect(InviteController.redeem('retry', () => Promise.reject(new Error('This username is taken')))).rejects.toThrow();

        expect(unused.has('retry')).toBe(true);
    });
});
