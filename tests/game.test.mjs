import test from 'node:test';
import assert from 'node:assert/strict';
import { HABITATS } from '../src/data.js';
import { whole, formatAmount, percentOf } from '../src/amount.js';
import { newGame, advance, restoreHabitat, rates, nextHabitat, suggestedUpgrade, upgradeQuote, upgrade, habitatRates, plantDiscoveries, residentCount, schedulePhoto, starTotal, collectionMultiplier, inviteMigration, migrationReward, MIGRATION_MS, clearLitter, advanceFieldHearts, collectFieldHeart, islandTime, restoreSave, serialize, OFFLINE_LIMIT_MS, FIELD_HEART_MS, FIELD_HEART_INTERVAL_MS, ISLAND_DAY_MS, PHOTO_PRINT_MS } from '../src/game.js';
import { inviteSpoonbills, lagoonOffer, restoreLagoon, SPOONBILL_APPROACH_MS, SPOONBILL_COOLDOWN_MS, SPOONBILL_EXIT_MS, SPOONBILL_STAY_MS } from '../src/game.js';

const SAMPLE_JPEG = 'data:image/jpeg;base64,YQ==';
const readyGame = () => {
  const state = newGame(0);
  restoreHabitat(state, 'foothill', 0);
  return state;
};

test('千進位使用 a 到 z，再進到 aa，且不會提早跨位', () => {
  assert.equal(formatAmount(whole(999)), '999');
  assert.equal(formatAmount(whole(1000)), '1a');
  assert.equal(formatAmount(whole(1_000_000)), '1b');
  assert.equal(formatAmount(whole(999_999)), '999.99a');
  assert.equal(formatAmount(whole(1000n ** 26n)), '1z');
  assert.equal(formatAmount(whole(1000n ** 27n)), '1aa');
  assert.equal(formatAmount(whole(1000n ** 52n)), '1az');
  assert.equal(formatAmount(whole(1000n ** 53n)), '1ba');
  assert.equal(percentOf(whole(1000n ** 53n), whole(1000n ** 54n)), .1);
});

test('初始只有海，第一片土地免費，未復育前沒有產出', () => {
  const state = newGame(100);
  assert.deepEqual(state.habitats, {});
  advance(state, 30100);
  assert.deepEqual([state.energy, state.hearts], [0n, 0n]);
  assert.equal(nextHabitat(state).cost, 0n);
  assert.equal(restoreHabitat(state, 'rain-tree', 30100), null);
  assert.equal(restoreHabitat(state, 'foothill', 30100).animal, 'deer');
  assert.equal(Object.keys(state.habitats).length, 1);
  assert.equal(rates(state).energy, 4000n);
  assert.equal(rates(state).heartRound, whole(5));
});

test('離線生命力最多累積 8 小時，動物愛心在遊戲畫面內開始倒數', () => {
  const state = readyGame();
  advance(state, OFFLINE_LIMIT_MS * 3);
  assert.equal(state.energy, 4000n * 28_800n);
  assert.equal(state.hearts, 0n);
  assert.deepEqual(state.fieldHearts,{});
  const before = state.energy;
  advance(state, 0);
  advance(state, OFFLINE_LIMIT_MS * 3);
  assert.equal(state.energy, before);
});

test('下一片地需同時達成前一棲地等級與價格，並且只能復育一次', () => {
  const state = readyGame();
  const quote = nextHabitat(state);
  assert.equal(quote.habitat.id, 'rain-tree');
  assert.equal(quote.requiredLevel, 10);
  state.energy = quote.cost;
  assert.equal(restoreHabitat(state, 'rain-tree', 1), null);
  state.habitats.foothill.level = 10;
  state.energy--;
  assert.equal(restoreHabitat(state, 'rain-tree', 1), null);
  state.energy++;
  assert.equal(restoreHabitat(state, 'rain-tree', 1).animal, 'magpie');
  assert.equal(state.energy, 0n);
  assert.equal(restoreHabitat(state, 'rain-tree', 1), null);
});

