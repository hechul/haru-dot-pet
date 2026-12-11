export const DEFAULT_THEME = 'sunset';

export const ROOM_THEMES = Object.freeze([
  { id: DEFAULT_THEME, name: '노을 다락방', price: 0, art: 'room', description: '앰버빛 노을이 마루에 오래 머물러요.' },
  { id: 'cream', name: '포근 크림', price: 40, art: 'room-cream', description: '우유빛 벽에 부드러운 아침 햇살이 들어요.' },
  { id: 'night', name: '별빛 밤하늘', price: 55, art: 'room-night', description: '푸른 밤, 창 너머로 작은 별들이 반짝여요.' },
  { id: 'forest', name: '초록 숲속', price: 50, art: 'room-forest', description: '나뭇잎 사이로 연둣빛 오후가 스며들어요.' },
].map(Object.freeze));

const themesById = new Map(ROOM_THEMES.map((theme) => [theme.id, theme]));
export function findTheme(id) {
  return themesById.get(id);
}
export function themeArt(id) {
  return (findTheme(id) || ROOM_THEMES[0]).art;
}
