import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  actions,
  forms,
  canStartNewRun,
  chooseRoute,
  completedRoutes,
  startNewRun,
  today,
  rollDay,
  rewardAd,
  saveEntry,
  care,
  journalStats,
  ENTRY_XP,
} from './state.js';
import { Storage, sharePet } from './toss';
import { createStore } from './storage.js';
import { Scene } from './art.jsx';
import { UiIcon } from './ui-icon.jsx';
import { Archive } from './archive.jsx';
import { ROUTES } from './growth.js';
import { DEFAULT_THEME } from './room-themes.js';
import { PET_ROUTE_XP, PET_STAGE_XP } from './pixel.js';
import { DexGroups, GrowthCard, GrowthGuide } from './growth-ui.jsx';
import { Balance, CoinIcon, Shop } from './shop.jsx';
import { AD_COINS, COIN_NAME, JOURNAL_COINS, applyTheme, buyItem, buyTheme, chooseRoomItem, toggleItem } from './economy.js';
import { TodayAds } from './ads-shelf.jsx';
import { RoomDecor } from './decorate-ui.jsx';
import { JournalCard } from './journal-ui.jsx';
import { REWARD_CHIP_MS, describeReward, feedbackFor, feedbackSnapshot, stackRewardChip } from './feedback.js';

const store = createStore(Storage);
const lines = {
  happy: '오늘의 햇살을 한 장 간직할게.',
  soso: '고요한 하루도 기억해 둘게.',
  tired: '내 곁에서 잠깐 쉬어 가.',
  angry: '네 마음, 여기 두고 가도 돼.',
};
function Sheet({ title, close, children, className }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby="sheet-title"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <header>
          <h2 id="sheet-title">{title}</h2>
          <button className="sheet-close" aria-label="닫기" onClick={close}>
            <UiIcon name="close" size={20} />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}
