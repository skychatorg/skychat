import fs from 'fs';
import { Logging } from './Logging.js';

export type Preferences = {
    minRightForPublicMessages: number;
    minRightForPrivateMessages: number;
    minRightForMessageQuoting: number;
    minRightForUserMention: number;
    minRightForShortTermMessageHistory: number;
    minRightForMessageHistory: number;
    minRightForEncryptedMessages: number;
    minRightForUserModeration: number | 'op';
    minRightForSetRight: number | 'op';
    minRightForAudioRecording: number;
    minRightForConnectedList: number;
    minRightForPolls: number;
    minRightForStickerManagement: number | 'op';
    minRightForHighlightManagement?: number | 'op';
    minRightForGalleryRead: number | 'op';
    minRightForGalleryWrite: number | 'op';
    minRightForGalleryDelete: number | 'op';
    minRightForPlayerAddMedia: number | 'op';
    minRightForPlayerManageSchedule: number | 'op';
    minRightForJellyfinBrowse: number | 'op';
    /** Optional, defaults to 0 (any registered user) */
    minRightForNavidrome?: number | 'op';
    /** Optional, defaults to 0 (any registered user) */
    minRightForInvites?: number | 'op';
    minRightForVoiceJoin: number | 'op';
    minRightForVoiceSpeak: number | 'op';
    minRightForVoiceModeration: number | 'op';
    maxReplacedImagesPerMessage: number;
    maxReplacedRisiBankStickersPerMessage: number;
    maxReplacedStickersPerMessage: number;
    maxNewlinesPerMessage: number;
    maxConsecutiveMessages: number;
    maxMessageMergeDelayMin: number;
    daysBeforeMessageFuzz: number;
    invertedBlacklist: boolean;
    messagesCooldown: Array<[number, number]>;
};

export type PublicConfig = {
    galleryEnabled: boolean;
    jellyfinEnabled: boolean;
    navidromeEnabled: boolean;
    minRightForStickerManagement: number | 'op';
    minRightForHighlightManagement: number | 'op';
    minRightForMessageHistory: number;
    minRightForAudioRecording: number;
    minRightForUserModeration: number | 'op';
    minRightForSetRight: number | 'op';
    minRightForVoiceModeration: number | 'op';
    minRightForPlayerAddMedia: number | 'op';
    minRightForPlayerManageSchedule: number | 'op';
    minRightForJellyfinBrowse: number | 'op';
    minRightForNavidrome: number | 'op';
    inviteOnly: boolean;
    minRightForInvites: number | 'op';
};

export class Config {
    public static LOCATION = process.env.PUBLIC_URL ?? '';

    public static HOSTNAME = '0.0.0.0';

    public static PORT = 80;

    public static PREFERENCES: Preferences;

    public static GUEST_NAMES: string[] = [];

    public static FAKE_MESSAGES: string[] = [];

    public static WELCOME_MESSAGE: string | null = null;

    public static getRandomGuestName(): string {
        const index = Math.floor(Math.random() * Config.GUEST_NAMES.length);
        return Config.GUEST_NAMES[index];
    }

