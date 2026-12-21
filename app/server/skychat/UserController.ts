import _ from 'lodash';
import sha256 from 'sha256';
import SQL from 'sql-template-strings';
import { MoneyChange, MoneyKind } from '../../api/money.js';
import { globalPluginGroup } from '../plugins/GlobalPluginGroup.js';
import { Config } from './Config.js';
import { DatabaseHelper } from './DatabaseHelper.js';
import { Logging } from './Logging.js';
import { Message, MessageConstructorOptions } from './Message.js';
import { Session } from './Session.js';
import { AuthToken, User } from './User.js';

export class UserController {
    static readonly MONEY_HISTORY_SIZE = 20;

    /** Set by the user list, so every balance change shows there right away without each game asking */
    static onMoneyChange: () => void = () => {};

    /**
     * Validity of the auth token in seconds
     */
    public static readonly AUTH_TOKEN_VALIDITY: number = 1000 * 60 * 60 * 24 * 7;

    /**
     *
     */
    public static getPluginDefaultData(pluginName: string): any {
        return _.cloneDeep(globalPluginGroup.defaultDataStorageValues[pluginName]);
    }

    /**
     */
    public static getPluginsDefaultData(): { [pluginName: string]: any } {
        return _.cloneDeep(globalPluginGroup.defaultDataStorageValues);
    }

    /**
     * Get a neutral user used for sending information messages
     */
    public static getNeutralUser(identifier?: string): User {
        return new User(-1, identifier || '[ Server ]', null, '', 0, 0, 0, {
            plugins: {
                avatar: Config.LOCATION + '/assets/images/avatars/server.png',
                custom: {
                    color: 'rgb(65, 105, 225)',
                },
            },
        });
    }

    /**
     * Create a neutral message
     */
    public static createNeutralMessage(options: Partial<MessageConstructorOptions>, identifier?: string): Message {
        return new Message({
            id: options.id,
            room: options.room,
            content: options.content || '',
            formatted: options.formatted,
            user: UserController.getNeutralUser(identifier),
            quoted: options.quoted,
            createdTime: options.createdTime,
            meta: options.meta,
        });
    }

    /**
     * Hash a specific user's password
     */
    public static hashPassword(userId: number, username: string, password: string): string {
        if (typeof userId !== 'number' || userId <= 0 || username.length === 0 || password.length === 0) {
            throw new Error('User and passwords must be supplied to compute password hash');
        }
        if (!process.env.USERS_PASSWORD_SALT || process.env.USERS_PASSWORD_SALT.trim().length === 0) {
            throw new Error('Please set the password salt before running the application.');
        }
        return sha256(userId + password + process.env.USERS_PASSWORD_SALT + username.toLowerCase());
    }

    /**
     * Get an user in the database from its id
     */
    public static async getUserByUsername(username: string): Promise<User | null> {
        const userObject = (await DatabaseHelper.db.query(SQL`SELECT * FROM users WHERE username = ${username.toLowerCase()}`)).rows[0];
        return userObject ? this.userRowToObject(userObject) : null;
    }

    /**
     * Get an user in the database from its id
     */
    public static async getUserById(userId: number): Promise<User> {
        const userObject = (await DatabaseHelper.db.query(SQL`SELECT * FROM users WHERE id = ${userId}`)).rows[0];
        if (!userObject) {
            throw new Error('User does not exist');
        }
        return this.userRowToObject(userObject);
    }

    /**
     * Get multiple users by their IDs in a single query
     */
    public static async getUsersByIds(userIds: number[]): Promise<Map<number, User>> {
        const userMap = new Map<number, User>();
        if (userIds.length === 0) {
            return userMap;
        }
        const placeholders = userIds.map((_, i) => `$${i + 1}`).join(', ');
        const result = await DatabaseHelper.db.query(`SELECT * FROM users WHERE id IN (${placeholders})`, userIds);
        for (const row of result.rows) {
            userMap.set(row.id, this.userRowToObject(row));
        }
        return userMap;
    }

    /**
     * Get all users
     */
    public static async getAllUsers(): Promise<User[]> {
        const userObjects = (await DatabaseHelper.db.query(SQL`SELECT * FROM users`)).rows;
        return userObjects.map((o) => this.userRowToObject(o));
    }

    /**
     * Convert a user row fetched from sql to an user object
     */
    public static userRowToObject(row: any): User {
        return new User(
            row.id,
            row.username_custom,
            row.email,
            row.password,
            row.money,
            row.xp,
            row.right,
            JSON.parse(row.data),
            JSON.parse(row.storage),
        );
    }

