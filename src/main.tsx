import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { boot } from './game.js';
import './style.css';

function PetRoom() {
  useEffect(() => { void boot(); }, []);
  return (
    <main>
      <div className="app">
        <header className="mast">
          <div className="wordmark"><i aria-hidden="true">✿</i> 하루도트펫</div>
          <button id="btnSettings" aria-label="설정">설정</button>
        </header>
        <section className="room-page" aria-label="펫 방">
          <div className="dateline"><time id="todayDate" /><span>함께한 지 <b id="footDays">1</b>일</span></div>
          <h1><span id="footName">몽글이</span>의 다락방</h1>
          <div className="picture">
            <div className="roomwrap" id="roomWrap">
              <canvas id="scene" aria-label="러그 위 펫과 창밖 풍경" />
              <button className="tapzone" id="tapzone" aria-label="펫 쓰다듬기" />
              <div className="bubble" id="bubble" role="status" />
            </div>
            <div className="picture-caption"><span id="moodBadge" /><span id="petStatus" /></div>
          </div>
        </section>

        <section className="diary" aria-labelledby="moodTitle">
          <div className="section-title"><h2 id="moodTitle">오늘의 기분</h2><span id="moodPrompt">기분 고르기</span></div>
          <div className="moods">
            {([['happy','좋아요'],['soso','그저그래요'],['tired','피곤해요'],['angry','속상해요']] as const).map(([id, label]) =>
              <button className="mood" data-mood={id} aria-pressed="false" key={id}>
                <span className={'face ' + id} aria-hidden="true"><i /><b /></span>
                <span>{label}</span><span className="tick" aria-hidden="true" />
              </button>)}
          </div>
        </section>
        <section className="ritual" aria-labelledby="careTitle">
          <div className="section-title"><h2 id="careTitle">오늘의 돌봄</h2><span id="careLeft" /></div>
          <div className="care">
            {([['water','💧','물 마시기'],['walk','🌿','산책하기'],['rest','🌙','휴식하기'],['pet','♡','쓰다듬기']] as const).map(([id, icon, label]) =>
              <button className="act" data-act={id} key={id}>
                <span className="token" aria-hidden="true">{icon}</span><span>{label}</span><small aria-hidden="true">＋</small>
              </button>)}
          </div>
          <div className="growth"><div><span id="xpLabel" /><b id="xpNeed" /></div><div className="xptrack"><i id="xpFill" /></div></div>
        </section>
        <nav className="links" aria-label="펫 기록"><button id="btnDex">진화 도감</button><button id="btnShare">자랑하기 ↗</button></nav>
      </div>

      <div className="modal" id="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
        <div className="dim" data-close=""></div>
        <div className="sheet">
          <div className="grab"></div>
          <button className="xbtn" data-close="" aria-label="닫기">✕</button>
          <div id="sheetBody"></div>
        </div>
      </div>

      <div className="toast" id="toast" role="status"></div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<PetRoom />);
