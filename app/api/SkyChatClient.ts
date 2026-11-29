/* eslint-disable no-unused-vars */
import { EventEmitter } from 'events';
import WebSocket from 'isomorphic-ws';
import * as jsondiffpatch from 'jsondiffpatch';
import {
    AuthData,
    AuthToken,
    CustomizationElements,
    DiscordPresence,
    FolderContent,
    OngoingConvert,
    PublicConfig,
    QueuedVideoInfo,
    SanitizedBan,
    SanitizedBlackjackTable,
    SanitizedInvite,
    SanitizedLuckyPop,
    SanitizedCrash,
    SanitizedDailyRoll,
    SanitizedMonkeyFight,
    SanitizedHotPotato,
    SanitizedPlinko,
    SanitizedRoulette,
    SanitizedParty,
    SanitizedMessage,
    SanitizedPlayerChannel,
    SanitizedPoll,
    SanitizedRoom,
    SanitizedSession,
    SanitizedUser,
    SanitizedVoiceChannel,
    VideoInfo,
    VideoStreamInfo,
} from '../server/index.js';
import { BinaryMessageTypes } from './BinaryMessageTypes.js';
import { MutePluginHelper } from './plugins/MutePluginHelper.js';
import { MoneyChange } from './money.js';
import { PARTY_GAMES, PartyGameId } from './party.js';

type PartyGameState = (typeof PARTY_GAMES)[PartyGameId]['state'];

const defaultUser: SanitizedUser = {
    id: 0,
    username: '*Guest',
    money: 0,
    xp: 0,
    right: -1,
    data: {
        plugins: {
            custom: {},
            avatar: '',
            motto: '',
        },
    },
};

export type SkyChatOptions = {
    autoMessageAck?: boolean;
};

export type PlayerMemberships = { media: number | null; party: number | null };

export type PlayerState = {
    current: QueuedVideoInfo | null;
    queue: QueuedVideoInfo[];
    cursor: number;
    paused: boolean;
    streamToken?: string;
    // Set only on a manual "Synchronize" request (transient, overwritten by the next sync). Tells
    // players to reload at the room cursor regardless of their drift threshold.
    forced?: boolean;
    // While a countdown resync is running, the absolute date (ms) at which everyone resumes. Clients
    // count down towards it, so the countdown does not drift with network latency.
    resyncAt?: number | null;
};

export type SkyChatClientState = {
    websocketReadyState: number;
    isConnected: boolean;
    isReconnecting: boolean;
    reconnectAttempts: number;
    user: SanitizedUser;
    config: PublicConfig | null;
    stickers: Record<string, string>;
    highlights: Record<string, string> | null;
    /** Null until a moderator asks for it */
    banList: SanitizedBan[] | null;
    /** Whether guests are locked out. Null until an OP asks */
    bunker: boolean | null;
    custom: CustomizationElements;
    token: AuthToken | null;
    connectedList: Array<SanitizedSession>;
    discordPresence: DiscordPresence;
    messageIdToLastSeenUsers: { [id: number]: Array<SanitizedUser> };
    roomConnectedUsers: { [roomId: number]: Array<SanitizedUser> };
    rooms: SanitizedRoom[];
    currentRoomId: number | null;
    joinRefused: boolean;
    currentRoomReady: boolean;
    currentRoom: SanitizedRoom | null;
    lastMention: { roomId: number; identifier: string; messageId: number } | null;
    typingList: SanitizedUser[];
    polls: { [id: number]: SanitizedPoll };
    cursors: { [identifier: string]: { date: Date; cursor: { x: number; y: number; user: SanitizedUser } } };
    roll: { state: boolean };
    op: boolean;
    moneyHistory: MoneyChange[];
    invites: SanitizedInvite[];
    files: string[];
    file: { filePath: string; content: string } | null;
    gallery: FolderContent | null;
    videoStreamInfo: VideoStreamInfo | null;
    ongoingConverts: OngoingConvert[];
    playerChannels: SanitizedPlayerChannel[];
    /** The channel shown in the player: your media channel or your game channel */
    currentPlayerChannelId: number | null;
    currentPlayerChannel: SanitizedPlayerChannel | null;
    /** You can be in one channel of each kind at once: music keeps playing while you play */
    mediaChannelId: number | null;
    partyChannelId: number | null;
    /** The other channel you are in, not shown in the player */
    sideChannelId: number | null;
    playerApiSearchResult: { type: string; items: Array<VideoInfo> } | null;
    player: PlayerState;
    playerLastUpdate: Date | null;
    /** The table of the casino channel you are in, null elsewhere */
    casino: SanitizedBlackjackTable | null;
    /** The party of the party channel you are in, null elsewhere */
    party: SanitizedParty | null;
    /** The Lucky Pop sky of your party channel, null when another game is on */
    luckyPop: SanitizedLuckyPop | null;
    /** The Crash flight of your party channel, null when another game is on */
    crash: SanitizedCrash | null;
    /** The Daily Roll board of your party channel, null when another game is on */
    dailyRoll: SanitizedDailyRoll | null;
    /** The Monkey Fight of your party channel, null when another game is on */
    monkeyFight: SanitizedMonkeyFight | null;
    /** The Hot Potato of your party channel, null when another game is on */
    hotPotato: SanitizedHotPotato | null;
    /** The Plinko board of your party channel, null when another game is on */
    plinko: SanitizedPlinko | null;
    /** The Roulette table of your party channel, null when another game is on */
    roulette: SanitizedRoulette | null;
    voiceChannels: SanitizedVoiceChannel[];
    /** The server sends voice channels on connect only when voice is on */
    voiceEnabled: boolean;
    currentVoiceChannelId: number | null;
    voiceChannelUsers: { [channelId: number]: Array<SanitizedUser> };
    voiceSpeaking: { [userId: number]: boolean };
};

export declare interface SkyChatClient {
    on(event: 'connection-accepted', listener: () => unknown): this;
    on(event: 'auth-refused', listener: () => unknown): this;

