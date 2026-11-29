<script setup>
import SectionSubTitle from '@/components/util/SectionSubTitle.vue';
import { copyText } from '@/lib/copyText.js';
import { useAppStore } from '@/stores/app';
import { useClientStore } from '@/stores/client';
import { watch } from 'vue';

const app = useAppStore();
const client = useClientStore();

const link = (code) => `${location.origin}/?invite=${code}`;
const formatDate = (date) => new Date(date).toLocaleDateString([], { dateStyle: 'short' });

watch(
    () => app.modals.profile,
    (open) => open && client.sendMessage('/invite list'),
    { immediate: true },
);
</script>

<template>
    <div>
        <SectionSubTitle class="mt-6">Invites</SectionSubTitle>
        <button class="form-control w-full" @click="client.sendMessage('/invite create')">
            <fa icon="plus" class="mr-1.5" /> New invite link
        </button>
        <p class="text-xs text-white/40 mt-1">Each link lets one person register.</p>
        <ul v-if="client.state.invites.length" class="mt-2 flex flex-col gap-1 max-h-48 overflow-y-auto">
            <li v-for="invite in client.state.invites" :key="invite.code" class="flex items-center gap-2 text-xs">
                <template v-if="invite.usedAt">
                    <span class="grow truncate text-white/40">Used by {{ invite.usedBy ?? 'someone' }}</span>
                    <span class="shrink-0 text-white/40">{{ formatDate(invite.usedAt) }}</span>
                </template>
                <template v-else>
                    <span class="grow truncate font-mono">{{ link(invite.code) }}</span>
                    <button class="form-control text-xs shrink-0" @click="copyText(link(invite.code))">Copy</button>
                    <button class="form-control text-xs shrink-0" @click="client.sendMessage(`/invite revoke ${invite.code}`)">
                        Revoke
                    </button>
                </template>
            </li>
        </ul>
    </div>
</template>