test('棲地大升級增加產量並解鎖植物，批次跨里程碑仍只扣正確費用', () => {
  const state = readyGame();
  state.habitats.foothill.level = 48;
  state.energy = whole(10 ** 12);
  const price = upgradeQuote(state, 'foothill', 'habitat', 10).cost;
  const before = rates(state).energy;
  const balance = state.energy;
  assert.equal(plantDiscoveries(state).has('alpinia'), false);
  assert.deepEqual(upgrade(state, 'foothill', 'habitat', 10).milestones, [50]);
  assert.equal(state.habitats.foothill.level, 58);
  assert.equal(state.energy, balance - price);
  assert.ok(rates(state).energy * 10n > before * 13n);
  assert.equal(plantDiscoveries(state).has('alpinia'), true);
  state.habitats.foothill.level = 99;
  const high = rates(state).energy;
  assert.deepEqual(upgrade(state, 'foothill', 'habitat').milestones, [100]);
  assert.ok(rates(state).energy * 100n > high * 118n);
});

test('動物升級只扣觀察點數，升到 Lv.6 迎接第二隻並提高兩種產量', () => {
  const state = readyGame(), entry = state.habitats.foothill;
  entry.animalLevel = 5;
  state.hearts = whole(1000);
  const price = upgradeQuote(state, 'foothill', 'animal').cost;
  const before = habitatRates(HABITATS[0], entry);
  assert.deepEqual(upgrade(state, 'foothill', 'animal').milestones, [6]);
  assert.equal(state.energy, 0n);
  assert.equal(state.hearts, whole(1000) - price);
  assert.equal(residentCount(entry.animalLevel), 2);
  const after = habitatRates(HABITATS[0], entry);
  assert.ok(after.energy > before.energy * 2n);
  assert.ok(after.heartYield > before.heartYield);
  assert.equal(rates(state).heartRound,after.heartYield*2n);
});

test('拍立得顯影完成才加分，且未讀照片會保留在存檔', () => {
  const state = readyGame();
  const start = 100;
  assert.equal(schedulePhoto(state, 'deer', 'walk', SAMPLE_JPEG, start).stars, 1);
  assert.equal(schedulePhoto(state, 'deer', 'rest', SAMPLE_JPEG, start), null);
  assert.equal(starTotal(state), 0);
  assert.deepEqual(state.unreadPhotos, []);
  assert.equal(advance(state,start+PHOTO_PRINT_MS-1).printed,null);
  assert.ok(advance(state,start+PHOTO_PRINT_MS).printed.reward > 0n);
  assert.deepEqual(restoreSave(serialize(state),start+PHOTO_PRINT_MS).unreadPhotos,['deer:walk']);
  assert.equal(starTotal(state), 1);
  assert.equal(collectionMultiplier(state), 100);
});

test('重拍更新原位置；三種行為只計一次，永久產量依星數分級', () => {
  const state = readyGame();
  schedulePhoto(state, 'deer', 'walk', SAMPLE_JPEG, 0);
  advance(state, 25000);
  schedulePhoto(state, 'deer', 'walk', 'data:image/jpeg;base64,Yg==', 25000);
  const repeat = advance(state, 50000).printed;
  assert.equal(repeat.reward,rates(state).heartRound/6n);
  assert.equal(starTotal(state), 1);
  assert.equal(state.photos['deer:walk'].image, 'data:image/jpeg;base64,Yg==');
  schedulePhoto(state, 'deer', 'rest', SAMPLE_JPEG, 50000);
  advance(state, 100000);
  assert.equal(collectionMultiplier(state), 110);
  const oldRate = rates(state).energy;
  schedulePhoto(state, 'deer', 'mark', SAMPLE_JPEG, 100000);
  const result = advance(state, 200000);
  assert.equal(collectionMultiplier(state), 120);
  assert.equal(starTotal(state), 6);
  assert.equal(result.energy, oldRate * 24n + rates(state).energy * 76n);
  assert.equal(Object.keys(state.photos).length, 3);
});

