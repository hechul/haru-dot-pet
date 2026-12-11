import React, { useState } from 'react';
import { AD_COINS, AD_LIMIT, CARE_COINS, COIN_NAME, JOURNAL_COINS } from './economy.js';
import { ITEMS } from './shop-catalog.js';
import { ItemIcon } from './shop-art.jsx';

const coinGlyph = ['0001000', '0012100', '0012100', '1123211', '0123210', '0102010', '0001000'];
const coinColors = { 1: '#94653d', 2: '#efbb68', 3: '#fff0c3' };
export function CoinIcon({ size = 22 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 7 7" shapeRendering="crispEdges">
      {coinGlyph.flatMap((row, y) => Array.from(row, (color, x) =>
        color !== '0' && <rect key={x + ',' + y} x={x} y={y} width="1" height="1" fill={coinColors[color]} />,
      ))}
    </svg>
  );
}

export function Balance({ coins }) {
  return (
    <span className="coin-balance" aria-label={'내 ' + COIN_NAME + ' ' + coins.toLocaleString('ko-KR') + '개'}>
      <CoinIcon size={16} /> {COIN_NAME} <b>{coins.toLocaleString('ko-KR')}</b>
    </span>
  );
}

export function Shop({ s, onSelect, onToggle, status }) {
  const [ownedOnly, setOwnedOnly] = useState(false);
  const visible = ownedOnly ? ITEMS.filter((item) => s.items.includes(item.id)) : ITEMS;
  return (
    <section className="shop" aria-labelledby="shop-title">
      <div className="shop-intro">
        <div className="shop-kicker"><CoinIcon size={16} /> 다락방 잡화점</div>
        <h1 id="shop-title">방 꾸미기 상점</h1>
        <p>기록하면 {COIN_NAME}, {COIN_NAME}으로 방 꾸미기</p>
      </div>
      <div className="shop-toolbar">
        <div className="shop-filter" aria-label="상품 보기">
          <button aria-pressed={!ownedOnly} onClick={() => setOwnedOnly(false)}>전체</button>
          <button aria-pressed={ownedOnly} onClick={() => setOwnedOnly(true)}>보유 {s.items.length}</button>
        </div>
        <Balance coins={s.coins} />
      </div>
      {status && <p role="status" className="status shop-status">{status}</p>}
      {visible.length === 0 ? (
        <p className="shop-empty">아직 가지고 있는 소품이 없어요. 마음에 드는 소품을 골라 보세요.</p>
      ) : (
        <ul className="shop-grid">
          {visible.map((item) => {
            const owns = s.items.includes(item.id);
            const placed = s.placed[item.slot] === item.id;
            const needed = item.price - s.coins;
            return (
              <li className="shop-item" data-item={item.id} key={item.id}>
                <div className={'shop-icon' + (placed ? ' in-room' : '')}>
                  <ItemIcon item={item} />
                </div>
                <h2>{item.name}</h2>
                <p>{item.description}</p>
                {owns ? (
                  <div className="shop-controls">
                    <span className="shop-owned">{placed ? '보유 · 방에 놓임' : '보유'}</span>
                    <button aria-label={item.name + ' 방에 두기'} aria-pressed={placed} onClick={() => onToggle(item)}>
                      {placed ? '방에서 빼기' : '방에 두기'}
                    </button>
                  </div>
                ) : (
                  <div className="shop-controls">
                    <span className="shop-price"><CoinIcon size={15} /> {item.price}개</span>
                    <button aria-label={item.name + ' 구매'} disabled={needed > 0} onClick={() => onSelect(item)}>
                      구매
                    </button>
                    {needed > 0 && <small className="shop-short">{COIN_NAME} {needed}개 더 필요해요</small>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="shop-footnote">일기 +{JOURNAL_COINS}, 돌보기마다 +{CARE_COINS}. {COIN_NAME}은 이 기기의 방 꾸미기에만 쓸 수 있어요.</p>
    </section>
  );
}

export function AdShelf({ s, state, used, show }) {
  const restricted = state === 'restricted' || state === 'unsupported';
  const capped = !restricted && (state === 'capped' || used >= AD_LIMIT);
  const busy = state === 'loading' || state === 'showing';
  const message = restricted
    ? '지금은 광고를 볼 수 없어요'
    : capped
      ? '매일 자정에 광고 횟수가 다시 채워져요.'
      : state === 'retry'
        ? '잠시 후 다시 시도해 주세요'
        : '광고를 끝까지 보면 ' + COIN_NAME + ' ' + AD_COINS + '개를 받아요.';
  return (
    <section className="ad-shelf" aria-labelledby="ad-title">
      <header>
        <h2 id="ad-title">{COIN_NAME} 모으기</h2>
        <Balance coins={s.coins} />
      </header>
      <p className="ad-message" role="status">{message}</p>
      {!restricted && (
        <div className="ad-choices">
          <small>오늘 {used} / {AD_LIMIT}회</small>
          <button
            className="primary"
            disabled={capped || busy}
            onClick={show}
          >
            {capped ? '내일 또 만나요' : busy ? '광고 준비 중…' : '광고 보고 ' + COIN_NAME + ' 받기'}
          </button>
        </div>
      )}
    </section>
  );
}
