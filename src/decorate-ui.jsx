import React from 'react';
import { Balance } from './shop.jsx';
import { ItemIcon } from './shop-art.jsx';
import { ITEMS, SLOTS } from './shop-catalog.js';
import './decorate-ui.css';

// A view of the existing inventory. Placement and persistence belong to the caller.
export function RoomDecor({ s, onToggle, onShop }) {
  const owned = ITEMS.filter((item) => s.items.includes(item.id));
  const placedCount = owned.filter((item) => s.placed[item.slot] === item.id).length;
  return (
    <div className="room-decor">
      <div className="decor-summary">
        <div>
          <strong>내 소품 {owned.length}개</strong>
          {owned.length > 0 && <small>지금 방에 {placedCount}개</small>}
        </div>
        <Balance coins={s.coins} />
      </div>
      {owned.length === 0 ? (
        <div className="decor-empty">
          <span aria-hidden="true" className="decor-empty-icon"><ItemIcon item="button-pot" /></span>
          <h3>아직 소품이 없어요</h3>
          <p>상점에서 첫 소품을 골라 방에 놓아 보세요.</p>
        </div>
      ) : (
        <>
          <p className="decor-tip">같은 자리에 다른 소품을 놓으면 먼저 놓은 소품은 보관돼요.</p>
          <div className="decor-groups">
            {Object.entries(SLOTS).map(([slot, { label }]) => {
              const items = owned.filter((item) => item.slot === slot);
              if (!items.length) return null;
              return (
                <section key={slot} data-slot={slot} className="decor-group" aria-labelledby={'decor-slot-' + slot}>
                  <h3 id={'decor-slot-' + slot}>{label}</h3>
                  <ul>
                    {items.map((item) => {
                      const isOn = s.placed[slot] === item.id;
                      return (
                        <li key={item.id}>
                          <button type="button" role="switch" aria-checked={isOn}
                            aria-label={item.name + ' 배치'} data-item={item.id}
                            className="decor-item" onClick={() => onToggle(item)}>
                            <span className="decor-icon"><ItemIcon item={item} scale={3} /></span>
                            <span className="decor-item-label">
                              <strong>{item.name}</strong><small>{isOn ? '방에 놓임' : '보관 중'}</small>
                            </span>
                            <span className="decor-switch" aria-hidden="true"><i /></span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
      <button type="button" className="decor-shop-link" onClick={onShop}>
        {owned.length ? '상점 가기' : '상점 보기'} <span aria-hidden="true">›</span>
      </button>
    </div>
  );
}
