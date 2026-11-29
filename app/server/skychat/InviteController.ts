import crypto from 'crypto';
import SQL from 'sql-template-strings';
import { DatabaseHelper } from './DatabaseHelper.js';
import { User } from './User.js';

export type SanitizedInvite = { code: string; createdAt: number; usedAt: number | null; usedBy: string | null };

const INVALID_INVITE = 'This invite link is invalid or was already used';

export class InviteController {
    static readonly CODE_REGEXP = /^[A-Za-z0-9_-]{1,32}$/;

    /** Unused invites a user can hold at once, so one account can't open the chat to everyone */
    static readonly MAX_UNUSED_PER_USER = 5;

    static isInviteOnly(): boolean {
        return process.env.INVITE_ONLY === 'true';
    }

    /** Throws unless registering is open, or `code` is an unused invite */
    static async check(code: string | undefined): Promise<void> {
        if (!InviteController.isInviteOnly()) {
            return;
        }
        if (typeof code !== 'string' || !InviteController.CODE_REGEXP.test(code)) {
            throw new Error('This chat is invite-only. Open your invite link to register');
        }
        const { rowCount } = await DatabaseHelper.db.query(SQL`select 1 from invites where code = ${code} and used_at is null`);
        if (!rowCount) {
            throw new Error(INVALID_INVITE);
        }
    }

    /** Runs `register`, spending the invite when the chat is invite-only */
    static async redeem(code: string | undefined, register: () => Promise<User>): Promise<User> {
        if (!InviteController.isInviteOnly()) {
            return register();
        }
        // Claimed before the account exists, so two people can't both use it. Given back if the account can't be created
        const claim = await DatabaseHelper.db.query(SQL`update invites set used_at = NOW() where code = ${code} and used_at is null`);
        if (!claim.rowCount) {
            throw new Error(INVALID_INVITE);
        }
        let user: User;
        try {
            user = await register();
        } catch (error) {
            await DatabaseHelper.db.query(SQL`update invites set used_at = null where code = ${code}`);
            throw error;
        }
        await DatabaseHelper.db.query(SQL`update invites set used_by = ${user.id} where code = ${code}`);
        return user;
    }

    static async create(user: User): Promise<void> {
        const { rows } = await DatabaseHelper.db.query(
            SQL`select count(*)::int as count from invites where created_by = ${user.id} and used_at is null`,
        );
        if (rows[0].count >= InviteController.MAX_UNUSED_PER_USER) {
            throw new Error(`You already have ${InviteController.MAX_UNUSED_PER_USER} unused invites. Revoke one first`);
        }
        const code = crypto.randomBytes(12).toString('base64url');
        await DatabaseHelper.db.query(SQL`insert into invites (code, created_by) values (${code}, ${user.id})`);
    }

    /** Only unused invites can be revoked: a used one is the record of who brought whom */
    static async revoke(user: User, code: string): Promise<void> {
        await DatabaseHelper.db.query(SQL`delete from invites where code = ${code} and created_by = ${user.id} and used_at is null`);
    }

    static async list(user: User): Promise<SanitizedInvite[]> {
        const { rows } = await DatabaseHelper.db.query(SQL`
            select i.code, i.created_at, i.used_at, u.username_custom as used_by
            from invites i left join users u on u.id = i.used_by
            where i.created_by = ${user.id}
            order by i.created_at desc
            limit 50`);
        return rows.map((row) => ({
            code: row.code,
            createdAt: new Date(row.created_at).getTime(),
            usedAt: row.used_at ? new Date(row.used_at).getTime() : null,
            usedBy: row.used_by,
        }));
    }
}