test('海漂垃圾可同時上岸並留在存檔，清理每件只能領一次', () => {
  const state = readyGame();
  assert.equal(advance(state, 64_999).spawned, false);
  assert.equal(advance(state, 65_000, () => .9).spawned, true);
  assert.equal(state.litter.length,3);
  assert.equal(new Set(state.litter.map(item=>item.id)).size,3);
  assert.notEqual(state.litter[0].style,state.litter[1].style);
  const [first,...others]=state.litter, saved=restoreSave(serialize(state),state.nextLitterAt);
  advance(saved,state.nextLitterAt,()=>.8);
  assert.deepEqual(saved.litter,state.litter);
  const reward=clearLitter(state,first.id);
  assert.ok(reward > 0n);
  assert.equal(clearLitter(state,first.id),0n);
  assert.deepEqual(state.litter,others);
});

test('跟著快速升級就能在約 90 秒復育第二棲地', () => {
  const state = readyGame();
  assert.equal(suggestedUpgrade(state).area.id, 'foothill');
  for (let time = 1000; time <= 90_000; time += 1000) {
    advance(state, time, () => .2);
    const suggestion = suggestedUpgrade(state);
    if (suggestion) upgrade(state,suggestion.area.id,suggestion.type);
    if (nextHabitat(state).canRestore) {
      assert.ok(time >= 60_000, 'Players have time to see the first habitat and its growth');
      assert.equal(state.habitats.foothill.level, 10);
      assert.equal(suggestedUpgrade(state), null);
      assert.equal(restoreHabitat(state, 'rain-tree', time).animal, 'magpie');
      assert.equal(suggestedUpgrade(state).area.id, 'rain-tree');
      return;
    }
  }
  assert.fail('The second habitat should unlock in the first 90 seconds of active upgrading');
});

test('島上時段循環會隨休息與回訪時間自動繼續', () => {
  assert.equal(islandTime(1000), 'day');
  assert.deepEqual([0, 329_999, 330_000, 450_000, 675_000, ISLAND_DAY_MS].map(time => islandTime(time + 1000, 1000)), ['day', 'day', 'dusk', 'night', 'dawn', 'day']);
});

test('每隻動物的愛心獨立倒數，點擊和逾時各只能收取一次', () => {
  const state = readyGame();
  state.habitats.foothill.animalLevel=6;
  const picks=[0,.8];
  assert.equal(advanceFieldHearts(state,0,()=>picks.shift()),0n);
  const first=state.fieldHearts['deer:0'], second=state.fieldHearts['deer:1'];
  assert.deepEqual([first.opensAt,second.opensAt],[2000,24400]);
  assert.equal(collectFieldHeart(state,'deer:0',1999),0n);
  const reward=collectFieldHeart(state,'deer:0',2500);
  assert.ok(reward>0n);
  assert.equal(first.opensAt,2500+FIELD_HEART_INTERVAL_MS);
  assert.equal(collectFieldHeart(state,'deer:0',2501),0n);
  const expiration=second.opensAt+FIELD_HEART_MS;
  assert.equal(collectFieldHeart(state,'deer:1',expiration),0n);
  assert.equal(advanceFieldHearts(state,expiration),reward);
  assert.equal(second.opensAt,expiration+FIELD_HEART_INTERVAL_MS);
  const copy=restoreSave(serialize(state),expiration);
  assert.deepEqual(copy.fieldHearts,{});
  assert.equal(copy.hearts,reward*2n);
});

test('新舊棲地共用產量尺度，預覽升級增量等於實際產量變化', () => {
  const state = readyGame();
  state.habitats.foothill.level = 10;
  state.energy = whole(100000);
  restoreHabitat(state,'rain-tree',2000);
  const older = habitatRates(HABITATS[0],{level:1,animalLevel:1},state);
  const newest = habitatRates(HABITATS[1],state.habitats['rain-tree'],state);
  assert.ok(older.heartYield>=newest.heartYield/2n);
  const before = rates(state);
  const predicted = upgradeQuote(state,'foothill','habitat');
  state.energy = predicted.cost;
  assert.ok(upgrade(state,'foothill','habitat'));
  assert.equal(rates(state).energy-before.energy,predicted.yield.energy);
  assert.ok(older.energy * 2n > newest.energy);
});

test('愛心獎勵由該隻動物所屬棲地與動物等級決定', () => {
  const state = readyGame();
  state.habitats.foothill.level = 10;
  state.energy = whole(260);
  restoreHabitat(state,'rain-tree',2000);
  advanceFieldHearts(state,16_000,()=>0);
  const deer=collectFieldHeart(state,'deer:0',18_500), magpie=collectFieldHeart(state,'magpie:0',18_500);
  assert.equal(deer,habitatRates(HABITATS[0],state.habitats.foothill,state).heartYield);
  assert.ok(magpie>deer);
});