    /**
     * Why a registration would be refused. Checked before it counts against the hourly limit, so a typo locks nobody out,
     * and before the insert, so a refused one leaves no account behind
     */
    static async checkRegistration(username: string, password: string): Promise<void> {
        if (!User.USERNAME_LOGGED_REGEXP.test(username)) {
            throw new Error('Invalid username');
        }
        if (typeof password !== 'string' || password.length === 0) {
            throw new Error('Choose a password');
        }
        if (await UserController.getUserByUsername(username)) {
            throw new Error('This username is taken');
        }
    }

    /**
     * Store a new user in the database
     */
    static async register(username: string, password: string): Promise<User> {
        await UserController.checkRegistration(username, password);

        const tms = Math.floor(Date.now() / 1000);
        const sqlQuery = SQL`insert into users
            (username, username_custom, password, money, xp, "right", data, storage, tms_created, tms_last_seen) values
            (${username.toLowerCase()}, ${username}, ${''}, ${0}, ${0}, ${0}, ${JSON.stringify(
                User.DEFAULT_DATA_OBJECT,
            )}, ${'{}'}, ${tms}, ${tms}) returning *`;
        const statement = await DatabaseHelper.db.query(sqlQuery);
        const userId = statement.rows[0].id;
        if (!userId) {
            throw new Error('Could not register user');
        }
        const hashedPassword = UserController.hashPassword(userId, username.toLowerCase(), password);
        await DatabaseHelper.db.query(SQL`update users set password=${hashedPassword} where id=${userId}`);
        return UserController.getUserById(userId);
    }

    /**
     * Login attempt. If login is successful, updates the username case in the database.
     */
    static async login(username: string, password: string): Promise<User> {
        const user = await UserController.getUserByUsername(username);
        if (!user) {
            throw new Error('User does not exist');
        }
        if (!user.testHashedPassword(UserController.hashPassword(user.id, user.username, password))) {
            throw new Error('Incorrect password');
        }
        return user;
    }

    /**
     * Build an auth token
     */
    public static getAuthToken(userId: number, timestamp?: number): AuthToken {
        timestamp = timestamp || Date.now();
        if (!process.env.USERS_TOKEN_SALT || process.env.USERS_TOKEN_SALT.trim().length === 0) {
            throw new Error('Please set the token salt in the .env file before running the application.');
        }
        return {
            userId,
            timestamp,
            signature: sha256(userId + process.env.USERS_TOKEN_SALT + timestamp),
        };
    }

    /**
     * Verify an auth token
     */
    public static async verifyAuthToken(token: AuthToken): Promise<User> {
        const authToken = UserController.getAuthToken(token.userId, token.timestamp);
        if (authToken.signature !== token.signature) {
            throw new Error('Invalid token');
        }
        if (new Date() > new Date(token.timestamp + UserController.AUTH_TOKEN_VALIDITY)) {
            throw new Error('Token expired');
        }
        return UserController.getUserById(token.userId);
    }

    /**
     * Get a plugin stored data
     */
    public static getUserPluginData<T>(user: User, pluginName: string): T {
        return typeof user.data.plugins[pluginName] === 'undefined' ? this.getPluginDefaultData(pluginName) : user.data.plugins[pluginName];
    }

    /**
     * Remove money from an user account
     */
    /** Told of every bet once paid, and of every refund as a negative amount: the Plinko jackpot takes a share of them */
    public static onBet: ((amount: number, reason: string) => void) | null = null;

    public static async buy(user: User, amount: number, reason: string, kind: MoneyKind = 'other'): Promise<void> {
        // NaN would pass the check below, and every check after it once it is the balance
        if (!Number.isFinite(amount) || amount < 0) {
            throw new Error('Invalid amount');
        }
        if (amount > user.money) {
            throw new Error('User has not enough money to buy this amount');
        }
        await UserController.changeMoney(user, -amount, reason, kind);
        if (kind === 'bet') {
            UserController.onBet?.(amount, reason);
        }
    }

    /**
     * Give money to an user
     */
    public static async giveMoney(user: User, amount: number, reason: string, kind: MoneyKind = 'other'): Promise<void> {
        if (amount < 0) {
            throw new Error("Can't give negative amount");
        }
        await UserController.changeMoney(user, amount, reason, kind);
        if (kind === 'refund') {
            UserController.onBet?.(-amount, reason);
        }
    }

    private static async changeMoney(user: User, amount: number, reason: string, kind: MoneyKind): Promise<void> {
        user.money += amount;
        await UserController.sync(user);
        await UserController.logMoney(user, amount, reason, kind);
        UserController.syncSessionUser(user);
        UserController.onMoneyChange();
    }