    on(event: 'config', listener: (config: PublicConfig) => any): this;
    on(event: 'sticker-list', listener: (stickers: Record<string, string>) => any): this;
    on(event: 'highlight-list', listener: (highlights: Record<string, string>) => any): this;
    on(event: 'ban-list', listener: (bans: SanitizedBan[]) => any): this;
    on(event: 'bunker', listener: (on: boolean) => any): this;
    on(event: 'custom', listener: (custom: CustomizationElements) => any): this;
    on(event: 'set-user', listener: (user: SanitizedUser) => any): this;
    on(event: 'auth-token', listener: (token: AuthToken | null) => any): this;
    on(event: 'connected-list', listener: (sessions: Array<SanitizedSession>) => any): this;
    on(event: 'connected-list-patch', listener: (sessions: Array<SanitizedSession>) => any): this;
    on(event: 'discord-presence', listener: (presence: DiscordPresence) => any): this;
    on(event: 'room-list', listener: (rooms: Array<SanitizedRoom>) => any): this;
    on(event: 'join-room', listener: (roomId: number) => any): this;
    on(event: 'typing-list', listener: (users: Array<SanitizedUser>) => any): this;
    on(event: 'message', listener: (message: SanitizedMessage) => any): this;
    on(event: 'messages', listener: (messages: Array<SanitizedMessage>) => any): this;
    on(event: 'message-search', listener: (payload: { roomId: number; query: string; results: Array<SanitizedMessage> }) => any): this;
    on(event: 'message-edit', listener: (message: SanitizedMessage) => any): this;
    on(event: 'message-seen', listener: (data: { user: number; data: any }) => any): this;
    on(event: 'mention', listener: (mention: { roomId: number; identifier: string; messageId: number }) => any): this;
    on(event: 'poll', listener: (poll: SanitizedPoll) => any): this;
    on(event: 'cursor', listener: (cursor: { x: number; y: number; user: SanitizedUser }) => any): this;
    on(event: 'roll', listener: (roll: { state: boolean }) => any): this;
    on(event: 'wizz', listener: (data: { from: SanitizedUser }) => any): this;

    on(event: 'error', listener: (message: string) => any): this;
    on(event: 'info', listener: (message: string) => any): this;

    on(event: 'set-op', listener: (op: boolean) => any): this;
    on(event: 'money-history', listener: (history: MoneyChange[]) => any): this;
    on(event: 'invites', listener: (invites: SanitizedInvite[]) => any): this;

    on(event: 'gallery', listener: (data: FolderContent) => any): this;
    on(event: 'convert-info', listener: (data: VideoStreamInfo) => any): this;
    on(event: 'convert-list', listener: (data: Array<OngoingConvert>) => any): this;

    on(event: 'player-channels', listener: (playerChannels: Array<SanitizedPlayerChannel>) => any): this;
    on(event: 'player-memberships', listener: (memberships: PlayerMemberships) => any): this;
    on(event: 'player-search', listener: (data: { type: string; items: Array<VideoInfo> }) => any): this;
    on(event: 'player-sync', listener: (data: PlayerState) => any): this;
    on(event: 'casino-table', listener: (table: SanitizedBlackjackTable | null) => any): this;
    on(event: 'party', listener: (party: SanitizedParty | null) => any): this;
    on(event: 'lucky-pop', listener: (luckyPop: SanitizedLuckyPop | null) => any): this;
    on(event: 'crash', listener: (crash: SanitizedCrash | null) => any): this;
    on(event: 'daily-roll', listener: (dailyRoll: SanitizedDailyRoll | null) => any): this;
    on(event: 'monkey-fight', listener: (monkeyFight: SanitizedMonkeyFight | null) => any): this;
    on(event: 'hot-potato', listener: (hotPotato: SanitizedHotPotato | null) => any): this;
    on(event: 'plinko', listener: (plinko: SanitizedPlinko | null) => any): this;
    on(event: 'roulette', listener: (roulette: SanitizedRoulette | null) => any): this;
    on(event: (typeof PARTY_GAMES)[PartyGameId]['event'], listener: (game: SkyChatClientState[PartyGameState]) => any): this;

    on(event: 'voice-channels', listener: (voiceChannels: Array<SanitizedVoiceChannel>) => any): this;
    on(event: 'voice-channel', listener: (channelId: number | null) => any): this;
    on(event: 'voice-router-caps', listener: (caps: any) => any): this;
    on(event: 'voice-transport', listener: (params: any) => any): this;
    on(event: 'voice-connected', listener: (data: { direction: string }) => any): this;
    on(event: 'voice-producer-id', listener: (data: { id: string }) => any): this;
    on(
        event: 'voice-sync',
        listener: (data: { channelId: number; producers: Array<{ producerId: string; userId: number; username: string }> }) => any,
    ): this;
    on(event: 'voice-consume', listener: (data: any) => any): this;
    on(event: 'voice-producer-closed', listener: (data: { producerId: string }) => any): this;
    on(event: 'voice-rtpcaps-ok', listener: (data: { ok: boolean }) => any): this;

    on(event: 'update', listener: (state: SkyChatClientState) => any): this;

    // Connection resilience events
    on(event: 'reconnecting', listener: (data: { attempt: number; delay: number }) => any): this;
    on(event: 'reconnected', listener: () => any): this;
    on(event: 'connection_lost', listener: (data: { code: number; reason: string }) => any): this;
}

// eslint-disable-next-line no-redeclare
export class SkyChatClient extends EventEmitter {
    static readonly CURSOR_DECAY_DELAY = 10 * 1e3;

    /** Read receipts wait this long, so a burst of messages sends one per room: each costs the server a broadcast to the room */
    static readonly SEEN_BATCH_MS = 1000;

    /**
     * The server pings every 30s. If nothing at all arrives within this window the socket is dead,
     * whatever `readyState` claims: a phone whose radio slept, or a network that changed under us,
     * leaves a half-open socket that still reports OPEN.
     */
    static readonly CONNECTION_TIMEOUT = 45 * 1e3;

    /**
     * How often to check the above.
     */
    static readonly LIVENESS_CHECK_INTERVAL = 5 * 1e3;

    /**
     * Cap on the reconnection backoff. Kept short: the delay is dead time the user stares at after
     * the network is already back.
     */
    static readonly MAX_RECONNECT_DELAY = 10 * 1e3;

