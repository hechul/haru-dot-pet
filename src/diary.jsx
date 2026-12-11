import React, { useEffect, useRef, useState } from 'react';
import {
  actions,
  moods,
  forms,
  chooseRoute,
  today,
  rollDay,
  rewardAd,
  saveEntry,
  care,
  journalStats,
  goal,
  limit,
} from './state.js';
import { Storage, sharePet, rewardedAds } from './toss';
import { createStore } from './storage.js';
import { Glyph, Scene } from './art.jsx';
import { Archive } from './archive.jsx';
import { AdShelf, CoinIcon, Shop } from './shop.jsx';
import { AD_COINS, AD_LIMIT, COIN_NAME, adsUsed, buyItem, toggleItem } from './economy.js';
import { createRewardAdController } from './reward-ad.js';
import { resolveAdGroupId } from './ads-config.js';

const adGroupId = resolveAdGroupId(import.meta.env.VITE_ADMOB_REWARDED_ID);

function TodayAds({ s, date, active, onReward }) {
  const [status, transition] = useState('loading');
  const reward = useRef(onReward);
  reward.current = onReward;
  const [controller] = useState(() => createRewardAdController({
    sdk: rewardedAds,
    adGroupId,
    onState: transition,
    onReward: () => reward.current(),
  }));
  const used = adsUsed(s, date);
  const capped = used >= AD_LIMIT;

  useEffect(() => { controller.setCapped(capped); }, [controller, capped]);
  useEffect(() => {
    if (!active || !adGroupId) return;
    controller.mount();
    return () => controller.unmount();
  }, [controller, active]);
  if (!adGroupId) return null; // No live placement configured: no shelf, no fake ad.
  return <AdShelf s={s} state={status} used={used} show={controller.show} />;
}

