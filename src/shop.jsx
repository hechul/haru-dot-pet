import React, { useEffect, useState } from 'react';
import { AD_COINS, AD_LIMIT, CARE_COINS, COIN_NAME, JOURNAL_COINS } from './economy.js';
import { ITEMS, SLOTS } from './shop-catalog.js';
import { ROOM_THEMES } from './room-themes.js';
import { ItemIcon } from './shop-art.jsx';
import './shop-ui.css';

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
      <CoinIcon size={16} /><span>{COIN_NAME}</span><b>{coins.toLocaleString('ko-KR')}</b>
    </span>
  );
}

export function ThemeThumbnail({ theme }) {
  return <img className="theme-thumbnail" width="384" height="288"
    src={'/art/diary/' + theme.art + '.png'} alt="" />;
}

function ShopCard({ product, type, owns, applied, coins, onSelect, onApply }) {
  const isTheme = type === 'theme';
  const needed = Math.max(0, product.price - coins);
  const rowId = 'shop-' + type + '-' + product.id;
  const status = product.price === 0 ? '기본' : '보유';
  return (
    <li className={'shop-item' + (isTheme ? ' shop-theme-item' : '')} id={rowId}
      data-item={isTheme ? undefined : product.id} data-theme={isTheme ? product.id : undefined} tabIndex={-1}>
      <div className="shop-artwork">
        {isTheme
          ? <ThemeThumbnail theme={product} />
          : <div className="shop-icon"><ItemIcon item={product} /></div>}
      </div>
      <div className="shop-details">
        <div className="shop-name">
          <h3>{product.name}</h3>
          {owns && <span className={'shop-owned' + (applied ? ' is-applied' : '')}>
            {status}{!isTheme && applied ? ' · 적용 중' : ''}
          </span>}
        </div>
        <p>{product.description}</p>
        {!owns && needed > 0 && <small className="shop-short" id={rowId + '-need'}>{COIN_NAME} {needed}개 더 필요해요</small>}
      </div>
      <div className="shop-controls">
        {owns ? (
          <button type="button" aria-label={product.name + (isTheme
            ? (applied ? ' 적용 중' : ' 적용하기')
            : (applied ? ' 방에서 빼기' : ' 방에 두기'))}
            aria-pressed={applied} disabled={isTheme && applied} onClick={onApply}>
            {isTheme ? (applied ? '적용 중' : '적용하기') : (applied ? '방에서 빼기' : '방에 두기')}
          </button>
        ) : (
          <button type="button" className="shop-buy" aria-label={product.name + ' 구매'}
            aria-describedby={rowId + '-price' + (needed > 0 ? ' ' + rowId + '-need' : '')}
            disabled={needed > 0} onClick={onSelect}>
            <span className="shop-price" id={rowId + '-price'}><CoinIcon size={14} />{product.price}개</span>
            <span>구매</span>
          </button>
        )}
      </div>
    </li>
  );
}

export function Shop({ s, jumpTo, onSelect, onToggle, onTheme, status }) {
  const [ownedOnly, setOwnedOnly] = useState(false);
  useEffect(() => {
    if (!jumpTo) return;
    const card = document.getElementById(jumpTo);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: 'center' });
  }, [jumpTo]);
  const themes = ROOM_THEMES.filter(({ id }) => !ownedOnly || s.themes.includes(id));
  const items = ITEMS.filter(({ id }) => !ownedOnly || s.items.includes(id));
  return (
    <section className="shop" aria-labelledby="shop-title">
      <div className="shop-intro">
        <div className="shop-kicker"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10v10h16V10M3 7l2-4h14l2 4v2a3 3 0 0 1-4.5 2.5A3 3 0 0 1 12 11a3 3 0 0 1-4.5.5A3 3 0 0 1 3 9zM9 20v-5h6v5"/></svg>다락방 잡화점</div>
        <h1 id="shop-title">방 꾸미기 상점</h1>
        <p>기록하면 {COIN_NAME}, {COIN_NAME}으로 방 꾸미기</p>
      </div>
      <div className="shop-toolbar">
        <div className="shop-filter" aria-label="상품 보기">
          <button aria-pressed={!ownedOnly} onClick={() => setOwnedOnly(false)}>전체</button>
          <button aria-pressed={ownedOnly} onClick={() => setOwnedOnly(true)}>보유 {s.items.length + s.themes.length}</button>
        </div>
        <Balance coins={s.coins} />
      </div>
      {status && <p role="status" className="status shop-status">{status}</p>}
      <section className="shop-group" aria-labelledby="shop-theme-title">
        <h2 id="shop-theme-title">방 테마</h2>
        <ul className="shop-grid">
          {themes.map((theme) => (
            <ShopCard key={theme.id} type="theme" product={theme} coins={s.coins}
              owns={s.themes.includes(theme.id)} applied={s.theme === theme.id}
              onSelect={() => onSelect('theme', theme)} onApply={() => onTheme(theme.id)} />
          ))}
        </ul>
      </section>
      {Object.entries(SLOTS).map(([id, { label }]) => {
        const here = items.filter((item) => item.slot === id);
        if (!here.length) return null;
        return (
          <section className="shop-group" data-slot={id} key={id} aria-labelledby={'shop-slot-' + id}>
            <h2 id={'shop-slot-' + id}>{label}</h2>
            <ul className="shop-grid">
              {here.map((item) => (
                <ShopCard key={item.id} type="item" product={item} coins={s.coins}
                  owns={s.items.includes(item.id)} applied={s.placed[id] === item.id}
                  onSelect={() => onSelect('item', item)} onApply={() => onToggle(item)} />
              ))}
            </ul>
          </section>
        );
      })}
      {ownedOnly && items.length === 0 && <p className="shop-empty">아직 가진 소품이 없어요. 전체에서 마음에 드는 소품을 골라 보세요.</p>}
      <p className="shop-footnote">일기 +{JOURNAL_COINS}, 하루 한 번 돌보기 +{CARE_COINS}. {COIN_NAME}은 이 기기의 방 꾸미기에만 쓸 수 있어요.</p>
    </section>
  );
}

export function AdShelf({ s, state, used, show }) {
  // Avoid presenting unavailable ads as an error in an otherwise healthy diary.
  if (!['ready', 'showing', 'capped'].includes(state)) return null;
  const capped = state === 'capped' || used >= AD_LIMIT;
  const showing = state === 'showing';
  return (
    <section className="ad-shelf" aria-labelledby="ad-title">
      <header>
        <h2 id="ad-title">{COIN_NAME} 모으기</h2>
        <Balance coins={s.coins} />
      </header>
      <p className="ad-message">{capped
        ? '매일 자정에 광고 횟수가 다시 채워져요.'
        : '광고를 끝까지 보면 ' + COIN_NAME + ' ' + AD_COINS + '개를 받아요.'}</p>
      <div className="ad-choices">
        <small>오늘 {used} / {AD_LIMIT}회</small>
        <button className="primary" disabled={capped || showing} onClick={show}>
          {capped ? '내일 또 만나요' : showing ? '광고 보는 중…' : '광고 보고 ' + COIN_NAME + ' 받기'}
        </button>
      </div>
    </section>
  );
}