function RoutePortrait({ id, name, intro, selected, complete }) {
  return (
    <span className="route-card">
      <Scene portrait decorative form={id + '1'} />
      <b id={'route-name-' + id}>{forms[id + '1'].name}</b>
      <span id={'route-intro-' + id}>{intro}</span>
      <small aria-hidden="true">{selected ? '✓ 선택함' : name}{complete ? ' · 완성' : ''}</small>
    </span>
  );
}
function RouteSheet({ close, confirm, completeFriends, preview = false }) {
  const [selected, select] = useState('');
  if (preview) {
    return (
      <Sheet title="다섯 친구 미리보기" close={close} className="route-sheet">
        <p>{PET_ROUTE_XP} XP에 직접 골라요. 지금은 어떤 친구가 있는지 둘러볼 수 있어요.</p>
        <div className="route-options" aria-label="다섯 친구">
          {ROUTES.map((route) => <RoutePortrait key={route.id} {...route} complete={completeFriends.includes(route.id)} />)}
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title="함께할 친구" close={close} className="route-sheet">
      <form onSubmit={(event) => { event.preventDefault(); if (selected) confirm(selected); }}>
        <p>다섯 친구 중 하나를 골라요. 첫 모습은 {PET_STAGE_XP[0]} XP에 열려요.</p>
        <fieldset className="route-options" aria-label="함께할 친구">
          {ROUTES.map((route) => (
            <label className="route-option" key={route.id}>
              <input
                type="radio"
                name="pet-route"
                value={route.id}
                checked={selected === route.id}
                aria-labelledby={'route-name-' + route.id}
                aria-describedby={'route-intro-' + route.id + (completeFriends.includes(route.id) ? ' route-complete-' + route.id : '')}
                onChange={() => select(route.id)}
              />
              <RoutePortrait {...route} selected={selected === route.id} complete={completeFriends.includes(route.id)} />
              {completeFriends.includes(route.id) && <span hidden id={'route-complete-' + route.id}>이미 마지막 모습까지 키운 친구예요.</span>}
            </label>
          ))}
        </fieldset>
        <button className="primary route-confirm" disabled={!selected}>이 친구로 키우기</button>
      </form>
    </Sheet>
  );
}

export function Diary() {
  const [s, set] = useState(null);
  const theme = s?.theme ?? DEFAULT_THEME;
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => { delete document.documentElement.dataset.theme; };
  }, [theme]);
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState('today'),
    [modal, open] = useState('');
  const [archiveView, setArchiveView] = useState('records');
  const [status, tell] = useState(''),
    [shareText, setShareText] = useState('');
  const [reaction, react] = useState(0);
  const [carePlay, setCarePlay] = useState(null);
  const [purchase, setPurchase] = useState(null);
  const [shopJump, setShopJump] = useState(null);
  const [careStatus, setCareStatus] = useState('');
  const [nameStatus, setNameStatus] = useState('');
  const [decorStatus, setDecorStatus] = useState('');
  const [chip, setChip] = useState(null);
  const [toast, setToast] = useState('');
  const [milestone, setMilestone] = useState(null);
  const [returnToDex, setReturnToDex] = useState(false);
  const model = useRef(null);
  const chipValue = useRef(null);
  const careSerial = useRef(0);
  const chipTimer = useRef(null);
  const toastTimer = useRef(null);
  const presented = useRef(null);
  const delayedToast = useRef('');
  const lastWrite = useRef({});
  useEffect(() => {
    let mounted = true;
    store.load().then((saved) => {
      if (mounted) {
        if (rollDay(saved, today())) void store.save(saved);
        model.current = saved;
        set(saved);
      }
    });
    const tick = () => setDate(today());
    const timer = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      mounted = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      clearTimeout(chipTimer.current);
      clearTimeout(toastTimer.current);
    };
  }, []);
  useEffect(() => {
    if (model.current && rollDay(model.current, date)) {
      void store.save(model.current);
      set({ ...model.current });
      tell('');
    }
  }, [date]);
  useEffect(() => {
    clearTimeout(chipTimer.current);
    chipValue.current = null;
    setChip(null);
    setCareStatus('');
  }, [date, tab]);

  function showToast(message) {
    clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(''), 3200);
  }
  function closeMilestone() {
    const origin = presented.current;
    presented.current = null;
    open('');
    setMilestone(null);
    requestAnimationFrame(() => {
      if (origin) {
        const target = origin.source === 'journal'
          ? document.querySelector('[data-journal-summary]')
          : origin.trigger;
        window.scrollTo(0, origin.scroll);
        if (target?.isConnected) {
          target.focus({ preventScroll: true });
          const box = target.getBoundingClientRect();
          const navTop = document.querySelector('.bottom-tabs')?.getBoundingClientRect().top ?? innerHeight;
          if (box.top >= navTop || box.bottom <= 0) target.scrollIntoView({ block: 'nearest' });
        }
      }
      if (delayedToast.current) {
        showToast(delayedToast.current);
        delayedToast.current = '';
      }
    });
  }
  function update(fn, feedback, { freshDate = false, source = '', trigger } = {}) {
    const state = model.current;
    const stamp = today();
    // 모습 바꾸기는 오늘의 기록과 무관하다. 날짜가 넘어간 순간에도 고른 모습을 그대로 적용한다.
    const dayFree = source === 'appearance';
    if (stamp !== date && !freshDate && !dayFree) {
      setDate(stamp);
      showToast('날짜가 바뀌었어요. 오늘의 기록을 확인해 주세요.');
      return { applied: false };
    }
    if (freshDate && stamp !== date) setDate(stamp);
    if (dayFree && stamp !== date) setDate(stamp);
    const before = feedbackSnapshot(state);
    if (fn(state, stamp) === false) return { applied: false };
    const { delta, milestone: event } = feedbackFor(before, state, source);
    set({ ...state });
    if (source === 'care' || source === 'journal') react((n) => n + 1);
    if (source === 'care') {
      const next = stackRewardChip(chipValue.current, delta, performance.now());
      if (next && next !== chipValue.current) {
        chipValue.current = next;
        setChip(next);
        clearTimeout(chipTimer.current);
        chipTimer.current = setTimeout(() => {
          if (chipValue.current !== next) return;
          chipValue.current = null;
          setChip(null);
        }, REWARD_CHIP_MS);
      }
      setCareStatus(describeReward(delta, COIN_NAME));
    }
    if (event) {
      presented.current = { source, trigger, scroll: window.scrollY };
      setMilestone({ ...event, delta });
      open(event.kind);
    }
    const persisted = store.save(state);
    const key = source || 'other';
    const serial = (lastWrite.current[key] || 0) + 1;
    lastWrite.current[key] = serial;
    if (source === 'name') setNameStatus('저장 중…');
    else if (!source && feedback) tell(feedback);
    void persisted.then((saved) => {
      if (lastWrite.current[key] !== serial) return;
      const failure = '기기 저장을 확인할 수 없어요. 이번 화면에만 반영됐어요.';
      if (source === 'journal') {
        const message = saved ? feedback : failure;
        if (presented.current?.source === 'journal') delayedToast.current = message;
        else showToast(message);
      } else if (source === 'name') {
        setNameStatus(saved ? '저장했어요.' : failure);
      } else if (source === 'care') {
        if (!saved) setCareStatus(failure);
      } else if (source === 'appearance' || source === 'ad' || source === 'new-run') {
        showToast(saved ? feedback : failure);
      } else if (source === 'decor') {
        setDecorStatus(saved ? '' : failure);
      } else if (!saved) tell(failure);
    });
    return { applied: true, delta, persisted };
  }
  function runCare(id, trigger, playful = false) {
    const result = update((st, stamp) => care(st, id, stamp), '', { source: 'care', trigger });
    if (result.applied) {
      careSerial.current += 1;
      setCarePlay({ serial: careSerial.current, action: id });
    } else if (playful) {
      react((n) => n + 1);
    }
  }
  if (!s) return <main data-theme={theme} aria-busy="true">기록을 불러오는 중…</main>;
  const row = s.days[date],
    stats = journalStats(s, date);
  const selectedCare = row?.care[0] ?? s.coinDays[date]?.care[0];
  const careComplete = Boolean(selectedCare);
  function showNewRun(fromDex = false) {
    if (!canStartNewRun(s)) return;
    setReturnToDex(fromDex);
    open('new-run');
  }
  function showGrowthGuide() {
    setArchiveView('growth');
    changeTab('archive');
  }
  function changeTab(nextTab, jumpTo = null) {
    if (nextTab === 'shop') setShopJump(jumpTo);
    if (tab === nextTab) return;
    setTab(nextTab);
    tell('');
    window.scrollTo(0, 0);
  }
  async function share() {
    const r = await sharePet('나의 하루몽글 ' + s.name + ' · 함께 쓴 기록 ' + stats.count + '개');
    if (r.via === 'manual') {
      setShareText(r.text);
      open('share');
    } else setNameStatus(r.via === 'clipboard' ? '공유 문구를 복사했어요.' : '공유 창을 열었어요.');
  }
  return (
    <main data-theme={theme}>
      <header className="mast">
        <strong className="brand">
          <span className="brand-mark"><UiIcon name="pet" size={21} /></span>
          <span>하루몽글</span>
        </strong>
        <div className="mast-actions">
          <Balance coins={s.coins} />
          <button className="icon-button" aria-label="설정" onClick={() => { setNameStatus(''); open('settings'); }}>
            <UiIcon name="settings" size={22} />
          </button>
        </div>
      </header>
      <nav className="bottom-tabs" aria-label="하루몽글 메뉴">
        <button aria-label="오늘의 일기" aria-current={tab === 'today' ? 'page' : undefined} onClick={() => changeTab('today')}>
          <UiIcon name="pen" size={21} />
          오늘
        </button>
        <button aria-label="기록 모아보기" aria-current={tab === 'archive' ? 'page' : undefined} onClick={() => changeTab('archive')}>
          <UiIcon name="calendar" size={21} />
          모아보기
        </button>
        <button aria-current={tab === 'shop' ? 'page' : undefined} onClick={() => changeTab('shop')}>
          <UiIcon name="shop" size={21} />
          상점
        </button>
      </nav>
      <div className={'app-toast' + (toast ? ' is-visible' : '')} role="status" aria-live="polite">{toast}</div>
      {tab === 'archive' && (
        <>
          <div className="archive-switch" role="group" aria-label="모아보기 메뉴">
            <button aria-pressed={archiveView === 'records'} onClick={() => setArchiveView('records')}>기록</button>
            <button aria-pressed={archiveView === 'growth'} onClick={() => setArchiveView('growth')}>성장 가이드</button>
          </div>
          <div hidden={archiveView !== 'records'}><Archive s={s} date={date} /></div>
          {archiveView === 'growth' && <GrowthGuide s={s} />}
        </>
      )}
      {tab === 'shop' && (
        <Shop
          s={s}
          status={status}
          jumpTo={shopJump}
          onSelect={(kind, product) => { setPurchase({ kind, ...product }); open('purchase'); }}
          onTheme={(id) => update((st) => applyTheme(st, id), '방 테마를 바꿨어요.')}
          onToggle={(item) => update(
            (st) => toggleItem(st, item.id),
            s.placed[item.slot] === item.id ? item.name + '을(를) 방에서 뺐어요.' : item.name + '을(를) 방에 두었어요.',
          )}
        />
      )}
      <div className="today" hidden={tab !== 'today'}>
        <section className="room">
          <header className="room-heading">
            <div>
              <h2>{s.name}의 방</h2>
              <p className="room-meta"><span>{forms[s.form].name}</span> · 연속 기록 {stats.streak}일</p>
            </div>
            <div className="room-tools">
              <button className="room-dex" onClick={() => open('dex')}><UiIcon name="book" size={17} /> 도감</button>
              <button className="room-dex" onClick={() => { setDecorStatus(''); open('decorate'); }}><UiIcon name="decor" size={17} /> 꾸미기</button>
            </div>
          </header>
          <div className="room-scene">
            <button className="scene" aria-label="펫 쓰다듬기" onClick={(event) => runCare('pet', event.currentTarget, true)}>
              <Scene
                form={s.form}
                mood={row?.mood}
                stats={stats}
                reaction={reaction}
                placed={s.placed}
                theme={s.theme}
                care={selectedCare || ''}
                carePulse={carePlay}
              />
            </button>
            {chip && <span className="care-reward" aria-hidden="true"><CoinIcon size={15} />{describeReward(chip, COIN_NAME)}</span>}
          </div>
          <div className="caption">
            <b>{s.name}</b>
            <span>{lines[row?.mood] || '오늘은 어떤 하루였어?'}</span>
          </div>
        </section>
        <GrowthCard s={s} date={date} onGuide={showGrowthGuide} onRoute={() => open('route')} onPreview={() => open('preview')} onNewRun={() => showNewRun()} />
        <section className="care-panel" aria-labelledby="care-title">
          <header>
            <h2 id="care-title">{careComplete ? '오늘 돌봄 완료' : '펫 돌보기'}</h2>
            <small>오늘 {careComplete ? 1 : 0} / 1</small>
          </header>
          <div className="care" role="group" aria-label="오늘의 돌보기" aria-describedby={careComplete ? 'care-next' : undefined}>
            {Object.entries(actions).map(([id, label]) => {
              const done = selectedCare === id;
              const blocked = careComplete || date < s.doneDate;
              return (
                <button
                  key={id}
                  aria-disabled={blocked}
                  aria-label={done ? label + ' 완료' : label}
                  className={done ? 'care-done' : blocked ? 'care-not-chosen' : undefined}
                  onClick={(event) => { if (!blocked) runCare(id, event.currentTarget); }}
                >
                  <span className="care-icon">
                    <img className="care-icon-img" src={'/art/care/' + id + '.png'} alt="" width="22" height="22" />
                    {done && <span aria-hidden="true" className="care-check">✓</span>}
                  </span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          {careComplete && <p className="care-next" id="care-next">
            오늘은 돌봤어요. 내일 다시 골라요.{!row?.memo && ' 오늘의 한 줄도 남겨 보세요.'}
          </p>}
          <p role="status" className="status care-feedback">{careStatus}</p>
        </section>
        <section className="today-journal" aria-label="오늘의 기록">
          <div className="dateline">
            <time dateTime={date}>
              {new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }).format(
                new Date(date + 'T12:00:00'),
              )}
            </time>
            <span>기록하면 +{ENTRY_XP} XP · {COIN_NAME} +{JOURNAL_COINS}</span>
          </div>
          <JournalCard
            key={date}
            row={row}
            disabled={date < s.doneDate}
            onSave={(mood, text, trigger) => update(
              (st, stamp) => saveEntry(st, stamp, mood, text),
              row?.memo ? '오늘의 한 줄을 고쳤어요.' : '오늘의 한 줄을 저장했어요.',
              { source: 'journal', trigger },
            )}
          />
        </section>
        <TodayAds
            s={s}
            date={date}
            active={tab === 'today'}
            onReward={() => update(
              (st, stamp) => rewardAd(st, stamp),
              COIN_NAME + ' ' + AD_COINS + '개를 받았어요.',
              { source: 'ad', freshDate: true },
            )}
          />
      </div>
      {modal === 'purchase' && purchase && (
        <Sheet title={purchase.name + ' 구매'} close={() => open('')}>
          <p>{purchase.description}</p>
          <p className="purchase-price"><CoinIcon size={18} /> {COIN_NAME} {purchase.price}개를 써요.</p>
          <button
            className="primary purchase-confirm"
            disabled={s.coins < purchase.price || (purchase.kind === 'theme' ? s.themes : s.items).includes(purchase.id)}
            onClick={() => {
              const buyingTheme = purchase.kind === 'theme';
              const buy = buyingTheme ? buyTheme : buyItem;
              const message = purchase.name + ' 구매 완료! ' + (buyingTheme ? '이제 방에 적용할 수 있어요.' : '이제 방에 둘 수 있어요.');
              if (update((st) => buy(st, purchase.id), message).applied) open('');
            }}
          >구매 확정</button>
        </Sheet>
      )}
      {modal === 'decorate' && (
        <Sheet title="방 꾸미기" close={() => open('')} className="decorate-sheet">
          <RoomDecor
            s={s}
            preview={<Scene form={s.form} mood={row?.mood} stats={stats} placed={s.placed} theme={s.theme} care={selectedCare || ''} decorative />}
            onChoose={(slot, id) => update((st) => chooseRoomItem(st, slot, id), '', { source: 'decor' })}
            onTheme={(id) => update((st) => applyTheme(st, id), '', { source: 'decor' })}
            onShop={(kind, id) => { open(''); changeTab('shop', kind && id ? 'shop-' + kind + '-' + id : null); }}
          />
          <p className="sheet-save-status" role="status">{decorStatus}</p>
        </Sheet>
      )}
      {modal === 'settings' && (
        <Sheet title="설정" close={() => open('')} className="settings-sheet">
          <label>
            펫 이름
            <input
              defaultValue={s.name}
              maxLength={8}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
              }}
              onBlur={(event) => {
                const name = event.currentTarget.value.trim();
                if (!name) { event.currentTarget.value = s.name; return; }
                event.currentTarget.value = name;
                if (name !== s.name) update((st) => { st.name = name; }, '', { source: 'name' });
              }}
            />
          </label>
          <button
            type="button"
            className="notify-toggle"
            role="switch"
            aria-checked={s.notify}
            onClick={() =>
              update((st) => {
                st.notify = !st.notify;
              }, '알림 설정을 변경했어요.')
            }
          >
            <span className="notify-toggle-label">돌봄 알림 설정</span>
            <small aria-hidden="true">{s.notify ? '켜짐' : '꺼짐'}</small>
            <span className="switch-track" aria-hidden="true" />
          </button>
          <p className="sheet-save-status" role="status">{nameStatus}</p>
          <button className="secondary settings-share" onClick={share}>펫 소식 공유</button>
        </Sheet>
      )}
      {modal === 'share' && (
        <Sheet title="직접 복사하기" close={() => open('')} className="share-sheet">
          <textarea aria-label="공유 문구" readOnly value={shareText} onFocus={(e) => e.target.select()} />
        </Sheet>
      )}
      {modal === 'new-run' && canStartNewRun(s) && (
        <Sheet title="새 알 만나기" close={() => open(returnToDex ? 'dex' : '')}>
          <div className="new-run-emblem"><Scene portrait decorative form="egg" /></div>
          <p>도감·일기·별조각·방 테마·소품은 그대로 남고, 새 알부터 다른 친구를 키워 볼 수 있어요.</p>
          <p className="new-run-total-note">지금까지 쌓은 총 누적 XP는 그대로 남아요.</p>
          <div className="new-run-actions">
            <button className="new-run-cancel" onClick={() => open(returnToDex ? 'dex' : '')}>취소</button>
            <button className="primary" onClick={() => {
              if (!update(startNewRun, '새 알을 만났어요.', { source: 'new-run' }).applied) return;
              open('');
              requestAnimationFrame(() => {
                document.querySelector('.room h2')?.scrollIntoView({ block: 'nearest' });
              });
            }}>새 알 만나기</button>
          </div>
        </Sheet>
      )}
      {modal === 'preview' && <RouteSheet preview completeFriends={completedRoutes(s)} close={() => open('')} />}
      {modal === 'route' && (
        <RouteSheet
          close={() => open('')}
          completeFriends={completedRoutes(s)}
          confirm={(id) => update((st) => chooseRoute(st, id), '', { source: 'route' })}
        />
      )}
      {(modal === 'evolve' || modal === 'friend') && milestone && (
        <Sheet title={modal === 'friend' ? '새 친구를 만났어요' : '조금 더 자랐어요'} close={closeMilestone}>
          <div className="portrait evolve"><Scene portrait form={milestone.form} /></div>
          <h2>{forms[milestone.form].name}</h2>
          <p>{modal === 'friend' && milestone.form !== s.form
            ? PET_STAGE_XP[0] + ' XP에 이 모습으로 자라요.'
            : forms[milestone.form].line}</p>
          {modal === 'evolve' && describeReward(milestone.delta, COIN_NAME) && (
            <p className="milestone-reward">{describeReward(milestone.delta, COIN_NAME)}</p>
          )}
        </Sheet>
      )}
      {modal === 'dex' && (
        <Sheet title="진화 도감" close={() => open('')} className="dex-sheet">
          <p>내 친구가 자라면 모습을 모을 수 있어요. 잠긴 칸에서 목표 XP를 확인해요.</p>
          <DexGroups
            s={s}
            onNewRun={() => showNewRun(true)}
            onForm={(id) => {
              open('');
              const result = update((st) => {
                if (!st.unlocked.includes(id)) return false;
                st.form = id;
              }, forms[id].name + ' 모습으로 바꿨어요.', { source: 'appearance' });
              if (!result.applied) return;
              // 바꾼 모습을 바로 볼 수 있게 방으로 돌아간다.
              requestAnimationFrame(() => {
                document.querySelector('.room')?.scrollIntoView({ block: 'start' });
              });
            }}
          />
        </Sheet>
      )}
    </main>
  );
}
