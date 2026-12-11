import React, { useState } from 'react';
import { actions, moods, monthStart, monthDays } from './state.js';
import { Glyph } from './art.jsx';

export function Archive({ s, date }) {
  const [month, setMonth] = useState(monthStart(date));
  const [selected, select] = useState(date);
  const row = s.days[selected];
  const recent = Object.keys(s.days)
    .filter((d) => s.days[d].memo)
    .sort()
    .reverse();
  function move(n) {
    const next = monthStart(month, n);
    setMonth(next);
    select(next);
  }
  return (
    <section className="archive">
      <h1>기록 모아보기</h1>
      <div className="month">
        <button aria-label="이전 달" onClick={() => move(-1)}>
          ‹
        </button>
        <h2>
          {Number(month.slice(0, 4))}년 {Number(month.slice(5, 7))}월
        </h2>
        <button aria-label="다음 달" onClick={() => move(1)}>
          ›
        </button>
      </div>
      <div className="calendar">
        {Array.from('일월화수목금토', (d) => (
          <small key={d}>{d}</small>
        ))}
        {monthDays(month).map((d, i) =>
          d ? (
            <button
              data-mood={s.days[d]?.memo ? s.days[d].mood : undefined}
              aria-pressed={d === selected}
              aria-label={d + ' ' + ((s.days[d]?.memo && moods[s.days[d].mood]) || '기록 없음')}
              key={d}
              onClick={() => select(d)}
            >
              {Number(d.slice(-2))}
              {s.days[d]?.memo && <Glyph id={s.days[d].mood} size={13} />}
            </button>
          ) : (
            <span key={i} />
          ),
        )}
      </div>
      <article className="paper">
        <small>{selected}</small>
        <h2>{row?.memo ? moods[row.mood] : '기록 없는 날'}</h2>
        {row?.memo && <p>{row.memo}</p>}
        <small>돌봄 · {row?.care.map((k) => actions[k]).join(' · ') || '없음'}</small>
      </article>
      <h2>최근 기록</h2>
      {recent.length === 0 ? (
        <p>저장한 한 줄이 여기에 모여요.</p>
      ) : (
        recent.map((d) => (
          <button
            className="timeline"
            key={d}
            onClick={() => {
              setMonth(monthStart(d));
              select(d);
              document.querySelector('.archive .paper')?.scrollIntoView({ block: 'center' });
            }}
          >
            <Glyph id={s.days[d].mood} />
            <span>
              <small>
                {d} · {moods[s.days[d].mood]}
              </small>
              <br />
              {s.days[d].memo}
            </span>
          </button>
        ))
      )}
    </section>
  );
}