    static readonly LOCAL_STORAGE_TOKEN_KEY = 'skychat-token';
    static readonly LOCAL_STORAGE_ROOM_ID = 'skychat-room-id';

    private _websocket: WebSocket | null = null;

    private _user: SanitizedUser = defaultUser;
    private _config: PublicConfig | null = null;
    private _stickers: Record<string, string> = {};
    private _highlights: Record<string, string> | null = null;

    private _banList: SanitizedBan[] | null = null;

    private _bunker: boolean | null = null;
    private _custom: CustomizationElements = {};
    private _token: AuthToken | null = null;
    private _connectedList: Array<SanitizedSession> = [];
    private _discordPresence: DiscordPresence = null;
    private _messageIdToLastSeenUsers: { [id: number]: Array<SanitizedUser> } = {};
    private _roomConnectedUsers: { [roomId: number]: Array<SanitizedUser> } = {};
    private _rooms: Array<SanitizedRoom> = [];
    private _currentRoomId: number | null = null;

    // The server answers every /join with one join-room. While newer joins are on their way, an answer is stale: applying it would flip back to a room already left
    private _pendingJoins = 0;

    // The last answer refused the room this client asked for
    private _joinRefused = false;

    // This tab's room, kept across reconnections. localStorage is shared by all tabs, so it only serves a cold start
    private _lastRoomId: number | null = null;
    private _currentRoomReady: boolean = false;
    private _lastMention: { roomId: number; identifier: string; messageId: number } | null = null;
    private _typingList: Array<SanitizedUser> = [];
    private _polls: { [id: number]: SanitizedPoll } = {};
    private _cursors: { [identifier: string]: { date: Date; cursor: { x: number; y: number; user: SanitizedUser } } } = {};
    private _roll: { state: boolean } = { state: false };
    private _op = false;
    private _moneyHistory: MoneyChange[] = [];
    private _invites: SanitizedInvite[] = [];
    private _files: Array<string> = [];
    private _file: { filePath: string; content: string } | null = null;
    private _gallery: FolderContent | null = null;
    private _videoStreamInfo: VideoStreamInfo | null = null;
    private _ongoingConverts: Array<OngoingConvert> = [];
    private _playerChannels: Array<SanitizedPlayerChannel> = [];
    private _memberships: PlayerMemberships = { media: null, party: null };
    /** Which of your two channels the player shows */
    private _shownKind: keyof PlayerMemberships | null = null;
    private _voiceChannels: Array<SanitizedVoiceChannel> = [];

    private _voiceEnabled = false;
    private _currentVoiceChannelId: number | null = null;
    private _voiceChannelUsers: { [channelId: number]: Array<SanitizedUser> } = {};
    private _voiceSpeaking: { [userId: number]: boolean } = {};
    private _playerApiSearchResult: { type: string; items: Array<VideoInfo> } | null = null;
    private _player: PlayerState = {
        current: null,
        queue: [],
        cursor: 0,
        paused: false,
    };
    private _playerLastUpdate: Date | null = null;
    private _party: SanitizedParty | null = null;

    /** The state of the game on in your party channel, under its PARTY_GAMES state key */
    private _partyGames: Pick<SkyChatClientState, PartyGameState> = {
        casino: null,
        luckyPop: null,
        crash: null,
        dailyRoll: null,
        monkeyFight: null,
        hotPotato: null,
        plinko: null,
        roulette: null,
    };

    // Connection resilience properties
    private _reconnectAttempts: number = 0;
    private _reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    private _lastReceivedDate: number = Date.now();
    private _livenessTimer: ReturnType<typeof setInterval> | null = null;
    private _shouldReconnect: boolean = true;
    private _messageQueue: Array<{ type: 'raw' | 'event'; data: any; eventName?: string }> = [];
    private _maxQueueSize: number = 100;
    private _isReconnecting: boolean = false;

    private autoMessageAck: boolean;

    /** The latest message seen per room, waiting to be sent */
    private _pendingSeen = new Map<number, number>();
    private _seenTimer: ReturnType<typeof setTimeout> | null = null;

    private diffPatcher = jsondiffpatch.create({
        objectHash: (obj: any, index?: number) => (obj as SanitizedSession)?.identifier ?? obj.id ?? index,
    });

    public readonly plugins: {
        mute: MutePluginHelper;
    };

    constructor(
        public readonly url: string,
        options: SkyChatOptions = {},
    ) {
        super();

        this.autoMessageAck = options.autoMessageAck ?? false;

        // Auth & Config
        this.on('config', this._onConfig.bind(this));
        this.on('sticker-list', this._onStickerList.bind(this));
        this.on('highlight-list', this._onHighlightList.bind(this));
        this.on('ban-list', this._onBanList.bind(this));
        this.on('bunker', this._onBunker.bind(this));
        this.on('custom', this._onCustom.bind(this));
        this.on('set-user', this._onUser.bind(this));
        this.on('auth-token', this._onToken.bind(this));
        this.on('connected-list', this._onConnectedList.bind(this));
        this.on('connected-list-patch', this._onConnectedListPatch.bind(this));
        this.on('discord-presence', this._onDiscordPresence.bind(this));

        // Messages
        this.on('message', this._onMessage.bind(this));
        this.on('messages', this._onMessages.bind(this));

        // The server accepts commands only once the connection is authenticated
        this.on('connection-accepted', this._replayMessageQueue.bind(this));

        // Room
        this.on('room-list', this._onRoomList.bind(this));
        this.on('join-room', this._onJoinRoom.bind(this));
        this.on('typing-list', this._onTypingList.bind(this));

        // Messages
        this.on('message-seen', this._onMessageSeen.bind(this));
        this.on('mention', this._onMention.bind(this));

        // Games & Features
        this.on('poll', this._onPoll.bind(this));
        this.on('cursor', this._onCursor.bind(this));
        this.on('roll', this._onRoll.bind(this));

        // Admin
        this.on('set-op', this._onSetOP.bind(this));
        this.on('money-history', this._onMoneyHistory.bind(this));
        this.on('invites', this._onInvites.bind(this));

        // Gallery
        this.on('gallery', this._onGallery.bind(this));
        this.on('convert-info', this._onConvertInfo.bind(this));
        this.on('convert-list', this._onConvertList.bind(this));

        // Player
        this.on('player-channels', this._onPlayerChannels.bind(this));
        this.on('player-memberships', this._onPlayerMemberships.bind(this));
        this.on('player-search', this._onPlayerApiSearchResults.bind(this));
        this.on('player-sync', this._onPlayerSync.bind(this));
        this.on('party', (party) => {
            this._party = party;
            this.emit('update', this.state);
        });
        for (const { event, state } of Object.values(PARTY_GAMES)) {
            this.on(event, (game) => {
                this._partyGames = { ...this._partyGames, [state]: game } as typeof this._partyGames;
                this.emit('update', this.state);
            });
        }

        // Voice (channel + roster only; transport/produce/consume handled by VoiceClient engine)
        this.on('voice-channels', this._onVoiceChannels.bind(this));
        this.on('voice-channel', this._onVoiceChannel.bind(this));

        // Meta
        this.on('info', this._onInfo.bind(this));
        this.on('error', this._onError.bind(this));

        // URL
        this.url = url;

        // Plugin helpers
        this.plugins = {
            mute: new MutePluginHelper(this),
        };

        // Set up network and visibility event listeners for mobile resilience
        this._setupNetworkListeners();
    }