test('存檔保留巨大數字、列印時間和已復育地形；舊版與損壞存檔可安全開局', () => {
  const state = readyGame();
  state.energy = whole(1000n ** 31n);
  state.habitats.foothill.level = 100;
  schedulePhoto(state, 'deer', 'rest', SAMPLE_JPEG, 0);
  const copy = restoreSave(serialize(state), 3000);
  assert.equal(copy.energy, state.energy);
  assert.equal(copy.printing.readyAt, state.printing.readyAt);
  assert.equal(copy.habitats.foothill.level, 100);
  assert.deepEqual(restoreSave('{bad', 0), newGame(0));
  assert.deepEqual(restoreSave({ version: 1 }, 0), newGame(0));
});

test('建議升級會提醒等級門檻與可買的動物升級，準備好後優先顯示復育', () => {
  const state = readyGame();
  state.energy = whole(2000);
  state.habitats.foothill.level = 10;
  assert.ok(restoreHabitat(state, 'rain-tree', 0));
  state.habitats.foothill.level = 49;
  state.habitats['rain-tree'].level = 12;
  state.energy = 0n;
  assert.equal(suggestedUpgrade(state)?.area.id,'rain-tree');
  state.hearts=whole(1000);
  assert.equal(suggestedUpgrade(state)?.type,'animal');
  state.habitats['rain-tree'].level = 13;
  state.energy = nextHabitat(state).cost;
  assert.equal(suggestedUpgrade(state), null);
});

test('高山溪谷在黑熊之後開放，舊存檔已復育的鮭魚與相簿仍可使用',()=>{
  const state=readyGame();
  state.energy=whole(10n**50n);
  for(const area of HABITATS.slice(0,8)){
    if(area.id!=='foothill') assert.ok(restoreHabitat(state,area.id,0));
    state.habitats[area.id].level=50;
  }
  assert.equal(nextHabitat(state).previous.id,'cloud-forest');
  assert.ok(restoreHabitat(state,'spring-creek',0));
  assert.equal(nextHabitat(state).habitat.id,'turtle-shore');
  assert.ok(schedulePhoto(state,'salmon','swim',SAMPLE_JPEG,0));
  const legacy=JSON.parse(serialize(state));
  delete legacy.economyRevision;
  for(const area of HABITATS.slice(3,8)) delete legacy.habitats[area.id];
  legacy.energy=whole(4000n**2n*37n).toString();
  legacy.litter={habitat:'rain-tree',angle:.2,style:'cup'};
  const imported=restoreSave(legacy,2000);
  assert.deepEqual(Object.keys(imported.habitats),['foothill','rain-tree','rain-pool','spring-creek']);
  assert.equal(imported.printing.animal,'salmon');
  assert.equal(imported.energy,whole(37n*19n));
  assert.equal(imported.litter[0].style,'cup');
  assert.equal(nextHabitat(imported).habitat.id,'dune');
});


test('棲地可升過 Lv.120 和普通整數精度，只有三個地形里程碑', () => {
  const state=readyGame();
  state.habitats.foothill.level=120;
  state.energy=whole(10n**160n);
  assert.equal(upgrade(state,'foothill','habitat',10).to,130);
  assert.deepEqual(upgrade(state,'foothill','habitat',10).milestones,[]);
  state.habitats.foothill.level=Number.MAX_SAFE_INTEGER;
  const huge=upgrade(state,'foothill','habitat');
  assert.equal(huge.to,9007199254740992n);
  assert.ok(huge.yield.energy>0n);
  const stored=restoreSave(serialize(state),100000);
  assert.equal(stored.habitats.foothill.level,huge.to);
  assert.equal(upgradeQuote(stored,'foothill','habitat').to,huge.to+1n);
});