    /**
     * Never fails: the money has moved by now, a missing line in the history beats undoing a paid bet
     */
    private static async logMoney(user: User, amount: number, reason: string, kind: MoneyKind): Promise<void> {
        try {
            // The date comes from here, like for messages: the database may not be on the server's timezone
            await DatabaseHelper.db.query(SQL`
                INSERT INTO money_changes (user_id, amount, kind, reason, date)
                VALUES (${user.id}, ${amount}, ${kind}, ${reason}, ${new Date()})
            `);
        } catch (error) {
            Logging.error('Could not log a money change', error);
        }
    }

    /**
     * The user's last money changes, newest first
     */
    public static async getMoneyHistory(user: User): Promise<MoneyChange[]> {
        const { rows } = await DatabaseHelper.db.query(
            SQL`SELECT amount, reason, date FROM money_changes WHERE user_id = ${user.id} ORDER BY id DESC LIMIT ${UserController.MONEY_HISTORY_SIZE}`,
        );
        return rows.map((row) => ({ amount: row.amount, reason: row.reason, date: new Date(row.date).getTime() }));
    }

    /**
     * Show a balance change on the user's own screens right away
     */
    private static syncSessionUser(user: User): void {
        Session.getSessionByIdentifier(user.username.toLowerCase())?.syncUserData();
    }

    /**
     * Give XP to an user
     */
    public static async giveXP(user: User, amount: number): Promise<void> {
        if (amount < 0) {
            throw new Error("Can't give negative amount");
        }
        user.xp += amount;
        await UserController.sync(user);
    }

    /**
     * Save plugin data
     */
    public static async savePluginData(user: User, pluginName: string, data: any): Promise<void> {
        if (user.right < 0) {
            throw new Error('You must be logged to save preferences');
        }
        user.data.plugins[pluginName] = data;
        await this.sync(user);
    }

    /**
     * Sync an user to the the database
     */
    public static async sync(user: User) {
        await DatabaseHelper.db.query(SQL`update users set
            email=${user.email},
            money=${user.money},
            xp=${user.xp},
            "right"=${user.right},
            data=${JSON.stringify(user.data)},
            storage=${JSON.stringify(user.storage)}            
            where id=${user.id}`);
    }

    public static async changeUsernameCase(user: User, newUsernameCase: string) {
        // Check that only the case changed
        if (user.username.toLowerCase() !== newUsernameCase.toLowerCase()) {
            throw new Error('Only the case must change when changing the username case');
        }
        // If case did not change
        if (user.username === newUsernameCase) {
            return;
        }
        // Update cased username
        user.username = newUsernameCase;
        // Update database
        await DatabaseHelper.db.query(SQL`update users set username_custom=${user.username} where id=${user.id}`);
    }

    /**
     * Change one's username
     */
    public static async changeUsername(user: User, newUsername: string, currentPassword: string) {
        // Compute new password
        const newHashedPassword = UserController.hashPassword(user.id, newUsername.toLowerCase(), currentPassword);
        // Update user object
        user.username = newUsername;
        user.setHashedPassword(newHashedPassword);
        // Update database
        await DatabaseHelper.db.query(SQL`update users set
            username=${user.username.toLowerCase()},
            username_custom=${user.username},
            password=${newHashedPassword}
            where id=${user.id}`);
    }

    /**
     * Change one's password
     */
    public static async changePassword(user: User, newPassword: string) {
        // Compute new password
        const newHashedPassword = UserController.hashPassword(user.id, user.username.toLowerCase(), newPassword);
        // Update user object
        user.setHashedPassword(newHashedPassword);
        // Update database
        await DatabaseHelper.db.query(SQL`update users set password=${newHashedPassword} where id=${user.id}`);
    }

    /**
     * Get a user session (or create one if it does not exist)
     */
    public static async getOrCreateUserSession(user: User, usernameWithCustomCase?: string): Promise<Session> {
        const identifier = user.username.toLowerCase();
        const recycledSession = Session.getSessionByIdentifier(identifier);
        if (recycledSession) {
            if (usernameWithCustomCase) {
                await UserController.changeUsernameCase(user, usernameWithCustomCase);
            }
            return recycledSession;
        }
        const newSession = new Session(identifier);
        if (usernameWithCustomCase) {
            await UserController.changeUsernameCase(user, usernameWithCustomCase);
        }
        newSession.setUser(user);
        return newSession;
    }
}
