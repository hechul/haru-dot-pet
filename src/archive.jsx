import React, { useState } from 'react';
import { actions, moods, monthStart, monthDays } from './state.js';
import { Glyph } from './art.jsx';
import './archive-ui.css';

// 이번 달에 남긴 기분을 감정 고유 색으로 한눈에 모아 본다.
function MoodSummary({ days, logs }) {
  const counts = Object.keys(moods).map((id) => ({
    id,
    label: moods[id],
    count: days.filter((day) => day && logs[day]?.memo && logs[day].mood === id).length,
  }));
  if (!counts.some(({ count }) => count > 0)) return null;
  return (
    <div className="mood-summary" role="group" aria-label="이번 달 기분 요약">
      {counts.map(({ id, label, count }) => (
        <span key={id} data-mood={id} data-empty={count ? undefined : ''} aria-label={label + ' ' + count + '일'}>
          <Glyph id={id} size={14} />
          {label}
          <b>{count}</b>
        </span>
      ))}
    </div>
  );
}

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
      <section className="calendar-card" aria-label="기분 달력">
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
                aria-current={d === date ? 'date' : undefined}
                aria-label={d + ' ' + ((s.days[d]?.memo && moods[s.days[d].mood]) || '기록 없음')}
                key={d}
                onClick={() => select(d)}
              >
                <span>{Number(d.slice(-2))}</span>
                {s.days[d]?.memo && <Glyph id={s.days[d].mood} size={13} />}
              </button>
            ) : (
              <span key={i} />
            ),
          )}
        </div>
        <MoodSummary days={monthDays(month)} logs={s.days} />
      </section>
      <article className="paper" aria-label="선택한 날의 기록" data-mood={row?.memo ? row.mood : undefined}>
        <time dateTime={selected}>{selected}</time>
        <h2>{row?.memo && <Glyph id={row.mood} size={23} />}{row?.memo ? moods[row.mood] : '기록 없는 날'}</h2>
        {row?.memo && <p>{row.memo}</p>}
        <small>돌봄 · {row?.care.map((k) => actions[k]).join(' · ') || '없음'}</small>
      </article>
      <section className="journal-timeline-list">
        <div className="archive-ledger-title">
          <h2>최근 기록</h2>
          {recent.length > 0 && <small>{recent.length}개</small>}
        </div>
        {recent.length === 0 ? (
          <p className="timeline-empty">저장한 한 줄이 여기에 모여요.</p>
        ) : (
          recent.map((d) => (
            <button
              className="timeline"
              key={d}
              aria-current={d === selected ? 'true' : undefined}
              onClick={() => {
                setMonth(monthStart(d));
                select(d);
                document.querySelector('.archive .paper')?.scrollIntoView({ block: 'center' });
              }}
            >
              <span className="timeline-face"><Glyph id={s.days[d].mood} /></span>
              <span className="timeline-entry">
                <small>
                  <time dateTime={d}>{d}</time> · {moods[s.days[d].mood]}
                </small>
                <span>{s.days[d].memo}</span>
              </span>
            </button>
          ))
        )}
      </section>
    </section>
  );
}
