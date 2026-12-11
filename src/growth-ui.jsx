import React from 'react';
import { Glyph, Scene } from './art.jsx';
import { CARE_XP, DAILY_MAX_XP, ENTRY_XP, canStartNewRun, completedRoutes, currentRunForm, forms, goal } from './state.js';
import { Balance } from './shop.jsx';
import { PET_BLOB_XP, PET_ROUTE_XP } from './pixel.js';
import { ROUTES, growthMilestones, growthProgress } from './growth.js';
import { CARE_COINS, COIN_NAME, JOURNAL_COINS } from './economy.js';
import { ITEMS } from './shop-catalog.js';
import './growth-polish.css';

const xpFormatter = new Intl.NumberFormat('ko-KR');
const formatXp = (xp) => xpFormatter.format(xp);

function LifetimeXp({ s }) {
  return <p className="growth-total">총 누적 <strong>{formatXp(s.totalXp)} XP</strong></p>;
}

function GrowthMeter({ percent, xpText }) {
  return (
    <>
      <progress
        className="growth-meter-value"
        aria-label="성장 진행률"
        aria-valuenow={percent}
        aria-valuetext={xpText}
        max={100}
        value={percent}
      />
      <div className="growth-meter" aria-hidden="true">
        <div className="growth-meter-fill" style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
    </>
  );
}

function ShopFollowup({ s }) {
  const item = ITEMS.reduce((cheapest, candidate) => (
    !s.items.includes(candidate.id) && (!cheapest || candidate.price < cheapest.price) ? candidate : cheapest
  ), null);
  if (!item) return <p className="growth-shop-followup">모든 소품을 모았어요. 방을 새롭게 꾸며 봐요.</p>;
  const deficit = Math.max(0, item.price - s.coins);
  return (
    <p className="growth-shop-followup">
      <b>{item.name}</b>{deficit > 0
        ? <>까지 {COIN_NAME} <b>{deficit}개</b> 남았어요.</>
        : <> · {COIN_NAME} <b>{item.price}개</b>로 지금 살 수 있어요.</>}
    </p>
  );
}

export function GrowthCard({ s, date, onGuide, onRoute, onPreview, onNewRun }) {
  const next = goal(s);
  const { remainingXp, estimatedDays, paceLabel } = growthProgress(s, date);
  const canChoose = s.runXp >= PET_ROUTE_XP && !s.route;
  const canPreview = s.runXp < PET_ROUTE_XP && !s.route;
  const hatching = !s.runStages.includes('blob');
  const estimatingFriend = canPreview && !hatching;
  const eta = estimatedDays > 0 ? ' · 약 ' + estimatedDays + '일' : '';
  const complete = canStartNewRun(s);
  const friends = completedRoutes(s).length;
  const xpText = formatXp(s.runXp) + (next.targetXp === null ? '' : ' / ' + next.targetXp) + ' XP';
  return (
    <section className="growth" aria-label="내 펫 성장">
      <header className="growth-heading">
        {canChoose
          ? <h2><button className="growth-choose" onClick={onRoute}>새 친구 만나기 <span aria-hidden="true">›</span></button></h2>
          : <h2>{complete ? '최종 모습과 함께 지내는 중' : next.label}</h2>}
        <p className="growth-xp">{xpText}</p>
      </header>
      {!complete && <GrowthMeter percent={next.percent} xpText={xpText} />}
      {(s.generation > 1 || friends > 0) && (
        <p className="growth-generation">
          {s.generation === 1 ? '첫 번째 알' : s.generation + '번째 알'} · 함께한 친구 {friends}마리
        </p>
      )}
      {(complete || s.generation > 1) && <LifetimeXp s={s} />}
      <footer className={canPreview ? 'growth-footer-early' : complete ? 'growth-footer-complete' : undefined}>
        {complete ? <ShopFollowup s={s} /> : remainingXp > 0 && !estimatingFriend && (
          <p className="growth-estimate" title={paceLabel}>
            {hatching
              ? <strong className="growth-hatch-copy">{PET_BLOB_XP} XP에 알이 부화해요</strong>
              : <span>{remainingXp} XP 남음</span>}
            {eta && <span>{eta}</span>}
          </p>
        )}
        <div className="growth-actions">
          {canPreview && (
            <div className="growth-preview-action">
              <button className="growth-preview-link" onClick={onPreview}>
                {PET_ROUTE_XP} XP에 새 친구 만나기
              </button>
              {estimatingFriend && eta && <span className="growth-preview-eta" title={paceLabel}>{eta}</span>}
            </div>
          )}
          {complete && <button className="growth-new-run" onClick={onNewRun}>새 알 만나기 <span aria-hidden="true">›</span></button>}
          <button className="guide-link" onClick={onGuide}>성장 가이드 <span aria-hidden="true">›</span></button>
        </div>
      </footer>
    </section>
  );
}

