import React, { useState } from 'react';
import { Balance, ThemeThumbnail } from './shop.jsx';
import { ItemIcon } from './shop-art.jsx';
import { ITEMS, SLOTS } from './shop-catalog.js';
import { ROOM_THEMES, findTheme } from './room-themes.js';
import './decorate-ui.css';

function DecorChoice({ name, artwork, active, owned, price, onApply, onShop }) {
  return (
    <li className="decor-choice">
      {owned ? (
        <button type="button" className="decor-choice-card" aria-label={name} aria-pressed={active} onClick={onApply}>
          {artwork}
          <strong>{name}</strong>
          <small aria-hidden="true" className="decor-action">
            {active && <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m3 8 3.2 3.2L13 4.6" /></svg>}
            {active ? '적용 중' : '선택하기'}
          </small>
        </button>
      ) : (
        <div className="decor-choice-card locked">
          {artwork}
          <div className="decor-choice-info">
            <strong>{name}</strong>
            <small>별조각 {price}개</small>
          </div>
          <button type="button" className="decor-shop-link" aria-label={name + ' 상점에서 보기'} onClick={onShop}>상점에서 보기 <span aria-hidden="true">›</span></button>
        </div>
      )}
    </li>
  );
}

export function RoomDecor({ s, preview, onChoose, onTheme, onShop }) {
  const [location, setLocation] = useState('rail');
  const inThemes = location === 'theme';
  const themes = ROOM_THEMES;
  const slotItems = ITEMS.filter((item) => item.slot === location);
  return (
    <div className="room-decor">
      <div className="decor-summary">
        <div className="decor-thumb" aria-hidden="true">{preview}</div>
        <div className="decor-overview">
          <strong>내 방을 꾸며요</strong>
          <p>자리마다 소품 하나를 놓을 수 있어요.</p>
          <Balance coins={s.coins} />
        </div>
      </div>
      <div className="decor-locations" role="group" aria-label="꾸밀 위치">
        <button type="button" className="decor-theme-link" aria-pressed={inThemes} onClick={() => setLocation('theme')}>
          <span>방 테마</span><small>{findTheme(s.theme).name} <span aria-hidden="true">›</span></small>
        </button>
        <div className="decor-slot-grid">
          {Object.entries(SLOTS).map(([id, { label }]) => (
            <button type="button" key={id} aria-pressed={location === id} onClick={() => setLocation(id)}>{label}</button>
          ))}
        </div>
      </div>
      {inThemes ? (
        <ul className="decor-choice-grid" aria-label="방 테마 선택">
          {themes.map((theme) => (
            <DecorChoice key={theme.id} name={theme.name} artwork={<ThemeThumbnail theme={theme} />}
              active={s.theme === theme.id} owned={s.themes.includes(theme.id)} price={theme.price}
              onApply={() => onTheme(theme.id)} onShop={() => onShop('theme', theme.id)} />
          ))}
        </ul>
      ) : (
        <ul className="decor-choice-grid" aria-label={SLOTS[location].label + ' 소품 선택'}>
          <DecorChoice name="비우기" artwork={<span className="decor-choice-icon empty-icon" aria-hidden="true"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="12" cy="12" r="8"/><path d="m6.4 17.6 11.2-11.2"/></svg></span>}
            active={!s.placed[location]} owned onApply={() => onChoose(location, null)} />
          {slotItems.map((item) => (
            <DecorChoice key={item.id} name={item.name}
              artwork={<span className="decor-choice-icon" aria-hidden="true"><ItemIcon item={item} scale={2} /></span>}
              active={s.placed[location] === item.id} owned={s.items.includes(item.id)} price={item.price}
              onApply={() => onChoose(location, item.id)} onShop={() => onShop('item', item.id)} />
          ))}
        </ul>
      )}
      <button type="button" className="decor-shop-all" onClick={() => onShop()}>상점 가기 <span aria-hidden="true">›</span></button>
    </div>
  );
}
