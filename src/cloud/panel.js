// The words and buttons of 雲端存檔.
import { icon } from '../icons.js';
import { insideApp, outsideLink } from './index.js';

const ago = at => { const minutes = Math.floor((Date.now() - at) / 60_000); return minutes < 1 ? '剛剛' : minutes < 60 ? `${minutes} 分鐘前` : minutes < 1440 ? `${Math.floor(minutes / 60)} 小時前` : new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric' }).format(at); };
const safe = text => String(text ?? '').replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const privacy = '<a class="source" href="./privacy.html" target="_blank" rel="noopener">隱私說明</a>';
const alarm = words => words ? `<p class="cloud-alarm" role="alert">${words}</p>` : '';

export function cloudStatus(cloud) {
  if (!cloud.signedIn) return cloud.expected ? cloud.loading ? '正在連線' : '現在連不上，連上網路後會自動再存' : '用 Google 登入，換裝置也能接著玩';
  if (cloud.stage === 'busy') return '正在連線';
  if (cloud.stage === 'away') return cloud.full ? '今天存檔的人太多，明天會自動再存。進度還在這台裝置上' : '暫時存不到雲端，之後會自動再試。進度還在這台裝置上';
  if (cloud.stage === 'old') return '雲端的存檔來自比較新的遊戲版本，請重新整理網頁';
  if (cloud.stage === 'ask') return '兩邊的進度不一樣，等你決定。決定之前不會存到雲端';
  if (cloud.erased) return '雲端的進度已經刪除';
  return cloud.savedAt ? `${ago(cloud.savedAt)}存到雲端` : '開始玩之後就會存到雲端';
}
export const cloudRow = cloud => cloud ? `<div class="settings-row"><div><strong>雲端存檔</strong><small>${cloudStatus(cloud)}</small></div><button class="button outline" data-action="cloud">${cloud.stage === 'ask' ? '決定' : cloud.signedIn || cloud.expected ? '查看' : '登入'}</button></div>` : '';

const counted = ({ homes, photos }) => `${homes} 個家${photos ? `、${photos} 張照片` : ''}`;
const side = (title, { homes, photos, rank }, when, id, label) => `<div class="cloud-side"><h3>${title}</h3><p><strong>${homes}</strong> 個家 · <strong>${photos}</strong> 張照片 · 調查員 ${rank} 級</p><small>${when}</small><button class="button outline full" data-action="cloud-pick" data-id="${id}">${label}</button></div>`;
const facts = '<ul class="cloud-facts"><li>會存：找回的家、動物、照片的星星、筆記和任務</li><li>不會存：照片的圖片。換裝置後，相簿裡會是空白相框，星星都還在</li></ul>';
const backup = `<button class="link" data-action="export">${icon('download')} 先把這台裝置的進度匯出備份</button>`, notNow = '<button class="link" data-action="cloud-leave-keep">先不決定，登出</button>';

// Said before anything is played, while there is no progress to leave behind.
export function outsideHint() { const app = insideApp(); return app === 'line' ? `<a class="link opening-hint" href="${safe(outsideLink())}">改用瀏覽器打開，才能登入存檔 ${icon('arrow')}</a>` : app ? '<p class="opening-hint">改用 Safari 或 Chrome 打開這個網頁，才能登入存檔。</p>' : ''; }

function askPanel({ kind, other, here, cloud: there }) {
  if (kind === 'ask-owner') return `<p class="species-fact">這台裝置上的島（${counted(here)}）是另一個帳戶玩過的。你想怎麼開始？</p><button class="button primary full" data-action="cloud-pick" data-id="fresh">從頭開始我的島</button><button class="button outline full" data-action="cloud-pick" data-id="here">接著玩這座島</button>${notNow}`;
  return `<p class="species-fact">${other ? '這台裝置上的島，是另一個帳戶玩過的。你的島在雲端。要接著玩哪一座？' : '這台裝置和雲端各有一座島，進度不一樣。要接著玩哪一座？'}</p>${side(other ? '這台裝置（另一個帳戶的）' : '這台裝置', here, '現在', 'here', '用這台裝置的')}${side(other ? '雲端（你的）' : '雲端', there, `${ago(there.at)}存的`, 'cloud', '用雲端的')}${backup}${notNow}`;
}
// One tap never replaces an island: what is about to go is said first.
export function surePanel({ kind, here, cloud: there }, id) {
  const lost = id === 'here' ? there && `雲端那座島（${counted(there)}）會被這台裝置的取代，不能復原。` : `這台裝置上的島（${counted(here)}）和照片的圖片會清掉，不能復原。`;
  return `<p class="species-fact">${lost || '這座島會存進你的帳戶，換裝置也能接著玩。'}</p>${id === 'here' ? '' : backup}<div class="settings-actions"><button class="button outline" data-action="cloud">返回</button><button class="button primary" data-action="cloud-choose" data-id="${id}">${id === 'fresh' ? '從頭開始' : id === 'cloud' ? '用雲端的' : kind === 'ask-owner' ? '接著玩這座島' : '用這台裝置的'}</button></div>`;
}
export const sureTitle = id => id === 'fresh' ? '從頭開始？' : id === 'cloud' ? '用雲端的島？' : '用這台裝置的島？';

export function cloudPanel(cloud, homes) {
  const problem = alarm(cloud.problem), app = insideApp();
  if (cloud.choice) return askPanel(cloud.choice);
  if (!cloud.signedIn && app) {
    const open = app === 'line' ? `<a class="button primary full" href="${safe(outsideLink())}">用瀏覽器打開</a>` : '', name = app === 'line' ? ' LINE ' : '這個 App ';
    if (!homes) return `<p class="species-fact">Google 不允許在${name}裡面登入。用 Safari 或 Chrome 打開這個網頁，就可以登入。</p>${open}`;
    return `<p class="species-fact">Google 不允許在${name}裡面登入，這裡的進度也不會自動跟到瀏覽器。照順序做，就能接著玩：</p><ol class="cloud-steps"><li>先匯出進度，把檔案存起來。<button class="button outline full" data-action="export">${icon('download')} 匯出進度</button></li><li>${app === 'line' ? `用瀏覽器打開遊戲。${open.replace('primary', 'outline')}` : '用 Safari 或 Chrome 打開這個網頁。'}</li><li>到設定按「匯入」，選剛才的檔案，再登入。</li></ol><p class="panel-hint">如果第 1 步沒有存到檔案，就留在這裡玩，進度還是會存在這裡。</p>`;
  }
  if (cloud.expected) return `<p class="cloud-status">${icon('cloud')}<span><strong>你已經登入</strong><small>${cloudStatus(cloud)}</small></span></p>${problem}<button class="button primary full" data-action="cloud" ${cloud.loading ? 'disabled' : ''}>${cloud.loading ? '正在連線' : '再試一次'}</button><p class="panel-hint">可以先繼續玩，進度會存在這台裝置。</p>${privacy}`;
  if (!cloud.signedIn) return `<p class="species-fact">登入以後，你的島會存一份在雲端。換手機或電腦，登入同一個帳戶就能接著玩。</p>${homes ? `<p class="cloud-note">你的帳戶還沒有雲端存檔的話，這台裝置上的島（${homes} 個家）會存進去。</p>` : ''}${facts}${problem}<button class="button primary full" data-action="cloud-sign-in" ${cloud.ready && cloud.stage !== 'busy' ? '' : 'disabled'}>${cloud.stage === 'busy' ? '等你在新視窗登入' : cloud.ready || cloud.problem ? '用 Google 登入' : '準備中'}</button>${cloud.problem && !cloud.loading ? '<button class="button outline full" data-action="cloud">再試一次</button>' : ''}<ul class="cloud-facts below"><li>未滿 18 歲，請先問過爸媽或照顧你的大人。</li><li>用學校或別人的電腦，玩完要登出，並選「清除這台裝置的進度」。</li><li>不登入也能玩，進度會存在這台裝置。</li></ul>${privacy}`;
  return `<p class="cloud-status">${icon(cloud.stage === 'in' ? 'check' : 'cloud')}<span><strong>${safe(cloud.user.email)}</strong><small>${cloudStatus(cloud)}</small></span></p>${problem}${facts}<div class="settings-actions"><button class="button outline" data-action="cloud-now" ${cloud.stage === 'busy' || cloud.erased ? 'disabled' : ''}>現在就存</button><button class="button outline" data-action="cloud-leave">登出</button></div><button class="reset-link" data-action="cloud-confirm-erase">刪除我的雲端資料</button>${privacy}`;
}
export const leavePanel = (problem = '', busy = false) => `<p class="species-fact">登出以後，這台裝置還是可以繼續玩，只是不會再存到雲端。</p>${alarm(problem)}<button class="button primary full" data-action="cloud-leave-keep" ${busy ? 'disabled' : ''}>登出，島留在這台裝置</button><button class="button outline full" data-action="cloud-leave-clear" ${busy ? 'disabled' : ''}>${busy ? '正在存最後的進度' : '登出，並清除這台裝置的進度'}</button><p class="panel-hint">這是學校或別人的電腦時，請選「清除」。你的島在雲端，下次登入就會回來；照片的圖片會跟著清掉。</p>`;
export const erasePanel = '<p class="species-fact">會刪除雲端的存檔和你在這個遊戲的登入帳戶，不能復原。這台裝置上的島和照片會留著。</p><p class="panel-hint">為了確認是你本人，Google 會請你再登入一次。</p><div class="settings-actions"><button class="button outline" data-action="cloud">返回</button><button class="button primary" data-action="cloud-erase">刪除</button></div>';