    /**
     * Set up event listeners for network changes and page visibility
     */
    private _setupNetworkListeners() {
        // Only set up browser-specific listeners in browser environment
        if (typeof window === 'undefined' || typeof document === 'undefined') {
            return;
        }

        // Handle network online/offline events
        window.addEventListener('online', () => {
            console.info('Network online detected, attempting reconnection');
            this._forceReconnect();
        });

        window.addEventListener('offline', () => {
            console.warn('Network offline detected');
            if (this._reconnectTimer) {
                clearTimeout(this._reconnectTimer);
                this._reconnectTimer = null;
            }
        });

        // Handle page visibility changes (important for mobile)
        if (typeof document.addEventListener === 'function') {
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    // Coming back to a backgrounded tab is exactly when the socket is likely to be
                    // half-open, so check liveness rather than believing `readyState`.
                    this._checkConnectionLiveness();
                }
            });
        }

        this._livenessTimer = setInterval(() => this._checkConnectionLiveness(), SkyChatClient.LIVENESS_CHECK_INTERVAL);
    }

    /**
     * Drop the socket and reconnect straight away, whatever state it claims to be in.
     */
    private _forceReconnect() {
        const socket = this._websocket;
        if (socket) {
            // Clear it first: its handlers check that it is still the current socket, so this stops
            // the close we are about to cause from scheduling a second, delayed attempt.
            this._websocket = null;
            try {
                socket.close();
            } catch {
                // Already gone, nothing to do
            }
        }
        this._attemptReconnect(true);
    }

    /**
     * A socket with nothing coming down it is dead even when it reports OPEN. Nothing else notices:
     * the browser can take minutes to fail a half-open TCP connection.
     */
    private _checkConnectionLiveness() {
        // Kicked: the server does not want us back
        if (!this._shouldReconnect) {
            return;
        }
        // A handshake still in flight is not a dead connection. On a slow network it can legitimately
        // take a while, and dropping it here would leave the client unable to connect at all.
        if (this._websocket && this._websocket.readyState === WebSocket.CONNECTING) {
            return;
        }
        if (!this._websocket || this._websocket.readyState !== WebSocket.OPEN) {
            // Not connected: the close handler owns the reconnection, except when nothing is scheduled
            if (!this._reconnectTimer && !this._isReconnecting) {
                this._forceReconnect();
            }
            return;
        }
        if (Date.now() - this._lastReceivedDate < SkyChatClient.CONNECTION_TIMEOUT) {
            return;
        }
        console.warn('No data received from the server, assuming the connection is dead');
        this._forceReconnect();
    }

    /**
     * Attempt to reconnect with exponential backoff
     */
    private _attemptReconnect(immediate: boolean = false) {
        if (this._reconnectTimer) {
            clearTimeout(this._reconnectTimer);
            this._reconnectTimer = null;
        }

        if (immediate) {
            this._reconnectAttempts = 0;
            this.connect();
            return;
        }

        // Exponential backoff with jitter: 1s, 2s, 4s, 8s, then capped
        const baseDelay = Math.min(1000 * Math.pow(2, this._reconnectAttempts), SkyChatClient.MAX_RECONNECT_DELAY);
        const jitter = Math.random() * 1000; // Add up to 1s jitter
        const delay = baseDelay + jitter;

        this._reconnectAttempts++;
        this._isReconnecting = true;
        this.emit('reconnecting', { attempt: this._reconnectAttempts, delay });
        this.emit('update', this.state);

        console.info(`Reconnecting in ${Math.round(delay)}ms (attempt ${this._reconnectAttempts})`);

        this._reconnectTimer = setTimeout(() => {
            this._reconnectTimer = null;
            this.connect();
        }, delay);
    }

    private _onConfig(config: PublicConfig) {
        this._config = config;
        this.emit('update', this.state);
    }

    private _onStickerList(stickers: Record<string, string>) {
        this._stickers = stickers;
        this.emit('update', this.state);
    }

    private _onHighlightList(highlights: Record<string, string>) {
        this._highlights = highlights;
        this.emit('update', this.state);
    }

    private _onBanList(bans: SanitizedBan[]) {
        this._banList = bans;
        this.emit('update', this.state);
    }

    private _onBunker(on: boolean) {
        this._bunker = on;
        this.emit('update', this.state);
    }

    private _onCustom(custom: CustomizationElements) {
        this._custom = custom;
        this.emit('update', this.state);
    }

    private _onUser(user: SanitizedUser) {
        this._user = user;
        this.emit('update', this.state);
    }

    private _onToken(token: AuthToken | null) {
        if (typeof localStorage !== 'undefined') {
            if (token) {
                localStorage.setItem(SkyChatClient.LOCAL_STORAGE_TOKEN_KEY, JSON.stringify(token));
            } else {
                localStorage.removeItem(SkyChatClient.LOCAL_STORAGE_TOKEN_KEY);
            }
        }
        this._token = token;
        this.emit('update', this.state);
    }
    private _onConnectedList(connectedList: Array<SanitizedSession>) {
        this._connectedList = connectedList;
        this._updateConnectedListMeta();
        this.emit('update', this.state);
    }

    private _onConnectedListPatch(patch: any) {
        // Patch a copy: the client store skips fields whose reference did not change, so an in-place patch never re-renders
        this._connectedList = this.diffPatcher.patch(this.diffPatcher.clone(this._connectedList), patch) as Array<SanitizedSession>;
        this._updateConnectedListMeta();
        this.emit('update', this.state);
    }

    private _onDiscordPresence(presence: DiscordPresence) {
        this._discordPresence = presence;
        this.emit('update', this.state);
    }

    /**
     * Update link from message ids to users whose last seen message is this message
     */
    private _generateMessageIdToLastSeenUsers() {
        const messageIdToLastSeenUsers: { [id: number]: Array<SanitizedUser> } = {};
        const roomId = this._currentRoomId;
        for (const entry of this._connectedList) {
            const entries: any = entry.user.data.plugins.lastseen;
            if (roomId === null || !entries || !entries[roomId]) {
                continue;
            }
            const lastSeenId = entries[roomId];
            if (typeof messageIdToLastSeenUsers[lastSeenId] === 'undefined') {
                messageIdToLastSeenUsers[lastSeenId] = [];
            }
            messageIdToLastSeenUsers[lastSeenId].push(entry.user);
        }
        return { messageIdToLastSeenUsers };
    }

    /**
     * Update list of connected users per room
     */
    private _generateRoomConnectedUsers() {
        const roomConnectedUsers: { [id: number]: Array<SanitizedUser> } = {};
        for (const entry of this._connectedList) {
            for (const roomId of entry.rooms) {
                if (typeof roomConnectedUsers[roomId] === 'undefined') {
                    roomConnectedUsers[roomId] = [];
                }
                roomConnectedUsers[roomId].push(entry.user);
            }
        }
        return { roomConnectedUsers };
    }

    private _updateConnectedListMeta() {
        // Keep connected list entry's user in sync with the authoritative _user from set-user events.
        // Without this, jsondiffpatch partial patches (e.g. only lastInteractionTime) would leave
        // stale user data in the entry, which then overwrites _user.
        const ownEntry = this._connectedList.find((entry) => entry.user.username === this._user.username);
        if (ownEntry) {
            ownEntry.user = this._user;
        }
        // `connected-list-patch` and `message-seen` mutate the list in place; hand out a new array so
        // consumers can tell it changed without deep-comparing it.
        this._connectedList = [...this._connectedList];
        ({ messageIdToLastSeenUsers: this._messageIdToLastSeenUsers } = this._generateMessageIdToLastSeenUsers());
        ({ roomConnectedUsers: this._roomConnectedUsers } = this._generateRoomConnectedUsers());
        this._voiceChannelUsers = this._generateVoiceChannelUsers();
    }

    /**
     * Bucket voice-channel members from the per-viewer voice roster (voice-channels), mapping
     * each allowed username to its connected-list user object (for avatars). Server-side
     * shadowban/blacklist filtering already removed users the viewer must not see.
     */
    private _generateVoiceChannelUsers(): { [channelId: number]: Array<SanitizedUser> } {
        const usersByName: { [username: string]: SanitizedUser } = {};
        for (const entry of this._connectedList) {
            usersByName[entry.user.username] = entry.user;
        }
        const voiceChannelUsers: { [channelId: number]: Array<SanitizedUser> } = {};
        for (const channel of this._voiceChannels) {
            voiceChannelUsers[channel.id] = channel.users.map((username) => usersByName[username]).filter((u): u is SanitizedUser => !!u);
        }
        return voiceChannelUsers;
    }

    private _onMessage(message: SanitizedMessage) {
        if (!this.autoMessageAck) {
            return;
        }
        if (this._user.id === 0) {
            return;
        }
        if (message.id === 0) {
            return;
        }
        this.notifySeenMessage(message.id);
    }

    private _onMessages(messages: Array<SanitizedMessage>) {
        // History of a room we already left (rapid switching): it is not what we are waiting for
        if (messages.length > 0 && messages[0].room !== this._currentRoomId) {
            return;
        }
        this._currentRoomReady = true;
        this.emit('update', this.state);
    }

    private _onRoomList(rooms: Array<SanitizedRoom>) {
        this._rooms = rooms;
        this.emit('update', this.state);
    }

    private _onJoinRoom(currentRoomId: number | null) {
        const answersJoin = this._pendingJoins > 0;
        if (answersJoin && --this._pendingJoins > 0) {
            return;
        }
        this._joinRefused = answersJoin && currentRoomId !== this._currentRoomId;
        this._lastRoomId = currentRoomId ?? this._lastRoomId;
        // Authoritative: also used to correct an optimistic join the server rejected
        if (currentRoomId !== this._currentRoomId) {
            this._currentRoomReady = false;
            this._currentRoomId = currentRoomId;
        }
        if (typeof localStorage !== 'undefined' && currentRoomId !== null) {
            localStorage.setItem(SkyChatClient.LOCAL_STORAGE_ROOM_ID, currentRoomId.toString());
        }
        this.emit('update', this.state);
    }

    private _onTypingList(typingList: Array<SanitizedUser>) {
        this._typingList = typingList;
        this.emit('update', this.state);
    }

    private _onMessageSeen(messageSeen: { user: number; data: any }) {
        const entry = this._connectedList.find((e) => e.user.id === messageSeen.user);
        if (!entry) {
            return;
        }
        entry.user.data.plugins.lastseen = messageSeen.data;
        if (messageSeen.user === this._user.id) {
            this._user = { ...this._user };
        }
        this._updateConnectedListMeta();
        this.emit('update', this.state);
    }

    private _onMention(mention: { roomId: number; identifier: string; messageId: number }) {
        this._lastMention = mention;
        this.emit('update', this.state);
    }

    private _onPoll(poll: SanitizedPoll) {
        this._polls = { ...this._polls, [poll.id]: poll };
        this.emit('update', this.state);
        if (poll.state === 'finished') {
            setTimeout(() => {
                const { [poll.id]: _removed, ...rest } = this._polls;
                this._polls = rest;
                this.emit('update', this.state);
            }, 10 * 1000);
        }
    }

    private _onCursor(cursor: { x: number; y: number; user: SanitizedUser }) {
        const identifier = cursor.user.username.toLowerCase();
        this._cursors = { ...this._cursors, [identifier]: { date: new Date(), cursor } };
        // Clean up the cursors
        if (Math.random() < 0.05) {
            for (const identifier in this._cursors) {
                const entry = this._cursors[identifier];
                if (new Date().getTime() - entry.date.getTime() > SkyChatClient.CURSOR_DECAY_DELAY) {
                    delete this._cursors[identifier];
                }
            }
        }
        this.emit('update', this.state);
    }

    private _onRoll(roll: { state: boolean }) {
        this._roll = roll;
        this.emit('update', this.state);
    }

    private _onSetOP(op: boolean) {
        this._op = op;
        this.emit('update', this.state);
    }

    private _onMoneyHistory(history: MoneyChange[]) {
        this._moneyHistory = history;
        this.emit('update', this.state);
    }

    private _onInvites(invites: SanitizedInvite[]) {
        this._invites = invites;
        this.emit('update', this.state);
    }

    private _onGallery(gallery: FolderContent) {
        this._gallery = gallery;
        this.emit('update', this.state);
    }

    private _onConvertInfo(data: VideoStreamInfo) {
        this._videoStreamInfo = data;
        this.emit('update', this.state);
    }

    private _onConvertList(data: Array<OngoingConvert>) {
        this._ongoingConverts = data;
        this.emit('update', this.state);
    }

    private _onPlayerChannels(playerChannels: Array<SanitizedPlayerChannel>) {
        this._playerChannels = playerChannels;
        this.emit('update', this.state);
    }

    private get _shownChannelId(): number | null {
        return this._shownKind ? this._memberships[this._shownKind] : null;
    }

    private _onPlayerMemberships(memberships: PlayerMemberships) {
        const previous = this._memberships;
        this._memberships = memberships;
        // Games come first: a game just joined takes the player, music joined during a game goes beside it.
        // When the shown channel is left, the other one comes back
        const joined = (kind: keyof PlayerMemberships) => memberships[kind] !== null && memberships[kind] !== previous[kind];
        if (joined('party')) {
            this._shownKind = 'party';
        } else if (joined('media') && memberships.party === null) {
            this._shownKind = 'media';
        }
        if (!this._shownKind || memberships[this._shownKind] === null) {
            this._shownKind = memberships.party !== null ? 'party' : memberships.media !== null ? 'media' : null;
        }
        this.emit('update', this.state);
    }

    /** Show your other channel in the player, keeping the one shown now beside it */
    public swapPlayerChannels() {
        const other = this._shownKind === 'media' ? 'party' : 'media';
        if (this._memberships[other] !== null) {
            this._shownKind = other;
            this.emit('update', this.state);
        }
    }

    private _onVoiceChannels(voiceChannels: Array<SanitizedVoiceChannel>) {
        this._voiceChannels = voiceChannels;
        this._voiceEnabled = true;
        this._voiceChannelUsers = this._generateVoiceChannelUsers();
        this.emit('update', this.state);
    }

    private _onVoiceChannel(currentVoiceChannelId: number | null) {
        this._currentVoiceChannelId = currentVoiceChannelId;
        this.emit('update', this.state);
    }

    /** Called by the store/VoiceClient to flip a user's speaking dot. */
    public setVoiceSpeaking(userId: number, speaking: boolean) {
        if (speaking) {
            this._voiceSpeaking = { ...this._voiceSpeaking, [userId]: true };
        } else {
            const { [userId]: _removed, ...rest } = this._voiceSpeaking;
            this._voiceSpeaking = rest;
        }
        this.emit('update', this.state);
    }

    private _onPlayerApiSearchResults(playerApiSearchResult: { type: string; items: Array<VideoInfo> }) {
        this._playerApiSearchResult = playerApiSearchResult;
        this.emit('update', this.state);
    }

    private _onPlayerSync(player: PlayerState) {
        this._player = player;
        this._playerLastUpdate = new Date();
        this.emit('update', this.state);
    }

    private _onInfo(info: string) {
        console.info(info);
    }

    private _onError(error: string) {
        console.info(error);
    }

    /**
     * Get the client current state. Sums up all that is relevant for the client.
     * Messages are not accumulated here. It is up to the client to decide what to do with them.
     */
    get state(): SkyChatClientState {
        return {
            websocketReadyState: this._websocket ? this._websocket.readyState : WebSocket.CLOSED,
            isConnected: this._websocket !== null && this._websocket.readyState === WebSocket.OPEN,
            isReconnecting: this._isReconnecting,
            reconnectAttempts: this._reconnectAttempts,
            user: this._user,
            config: this._config,
            stickers: this._stickers,
            highlights: this._highlights,
            banList: this._banList,
            bunker: this._bunker,
            custom: this._custom,
            token: this._token,
            connectedList: this._connectedList,
            discordPresence: this._discordPresence,
            messageIdToLastSeenUsers: this._messageIdToLastSeenUsers,
            roomConnectedUsers: this._roomConnectedUsers,
            rooms: this._rooms,
            currentRoomId: this._currentRoomId,
            joinRefused: this._joinRefused,
            currentRoomReady: this._currentRoomReady,
            currentRoom: this._rooms.find((room) => room.id === this._currentRoomId) || null,
            lastMention: this._lastMention,
            typingList: this._typingList,
            polls: this._polls,
            cursors: this._cursors,
            roll: this._roll,
            op: this._op,
            moneyHistory: this._moneyHistory,
            invites: this._invites,
            files: this._files,
            file: this._file,
            gallery: this._gallery,
            videoStreamInfo: this._videoStreamInfo,
            ongoingConverts: this._ongoingConverts,
            playerChannels: this._playerChannels,
            currentPlayerChannelId: this._shownChannelId,
            currentPlayerChannel: this._playerChannels.find((channel) => channel.id === this._shownChannelId) ?? null,
            mediaChannelId: this._memberships.media,
            partyChannelId: this._memberships.party,
            sideChannelId: this._shownKind ? this._memberships[this._shownKind === 'media' ? 'party' : 'media'] : null,
            playerApiSearchResult: this._playerApiSearchResult,
            player: this._player,
            playerLastUpdate: this._playerLastUpdate,
            ...this._partyGames,
            party: this._party,
            voiceChannels: this._voiceChannels,
            voiceEnabled: this._voiceEnabled,
            currentVoiceChannelId: this._currentVoiceChannelId,
            voiceChannelUsers: this._voiceChannelUsers,
            voiceSpeaking: this._voiceSpeaking,
        };
    }

    /**
     * Connect to the server
     */
    connect() {
        this._shouldReconnect = true;
        const socket = new WebSocket(this.url);
        this._websocket = socket;
        // Ignore anything coming from a socket we have already replaced, otherwise a discarded one
        // closing late schedules a second reconnect and we end up with two live connections.
        const ifCurrent = (handler: (event: any) => void) => (event: any) => {
            if (this._websocket === socket) {
                handler(event);
            }
        };
        socket.addEventListener('open', ifCurrent(this._onWebSocketConnect.bind(this)));
        socket.addEventListener('message', ifCurrent(this._onWebSocketMessage.bind(this)));
        socket.addEventListener('close', ifCurrent(this._onWebSocketClose.bind(this)));
        socket.addEventListener('error', ifCurrent(this._onWebSocketError.bind(this)));
        this.emit('update', this.state);
    }

    /**
     * Set whether the client should be considered focused or not
     */
    setAutoMessageAck(autoMessageAck: boolean) {
        this.autoMessageAck = autoMessageAck;
    }

    /**
     * Send a last message seen notification. `roomId` is only needed to mark a room we are not
     * currently in as read.
     */
    notifySeenMessage(messageId: number, roomId?: number) {
        // Named even for the current room: by the time it is sent, we may be in another one
        const room = roomId ?? this._currentRoomId;
        if (room === null) {
            return;
        }
        this._pendingSeen.set(room, Math.max(messageId, this._pendingSeen.get(room) ?? 0));
        this._seenTimer ??= setTimeout(() => {
            this._seenTimer = null;
            for (const [pendingRoom, pendingId] of this._pendingSeen) {
                this.sendMessage(`/lastseen ${pendingId} ${pendingRoom}`);
            }
            this._pendingSeen.clear();
        }, SkyChatClient.SEEN_BATCH_MS);
    }

    /**
     * Send a message to the server
     * @param message
     */
    sendMessage(message: string) {
        this._sendEvent('message', message);
    }

    /**
     * Whether the user has access to a given room
     */
    hasAccessToRoom(roomId: number) {
        const room = this._rooms.find((room) => room.id === roomId);
        if (!room) {
            return false;
        }
        if (room.isPrivate && !room.whitelist.includes(this._user.username.toLowerCase())) {
            return false;
        }
        if (typeof room.plugins.roomprotect === 'number' && room.plugins.roomprotect > this._user.right) {
            return false;
        }
        return true;
    }

    /**
     * Whether the user has unread messages in a given room (or any, if not specified)
     */
    hasUnreadMessages(roomId?: number) {
        if (this._user.id === 0) {
            return false;
        }
        const rooms = typeof roomId === 'undefined' ? this._rooms : this._rooms.filter((room) => room.id === roomId);
        return rooms.some((room) => {
            if (!this.hasAccessToRoom(room.id)) {
                return false;
            }
            if (this.plugins.mute.isRoomMuted(room.id)) {
                return false;
            }
            if (room.lastReceivedMessageId <= (this._user.data.plugins.lastseen[room.id] ?? 0)) {
                return false;
            }
            return true;
        });
    }

    /**
     * Send anything (blob, binary)
     */
    _sendRaw(data: any) {
        if (!this._websocket || this._websocket.readyState !== WebSocket.OPEN) {
            // Queue message for replay when reconnected (skip binary data like cursors)
            if (typeof data === 'string' && this._messageQueue.length < this._maxQueueSize) {
                this._messageQueue.push({ type: 'raw', data });
            }
            return;
        }
        this._websocket.send(data);
    }

    /**
     * Send current cursor position
     * @param x
     * @param y
     */
    sendCursorPosition(x: number, y: number) {
        if (!this._user || !this._user.id) {
            return;
        }
        this._sendRaw(new Blob([new Uint16Array([BinaryMessageTypes.CURSOR]), new Float32Array([x, y])]));
    }

    /**
     * Join a specific room
     */
    join(roomId: number) {
        // Client-side prediction. Also the room to ask for if the socket drops before the answer
        this._lastRoomId = roomId;
        // Not in a room (connecting, reconnecting): commands are not read yet. The login carries the room instead
        if (this._currentRoomId === null || !this.state.isConnected) {
            this._currentRoomId = roomId;
            this.emit('update', this.state);
            return;
        }
        this._pendingJoins++;
        this._joinRefused = false;
        this._currentRoomReady = false;
        this._currentRoomId = roomId;
        this.emit('update', this.state);
        // Send join request
        this.sendMessage(`/join ${roomId}`);
    }

    /**
     * Login
     */
    login(username: string, password: string) {
        return this.authenticate({
            credentials: {
                username,
                password,
            },
            roomId: this.getPreferredRoomId(),
        });
    }

    logout() {
        if (typeof localStorage !== 'undefined') {
            localStorage.removeItem(SkyChatClient.LOCAL_STORAGE_TOKEN_KEY);
        }
        // Out of the room right away, not when the socket finishes closing, so the app can leave the chat now
        this._currentRoomId = null;
        this._lastRoomId = null;
        this.emit('update', this.state);
        if (this._websocket) {
            this._websocket.close();
        }
    }

    register(username: string, password: string, invite?: string) {
        return this.authenticate({
            credentials: {
                username,
                password,
                register: true,
                invite,
            },
            roomId: this.getPreferredRoomId(),
        });
    }

    authAsGuest() {
        return this.authenticate({
            roomId: this.getPreferredRoomId(),
        });
    }

    authenticate(authData: AuthData): Promise<void> {
        return new Promise((resolve, reject) => {
            let resolved = false;
            this._sendRaw(JSON.stringify(authData));
            this.once('error', (error) => {
                if (resolved) {
                    return;
                }
                resolved = true;
                reject(error);
            });
            this.once('connection-accepted', () => {
                if (resolved) {
                    return;
                }
                resolved = true;
                resolve();
            });
        });
    }

    /**
     * Emit an event to the server
     */
    private _sendEvent(eventName: string, payload: any) {
        if (!this._websocket || this._websocket.readyState !== WebSocket.OPEN) {
            // Queue event for replay when reconnected
            if (this._messageQueue.length < this._maxQueueSize) {
                this._messageQueue.push({ type: 'event', eventName, data: payload });
            }
            return;
        }
        this._websocket.send(
            JSON.stringify({
                event: eventName,
                data: payload,
            }),
        );
    }

    /**
     * The room to (re)connect to: this tab's last room, else the last one saved
     */
    private getPreferredRoomId() {
        if (this._lastRoomId !== null) {
            return this._lastRoomId;
        }
        if (typeof localStorage === 'undefined') {
            return undefined;
        }
        const rawRoomId = localStorage.getItem(SkyChatClient.LOCAL_STORAGE_ROOM_ID);
        return rawRoomId ? parseInt(rawRoomId) : undefined;
    }

    /**
     * When the connection is made with the websocket server
     */
    private _onWebSocketConnect() {
        // Reset reconnection state
        this._lastReceivedDate = Date.now();
        const wasReconnecting = this._isReconnecting;
        this._reconnectAttempts = 0;
        this._isReconnecting = false;

        if (typeof localStorage !== 'undefined') {
            const authToken = localStorage.getItem(SkyChatClient.LOCAL_STORAGE_TOKEN_KEY);
            if (authToken) {
                this.authenticate({
                    token: JSON.parse(authToken),
                    roomId: this.getPreferredRoomId(),
                }).catch((error) => {
                    // Only a bad token is forgotten. Anything else (rate limit, server busy) keeps it for the next reconnection
                    if (!/Invalid token|Token expired|User does not exist/.test(String(error))) {
                        return;
                    }
                    localStorage.removeItem(SkyChatClient.LOCAL_STORAGE_TOKEN_KEY);
                    // Out of any room picked while reconnecting, or the app would keep showing the chat
                    this._currentRoomId = null;
                    this._lastRoomId = null;
                    this.emit('update', this.state);
                    this.emit('auth-refused');
                });
            }
        }

        // Emit reconnected event if this was a reconnection
        if (wasReconnecting) {
            this.emit('reconnected');
        }

        // Queued messages are replayed on `connection-accepted`, not here: the server only starts
        // reading commands once the socket is authenticated, so anything sent right after the auth
        // frame is dropped on the floor.
        this.emit('update', this.state);
    }

    /**
     * Replay queued messages after reconnection
     */
    private _replayMessageQueue() {
        if (this._messageQueue.length === 0) {
            return;
        }

        console.info(`Replaying ${this._messageQueue.length} queued messages`);
        const queue = this._messageQueue;
        this._messageQueue = [];

        for (const item of queue) {
            if (item.type === 'raw') {
                this._sendRaw(item.data);
            } else if (item.type === 'event' && item.eventName) {
                this._sendEvent(item.eventName, item.data);
            }
        }
    }

    /**
     * When a message is received on the websocket
     * @param message
     */
    private async _onWebSocketMessage(message: any) {
        // Any frame proves the socket is alive, including the server's periodic ping
        this._lastReceivedDate = Date.now();
        let messageData = message.data;
        if (typeof Buffer !== 'undefined' && message.data.constructor === Buffer) {
            messageData = new Blob([message.data]);
        }
        // If binary data received
        if ((messageData && messageData.constructor === Blob) || (typeof Buffer !== 'undefined' && messageData.constructor === Buffer)) {
            // Read message type, which is the first 2 bytes (UInt16)
            const buffer = await messageData.arrayBuffer();
            const view = new DataView(buffer);
            const messageType = view.getUint16(0, true);

            if (messageType === BinaryMessageTypes.CURSOR) {
                const id = view.getUint32(2, true);
                const x = view.getFloat32(6, true);
                const y = view.getFloat32(10, true);
                const entry = this._connectedList.find((entry) => entry.user.id === id);
                this.emit('cursor', {
                    user: entry ? entry.user : defaultUser,
                    x,
                    y,
                });
            } else {
                console.warn(`Unknown message type: ${messageType}`);
            }
            return;
        }
        // Otherwise, if normal json message received
        const data = JSON.parse(messageData);
        const eventName = data.event;
        const eventPayload = data.data;
        this.emit(eventName, eventPayload);
    }

    /**
     *
     */
    private _onWebSocketClose(event: WebSocket.CloseEvent) {
        console.warn(`WebSocket closed: ${event.code} - ${event.reason}`);
        // Reset some (not all) values
        this._currentRoomId = null;
        this._pendingJoins = 0;
        this._typingList = [];
        this._polls = {};
        this._cursors = {};
        this._roll = { state: false };
        // Emit connection lost event
        this.emit('connection_lost', { code: event.code, reason: event.reason });
        // Send state update
        this.emit('update', this.state);
        // If kicked, do not try to auto re-connect
        if (event.code === 4403) {
            this._shouldReconnect = false;
            return;
        }
        // Use exponential backoff for reconnection
        this._attemptReconnect();
    }

    private _onWebSocketError(event: WebSocket.ErrorEvent) {
        // Browsers fire a bare Event here with no `message`, so this used to surface one empty red
        // toast per failed attempt. The close that follows drives the reconnect, and the connection
        // state is already in the header, so there is nothing to tell the user here.
        console.warn('WebSocket error', event?.message ?? '');
    }
}
