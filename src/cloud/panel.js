// The words and buttons of 雲端存檔.
import { icon } from '../icons.js';
import { insideApp, outsideLink } from './index.js';

const ago = at => { const minutes = Math.floor((Date.now() - at) / 60_000); return minutes < 1 ? '剛剛' : minutes < 60 ? `${minutes} 分鐘前` : minutes < 1440 ? `${Math.floor(minutes / 60)} 小時前` : new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric' }).format(at); };
const safe = text => String(text ?? '').replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const privacy = '<a class="source" href="./privacy.html" target="_blank" rel="noopener">隱私說明</a>';

function status(cloud) {
  if (cloud.stage === 'busy') return '正在連線';
  if (cloud.stage === 'away') return '暫時連不上雲端，連上後會自動再存';
  if (cloud.stage === 'old') return '雲端的存檔來自比較新的遊戲版本，請重新整理網頁';
  if (cloud.stage === 'ask') return '兩邊的進度不一樣，等你決定';
  return cloud.savedAt ? `${ago(cloud.savedAt)}存到雲端` : '開始玩之後就會存到雲端';
}
export const cloudRow = cloud => cloud ? `<div class="settings-row"><div><strong>雲端存檔</strong><small>${cloud.signedIn ? status(cloud) : '用 Google 登入，換裝置也能接著玩'}</small></div><button class="button outline" data-action="cloud">${cloud.signedIn ? cloud.stage === 'ask' ? '決定' : '查看' : '登入'}</button></div>` : '';

const side = (title, { homes, photos, rank }, when, action, label) => `<div class="cloud-side"><h3>${title}</h3><p><strong>${homes}</strong> 個家 · <strong>${photos}</strong> 張照片 · 調查員 ${rank} 級</p><small>${when}</small><button class="button outline full" data-action="${action[0]}" data-id="${action[1]}">${label}</button></div>`;
const facts = '<ul class="cloud-facts"><li>會存：找回的家、動物、照片的星星、筆記和任務</li><li>不會存：照片的圖片。換裝置後，相簿裡會是空白相框，星星都還在</li></ul>';

export function cloudPanel(cloud, played) {
  const problem = cloud.problem ? `<p class="hint-box" role="alert">${cloud.problem}</p>` : '', app = insideApp();
  if (cloud.choice?.kind === 'ask-owner') return `<p class="species-fact">這台裝置上的島，是另一個帳戶玩過的。你想怎麼開始？</p><button class="button primary full" data-action="cloud-choose" data-id="fresh">從頭開始我的島</button><button class="button outline full" data-action="cloud-choose" data-id="here">接著玩這座島</button><p class="panel-hint">從頭開始會清掉這台裝置上的進度和照片。</p>`;
  if (cloud.choice) return `<p class="species-fact">這台裝置和雲端各有一座島。選一座接著玩，另一座會被取代，不能復原。</p>${side('這台裝置', cloud.choice.here, '現在', ['cloud-choose', 'here'], '用這台裝置的')}${side('雲端', cloud.choice.cloud, `${ago(cloud.choice.cloud.at)}存的`, ['cloud-choose', 'cloud'], '用雲端的')}<button class="link" data-action="export">${icon('download')} 先把這台裝置的進度匯出備份</button>`;
  if (!cloud.signedIn && app) return `<p class="species-fact">Google 不允許在${app === 'line' ? ' LINE ' : '其他 App '}裡面登入。用 Safari 或 Chrome 打開這個網頁，就可以登入。</p>${played ? '<p class="hint-box">這裡的進度不會自動跟過去。先匯出，再到瀏覽器裡匯入，就能接著玩。</p>' : ''}${app === 'line' ? `<a class="button primary full" href="${safe(outsideLink())}">用瀏覽器打開</a>` : ''}${played ? `<button class="button outline full" data-action="export">${icon('download')} 匯出進度</button>` : ''}`;
  if (!cloud.signedIn) return `<p class="species-fact">登入以後，你的島會存一份在雲端。換手機或電腦，登入同一個帳戶就能接著玩。</p>${facts}${problem}<button class="button primary full" data-action="cloud-sign-in" ${cloud.backend && cloud.stage !== 'busy' ? '' : 'disabled'}>${cloud.stage === 'busy' ? '等你在新視窗登入' : cloud.backend || cloud.problem ? '用 Google 登入' : '準備中'}</button>${cloud.problem && !cloud.backend ? '<button class="button outline full" data-action="cloud">再試一次</button>' : ''}<p class="panel-hint">不登入也能玩，進度會存在這台裝置。</p>${privacy}`;
  return `<p class="cloud-status">${icon(cloud.stage === 'in' ? 'check' : 'cloud')}<span><strong>${safe(cloud.user.email)}</strong><small>${status(cloud)}</small></span></p>${problem}${facts}<div class="settings-actions"><button class="button outline" data-action="cloud-now" ${cloud.stage === 'busy' ? 'disabled' : ''}>現在就存</button><button class="button outline" data-action="cloud-leave">登出</button></div><button class="reset-link" data-action="cloud-confirm-erase">刪除我的雲端資料</button>${privacy}`;
}
export const leavePanel = '<p class="species-fact">登出以後，這台裝置還是可以繼續玩，只是不會再存到雲端。</p><button class="button primary full" data-action="cloud-leave-keep">登出，島留在這台裝置</button><button class="button outline full" data-action="cloud-leave-clear">登出，並清除這台裝置的進度</button><p class="panel-hint">這是學校或別人的電腦時，請選「清除」。你的島在雲端，下次登入就會回來；照片的圖片會跟著清掉。</p>';
export const erasePanel = '<p class="species-fact">會刪除雲端的存檔和你在這個遊戲的登入帳戶，不能復原。這台裝置上的島和照片會留著。</p><p class="panel-hint">為了確認是你本人，Google 會請你再登入一次。</p><div class="settings-actions"><button class="button outline" data-action="cloud">返回</button><button class="button primary" data-action="cloud-erase">刪除</button></div>';
