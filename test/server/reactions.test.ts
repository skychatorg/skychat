import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MessageController } from '../../app/server/skychat/MessageController.js';
import { StickerManager } from '../../app/server/skychat/StickerManager.js';
import { TestServer } from './harness.js';

let server: TestServer;

beforeAll(async () => {
    server = await new TestServer().start();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('/reaction', () => {
    it('refuses messages of rooms the user can not access, and only tells the people in the room', async () => {
        const alice = await server.connect('reactalice');
        const bob = await server.connect('reactbob');
        const eve = await server.connect('reacteve');
        await alice.send('/pm reactbob');
        const room = alice.connection.room!;
        await bob.send(`/join ${room.id}`);
        await alice.send('our secret');
        const message = room.messages.at(-1)!;
        expect(message.content).toBe('our secret');
        // The fake DB returns no rows
        vi.spyOn(MessageController, 'getMessageById').mockResolvedValue(message);
        vi.spyOn(StickerManager, 'resolveStickerCode').mockReturnValue(':ok:');
        [alice, bob, eve].forEach((client) => client.clear());

        await eve.send(`/reaction ${message.id} :ok:`);
        expect(message.storage.reactions).toBeUndefined();
        expect([alice, bob, eve].flatMap((client) => client.events('message-edit'))).toEqual([]);
        expect(eve.events('error')).toHaveLength(1);

        await bob.send(`/reaction ${message.id} :ok:`);
        expect(alice.last('message-edit')).toMatchObject({ id: message.id, storage: { reactions: { ':ok:': [bob.session.identifier] } } });
        expect(bob.events('message-edit')).toHaveLength(1);
        expect(eve.events('message-edit')).toEqual([]);
    });

    it('lets an OP react in a protected room, but not a user below its right', async () => {
        const op = await server.connect('reactop');
        const user = await server.connect('reactuser');
        op.session.setOP(true);
        await op.send('/roomcreate Vault');
        const room = server.roomManager.rooms.at(-1)!;
        await op.send(`/join ${room.id}`);
        await op.send('/roomprotect 10');
        await op.send('for the few');
        const message = room.messages.at(-1)!;
        vi.spyOn(MessageController, 'getMessageById').mockResolvedValue(message);
        vi.spyOn(StickerManager, 'resolveStickerCode').mockReturnValue(':ok:');

        await user.send(`/reaction ${message.id} :ok:`);
        expect(message.storage.reactions).toBeUndefined();
        await op.send(`/reaction ${message.id} :ok:`);
        expect(op.last('message-edit')).toMatchObject({ id: message.id, storage: { reactions: { ':ok:': ['reactop'] } } });
    });
});
