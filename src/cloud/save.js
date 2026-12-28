// What a cloud save holds, and which copy counts when two devices have both moved on. Nothing here knows about Firebase.
import { newGame, rankOf, restoreSave, restoredCount, serialize } from '../game.js';

const RULES = newGame(0).economyRevision;

// The pictures stay on the device that took them, and so does the one still being developed.
export function pack(state) {
  const raw = JSON.parse(serialize(state)); raw.printing = null;
  return { save: JSON.stringify(raw), homes: restoredCount(state), photos: Object.keys(state.photos).length, rank: rankOf(state).rank };
}

// null: written by a newer version of the game than this one, which must not touch it.
export function unpack(cloud, now = Date.now()) {
  const raw = JSON.parse(cloud.save); if (raw.version > 2 || raw.economyRevision > RULES) return null;
  return restoreSave(raw, now);
}

// Changes when the player has done something, not while the island grows by itself.
export function mark(state) {
  const text = JSON.stringify([state.xp, state.rings, Object.entries(state.habitats).map(([id, home]) => [id, home.level, home.animalLevel]), Object.entries(state.photos).map(([key, photo]) => [key, photo.stars, photo.takenAt]), Object.keys(state.pairs), state.trees, state.feathers, state.lodgers, Object.entries(state.quizzes).map(([id, quiz]) => [id, quiz.solved]), state.journal, state.termStamps]);
  let sum = 5381; for (let i = 0; i < text.length; i++) sum = (sum * 33 ^ text.charCodeAt(i)) >>> 0; return `${text.length.toString(36)}-${sum.toString(36)}`;
}

export const summary = state => ({ homes: restoredCount(state), photos: Object.keys(state.photos).length, rank: rankOf(state).rank, at: state.lastTick });

// link is what this device remembers of its last meeting with the cloud: { uid, revision, mark, at, restart }.
export function decide({ cloud, state, link, uid }) {
  const played = restoredCount(state) > 0, mine = link?.uid === uid, someoneElses = !!link?.uid && !mine;
  if (!cloud) return played && someoneElses ? 'ask-owner' : played ? 'upload' : 'wait';
  if (mine && link.restart && cloud.revision === link.revision) return played ? 'upload' : 'wait';
  if (!played) return 'download';
  if (!mine) return 'ask';
  const changed = mark(state) !== link.mark;
  if (cloud.revision === link.revision) return changed ? 'upload' : 'same';
  return changed ? 'ask' : 'download';
}
