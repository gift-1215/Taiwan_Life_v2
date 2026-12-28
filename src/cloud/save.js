// What a cloud save holds, and which copy counts when two devices have both moved on. Nothing here knows about Firebase.
import { newGame, rankOf, restoreSave, restoredCount, serialize } from '../game.js';

const RULES = newGame(0).economyRevision;

// The pictures stay on the device that took them, and so does the one still being developed.
// id tells this save from any other, even one of an island that looks the same.
export function pack(state, id = '') {
  const raw = JSON.parse(serialize(state)); raw.printing = null; raw.id = id;
  return { save: JSON.stringify(raw), homes: restoredCount(state), photos: Object.keys(state.photos).length, rank: rankOf(state).rank };
}

// null: written by a newer version of the game than this one, which must not touch it.
export function unpack(cloud, now = Date.now()) {
  const raw = JSON.parse(cloud.save); if (raw.version > 2 || raw.economyRevision > RULES) return null;
  return restoreSave(raw, now);
}

// Changes when the player has done something, not while the island grows by itself or a bird moves into a tree.
export function mark(state) {
  const text = JSON.stringify([state.rings, state.tutorial, state.missionSerial, state.missions.map(({ progress }) => progress), Object.entries(state.habitats).map(([id, home]) => [id, home.level, home.animalLevel]), Object.entries(state.photos).map(([key, photo]) => [key, photo.stars, photo.takenAt]), Object.keys(state.pairs), Object.keys(state.trees), state.feathers, Object.entries(state.quizzes).map(([id, quiz]) => [id, quiz.solved]), state.journal, state.termStamps]);
  let sum = 5381; for (let i = 0; i < text.length; i++) sum = (sum * 33 ^ text.charCodeAt(i)) >>> 0; return `${text.length.toString(36)}-${sum.toString(36)}`;
}

export const summary = state => ({ homes: restoredCount(state), photos: Object.keys(state.photos).length, rank: rankOf(state).rank, at: state.lastTick });

// The page can be closed after a save has left and before its answer is back. What is in the cloud is then this device's own.
export function catchUp(link, cloud) {
  if (!link?.sent) return link; const { sent } = link;
  if (cloud?.revision !== sent.revision || JSON.parse(cloud.save).id !== sent.id) return { ...link, more: !!(link.more || sent.more) };
  return link.since ? { ...link, revision: cloud.revision } : { ...link, revision: cloud.revision, mark: sent.mark, restart: false };
}

// link is what this device remembers of its last meeting with the cloud: { uid, revision, mark, at }, and since then: more (points picked up),
// restart (started over), sent (a save on its way), since (another island put here after it left), clean (nothing new when the page closed).
export function decide({ cloud, state, link: last, uid }) {
  const link = last?.uid === uid ? catchUp(last, cloud) : last, played = restoredCount(state) > 0, mine = link?.uid === uid, someoneElses = !!link?.uid && !mine;
  // It was there and is not any more: deleted from another device. Putting it back would undo that.
  if (!cloud && mine && link.revision > 0) return 'gone';
  if (!cloud) return played && someoneElses ? 'ask-owner' : played ? 'upload' : 'wait';
  if (mine && link.restart && cloud.revision === link.revision) return played ? 'upload' : 'wait';
  if (!played) return 'download';
  if (!mine) return 'ask';
  const changed = !!link.more || mark(state) !== link.mark;
  if (cloud.revision === link.revision) return changed ? 'upload' : 'same';
  return changed ? 'ask' : 'download';
}
