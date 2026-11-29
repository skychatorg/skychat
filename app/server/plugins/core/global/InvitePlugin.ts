import { Config } from '../../../skychat/Config.js';
import { Connection } from '../../../skychat/Connection.js';
import { InviteController } from '../../../skychat/InviteController.js';
import { GlobalPlugin } from '../../GlobalPlugin.js';

const MIN_RIGHT = Config.PREFERENCES.minRightForInvites ?? 0;

/**
 * Invite links, for when INVITE_ONLY is on. Every action answers with the user's invites
 */
export class InvitePlugin extends GlobalPlugin {
    static readonly commandName = 'invite';

    // Guests can't invite even with -1: an invite is tied to an account
    readonly minRight = typeof MIN_RIGHT === 'number' ? Math.max(MIN_RIGHT, 0) : 0;

    readonly opOnly = MIN_RIGHT === 'op';

    readonly rules = {
        invite: {
            minCount: 1,
            maxCount: 2,
            maxCallsPer10Seconds: 10,
            params: [
                { name: 'action', pattern: /^(list|create|revoke)$/ },
                { name: 'code', pattern: InviteController.CODE_REGEXP },
            ],
        },
    };

    async run(_alias: string, param: string, connection: Connection): Promise<void> {
        if (!InviteController.isInviteOnly()) {
            throw new Error('Invites are off: anyone can register');
        }
        const [action, code] = param.split(' ');
        const user = connection.session.user;
        if (action === 'create') {
            await InviteController.create(user);
        } else if (action === 'revoke') {
            await InviteController.revoke(user, code ?? '');
        }
        connection.send('invites', await InviteController.list(user));
    }
}
