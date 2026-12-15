// Firebase access layer: one place for app/auth/firestore/functions instances, typed
// collection references and converters. Reads go through converters; client writes are
// limited to what the security rules allow (chores, rewards, kid profile fields, family
// name/settings, and pending completions) and live in src/lib/data.ts.

import { parseLoopProgress, parseMapProgress, type LoopProgress, type MapProgress } from '@chore-legends/engine';
import { getApp } from '@react-native-firebase/app';
import { getAuth } from '@react-native-firebase/auth';
import {
  collection,
  doc,
  getFirestore,
  type CollectionReference,
  type DocumentData,
  type DocumentReference,
  type FirestoreDataConverter,
  type QueryDocumentSnapshot,
} from '@react-native-firebase/firestore';
import { getFunctions } from '@react-native-firebase/functions';

import {
  parseAppConfig,
  parseChore,
  parseCompletion,
  parseFamily,
  parseHero,
  parseLedgerEntry,
  parseMember,
  parseRaid,
  parseRedemption,
  parseReward,
  type AppConfig,
  type Chore,
  type Completion,
  type DocData,
  type Family,
  type Hero,
  type LedgerEntry,
  type Member,
  type Raid,
  type Redemption,
  type Reward,
} from './models';

export const FUNCTIONS_REGION = 'us-central1';

export const firebaseAuth = () => getAuth();
export const db = () => getFirestore();
export const functionsInstance = () => getFunctions(getApp(), FUNCTIONS_REGION);

/**
 * Read converter built from a pure parser. `toFirestore` drops the client-side `id`; typed
 * writes use the explicit write helpers in data.ts so server timestamps stay explicit.
 */
function converter<T extends { readonly id: string }>(
  parse: (id: string, data: DocData) => T,
): FirestoreDataConverter<T, DocumentData> {
  return {
    toFirestore(model: object): DocumentData {
      const { id: _id, ...rest } = model as Record<string, unknown>;
      return rest;
    },
    fromFirestore(snapshot: QueryDocumentSnapshot<DocumentData, DocumentData>): T {
      return parse(snapshot.id, snapshot.data());
    },
  };
}

export const converters = {
  family: converter<Family>(parseFamily),
  member: converter<Member>(parseMember),
  hero: converter<Hero>(parseHero),
  chore: converter<Chore>(parseChore),
  completion: converter<Completion>(parseCompletion),
  reward: converter<Reward>(parseReward),
  redemption: converter<Redemption>(parseRedemption),
  raid: converter<Raid>(parseRaid),
  ledger: converter<LedgerEntry>(parseLedgerEntry),
  appConfig: appConfigConverter(),
};

function loopConverter(): FirestoreDataConverter<LoopProgress, DocumentData> {
  return {
    toFirestore(model: object): DocumentData {
      return { ...model };
    },
    fromFirestore(snapshot: QueryDocumentSnapshot<DocumentData, DocumentData>): LoopProgress {
      return parseLoopProgress(snapshot.data());
    },
  };
}

function mapConverter(): FirestoreDataConverter<MapProgress, DocumentData> {
  return {
    toFirestore(model: object): DocumentData {
      return { ...model };
    },
    fromFirestore(snapshot: QueryDocumentSnapshot<DocumentData, DocumentData>): MapProgress {
      return parseMapProgress(snapshot.data());
    },
  };
}

function appConfigConverter(): FirestoreDataConverter<AppConfig, DocumentData> {
  return {
    toFirestore(model: object): DocumentData {
      return { ...model };
    },
    fromFirestore(snapshot: QueryDocumentSnapshot<DocumentData, DocumentData>): AppConfig {
      return parseAppConfig(snapshot.data());
    },
  };
}

// ---------- typed references ----------

export const familyRef = (fid: string): DocumentReference<Family, DocumentData> =>
  doc(db(), 'families', fid).withConverter(converters.family);

const sub = (fid: string, name: string): CollectionReference<DocumentData, DocumentData> =>
  collection(db(), 'families', fid, name);

export const membersCol = (fid: string) => sub(fid, 'members').withConverter(converters.member);
export const heroesCol = (fid: string) => sub(fid, 'heroes').withConverter(converters.hero);
export const heroRef = (fid: string, mid: string) => doc(sub(fid, 'heroes'), mid).withConverter(converters.hero);
export const choresCol = (fid: string) => sub(fid, 'chores').withConverter(converters.chore);
export const completionsCol = (fid: string) => sub(fid, 'completions').withConverter(converters.completion);
export const rewardsCol = (fid: string) => sub(fid, 'rewards').withConverter(converters.reward);
export const redemptionsCol = (fid: string) => sub(fid, 'redemptions').withConverter(converters.redemption);
export const raidRef = (fid: string, weekId: string) => doc(sub(fid, 'raids'), weekId).withConverter(converters.raid);
export const ledgerCol = (fid: string) => sub(fid, 'ledger').withConverter(converters.ledger);
export const appConfigRef = () => doc(db(), 'config', 'app').withConverter(converters.appConfig);
export const mapRef = (fid: string, mid: string) => doc(sub(fid, 'maps'), mid).withConverter(mapConverter());
export const goalBarsCol = (fid: string) => sub(fid, 'goalBars');
export const loopProgressRef = (fid: string, mid: string) => doc(sub(fid, 'eventProgress'), mid).withConverter(loopConverter());

/** Untyped references for writes (see data.ts). */
export const raw = {
  family: (fid: string) => doc(db(), 'families', fid),
  member: (fid: string, mid: string) => doc(sub(fid, 'members'), mid),
  chores: (fid: string) => sub(fid, 'chores'),
  chore: (fid: string, cid: string) => doc(sub(fid, 'chores'), cid),
  completion: (fid: string, id: string) => doc(sub(fid, 'completions'), id),
  rewards: (fid: string) => sub(fid, 'rewards'),
  reward: (fid: string, rid: string) => doc(sub(fid, 'rewards'), rid),
};
