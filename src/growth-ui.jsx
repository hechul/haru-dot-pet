import React from 'react';
import { Glyph, Scene } from './art.jsx';
import { forms, goal } from './state.js';
import { ROUTES, growthMilestones, growthProgress } from './growth.js';

export function GrowthCard({ s, date, onGuide, onDex, onRoute }) {
  const next = goal(s);
  const { remainingXp, estimatedDays, minDays, paceLabel } = growthProgress(s, date);
  const canChoose = s.xp >= 100 && !s.route;
  return (
    <section className="growth" aria-label="내 펫 성장">
      <header>
        <div>
          <p className="growth-eyebrow">{next.targetXp === null ? '성장 완료' : '다음 성장 목표'}</p>
          <h2>{next.label}</h2>
        </div>
        <button className="dex-entry" onClick={onDex}>
          <Glyph id="book" size={16} />
          도감
        </button>
      </header>
      <div className="growth-reading">
        <p className="growth-xp">{s.xp}{next.targetXp === null ? '' : ' / ' + next.targetXp} XP</p>
        {remainingXp > 0 && <strong className="growth-remaining">{remainingXp} XP 남음</strong>}
      </div>
      {estimatedDays > 0 && (
        <p className="growth-estimate">
          앞으로 약 {estimatedDays}일 <span>{paceLabel}{minDays < estimatedDays ? ' · 최대 페이스로 ' + minDays + '일' : ''}</span>
        </p>
      )}
      <progress aria-label="성장 진행률" max="100" value={next.percent} />
      <footer>
        {canChoose && <button className="primary" onClick={onRoute}>함께할 갈래 고르기</button>}
        <button className="guide-link" onClick={onGuide}>성장 가이드 <span aria-hidden="true">›</span></button>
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
          <p>{chosen ? chosen.name + ' 갈래로 키우고 있어요.' : '알에서 시작해 나만의 갈래를 골라요.'}</p>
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
      <p className="growth-guide-note">예상 시기는 처음부터 꾸준히 기록하고 돌볼 때의 기준이에요.</p>
      <article className="growth-explainer" aria-label="XP와 갈래 규칙">
        <h2>XP는 이렇게 모아요</h2>
        <ul>
          <li><span>기분 + 한 줄 기록 · 하루 1회</span><b>+10 XP</b></li>
          <li><span>물·산책·휴식·쓰다듬기 · 각각</span><b>+2 XP</b></li>
        </ul>
        <p><strong>하루 최대 18 XP.</strong> 한 줄을 쓰지 않아도 돌보기로 진화할 수 있지만, 성장이 더 느려져요.</p>
        <h2>갈래는 내가 골라요</h2>
        <p>100 XP가 되면 고양이·강아지·토끼·여우·아기 용 중 하나를 직접 골라요. 고른 뒤에는 같은 갈래의 4단계까지 누적 XP로 성장해요. 기분이나 돌봄으로 갈래가 바뀌지 않아요.</p>
      </article>
    </section>
  );
}

const dexGroups = [
  { id: 'start', name: '처음 만난 모습', stages: ['egg', 'blob'] },
  ...ROUTES.map(({ id, name }) => ({ id, name, stages: [1, 2, 3, 4].map(n => id + n) })),
];
export function DexGroups({ s, onForm }) {
  return (
    <div className="dex-groups">
      {dexGroups.map(group => (
        <section className="dex-group" key={group.id} aria-labelledby={'dex-group-' + group.id}>
          <h3 id={'dex-group-' + group.id}>{group.name}</h3>
          <div className="dex">
            {group.stages.map(id => {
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
        </section>
      ))}
    </div>
  );
}