export function GrowthGuide({ s }) {
  const steps = growthMilestones(s);
  const chosen = ROUTES.find((route) => route.id === s.route);
  return (
    <section className="growth-guide" aria-labelledby="growth-guide-title">
      <header className="growth-guide-hero">
        <div>
          <p className="growth-eyebrow">몽글이와 함께하는 시간</p>
          <h1 id="growth-guide-title">성장 가이드</h1>
          <p>{chosen ? chosen.name + ' 친구와 함께 지내요.' : '알에서 시작해 함께할 친구를 골라요.'}</p>
        </div>
        <span className="guide-seal"><Glyph id="book" size={24} /></span>
      </header>
      <table className="growth-table" aria-label="전체 성장 단계">
        <thead>
          <tr><th scope="col">단계</th><th scope="col">누적 XP</th><th scope="col">예상 시기</th></tr>
        </thead>
        <tbody>
          {steps.map(({ id, label, xp, time, reached, next }) => (
            <tr key={id} aria-current={next ? 'step' : undefined}>
              <th scope="row">{label}{next && <small>다음 목표</small>}</th>
              <td>{xp} XP</td>
              <td className={reached ? 'milestone-reached' : undefined}>{time}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="growth-guide-note">예상 시기는 처음부터 매일 최대 {DAILY_MAX_XP} XP를 모을 때의 대략적인 기준이에요.</p>
      <article className="growth-explainer" aria-label="XP와 친구 선택">
        <h2>XP는 이렇게 모아요</h2>
        <ul>
          <li><span>기분 + 한 줄 기록 · 하루 1회</span><b>+{ENTRY_XP} XP</b></li>
          <li><span>물·산책·휴식·쓰다듬기 중 하루 하나</span><b>+{CARE_XP} XP</b></li>
        </ul>
        <p><strong>하루 최대 {DAILY_MAX_XP} XP.</strong> 광고 보상과 별개로, 기록과 돌보기로 {COIN_NAME}을 하루 {JOURNAL_COINS + CARE_COINS}개까지 모아요.</p>
        <p>한 줄을 쓰지 않아도 돌보기로 진화할 수 있지만, 성장이 더 느려져요.</p>
        <h2>친구는 내가 골라요</h2>
        <p>{PET_ROUTE_XP} XP가 되면 고양이·강아지·토끼·여우·용 중 친구를 골라요. 고른 친구는 XP가 쌓이면 4단계까지 자라요. 기분이나 돌보기로 친구가 바뀌지는 않아요.</p>
        <p>마지막 모습까지 키우면 새 알을 만날 수 있어요. 지금까지 모은 모습은 도감에 남아요.</p>
      </article>
    </section>
  );
}

const dexRoutes = ROUTES.map(({ id, name }) => ({ id, name, stages: [1, 2, 3, 4].map(n => id + n) }));
const dexTotal = Object.keys(forms).length;

function DexTiles({ s, stages, onForm }) {
  return (
    <div className="dex">
      {stages.map(id => {
        const form = forms[id];
        const owned = s.unlocked.includes(id);
        const xpId = 'dex-xp-' + id;
        return (
          <button
            key={id}
            disabled={!owned}
            aria-pressed={owned ? s.form === id : undefined}
            aria-label={owned ? form.name + ' 수집함' : '잠긴 펫'}
            aria-describedby={xpId}
            data-form={id}
            onClick={() => onForm(id)}
          >
            <span className={owned ? 'dex-portrait' : 'locked-portrait'}>
              <Scene portrait decorative form={id} />
              {!owned && <span className="dex-lock"><Glyph id="lock" size={14} /></span>}
            </span>
            <b>{owned ? form.name : '???'}</b>
            <small id={xpId}>{form.xp} XP</small>
          </button>
        );
      })}
    </div>
  );
}

export function DexGroups({ s, onForm, onNewRun }) {
  const own = dexRoutes.find(({ id }) => id === s.route);
  const ordered = own ? [own, ...dexRoutes.filter(({ id }) => id !== own.id)] : dexRoutes;
  const collected = new Set(s.unlocked.filter((id) => Object.hasOwn(forms, id))).size;
  return (
    <div className="dex-groups">
      <div className="dex-collection" role="group" aria-label="수집한 모습">
        <span aria-hidden="true">수집한 모습</span><b className="dex-count">{collected}/{dexTotal}</b>
      </div>
      <div className="dex-run-line">
        <p>키우는 중 · <strong>{forms[currentRunForm(s)].name}</strong></p>
        <Balance coins={s.coins} />
      </div>
      <LifetimeXp s={s} />
      {canStartNewRun(s) && <button className="dex-new-run" onClick={onNewRun}>새 알 만나기 <span aria-hidden="true">›</span></button>}
      <section className="dex-group dex-foundation" data-route-id="start" aria-labelledby="dex-group-start">
        <h3 id="dex-group-start">처음 만난 모습</h3>
        <DexTiles s={s} stages={['egg', 'blob']} onForm={onForm} />
      </section>
      {ordered.map(group => (
        <details className="dex-group dex-accordion" data-route-id={group.id} key={group.id} open={group.id === s.route}>
          <summary>
            <b>{group.name}</b>
            {group.id === s.route && <small className="dex-my-route">내 친구</small>}
            <span className="dex-route-count">{group.stages.filter(id => s.unlocked.includes(id)).length}/4</span>
          </summary>
          <DexTiles s={s} stages={group.stages} onForm={onForm} />
        </details>
      ))}
    </div>
  );
}