const store = createStore(Storage);
const lines = {
  happy: '오늘의 햇살을 한 장 간직할게.',
  soso: '고요한 하루도 기억해 둘게.',
  tired: '내 곁에서 잠깐 쉬어 가.',
  angry: '네 마음, 여기 두고 가도 돼.',
};
function Sheet({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="sheet-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <header>
          <h2 id="sheet-title">{title}</h2>
          <button aria-label="닫기" onClick={close}>
            닫기
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}
const routeCards = [
  { id: 'cat', form: 'cat1', intro: '조용히 곁을 지켜주는 작은 친구' },
  { id: 'dog', form: 'dog1', intro: '반갑게 뛰어와 꼬리를 흔드는 친구' },
];

function RouteSheet({ close, confirm }) {
  const [selected, select] = useState('');
  return (
    <Sheet title="함께할 갈래" close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (selected) confirm(selected);
        }}
      >
        <p>180 XP에 이 친구의 첫 모습이 열려요.</p>
        <fieldset className="route-options" aria-label="함께할 친구">
          {routeCards.map(({ id, form, intro }) => (
            <label className="route-option" key={id}>
              <input
                type="radio"
                name="pet-route"
                value={id}
                checked={selected === id}
                aria-labelledby={'route-name-' + id}
                aria-describedby={'route-intro-' + id}
                onChange={() => select(id)}
              />
              <span className="route-card">
                <Scene portrait decorative form={form} />
                <b id={'route-name-' + id}>{forms[form].name}</b>
                <span id={'route-intro-' + id}>{intro}</span>
                <small aria-hidden="true">{selected === id ? '✓ 선택함' : '선택하기'}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <button className="primary route-confirm" disabled={!selected}>
          이 갈래로 키우기
        </button>
      </form>
    </Sheet>
  );
}

export function Diary() {
  const [s, set] = useState(null);
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState('today'),
    [modal, open] = useState('');
  const [status, tell] = useState(''),
    [shareText, setShareText] = useState('');
  const [reaction, react] = useState(0);
  const [purchase, setPurchase] = useState(null);
  const model = useRef(null);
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
    };
  }, []);
  useEffect(() => {
    if (model.current && rollDay(model.current, date)) {
      void store.save(model.current);
      set({ ...model.current });
      tell('');
    }
  }, [date]);
  function update(fn, feedback, freshDate = false) {
    const state = model.current;
    const stamp = today();
    if (stamp !== date && !freshDate) {
      setDate(stamp);
      tell('날짜가 바뀌었어요. 오늘의 기록을 확인해 주세요.');
      return;
    }
    if (freshDate && stamp !== date) setDate(stamp);
    const old = state.form;
    if (fn(state, stamp) === false) return;
    set({ ...state });
    tell(feedback);
    void store.save(state).then((saved) => {
      if (!saved) tell('기기 저장을 확인할 수 없어요. 이번 화면에만 기록을 보관해요.');
    });
    if (state.form !== old) {
      react((n) => n + 1);
      open('evolve');
    }
  }
  if (!s) return <main aria-busy="true">기록을 불러오는 중…</main>;
  const row = s.days[date],
    stats = journalStats(s, date),
    next = goal(s);
  function changeTab(nextTab) {
    if (tab === nextTab) return;
    setTab(nextTab);
    tell('');
    window.scrollTo(0, 0);
  }
  async function share() {
    const r = await sharePet('나의 하루도트펫 ' + s.name + ' · 함께 쓴 기록 ' + stats.count + '개');
    if (r.via === 'manual') {
      setShareText(r.text);
      open('share');
    } else tell(r.via === 'clipboard' ? '공유 문구를 복사했어요.' : '공유 창을 열었어요.');
  }
  return (
    <main>
      <header className="mast">
        <strong>
          <Glyph id="book" />
          하루도트펫
        </strong>
        <button aria-label="설정" onClick={() => open('settings')}>
          <Glyph id="settings" />
        </button>
      </header>
      <nav className="bottom-tabs" aria-label="하루도트펫 메뉴">
        <button aria-label="오늘의 일기" aria-current={tab === 'today' ? 'page' : undefined} onClick={() => changeTab('today')}>
          <Glyph id="pen" size={20} />
          오늘
        </button>
        <button aria-label="기록 모아보기" aria-current={tab === 'archive' ? 'page' : undefined} onClick={() => changeTab('archive')}>
          <Glyph id="calendar" size={20} />
          모아보기
        </button>
        <button aria-current={tab === 'shop' ? 'page' : undefined} onClick={() => changeTab('shop')}>
          <Glyph id="shop" size={20} />
          상점
        </button>
      </nav>
      {tab === 'archive' && <Archive s={s} date={date} />}
      {tab === 'shop' && (
        <Shop
          s={s}
          status={status}
          onSelect={(item) => { setPurchase(item); open('purchase'); }}
          onToggle={(item) => update(
            (st) => toggleItem(st, item.id),
            s.placed[item.slot] === item.id ? item.name + '을(를) 방에서 뺐어요.' : item.name + '을(를) 방에 두었어요.',
          )}
        />
      )}
      <div className="today" hidden={tab !== 'today'}>
        <div className="dateline">
          <time>
            {new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }).format(
              new Date(date + 'T12:00:00'),
            )}
          </time>
          <span>연속 기록 {stats.streak}일</span>
        </div>
        <Entry
          key={date}
          row={row}
          disabled={date < s.doneDate}
          onSave={(m, text) => {
            const feedback = row?.memo
              ? '오늘의 한 줄을 고쳤어요.'
              : stats.count === 0
                ? '첫 기록을 남겼어요. 방에 작은 엽서가 생겼어요.'
                : stats.count === 2
                  ? '세 번째 기록이에요. 방에 별병을 놓았어요.'
                  : '오늘의 한 줄을 기록했어요.';
            update((st) => saveEntry(st, date, m, text), feedback);
            react((n) => n + 1);
          }}
        />
        <p role="status" className="status">
          {status}
        </p>
        <section className="room">
          <header>
            <h2>{s.name}의 방</h2>
            <small>{forms[s.form].name}</small>
          </header>
          <button
            className="scene"
            aria-label="펫 쓰다듬기"
            onClick={() => {
              react((n) => n + 1);
              tell('볼을 비비며 반가워해요.');
              update((st) => care(st, 'pet', date), '오늘의 쓰다듬기를 기록했어요.');
            }}
          >
            <Scene form={s.form} mood={row?.mood} stats={stats} reaction={reaction} placed={s.placed} />
          </button>
          <div className="caption">
            <b>{s.name}</b>
            <span>{lines[row?.mood] || '오늘은 어떤 하루였어?'}</span>
          </div>
          {row?.memo && <blockquote>{row.memo}</blockquote>}
        </section>
        <TodayAds
            s={s}
            date={date}
            active={tab === 'today'}
            onReward={() => update(
              (st, stamp) => rewardAd(st, stamp),
              COIN_NAME + ' ' + AD_COINS + '개를 받았어요.',
              true,
            )}
          />
        <section>
          <header>
            <h2>펫 돌보기</h2>
            <small>오늘 {row?.care.length || 0} / 4</small>
          </header>
          <div className="care">
            {Object.entries(actions).map(([id, label]) => (
              <button
                key={id}
                disabled={row?.care.includes(id) || date < s.doneDate}
                onClick={() => {
                  react((n) => n + 1);
                  update((st) => care(st, id, date), '오늘의 돌봄을 기록했어요.');
                }}
              >
                <Glyph id={id} />
                {label}
                {row?.care.includes(id) && ' ✓'}
              </button>
            ))}
          </div>
        </section>
        <section className="growth">
          <header>
            <h2>{next.label}</h2>
            <button onClick={() => open('dex')}>
              <Glyph id="book" size={16} />
              도감
            </button>
          </header>
          <p className="growth-xp">
            {s.xp}
            {next.targetXp === null ? '' : ' / ' + next.targetXp} XP
          </p>
          <progress aria-label="성장 진행률" max="100" value={next.percent} />
          <small>{next.days ? '매일 일기와 돌봄 두 번이면 약 ' + next.days + '일' : next.label}</small>
          {s.xp >= 100 && !s.route && (
            <button className="primary" onClick={() => open('route')}>
              함께할 갈래 고르기
            </button>
          )}
        </section>
      </div>
      {modal === 'purchase' && purchase && (
        <Sheet title={purchase.name + ' 구매'} close={() => open('')}>
          <p>{purchase.description}</p>
          <p className="purchase-price"><CoinIcon size={18} /> {COIN_NAME} {purchase.price}개를 써요.</p>
          <button
            className="primary purchase-confirm"
            disabled={s.coins < purchase.price || s.items.includes(purchase.id)}
            onClick={() => {
              update((st) => buyItem(st, purchase.id), purchase.name + ' 구매 완료! 이제 방에 둘 수 있어요.');
              open('');
            }}
          >구매 확정</button>
        </Sheet>
      )}
      {modal === 'settings' && (
        <Sheet title="설정" close={() => open('')}>
          <label>
            펫 이름
            <input
              defaultValue={s.name}
              maxLength={8}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (name && name !== s.name)
                  update((st) => {
                    st.name = name;
                  }, '이름을 저장했어요.');
              }}
            />
          </label>
          <button
            role="switch"
            aria-checked={s.notify}
            onClick={() =>
              update((st) => {
                st.notify = !st.notify;
              }, '알림 설정을 변경했어요.')
            }
          >
            돌봄 알림 설정 · {s.notify ? '켜짐' : '꺼짐'}
          </button>
          <button onClick={share}>펫 소식 공유</button>
        </Sheet>
      )}
      {modal === 'share' && (
        <Sheet title="직접 복사하기" close={() => open('')}>
          <textarea aria-label="공유 문구" readOnly value={shareText} onFocus={(e) => e.target.select()} />
        </Sheet>
      )}
      {modal === 'route' && (
        <RouteSheet
          close={() => open('')}
          confirm={(id) => {
            open('');
            update((st) => chooseRoute(st, id), '갈래를 골랐어요.');
          }}
        />
      )}
      {modal === 'evolve' && (
        <Sheet title="조금 더 자랐어요" close={() => open('')}>
          <div className="portrait evolve">
            <Scene portrait form={s.form} />
          </div>
          <h2>{forms[s.form].name}</h2>
          <p>{forms[s.form].line}</p>
        </Sheet>
      )}
      {modal === 'dex' && (
        <Sheet title="진화 도감" close={() => open('')}>
          <p>모은 모습을 눌러 변신할 수 있어요.</p>
          <div className="dex">
            {Object.entries(forms).map(([id, form]) => {
              if (!s.unlocked.includes(id)) {
                return (
                  <button key={id} disabled aria-label="잠긴 펫">
                    <span className="locked-portrait">
                      <Scene portrait decorative form={id} />
                      <span className="dex-lock">
                        <Glyph id="lock" size={14} />
                      </span>
                    </span>
                    <b>???</b>
                    <small>잠김</small>
                  </button>
                );
              }
              return (
                <button
                  key={id}
                  aria-pressed={s.form === id}
                  onClick={() => {
                    open('');
                    update((st) => {
                      st.form = id;
                    }, form.name + ' 모습이에요.');
                  }}
                >
                  <Scene portrait decorative form={id} />
                  <b>{form.name}</b>
                  <small>수집함</small>
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
    </main>
  );
}
function Entry({ row, disabled, onSave }) {
  const [mood, pick] = useState(row?.mood || '');
  const [text, write] = useState(row?.memo || '');
  const composing = useRef(false);
  const changed = text.trim() !== row?.memo || mood !== row?.mood;
  return (
    <form
      className="entry"
      onSubmit={(e) => {
        e.preventDefault();
        if (!composing.current && !disabled && changed && text.trim() && mood) onSave(mood, text);
      }}
    >
      <h1>오늘의 한 줄</h1>
      <fieldset>
        <legend>오늘 마음은 어땠나요?</legend>
        <div className="moods">
          {Object.entries(moods).map(([id, label]) => (
            <button type="button" key={id} aria-pressed={mood === id} onClick={() => pick(id)}>
              <Glyph id={id} size={27} />
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="memo">
        <span>기억하고 싶은 순간</span>
        <textarea
          aria-label="오늘의 한 줄"
          rows={2}
          value={text}
          maxLength={limit}
          placeholder="오늘 있었던 작은 일을 적어 보세요."
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <div className="submit">
        <small>
          {text.length} / {limit}
        </small>
        <button className="primary" disabled={disabled || !changed || !text.trim() || !mood}>
          {row?.memo ? '오늘 기록 수정' : '오늘 기록 저장'}
        </button>
      </div>
      {disabled && <small>기기 날짜를 확인해 주세요.</small>}
    </form>
  );
}
