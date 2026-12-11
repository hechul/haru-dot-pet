import React from 'react';
import { SHOP_PALETTE, SPRITES } from './shop-catalog.js';

// Display the exact same logical pixels as the room, normally at 4× in the shop.
export function ItemIcon({ item, scale = 4, size, ...props }) {
  const sprite = SPRITES[item?.id ?? item];
  if (!sprite) return null;
  const { w, h, paths } = sprite;
  return (
    <svg aria-hidden="true" focusable="false" shapeRendering="crispEdges"
      width={size ?? w * scale} height={size ?? h * scale}
      viewBox={`0 0 ${w} ${h}`} {...props}>
      {Object.entries(paths).map(([ink, d]) => <path key={ink} d={d} fill={SHOP_PALETTE[ink]} />)}
    </svg>
  );
}