    /**
     * If any data is to be known by the client, it should be sent here.
     */
    public static toClient(): PublicConfig {
        return {
            galleryEnabled: Boolean(process.env.ENABLED_PLUGINS?.includes('GalleryPluginGroup')),
            jellyfinEnabled:
                Boolean(process.env.ENABLED_PLUGINS?.includes('PlayerPluginGroup')) &&
                Boolean(process.env.JELLYFIN_API_KEY && process.env.JELLYFIN_API_KEY.trim().length > 0),
            navidromeEnabled:
                Boolean(process.env.ENABLED_PLUGINS?.includes('PlayerPluginGroup')) &&
                Boolean(
                    process.env.NAVIDROME_INTERNAL_URL?.trim() && process.env.NAVIDROME_USERNAME?.trim() && process.env.NAVIDROME_PASSWORD,
                ),
            minRightForStickerManagement: Config.PREFERENCES.minRightForStickerManagement,
            minRightForHighlightManagement: Config.PREFERENCES.minRightForHighlightManagement ?? 'op',
            minRightForMessageHistory: Config.PREFERENCES.minRightForMessageHistory,
            minRightForAudioRecording: Config.PREFERENCES.minRightForAudioRecording,
            // So the client shows moderation tools to whoever the server lets use them
            minRightForUserModeration: Config.PREFERENCES.minRightForUserModeration,
            minRightForSetRight: Config.PREFERENCES.minRightForSetRight,
            minRightForVoiceModeration: Config.PREFERENCES.minRightForVoiceModeration,
            minRightForPlayerAddMedia: Config.PREFERENCES.minRightForPlayerAddMedia,
            minRightForPlayerManageSchedule: Config.PREFERENCES.minRightForPlayerManageSchedule,
            minRightForJellyfinBrowse: Config.PREFERENCES.minRightForJellyfinBrowse,
            minRightForNavidrome: Config.PREFERENCES.minRightForNavidrome ?? 0,
            inviteOnly: process.env.INVITE_ONLY === 'true',
            minRightForInvites: Config.PREFERENCES.minRightForInvites ?? 0,
        };
    }

    public static initialize() {
        // Load guest names
        Config.GUEST_NAMES = fs
            .readFileSync('config/guestnames.txt')
            .toString()
            .trim()
            .split('\n')
            .map((l) => l.trim())
            .filter((l) => l.length > 0);
        if (Config.GUEST_NAMES.length === 0) {
            Logging.warn('No guest name found (guestnames.txt file is empty). Using default "Guest" username for all guests.');
            Config.GUEST_NAMES.push('Guest');
        }
        // Load fake messages
        Config.FAKE_MESSAGES = fs
            .readFileSync('config/fakemessages.txt')
            .toString()
            .trim()
            .split('\n')
            .map((l) => l.trim())
            .filter((l) => l.length > 0);
        if (Config.FAKE_MESSAGES.length === 0) {
            Logging.warn('No fake messages found (fakemessages.txt file is empty). Using a single empty fake message.');
            Config.GUEST_NAMES.push('');
        }
        // Load welcome message
        try {
            Config.WELCOME_MESSAGE = fs.readFileSync('config/welcome.txt').toString().trim();
        } catch (e) {
            Logging.info('No welcome message found (welcome.txt file is missing). Will not display a welcome message.');
            Config.WELCOME_MESSAGE = null;
        }
        // Load preferences.json
        Config.PREFERENCES = JSON.parse(fs.readFileSync('config/preferences.json').toString());
        const keys: string[] = [
            'minRightForShortTermMessageHistory',
            'minRightForMessageHistory',
            'minRightForPrivateMessages',
            'minRightForMessageQuoting',
            'minRightForUserMention',
            'minRightForEncryptedMessages',
            'minRightForUserModeration',
            'minRightForSetRight',
            'minRightForAudioRecording',
            'minRightForConnectedList',
            'minRightForPolls',
            'minRightForStickerManagement',
            'minRightForGalleryRead',
            'minRightForGalleryWrite',
            'minRightForPlayerAddMedia',
            'minRightForPlayerManageSchedule',
            'minRightForJellyfinBrowse',
            'minRightForVoiceJoin',
            'minRightForVoiceSpeak',
            'minRightForVoiceModeration',
            'maxReplacedImagesPerMessage',
            'maxReplacedStickersPerMessage',
            'maxNewlinesPerMessage',
            'maxConsecutiveMessages',
            'maxMessageMergeDelayMin',
            'daysBeforeMessageFuzz',
            'invertedBlacklist',
            'messagesCooldown',
        ];
        for (const key of keys) {
            if (typeof (Config.PREFERENCES as any)[key] === 'undefined') {
                throw new Error(
                    `The field "${key}" is missing in the preferences.json file. Please copy the field from the preferences.json.template file to the preferences.json file.`,
                );
            }
        }
    }
}

Config.initialize();
