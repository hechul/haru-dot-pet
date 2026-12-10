import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { boot } from './game.js';
import './style.css';

function PetRoom() {
  useEffect(() => { void boot(); }, []);
  return (
    <main>
      <div className="app">
        <div className="topbar">
          <div className="brand"><span className="dot"></span>하루도트펫 <small>haru dot pet</small></div>
          <button className="iconbtn" id="btnSettings" aria-label="설정">⚙️</button>
        </div>

        <section className="card" aria-label="펫 방">
          <div className="hud">
            <span className="day" id="hudDay">D+1</span>
            <span className="lv" id="hudLv">Lv.1</span>
            <div className="spacer"></div>
            <div className="aff" title="애정도">
              <span className="heart">💗</span>
              <div className="bar"><i id="affBar"></i></div>
              <span className="num" id="affNum">10%</span>
            </div>
          </div>

          <div className="roomwrap" id="roomWrap">
            <canvas id="scene" aria-label="펫이 있는 방"></canvas>
            <div className="decorchip" id="decorChip">소품 0/6</div>
            <div className="bubble" id="bubble" role="status" aria-live="polite"></div>
            <button className="tapzone" id="tapzone" aria-label="펫 쓰다듬기" />
            <div className="hint" id="hint">펫을 콕 눌러 보세요</div>
          </div>

          <div className="roomfoot">
            <span id="footName">몽글이</span><b>와 함께한 지 <span id="footDays">1</span>일째</b>
            <span className="dotsep">·</span>
            <span id="moodBadge" className="moodtext">🌤️ 오늘은 어떤 하루?</span>
          </div>
          <div className="xpstrip">
            <span className="xplabel" id="xpLabel">다음 진화까지</span>
            <div className="xptrack"><i id="xpFill"></i></div>
            <b id="xpNeed">10 XP</b>
          </div>
        </section>

        <section className="section">
          <div className="shead"><h2>오늘 기분은?</h2><span>하루 한 번</span></div>
          <div className="moods" id="moods">
            <button className="mood" data-mood="happy" aria-pressed="false"><span className="emo">😊</span><span className="lab">좋아요</span><span className="tick"></span></button>
            <button className="mood" data-mood="soso" aria-pressed="false"><span className="emo">😐</span><span className="lab">그저그래요</span><span className="tick"></span></button>
            <button className="mood" data-mood="tired" aria-pressed="false"><span className="emo">😴</span><span className="lab">피곤해요</span><span className="tick"></span></button>
            <button className="mood" data-mood="angry" aria-pressed="false"><span className="emo">😤</span><span className="lab">속상해요</span><span className="tick"></span></button>
          </div>
        </section>

        <section className="section">
          <div className="shead"><h2>돌보기</h2><span id="careLeft">4개 남았어요</span></div>
          <div className="care" id="care">
            <button className="act" data-act="water"><span className="emo">💧</span><span className="lab">물</span><span className="xp">+8</span></button>
            <button className="act" data-act="walk"><span className="emo">🚶</span><span className="lab">산책</span><span className="xp">+12</span></button>
            <button className="act" data-act="rest"><span className="emo">🌙</span><span className="lab">휴식</span><span className="xp">+10</span></button>
            <button className="act" data-act="pet"><span className="emo">💕</span><span className="lab">쓰다듬기</span><span className="xp">+6</span></button>
          </div>
        </section>

        <div className="actions">
          <button className="btn primary" id="btnDex">📖 진화 도감</button>
          <button className="btn ghost" id="btnShare">🔗 자랑하기</button>
        </div>

        <p className="foot">기록은 <b>이 기기에만</b> 저장돼요 · 하루 10초면 충분해요</p>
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