test('瓶中信開啟一次過境，過境回饋在重開或離線時也只發放一次', () => {
  const state=readyGame();
  state.bottle={angle:.42};
  assert.equal(inviteMigration(state,20_000),false);
  assert.equal(restoreSave(serialize(state),20_000).bottle,null);
  state.bottle=null;
  for(const area of HABITATS.slice(1,HABITATS.findIndex(area=>area.id==='cloud-forest')))
    state.habitats[area.id]={level:100,animalLevel:1,restoredAt:0};
  state.energy=whole(10n**40n);
  assert.ok(restoreHabitat(state,'cloud-forest',20_000));
  const now=state.nextBottleAt;
  assert.ok(advance(state,now,()=>.42).bottleArrived);
  assert.ok(inviteMigration(state,now,()=>.28));
  assert.equal(inviteMigration(state,now),false);
  const reward=migrationReward(state);
  const reloaded=restoreSave(serialize(state),now+MIGRATION_MS);
  assert.equal(advance(reloaded,now+MIGRATION_MS-1).passage,null);
  assert.deepEqual(advance(reloaded,now+MIGRATION_MS).passage,reward);
  assert.equal(advance(reloaded,now+MIGRATION_MS+1).passage,null);
});

test('雨水池解鎖潟湖並保留主線，候鳥只在停留期間提高產量',()=>{
  const state=readyGame();
  const initial=1_000;
  assert.equal(lagoonOffer(state),null);
  assert.equal(inviteSpoonbills(state,initial),false);
  for(const area of HABITATS.slice(1,HABITATS.findIndex(area=>area.id==='dune')))
    state.habitats[area.id]={level:1,animalLevel:1,restoredAt:0};
  assert.equal(restoreLagoon(state,initial),false);
  const {cost}=lagoonOffer(state);
  state.energy=cost;
  assert.ok(restoreLagoon(state,initial));
  assert.equal(state.energy,0n);
  assert.equal(nextHabitat(state).habitat.id,'dune');
  assert.ok(inviteSpoonbills(state,initial));
  assert.equal(inviteSpoonbills(state,initial),false);
  const {arrivesAt,departsAt,endsAt}=state.lagoon.visit, normal=rates(state,initial);
  assert.equal(arrivesAt-initial,SPOONBILL_APPROACH_MS);
  assert.equal(departsAt-arrivesAt,SPOONBILL_STAY_MS);
  assert.equal(endsAt-departsAt,SPOONBILL_EXIT_MS);
  const boosted=rates(state,arrivesAt);
  assert.equal(boosted.energy,normal.energy*125n/100n);
  assert.equal(boosted.heartRound,normal.heartRound*125n/100n);
  const reloaded=restoreSave(serialize(state),endsAt);
  const earned=advance(reloaded,endsAt);
  assert.equal(earned.energy,normal.energy*BigInt((arrivesAt+endsAt-departsAt)/1000)+boosted.energy*110n);
  assert.equal(earned.hearts,0n);
  advanceFieldHearts(reloaded,arrivesAt-2500,()=>0);
  assert.equal(advanceFieldHearts(reloaded,arrivesAt+6500),boosted.heartRound);
  assert.deepEqual(rates(reloaded),normal);
  assert.equal(lagoonOffer(reloaded).waitMs,SPOONBILL_COOLDOWN_MS);
  assert.ok(inviteSpoonbills(reloaded,endsAt+SPOONBILL_COOLDOWN_MS));
});

test('孵化、幼龜入海、翻尾以及覓食各有可保存的三星照片', () => {
  const state=readyGame();
  for(const area of HABITATS) state.habitats[area.id]={level:100,animalLevel:1,restoredAt:0};
  let start=10;
  const moments=[['turtle','hatch'],['turtle','rush'],['whale','dive'],['pangolin','dig'],['frog','insect'],['bear','honey'],['leopardcat','hunt'],['civet','fruit']];
  for (const [animal,moment] of moments) {
    assert.equal(schedulePhoto(state,animal,moment,SAMPLE_JPEG,start)?.stars,3);
    assert.equal(advance(state,start+PHOTO_PRINT_MS).printed?.photo.behavior,moment);
    start+=PHOTO_PRINT_MS+1;
  }
  assert.equal(Object.keys(restoreSave(serialize(state),start).photos).length,moments.length);
  assert.equal(starTotal(state),24);
});
